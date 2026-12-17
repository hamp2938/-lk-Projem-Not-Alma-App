import { isTauri } from "@tauri-apps/api/core";
import { join } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import {
  exists,
  mkdir,
  readDir,
  readTextFile,
  remove,
  rename,
  stat,
  writeTextFile,
} from "@tauri-apps/plugin-fs";
import { saveLocalSettings } from "./settings";
import type {
  AgendaDayDocument,
  AgendaItem,
  AgendaItemType,
  CrossLinkRef,
  FolderRecord,
  IndexEntityType,
  MindMapDocument,
  MindMapEdgeLineStyle,
  MindMapEdgeRecord,
  MindMapEdgeVariant,
  MindMapNodeRecord,
  MindMapViewport,
  NoteDocument,
  TagDefinition,
  TipTapDocument,
  TipTapNode,
  UuidIndexEntry,
  WorkspaceMetadataFile,
} from "./types";

const WORKSPACE_FILENAME = "workspace.json";
const WORKSPACE_SUBDIRS = ["notes", "agenda", "mindmaps"] as const;
const ENTITY_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_KEY_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function getDefaultShowInCalendar(type: AgendaItemType): boolean {
  return type !== "note";
}

function defaultTitleForAgendaType(type: AgendaItemType): string {
  switch (type) {
    case "event":
      return "Adsız Etkinlik";
    case "note":
      return "Günlük Not";
    case "task":
    default:
      return "Adsız Görev";
  }
}

function normalizeAgendaContentJson(
  raw: unknown,
  legacyNotes?: unknown,
): TipTapDocument {
  if (
    raw &&
    typeof raw === "object" &&
    (raw as { type?: unknown }).type === "doc" &&
    Array.isArray((raw as { content?: unknown }).content)
  ) {
    const nodes = (raw as { content: TipTapNode[] }).content;
    if (nodes.length > 0) {
      return raw as TipTapDocument;
    }
  }

  if (typeof legacyNotes === "string" && legacyNotes.trim().length > 0) {
    return {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: legacyNotes.trim() }],
        },
      ],
    };
  }

  return {
    type: "doc",
    content: [{ type: "paragraph" }],
  };
}

function normalizeAgendaTime(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  return TIME_KEY_PATTERN.test(trimmed) ? trimmed : null;
}

function normalizeAgendaItem(raw: unknown, fallbackDate: string): AgendaItem | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const rawType = record.type;
  const type: AgendaItemType =
    rawType === "event" || rawType === "task" || rawType === "note"
      ? rawType
      : "task";

  const id =
    typeof record.id === "string" && record.id.trim().length > 0
      ? record.id.trim()
      : generateUuid();

  const title =
    typeof record.title === "string" && record.title.trim().length > 0
      ? record.title.trim()
      : defaultTitleForAgendaType(type);

  const now = new Date().toISOString();
  const createdAt =
    typeof record.createdAt === "string" && record.createdAt.trim().length > 0
      ? record.createdAt
      : now;
  const updatedAt =
    typeof record.updatedAt === "string" && record.updatedAt.trim().length > 0
      ? record.updatedAt
      : createdAt;

  const showInCalendar =
    typeof record.showInCalendar === "boolean"
      ? record.showInCalendar
      : getDefaultShowInCalendar(type);

  const time = normalizeAgendaTime(record.time ?? record.startTime);
  const contentJson = normalizeAgendaContentJson(record.contentJson, record.notes);
  const completed = Boolean(record.completed);
  const links = Array.isArray(record.links)
    ? (record.links as CrossLinkRef[])
    : undefined;

  return {
    id,
    date: fallbackDate,
    type,
    title,
    contentJson,
    time,
    completed,
    showInCalendar,
    ...(links ? { links } : {}),
    createdAt,
    updatedAt,
  };
}

function normalizeAgendaDayDocument(
  raw: unknown,
  date: string,
): AgendaDayDocument {
  const record =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawItems = Array.isArray(record.items) ? record.items : [];
  const items: AgendaItem[] = [];
  for (const item of rawItems) {
    const normalized = normalizeAgendaItem(item, date);
    if (normalized) {
      items.push(normalized);
    }
  }
  const updatedAt =
    typeof record.updatedAt === "string" && record.updatedAt.trim().length > 0
      ? record.updatedAt
      : new Date().toISOString();

  return {
    schemaVersion: 1,
    date,
    items,
    updatedAt,
  };
}

const VALID_CROSS_LINK_TYPES = new Set(["note", "folder", "mindmap", "agenda"]);
const VALID_EDGE_VARIANTS = new Set<MindMapEdgeVariant>([
  "default",
  "smoothstep",
  "straight",
]);

function normalizeMindMapLinks(raw: unknown): CrossLinkRef[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const links: CrossLinkRef[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const candidate = item as Record<string, unknown>;
    const targetType = candidate.targetType;
    const targetId =
      typeof candidate.targetId === "string" ? candidate.targetId.trim() : "";
    if (
      typeof targetType !== "string" ||
      !VALID_CROSS_LINK_TYPES.has(targetType) ||
      !targetId
    ) {
      continue;
    }
    const key = `${targetType}:${targetId}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    links.push({
      targetType: targetType as CrossLinkRef["targetType"],
      targetId,
    });
  }
  return links;
}

function normalizeMindMapNodes(raw: unknown): MindMapNodeRecord[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const nodes: MindMapNodeRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const rawNode = item as Record<string, unknown>;
    const id = typeof rawNode.id === "string" ? rawNode.id.trim() : "";
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);

    const rawPos =
      rawNode.position && typeof rawNode.position === "object"
        ? (rawNode.position as Record<string, unknown>)
        : {};
    const x =
      typeof rawPos.x === "number" && Number.isFinite(rawPos.x) ? rawPos.x : 0;
    const y =
      typeof rawPos.y === "number" && Number.isFinite(rawPos.y) ? rawPos.y : 0;

    const rawData =
      rawNode.data && typeof rawNode.data === "object"
        ? (rawNode.data as Record<string, unknown>)
        : {};
    const rawText =
      typeof rawData.text === "string"
        ? rawData.text
        : typeof rawData.label === "string"
          ? rawData.label
          : "";
    const text = rawText.slice(0, 280);
    const links = normalizeMindMapLinks(rawData.links);

    nodes.push({
      id,
      type: "workspaceMindNode",
      position: { x, y },
      data: { text, links },
    });
  }
  return nodes;
}

function normalizeMindMapEdges(raw: unknown): MindMapEdgeRecord[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const edges: MindMapEdgeRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const rawEdge = item as Record<string, unknown>;
    const id = typeof rawEdge.id === "string" ? rawEdge.id.trim() : "";
    const source =
      typeof rawEdge.source === "string" ? rawEdge.source.trim() : "";
    const target =
      typeof rawEdge.target === "string" ? rawEdge.target.trim() : "";
    if (!id || !source || !target || seen.has(id)) {
      continue;
    }
    seen.add(id);

    const type: MindMapEdgeVariant =
      typeof rawEdge.type === "string" &&
      VALID_EDGE_VARIANTS.has(rawEdge.type as MindMapEdgeVariant)
        ? (rawEdge.type as MindMapEdgeVariant)
        : "default";

    const rawData =
      rawEdge.data && typeof rawEdge.data === "object"
        ? (rawEdge.data as Record<string, unknown>)
        : {};
    const lineStyle: MindMapEdgeLineStyle =
      rawData.lineStyle === "dashed" ? "dashed" : "solid";

    const label =
      typeof rawEdge.label === "string"
        ? rawEdge.label.slice(0, 60)
        : undefined;

    const record: MindMapEdgeRecord = {
      id,
      source,
      target,
      type,
      data: { lineStyle },
    };

    if (typeof rawEdge.sourceHandle === "string" && rawEdge.sourceHandle) {
      record.sourceHandle = rawEdge.sourceHandle;
    }
    if (typeof rawEdge.targetHandle === "string" && rawEdge.targetHandle) {
      record.targetHandle = rawEdge.targetHandle;
    }
    if (label && label.trim().length > 0) {
      record.label = label;
    }

    edges.push(record);
  }
  return edges;
}

function normalizeMindMapViewport(raw: unknown): MindMapViewport {
  if (!raw || typeof raw !== "object") {
    return { x: 0, y: 0, zoom: 1 };
  }
  const v = raw as Record<string, unknown>;
  const x = typeof v.x === "number" && Number.isFinite(v.x) ? v.x : 0;
  const y = typeof v.y === "number" && Number.isFinite(v.y) ? v.y : 0;
  const zoom =
    typeof v.zoom === "number" && Number.isFinite(v.zoom) && v.zoom > 0
      ? Math.min(2, Math.max(0.2, v.zoom))
      : 1;
  return { x, y, zoom };
}

function normalizeMindMapDocument(
  raw: unknown,
  fallbackId: string,
  fallbackTitle = "Adsız Harita",
): MindMapDocument {
  const now = new Date().toISOString();
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const title =
    typeof obj.title === "string" && obj.title.trim().length > 0
      ? obj.title.trim()
      : fallbackTitle;

  return {
    schemaVersion: 1,
    id:
      typeof obj.id === "string" && ENTITY_ID_PATTERN.test(obj.id)
        ? obj.id
        : fallbackId,
    title,
    parentId: typeof obj.parentId === "string" ? obj.parentId : null,
    tagIds: Array.isArray(obj.tagIds)
      ? obj.tagIds.filter((t): t is string => typeof t === "string")
      : [],
    nodes: normalizeMindMapNodes(obj.nodes),
    edges: normalizeMindMapEdges(obj.edges),
    viewport: normalizeMindMapViewport(obj.viewport),
    createdAt: typeof obj.createdAt === "string" ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : now,
  };
}

export function generateUuid(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === "x" ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

function assertValidEntityId(id: string): void {
  if (!ENTITY_ID_PATTERN.test(id)) {
    throw new Error(`Geçersiz kimlik biçimi: "${id}"`);
  }
}

function assertValidDateKey(date: string): void {
  const match = DATE_KEY_PATTERN.exec(date);
  if (!match) {
    throw new Error(`Geçersiz tarih biçimi (YYYY-AA-GG bekleniyor): "${date}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new Error(`Geçersiz takvim tarihi: "${date}"`);
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Geçersiz takvim tarihi: "${date}"`);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Manages local JSON workspace persistence, atomic file writes,
 * and an in-memory + disk-persisted UUID index.
 */
/**
 * Thrown when a write is rejected because the target file was changed on disk
 * by an external process (Syncthing, Google Drive, etc.) after the caller last
 * loaded it. The caller must surface a conflict instead of overwriting.
 */
export class ExternalModificationError extends Error {
  constructor(message = "Dosya diskte harici olarak değiştirildi.") {
    super(message);
    this.name = "ExternalModificationError";
  }
}

export class StorageService {
  private workspacePath: string | null = null;
  private metadata: WorkspaceMetadataFile | null = null;
  private indexMap = new Map<string, UuidIndexEntry>();
  private writeQueues = new Map<string, Promise<void>>();
  private noteQueues = new Map<string, Promise<void>>();
  private agendaQueues = new Map<string, Promise<void>>();
  private mindMapQueues = new Map<string, Promise<void>>();
  private fileMtimes = new Map<string, number>();
  /** mtime of the last write performed by this app per file (not by external tools). */
  private ownWriteMtimes = new Map<string, number>();
  private agendaRevision = 0;
  private noteRevisions = new Map<string, number>();
  private mindMapRevisions = new Map<string, number>();
  private agendaDateRevisions = new Map<string, number>();
  private listeners = new Set<() => void>();

  getAgendaRevision(): number {
    return this.agendaRevision;
  }

  getNoteRevision(id: string): number {
    return this.noteRevisions.get(id) ?? 0;
  }

  getMindMapRevision(id: string): number {
    return this.mindMapRevisions.get(id) ?? 0;
  }

  getAgendaDateRevision(date: string): number {
    return this.agendaDateRevisions.get(date) ?? 0;
  }

  isDesktopRuntime(): boolean {
    return isTauri();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private enqueueWrite<T>(filePath: string, task: () => Promise<T>): Promise<T> {
    const previous = this.writeQueues.get(filePath) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(task);
    const settled = run.then(
      () => undefined,
      () => undefined,
    );
    this.writeQueues.set(filePath, settled);
    settled.finally(() => {
      if (this.writeQueues.get(filePath) === settled) {
        this.writeQueues.delete(filePath);
      }
    });
    return run;
  }

  private runNoteMutation<T>(noteId: string, task: () => Promise<T>): Promise<T> {
    const previous = this.noteQueues.get(noteId) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(task);
    const settled = run.then(
      () => undefined,
      () => undefined,
    );
    this.noteQueues.set(noteId, settled);
    settled.finally(() => {
      if (this.noteQueues.get(noteId) === settled) {
        this.noteQueues.delete(noteId);
      }
    });
    return run;
  }

  private runAgendaMutation<T>(date: string, task: () => Promise<T>): Promise<T> {
    const previous = this.agendaQueues.get(date) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(task);
    const settled = run.then(
      () => undefined,
      () => undefined,
    );
    this.agendaQueues.set(date, settled);
    settled.finally(() => {
      if (this.agendaQueues.get(date) === settled) {
        this.agendaQueues.delete(date);
      }
    });
    return run;
  }

  private runMindMapMutation<T>(
    mindMapId: string,
    task: () => Promise<T>,
  ): Promise<T> {
    const previous = this.mindMapQueues.get(mindMapId) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(task);
    const settled = run.then(
      () => undefined,
      () => undefined,
    );
    this.mindMapQueues.set(mindMapId, settled);
    settled.finally(() => {
      if (this.mindMapQueues.get(mindMapId) === settled) {
        this.mindMapQueues.delete(mindMapId);
      }
    });
    return run;
  }

  async getFileMtimeMs(filePath: string): Promise<number | null> {
    try {
      if (!(await exists(filePath))) {
        return null;
      }
      const info = await stat(filePath);
      if (info.mtime instanceof Date) {
        const ms = info.mtime.getTime();
        return Number.isFinite(ms) ? ms : null;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Rejects a write when the file on disk was modified by someone other than
   * this app since the caller loaded it (expectedMtimeMs). Missing files and
   * callers without a known mtime are not guarded.
   */
  private async assertNotExternallyModified(
    filePath: string,
    expectedMtimeMs: number | null | undefined,
  ): Promise<void> {
    if (expectedMtimeMs === null || expectedMtimeMs === undefined) {
      return;
    }
    const diskMtime = await this.getFileMtimeMs(filePath);
    if (diskMtime === null) {
      return;
    }
    if (
      diskMtime === expectedMtimeMs ||
      diskMtime === this.ownWriteMtimes.get(filePath)
    ) {
      return;
    }
    throw new ExternalModificationError();
  }

  getLastKnownFileMtime(filePath: string): number | null {
    return this.fileMtimes.get(filePath) ?? null;
  }

  async getNotePath(id: string): Promise<string> {
    assertValidEntityId(id);
    const { root } = this.requireWorkspace();
    return join(root, "notes", `${id}.json`);
  }

  async getAgendaDayPath(date: string): Promise<string> {
    assertValidDateKey(date);
    const { root } = this.requireWorkspace();
    return join(root, "agenda", `${date}.json`);
  }

  async getMindMapPath(id: string): Promise<string> {
    assertValidEntityId(id);
    const { root } = this.requireWorkspace();
    return join(root, "mindmaps", `${id}.json`);
  }

  async readJsonAtomic<T>(filePath: string): Promise<T | null> {
    if (!(await exists(filePath))) {
      return null;
    }

    const readOnce = async (): Promise<{ data: T; mtime: number | null }> => {
      const mtime = await this.getFileMtimeMs(filePath);
      const raw = await readTextFile(filePath);
      try {
        return { data: JSON.parse(raw) as T, mtime };
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        throw new Error(`JSON dosyası okunamadı (${filePath}): ${detail}`);
      }
    };

    let result: { data: T; mtime: number | null };
    try {
      result = await readOnce();
    } catch {
      // Retry once after a brief delay in case an external sync tool was mid-write
      await delay(80);
      if (!(await exists(filePath))) {
        return null;
      }
      result = await readOnce();
    }

    if (result.mtime !== null) {
      this.fileMtimes.set(filePath, result.mtime);
    }
    return result.data;
  }

  async writeJsonAtomic<T>(filePath: string, data: T): Promise<void> {
    await this.enqueueWrite(filePath, async () => {
      const serialized = `${JSON.stringify(data, null, 2)}\n`;
      const tempPath = `${filePath}.${generateUuid().slice(0, 8)}.tmp`;

      try {
        await writeTextFile(tempPath, serialized);
        try {
          await rename(tempPath, filePath);
        } catch {
          // Retry once after a brief delay for transient Windows file/sync locks
          await delay(60);
          await rename(tempPath, filePath);
        }
      } catch (err) {
        await remove(tempPath).catch(() => undefined);
        throw err;
      }

      const mtime = await this.getFileMtimeMs(filePath);
      if (mtime !== null) {
        this.fileMtimes.set(filePath, mtime);
        this.ownWriteMtimes.set(filePath, mtime);
      }
    });
  }

  async deleteFileIfExists(filePath: string): Promise<void> {
    await this.enqueueWrite(filePath, async () => {
      if (await exists(filePath)) {
        await remove(filePath);
      }
      this.fileMtimes.delete(filePath);
      this.ownWriteMtimes.delete(filePath);
    });
  }

  async pickWorkspaceDirectory(): Promise<string | null> {
    if (!this.isDesktopRuntime()) {
      throw new Error(
        "Yerel klasör seçimi yalnızca masaüstü (Tauri) uygulamasında kullanılabilir.",
      );
    }

    const selected = await open({
      directory: true,
      multiple: false,
      recursive: true,
      title: "Çalışma Klasörü Seç",
    });

    return typeof selected === "string" && selected.trim().length > 0
      ? selected
      : null;
  }

  async openWorkspace(folderPath: string): Promise<WorkspaceMetadataFile> {
    if (!this.isDesktopRuntime()) {
      throw new Error(
        "Yerel dosya erişimi yalnızca masaüstü (Tauri) uygulamasında kullanılabilir.",
      );
    }

    const root = folderPath.trim();
    if (!root) {
      throw new Error("Geçerli bir çalışma klasörü yolu belirtilmedi.");
    }

    this.fileMtimes.clear();
    this.ownWriteMtimes.clear();

    if (!(await exists(root))) {
      await mkdir(root, { recursive: true });
    }

    for (const sub of WORKSPACE_SUBDIRS) {
      const subPath = await join(root, sub);
      if (!(await exists(subPath))) {
        await mkdir(subPath, { recursive: true });
      }
    }

    const metadataPath = await join(root, WORKSPACE_FILENAME);
    const existing =
      await this.readJsonAtomic<WorkspaceMetadataFile>(metadataPath);

    let metadata: WorkspaceMetadataFile;
    let needsPersist = false;

    if (!existing) {
      const now = new Date().toISOString();
      metadata = {
        schemaVersion: 1,
        workspaceId: generateUuid(),
        createdAt: now,
        updatedAt: now,
        folders: {},
        tags: {},
        index: {},
      };
      needsPersist = true;
    } else {
      const now = new Date().toISOString();
      metadata = {
        schemaVersion: 1,
        workspaceId: existing.workspaceId || generateUuid(),
        createdAt: existing.createdAt || now,
        updatedAt: existing.updatedAt || now,
        folders: existing.folders ?? {},
        tags: existing.tags ?? {},
        index: existing.index ?? {},
      };

      for (const folder of Object.values(metadata.folders)) {
        if (!metadata.index[folder.id]) {
          metadata.index[folder.id] = {
            id: folder.id,
            type: "folder",
            title: folder.title,
            parentId: folder.parentId,
            tagIds: folder.tagIds ?? [],
            updatedAt: folder.updatedAt,
          };
          needsPersist = true;
        }
      }
    }

    if (needsPersist) {
      await this.writeJsonAtomic(metadataPath, metadata);
    }

    this.workspacePath = root;
    this.metadata = metadata;
    this.indexMap = new Map(Object.entries(metadata.index));
    this.agendaRevision = 0;
    this.noteRevisions.clear();
    this.mindMapRevisions.clear();
    this.agendaDateRevisions.clear();

    saveLocalSettings({ workspacePath: root });
    this.emitChange();
    return metadata;
  }

  closeWorkspace(clearSetting = false): void {
    this.workspacePath = null;
    this.metadata = null;
    this.indexMap.clear();
    this.fileMtimes.clear();
    this.ownWriteMtimes.clear();
    this.agendaRevision = 0;
    this.noteRevisions.clear();
    this.mindMapRevisions.clear();
    this.agendaDateRevisions.clear();
    if (clearSetting) {
      saveLocalSettings({ workspacePath: null });
    }
    this.emitChange();
  }

  /**
   * Read-only external sync check for workspace.json.
   * Never writes back to disk so newer external changes are never overwritten.
   */
  async reloadWorkspaceMetadataFromDisk(
    force = false,
  ): Promise<{ changed: boolean; metadata: WorkspaceMetadataFile | null }> {
    if (!this.workspacePath || !this.metadata) {
      return { changed: false, metadata: null };
    }

    const run = this.metaQueue
      .catch(() => undefined)
      .then(async () => {
        if (!this.workspacePath || !this.metadata) {
          return { changed: false, metadata: null };
        }
        const root = this.workspacePath;
        const metadataPath = await join(root, WORKSPACE_FILENAME);
        const diskMtime = await this.getFileMtimeMs(metadataPath);
        const knownMtime = this.fileMtimes.get(metadataPath) ?? null;

        if (
          !force &&
          diskMtime !== null &&
          knownMtime !== null &&
          diskMtime === knownMtime
        ) {
          return { changed: false, metadata: this.metadata };
        }

        const diskMeta =
          await this.readJsonAtomic<WorkspaceMetadataFile>(metadataPath);
        if (!diskMeta) {
          return { changed: false, metadata: this.metadata };
        }

        const normalized = this.normalizeDiskMetadata(diskMeta, this.metadata);
        const changed =
          JSON.stringify(normalized) !== JSON.stringify(this.metadata);

        if (changed && this.workspacePath === root) {
          this.metadata = normalized;
          this.indexMap = new Map(Object.entries(normalized.index));
          this.emitChange();
          return { changed: true, metadata: normalized };
        }

        return { changed: false, metadata: this.metadata };
      });
    this.metaQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private normalizeDiskMetadata(
    diskMeta: WorkspaceMetadataFile,
    fallback: WorkspaceMetadataFile,
  ): WorkspaceMetadataFile {
    const now = new Date().toISOString();
    const normalized: WorkspaceMetadataFile = {
      schemaVersion: 1,
      workspaceId: diskMeta.workspaceId || fallback.workspaceId,
      createdAt: diskMeta.createdAt || fallback.createdAt || now,
      updatedAt: diskMeta.updatedAt || now,
      folders: diskMeta.folders ?? {},
      tags: diskMeta.tags ?? {},
      index: { ...(diskMeta.index ?? {}) },
    };

    for (const folder of Object.values(normalized.folders)) {
      if (!normalized.index[folder.id]) {
        normalized.index[folder.id] = {
          id: folder.id,
          type: "folder",
          title: folder.title,
          parentId: folder.parentId,
          tagIds: folder.tagIds ?? [],
          updatedAt: folder.updatedAt,
        };
      }
    }

    return normalized;
  }

  private requireWorkspace(): {
    root: string;
    metadata: WorkspaceMetadataFile;
  } {
    if (!this.workspacePath || !this.metadata) {
      throw new Error("Henüz bir çalışma klasörü açılmadı.");
    }
    return { root: this.workspacePath, metadata: this.metadata };
  }

  private metaQueue: Promise<unknown> = Promise.resolve();

  /**
   * Serializes every workspace.json mutation. Each task works on a private
   * draft of the CURRENT metadata and only commits it to memory after the
   * disk write succeeded, so concurrent operations never lose each other's
   * changes and failed writes never leave memory diverged from disk.
   */
  private runMeta<T>(
    mutate: (draft: WorkspaceMetadataFile) => T | Promise<T>,
  ): Promise<T> {
    const run = this.metaQueue
      .catch(() => undefined)
      .then(async () => {
        const { root, metadata } = this.requireWorkspace();
        const metadataPath = await join(root, WORKSPACE_FILENAME);

        // Stale-write guard: if workspace.json was replaced on disk by an external
        // sync tool since we last read/wrote it, rebase on the disk version first
        // so the external changes are preserved instead of being overwritten.
        let base = metadata;
        const diskMtime = await this.getFileMtimeMs(metadataPath);
        const knownMtime = this.fileMtimes.get(metadataPath) ?? null;
        if (
          diskMtime !== null &&
          knownMtime !== null &&
          diskMtime !== knownMtime &&
          diskMtime !== this.ownWriteMtimes.get(metadataPath)
        ) {
          const diskMeta =
            await this.readJsonAtomic<WorkspaceMetadataFile>(metadataPath);
          if (diskMeta) {
            base = this.normalizeDiskMetadata(diskMeta, metadata);
          }
        }

        const draft = structuredClone(base);
        const result = await mutate(draft);
        draft.updatedAt = new Date().toISOString();
        await this.writeJsonAtomic(metadataPath, draft);
        if (this.workspacePath === root) {
          this.metadata = draft;
          this.indexMap = new Map(Object.entries(draft.index));
          this.emitChange();
        }
        return result;
      });
    this.metaQueue = run.catch(() => undefined);
    return run;
  }

  getWorkspacePath(): string | null {
    return this.workspacePath;
  }

  getWorkspaceMetadata(): WorkspaceMetadataFile | null {
    return this.metadata;
  }

  getIndexEntry(id: string): UuidIndexEntry | undefined {
    return this.indexMap.get(id);
  }

  getAllIndexEntries(): UuidIndexEntry[] {
    return Array.from(this.indexMap.values());
  }

  getIndexEntriesByType(type: IndexEntityType): UuidIndexEntry[] {
    return this.getAllIndexEntries().filter((entry) => entry.type === type);
  }

  resolveLinkTitle(ref: CrossLinkRef): string | null {
    if (ref.targetType === "agenda") {
      return ref.targetId;
    }
    return this.indexMap.get(ref.targetId)?.title ?? null;
  }

  async upsertIndexEntry(entry: UuidIndexEntry): Promise<void> {
    assertValidEntityId(entry.id);
    await this.runMeta((draft) => {
      draft.index[entry.id] = {
        ...entry,
        tagIds: entry.tagIds.filter((id) => Boolean(draft.tags[id])),
      };
    });
  }

  async removeIndexEntry(id: string): Promise<void> {
    await this.runMeta((draft) => {
      delete draft.index[id];
    });
  }

  private applyFolderToDraft(
    draft: WorkspaceMetadataFile,
    folder: FolderRecord,
  ): void {
    draft.folders[folder.id] = folder;
    draft.index[folder.id] = {
      id: folder.id,
      type: "folder",
      title: folder.title,
      parentId: folder.parentId,
      tagIds: folder.tagIds,
      updatedAt: folder.updatedAt,
    };
  }

  async saveFolder(folder: FolderRecord): Promise<void> {
    assertValidEntityId(folder.id);
    await this.runMeta((draft) => {
      this.applyFolderToDraft(draft, folder);
    });
  }

  async deleteFolder(folderId: string): Promise<void> {
    assertValidEntityId(folderId);
    await this.runMeta((draft) => {
      delete draft.folders[folderId];
      delete draft.index[folderId];
    });
  }

  async createFolder(
    title: string,
    parentId: string | null,
  ): Promise<FolderRecord> {
    const trimmed = title.trim();
    if (!trimmed) {
      throw new Error("Klasör adı boş olamaz.");
    }

    return this.runMeta((draft) => {
      const validParentId =
        parentId && draft.folders[parentId] ? parentId : null;

      let maxOrder = -1;
      for (const folder of Object.values(draft.folders)) {
        if (folder.parentId === validParentId && folder.order > maxOrder) {
          maxOrder = folder.order;
        }
      }

      const now = new Date().toISOString();
      const folder: FolderRecord = {
        id: generateUuid(),
        title: trimmed,
        parentId: validParentId,
        tagIds: [],
        order: maxOrder + 1,
        createdAt: now,
        updatedAt: now,
      };
      this.applyFolderToDraft(draft, folder);
      return folder;
    });
  }

  private isFolderDescendant(
    folders: Record<string, FolderRecord>,
    candidateId: string,
    ancestorId: string,
  ): boolean {
    const visited = new Set<string>();
    let current: string | null = candidateId;
    while (current) {
      if (current === ancestorId) {
        return true;
      }
      if (visited.has(current)) {
        break;
      }
      visited.add(current);
      current = folders[current]?.parentId ?? null;
    }
    return false;
  }

  async updateFolder(
    folderId: string,
    patch: { title?: string; parentId?: string | null; tagIds?: string[] },
  ): Promise<FolderRecord> {
    assertValidEntityId(folderId);
    let nextTitleInput: string | undefined;
    if (patch.title !== undefined) {
      nextTitleInput = patch.title.trim();
      if (!nextTitleInput) {
        throw new Error("Klasör adı boş olamaz.");
      }
    }

    return this.runMeta((draft) => {
      const existing = draft.folders[folderId];
      if (!existing) {
        throw new Error("Güncellenecek klasör bulunamadı.");
      }

      let nextParentId = existing.parentId;
      if (patch.parentId !== undefined) {
        if (patch.parentId === null) {
          nextParentId = null;
        } else if (
          draft.folders[patch.parentId] &&
          !this.isFolderDescendant(draft.folders, patch.parentId, folderId)
        ) {
          nextParentId = patch.parentId;
        }
      }

      let nextTagIds = existing.tagIds;
      if (patch.tagIds !== undefined) {
        nextTagIds = Array.from(
          new Set(patch.tagIds.filter((id) => Boolean(draft.tags[id]))),
        );
      }

      const updated: FolderRecord = {
        ...existing,
        title: nextTitleInput ?? existing.title,
        parentId: nextParentId,
        tagIds: nextTagIds,
        updatedAt: new Date().toISOString(),
      };
      this.applyFolderToDraft(draft, updated);
      return updated;
    });
  }

  private computeFolderDeleteImpact(
    metadata: WorkspaceMetadataFile,
    folderId: string,
  ): { folderIds: string[]; noteIds: string[] } {
    if (!metadata.folders[folderId]) {
      return { folderIds: [], noteIds: [] };
    }

    const folderIds: string[] = [];
    const folderIdSet = new Set<string>();
    const queue: string[] = [folderId];

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      if (folderIdSet.has(currentId) || !metadata.folders[currentId]) {
        continue;
      }
      folderIdSet.add(currentId);
      folderIds.push(currentId);

      for (const folder of Object.values(metadata.folders)) {
        if (folder.parentId === currentId && !folderIdSet.has(folder.id)) {
          queue.push(folder.id);
        }
      }
    }

    const noteIds: string[] = [];
    for (const entry of Object.values(metadata.index)) {
      if (
        entry.type === "note" &&
        entry.parentId !== null &&
        folderIdSet.has(entry.parentId)
      ) {
        noteIds.push(entry.id);
      }
    }

    return { folderIds, noteIds };
  }

  getFolderDeleteImpact(folderId: string): {
    folderIds: string[];
    noteIds: string[];
  } {
    const { metadata } = this.requireWorkspace();
    return this.computeFolderDeleteImpact(metadata, folderId);
  }

  async deleteFolderRecursive(folderId: string): Promise<{
    deletedFolderIds: string[];
    deletedNoteIds: string[];
  }> {
    assertValidEntityId(folderId);
    const { root } = this.requireWorkspace();

    // Metadata is committed first; leftover note files are harmless orphans,
    // whereas an index entry pointing at a deleted file would be a broken ref.
    const impact = await this.runMeta((draft) => {
      const { folderIds, noteIds } = this.computeFolderDeleteImpact(
        draft,
        folderId,
      );
      if (folderIds.length === 0) {
        return { folderIds, noteIds, detachedMindMapIds: [] as string[] };
      }
      const folderIdSet = new Set(folderIds);
      const detachedMindMapIds: string[] = [];

      for (const noteId of noteIds) {
        assertValidEntityId(noteId);
        delete draft.index[noteId];
      }

      for (const entry of Object.values(draft.index)) {
        if (
          entry.type !== "note" &&
          entry.type !== "folder" &&
          entry.parentId !== null &&
          folderIdSet.has(entry.parentId)
        ) {
          draft.index[entry.id] = {
            ...entry,
            parentId: null,
            updatedAt: new Date().toISOString(),
          };
          if (entry.type === "mindmap") {
            detachedMindMapIds.push(entry.id);
          }
        }
      }

      for (const id of folderIds) {
        delete draft.folders[id];
        delete draft.index[id];
      }
      return { folderIds, noteIds, detachedMindMapIds };
    });

    for (const noteId of impact.noteIds) {
      await this.runNoteMutation(noteId, async () => {
        const notePath = await join(root, "notes", `${noteId}.json`);
        await this.deleteFileIfExists(notePath);
      }).catch(() => undefined);
    }

    for (const mapId of impact.detachedMindMapIds) {
      await this.runMindMapMutation(mapId, async () => {
        const doc = await this.readMindMap(mapId);
        if (doc && doc.parentId !== null) {
          await this.writeMindMapFileOnly({
            ...doc,
            parentId: null,
            updatedAt: new Date().toISOString(),
          });
        }
      }).catch(() => undefined);
    }

    return {
      deletedFolderIds: impact.folderIds,
      deletedNoteIds: impact.noteIds,
    };
  }

  async saveTag(tag: TagDefinition): Promise<void> {
    assertValidEntityId(tag.id);
    await this.runMeta((draft) => {
      draft.tags[tag.id] = tag;
    });
  }

  async deleteTag(tagId: string): Promise<void> {
    assertValidEntityId(tagId);
    this.requireWorkspace();

    // Lock ordering: entity queues (noteQueues/mindMapQueues) are ALWAYS outer,
    // metaQueue is ALWAYS inner. Collect affected IDs in runMeta, then mutate files.
    const { affectedNoteIds, affectedMindMapIds } = await this.runMeta((draft) => {
      const now = new Date().toISOString();
      delete draft.tags[tagId];

      for (const folder of Object.values(draft.folders)) {
        if (folder.tagIds.includes(tagId)) {
          this.applyFolderToDraft(draft, {
            ...folder,
            tagIds: folder.tagIds.filter((id) => id !== tagId),
            updatedAt: now,
          });
        }
      }

      const noteIds: string[] = [];
      const mindMapIds: string[] = [];
      for (const entry of Object.values(draft.index)) {
        if (
          (entry.type === "note" || entry.type === "mindmap") &&
          entry.tagIds.includes(tagId)
        ) {
          draft.index[entry.id] = {
            ...entry,
            tagIds: entry.tagIds.filter((id) => id !== tagId),
            updatedAt: now,
          };
          if (entry.type === "note") {
            noteIds.push(entry.id);
          } else {
            mindMapIds.push(entry.id);
          }
        }
      }

      return { affectedNoteIds: noteIds, affectedMindMapIds: mindMapIds };
    });

    const now = new Date().toISOString();
    for (const noteId of affectedNoteIds) {
      await this.runNoteMutation(noteId, async () => {
        const note = await this.readNote(noteId);
        if (note && note.tagIds.includes(tagId)) {
          await this.writeNoteFileOnly({
            ...note,
            tagIds: note.tagIds.filter((id) => id !== tagId),
            updatedAt: now,
          });
        }
      }).catch(() => undefined);
    }

    for (const mapId of affectedMindMapIds) {
      await this.runMindMapMutation(mapId, async () => {
        const mindMap = await this.readMindMap(mapId);
        if (mindMap && mindMap.tagIds.includes(tagId)) {
          await this.writeMindMapFileOnly({
            ...mindMap,
            tagIds: mindMap.tagIds.filter((id) => id !== tagId),
            updatedAt: now,
          });
        }
      }).catch(() => undefined);
    }
  }

  async readNote(id: string): Promise<NoteDocument | null> {
    assertValidEntityId(id);
    const { root } = this.requireWorkspace();
    const notePath = await join(root, "notes", `${id}.json`);
    return this.readJsonAtomic<NoteDocument>(notePath);
  }

  async readNoteWithMeta(
    id: string,
  ): Promise<{ doc: NoteDocument | null; mtimeMs: number | null }> {
    assertValidEntityId(id);
    const pendingMutation = this.noteQueues.get(id);
    if (pendingMutation) {
      await pendingMutation;
    }
    const notePath = await this.getNotePath(id);
    const doc = await this.readJsonAtomic<NoteDocument>(notePath);
    const mtimeMs = this.getLastKnownFileMtime(notePath);
    return { doc, mtimeMs };
  }

  /**
   * Read-only external sync check for the active note file.
   * Skips if there is an in-flight local mutation queued for this note.
   */
  async checkNoteExternalUpdate(
    id: string,
    knownMtimeMs: number | null,
    knownUpdatedAt: string | null,
  ): Promise<{
    changed: boolean;
    deleted: boolean;
    doc: NoteDocument | null;
    mtimeMs: number | null;
  }> {
    assertValidEntityId(id);
    if (this.noteQueues.has(id)) {
      return {
        changed: false,
        deleted: false,
        doc: null,
        mtimeMs: knownMtimeMs,
      };
    }

    const notePath = await this.getNotePath(id);
    if (!(await exists(notePath))) {
      return {
        changed: true,
        deleted: true,
        doc: null,
        mtimeMs: null,
      };
    }

    const diskMtimeMs = await this.getFileMtimeMs(notePath);
    if (
      knownMtimeMs !== null &&
      diskMtimeMs !== null &&
      diskMtimeMs === knownMtimeMs
    ) {
      return {
        changed: false,
        deleted: false,
        doc: null,
        mtimeMs: diskMtimeMs,
      };
    }

    const doc = await this.readNote(id);
    const afterMtime = this.getLastKnownFileMtime(notePath) ?? diskMtimeMs;
    const changed =
      (knownMtimeMs !== null &&
        afterMtime !== null &&
        afterMtime !== knownMtimeMs) ||
      (doc !== null &&
        knownUpdatedAt !== null &&
        doc.updatedAt !== knownUpdatedAt) ||
      (knownUpdatedAt === null && doc !== null);

    return {
      changed,
      deleted: doc === null,
      doc,
      mtimeMs: afterMtime,
    };
  }

  private async writeNoteFileOnly(note: NoteDocument): Promise<void> {
    assertValidEntityId(note.id);
    const { root } = this.requireWorkspace();
    const notePath = await join(root, "notes", `${note.id}.json`);
    await this.writeJsonAtomic(notePath, note);
    this.noteRevisions.set(note.id, (this.noteRevisions.get(note.id) ?? 0) + 1);
  }

  async writeNote(note: NoteDocument): Promise<void> {
    await this.writeNoteFileOnly(note);
    await this.upsertIndexEntry({
      id: note.id,
      type: "note",
      title: note.title,
      parentId: note.parentId,
      tagIds: note.tagIds,
      updatedAt: note.updatedAt,
    });
  }

  async deleteNote(id: string): Promise<void> {
    assertValidEntityId(id);
    return this.runNoteMutation(id, async () => {
      const { root } = this.requireWorkspace();
      await this.removeIndexEntry(id);
      const notePath = await join(root, "notes", `${id}.json`);
      await this.deleteFileIfExists(notePath);
    });
  }

  async createNote(
    parentId: string | null,
    title?: string,
  ): Promise<NoteDocument> {
    const { metadata } = this.requireWorkspace();
    const validParentId =
      parentId && metadata.folders[parentId] ? parentId : null;
    const now = new Date().toISOString();

    const note: NoteDocument = {
      schemaVersion: 1,
      id: generateUuid(),
      title: title?.trim() || "Adsız Not",
      parentId: validParentId,
      tagIds: [],
      content: {
        type: "doc",
        content: [{ type: "paragraph" }],
      },
      createdAt: now,
      updatedAt: now,
    };

    await this.writeNote(note);
    return note;
  }

  async updateNoteMetadata(
    noteId: string,
    patch: { title?: string; parentId?: string | null; tagIds?: string[] },
    expectedMtimeMs?: number | null,
  ): Promise<NoteDocument> {
    assertValidEntityId(noteId);
    return this.runNoteMutation(noteId, async () => {
      if (expectedMtimeMs !== undefined) {
        await this.assertNotExternallyModified(
          await this.getNotePath(noteId),
          expectedMtimeMs,
        );
      }
      const { metadata } = this.requireWorkspace();
      const existingDisk = await this.readNote(noteId);
      const indexEntry = metadata.index[noteId];

      if (!existingDisk && (!indexEntry || indexEntry.type !== "note")) {
        throw new Error("Güncellenecek not bulunamadı.");
      }

      const now = new Date().toISOString();
      const baseNote: NoteDocument = existingDisk ?? {
        schemaVersion: 1,
        id: noteId,
        title: indexEntry.title,
        parentId: indexEntry.parentId,
        tagIds: indexEntry.tagIds ?? [],
        content: {
          type: "doc",
          content: [{ type: "paragraph" }],
        },
        createdAt: indexEntry.updatedAt || now,
        updatedAt: indexEntry.updatedAt || now,
      };

      const nextTitle =
        patch.title !== undefined
          ? patch.title.trim() || "Adsız Not"
          : baseNote.title;

      let nextParentId = baseNote.parentId;
      if (patch.parentId !== undefined) {
        nextParentId =
          patch.parentId && metadata.folders[patch.parentId]
            ? patch.parentId
            : null;
      }

      let nextTagIds = baseNote.tagIds;
      if (patch.tagIds !== undefined) {
        nextTagIds = Array.from(
          new Set(patch.tagIds.filter((id) => Boolean(metadata.tags[id]))),
        );
      }

      const updated: NoteDocument = {
        ...baseNote,
        title: nextTitle,
        parentId: nextParentId,
        tagIds: nextTagIds,
        updatedAt: now,
      };

      await this.writeNote(updated);
      return updated;
    });
  }

  async updateNoteContent(
    noteId: string,
    content: TipTapDocument,
    expectedMtimeMs?: number | null,
  ): Promise<NoteDocument | null> {
    assertValidEntityId(noteId);
    return this.runNoteMutation(noteId, async () => {
      if (expectedMtimeMs !== undefined) {
        await this.assertNotExternallyModified(
          await this.getNotePath(noteId),
          expectedMtimeMs,
        );
      }
      const { metadata } = this.requireWorkspace();
      const indexEntry = metadata.index[noteId];
      if (!indexEntry || indexEntry.type !== "note") {
        return null;
      }

      const existingDisk = await this.readNote(noteId);
      const now = new Date().toISOString();
      const baseNote: NoteDocument = existingDisk ?? {
        schemaVersion: 1,
        id: noteId,
        title: indexEntry.title,
        parentId: indexEntry.parentId,
        tagIds: indexEntry.tagIds ?? [],
        content: {
          type: "doc",
          content: [{ type: "paragraph" }],
        },
        createdAt: indexEntry.updatedAt || now,
        updatedAt: indexEntry.updatedAt || now,
      };

      const updated: NoteDocument = {
        ...baseNote,
        content,
        updatedAt: now,
      };

      await this.writeNoteFileOnly(updated);
      return updated;
    });
  }

  async readAgendaDay(date: string): Promise<AgendaDayDocument | null> {
    assertValidDateKey(date);
    const { root } = this.requireWorkspace();
    const dayPath = await join(root, "agenda", `${date}.json`);
    const raw = await this.readJsonAtomic<unknown>(dayPath);
    if (!raw) {
      return null;
    }
    return normalizeAgendaDayDocument(raw, date);
  }

  async writeAgendaDay(doc: AgendaDayDocument): Promise<void> {
    assertValidDateKey(doc.date);
    const { root } = this.requireWorkspace();
    const dayPath = await join(root, "agenda", `${doc.date}.json`);
    await this.writeJsonAtomic(dayPath, doc);
    this.agendaRevision += 1;
    this.agendaDateRevisions.set(
      doc.date,
      (this.agendaDateRevisions.get(doc.date) ?? 0) + 1,
    );
  }

  async deleteAgendaDay(date: string): Promise<void> {
    assertValidDateKey(date);
    const { root } = this.requireWorkspace();
    const dayPath = await join(root, "agenda", `${date}.json`);
    await this.deleteFileIfExists(dayPath);
    this.agendaRevision += 1;
    this.agendaDateRevisions.set(
      date,
      (this.agendaDateRevisions.get(date) ?? 0) + 1,
    );
  }

  async listAgendaDates(): Promise<string[]> {
    const { root } = this.requireWorkspace();
    const agendaDir = await join(root, "agenda");
    try {
      const entries = await readDir(agendaDir);
      const dates: string[] = [];
      for (const entry of entries) {
        const name = entry.name;
        if (!name || !name.endsWith(".json")) {
          continue;
        }
        const dateKey = name.slice(0, -5);
        if (DATE_KEY_PATTERN.test(dateKey)) {
          dates.push(dateKey);
        }
      }
      dates.sort((a, b) => b.localeCompare(a));
      return dates;
    } catch {
      return [];
    }
  }

  async readAgendaRange(
    dates: string[],
  ): Promise<Record<string, AgendaDayDocument>> {
    if (dates.length === 0) {
      return {};
    }
    for (const date of dates) {
      assertValidDateKey(date);
    }

    const { root } = this.requireWorkspace();
    const agendaDir = await join(root, "agenda");
    const uniqueDates = Array.from(new Set(dates));

    const pendingAgendaWrites = uniqueDates
      .map((date) => this.agendaQueues.get(date))
      .filter((promise): promise is Promise<void> => Boolean(promise));
    if (pendingAgendaWrites.length > 0) {
      await Promise.all(pendingAgendaWrites);
    }

    let targetDates = uniqueDates;

    try {
      const entries = await readDir(agendaDir);
      const existingNames = new Set(
        entries
          .map((entry) => entry.name)
          .filter((name): name is string => Boolean(name)),
      );
      targetDates = uniqueDates.filter((date) =>
        existingNames.has(`${date}.json`),
      );
    } catch {
      targetDates = uniqueDates;
    }

    const settled = await Promise.allSettled(
      targetDates.map(async (date) => {
        const doc = await this.readAgendaDay(date);
        return doc ? ([date, doc] as const) : null;
      }),
    );

    const result: Record<string, AgendaDayDocument> = {};
    for (const outcome of settled) {
      if (outcome.status === "fulfilled" && outcome.value && outcome.value[1].items.length > 0) {
        result[outcome.value[0]] = outcome.value[1];
      }
    }
    return result;
  }

  async readAgendaRangeWithMeta(dates: string[]): Promise<{
    docs: Record<string, AgendaDayDocument>;
    mtimes: Record<string, number | null>;
  }> {
    const docs = await this.readAgendaRange(dates);
    const mtimes: Record<string, number | null> = {};
    for (const date of Object.keys(docs)) {
      const dayPath = await this.getAgendaDayPath(date);
      mtimes[date] = this.getLastKnownFileMtime(dayPath);
    }
    return { docs, mtimes };
  }

  /**
   * Read-only external sync check for a range of agenda dates.
   * Skips dates with active local mutations queued.
   */
  async checkAgendaDatesExternalUpdate(
    dates: string[],
    knownMtimes: Record<string, number | null>,
    knownUpdatedAts: Record<string, string | null>,
  ): Promise<{
    changedDates: string[];
    docs: Record<string, AgendaDayDocument | null>;
    mtimes: Record<string, number | null>;
  }> {
    const changedDates: string[] = [];
    const docs: Record<string, AgendaDayDocument | null> = {};
    const mtimes: Record<string, number | null> = {};
    const uniqueDates = Array.from(new Set(dates));

    for (const date of uniqueDates) {
      assertValidDateKey(date);
      if (this.agendaQueues.has(date)) {
        continue;
      }

      const dayPath = await this.getAgendaDayPath(date);
      const fileExists = await exists(dayPath);
      const prevMtime = knownMtimes[date] ?? null;
      const prevUpdatedAt = knownUpdatedAts[date] ?? null;

      if (!fileExists) {
        if (prevMtime !== null || prevUpdatedAt !== null) {
          changedDates.push(date);
          docs[date] = null;
          mtimes[date] = null;
        }
        continue;
      }

      const diskMtime = await this.getFileMtimeMs(dayPath);
      if (
        prevMtime !== null &&
        diskMtime !== null &&
        diskMtime === prevMtime
      ) {
        continue;
      }

      let doc: AgendaDayDocument | null = null;
      try {
        doc = await this.readAgendaDay(date);
      } catch {
        continue;
      }
      const afterMtime = this.getLastKnownFileMtime(dayPath) ?? diskMtime;
      const changed =
        (prevMtime !== null &&
          afterMtime !== null &&
          afterMtime !== prevMtime) ||
        (doc !== null &&
          prevUpdatedAt !== null &&
          doc.updatedAt !== prevUpdatedAt) ||
        (prevUpdatedAt === null && doc !== null && doc.items.length > 0);

      if (changed) {
        changedDates.push(date);
        docs[date] = doc && doc.items.length > 0 ? doc : null;
        mtimes[date] = afterMtime;
      }
    }

    return { changedDates, docs, mtimes };
  }

  async createAgendaItem(input: {
    date: string;
    type: AgendaItemType;
    title: string;
    time?: string | null;
    contentJson?: TipTapDocument;
    showInCalendar?: boolean;
  }): Promise<{ day: AgendaDayDocument; item: AgendaItem }> {
    assertValidDateKey(input.date);
    return this.runAgendaMutation(input.date, async () => {
      const existing = await this.readAgendaDay(input.date);
      const now = new Date().toISOString();
      const item: AgendaItem = {
        id: generateUuid(),
        date: input.date,
        type: input.type,
        title: input.title.trim() || defaultTitleForAgendaType(input.type),
        contentJson: normalizeAgendaContentJson(input.contentJson),
        time: normalizeAgendaTime(input.time),
        completed: false,
        showInCalendar:
          input.showInCalendar ?? getDefaultShowInCalendar(input.type),
        createdAt: now,
        updatedAt: now,
      };

      const nextDoc: AgendaDayDocument = {
        schemaVersion: 1,
        date: input.date,
        items: [...(existing?.items ?? []), item],
        updatedAt: now,
      };

      await this.writeAgendaDay(nextDoc);
      return { day: nextDoc, item };
    });
  }

  async updateAgendaItem(
    date: string,
    itemId: string,
    patch: Partial<
      Pick<
        AgendaItem,
        "title" | "type" | "time" | "completed" | "showInCalendar" | "contentJson"
      >
    >,
  ): Promise<AgendaDayDocument | null> {
    assertValidDateKey(date);
    assertValidEntityId(itemId);
    return this.runAgendaMutation(date, async () => {
      const existing = await this.readAgendaDay(date);
      if (!existing) {
        return null;
      }

      const index = existing.items.findIndex((item) => item.id === itemId);
      if (index === -1) {
        return null;
      }

      const current = existing.items[index];
      const nextType = patch.type ?? current.type;
      const now = new Date().toISOString();

      const updatedItem: AgendaItem = {
        ...current,
        type: nextType,
        title:
          patch.title !== undefined
            ? patch.title.trim() || defaultTitleForAgendaType(nextType)
            : current.title,
        time:
          patch.time !== undefined
            ? normalizeAgendaTime(patch.time)
            : (current.time ?? null),
        completed:
          patch.completed !== undefined ? patch.completed : current.completed,
        showInCalendar:
          patch.showInCalendar !== undefined
            ? patch.showInCalendar
            : current.showInCalendar,
        contentJson:
          patch.contentJson !== undefined
            ? normalizeAgendaContentJson(patch.contentJson)
            : current.contentJson,
        updatedAt: now,
      };

      const nextItems = [...existing.items];
      nextItems[index] = updatedItem;

      const nextDoc: AgendaDayDocument = {
        ...existing,
        items: nextItems,
        updatedAt: now,
      };

      await this.writeAgendaDay(nextDoc);
      return nextDoc;
    });
  }

  async deleteAgendaItem(
    date: string,
    itemId: string,
  ): Promise<AgendaDayDocument | null> {
    assertValidDateKey(date);
    assertValidEntityId(itemId);
    return this.runAgendaMutation(date, async () => {
      const existing = await this.readAgendaDay(date);
      if (!existing) {
        return null;
      }

      const nextItems = existing.items.filter((item) => item.id !== itemId);
      if (nextItems.length === 0) {
        await this.deleteAgendaDay(date);
        return null;
      }

      const nextDoc: AgendaDayDocument = {
        ...existing,
        items: nextItems,
        updatedAt: new Date().toISOString(),
      };

      await this.writeAgendaDay(nextDoc);
      return nextDoc;
    });
  }

  async batchSetAgendaShowInCalendar(
    updates: Array<{ date: string; itemId: string; showInCalendar: boolean }>,
  ): Promise<Record<string, AgendaDayDocument>> {
    if (updates.length === 0) {
      return {};
    }

    const byDate = new Map<string, Map<string, boolean>>();
    for (const update of updates) {
      assertValidDateKey(update.date);
      assertValidEntityId(update.itemId);
      let dateMap = byDate.get(update.date);
      if (!dateMap) {
        dateMap = new Map<string, boolean>();
        byDate.set(update.date, dateMap);
      }
      dateMap.set(update.itemId, update.showInCalendar);
    }

    const updatedDocs: Record<string, AgendaDayDocument> = {};
    for (const [date, itemMap] of byDate.entries()) {
      const doc = await this.runAgendaMutation(date, async () => {
        const existing = await this.readAgendaDay(date);
        if (!existing) {
          return null;
        }
        const now = new Date().toISOString();
        let changed = false;
        const nextItems = existing.items.map((item) => {
          const targetVisibility = itemMap.get(item.id);
          if (
            targetVisibility === undefined ||
            targetVisibility === item.showInCalendar
          ) {
            return item;
          }
          changed = true;
          return {
            ...item,
            showInCalendar: targetVisibility,
            updatedAt: now,
          };
        });

        if (!changed) {
          return existing;
        }

        const nextDoc: AgendaDayDocument = {
          ...existing,
          items: nextItems,
          updatedAt: now,
        };
        await this.writeAgendaDay(nextDoc);
        return nextDoc;
      });

      if (doc) {
        updatedDocs[date] = doc;
      }
    }

    return updatedDocs;
  }

  async readMindMap(id: string): Promise<MindMapDocument | null> {
    assertValidEntityId(id);
    const { root } = this.requireWorkspace();
    const mapPath = await join(root, "mindmaps", `${id}.json`);
    const raw = await this.readJsonAtomic<unknown>(mapPath);
    if (!raw) {
      return null;
    }
    const fallbackTitle = this.metadata?.index[id]?.title ?? "Adsız Harita";
    return normalizeMindMapDocument(raw, id, fallbackTitle);
  }

  /** Reads a map after any pending queued save for the same map has finished. */
  async readMindMapAfterPendingSaves(
    id: string,
  ): Promise<MindMapDocument | null> {
    assertValidEntityId(id);
    return this.runMindMapMutation(id, () => this.readMindMap(id));
  }

  async readMindMapAfterPendingSavesWithMeta(
    id: string,
  ): Promise<{ doc: MindMapDocument | null; mtimeMs: number | null }> {
    assertValidEntityId(id);
    return this.runMindMapMutation(id, async () => {
      const mapPath = await this.getMindMapPath(id);
      const doc = await this.readMindMap(id);
      const mtimeMs = this.getLastKnownFileMtime(mapPath);
      return { doc, mtimeMs };
    });
  }

  /**
   * Read-only external sync check for the active mind map file.
   * Skips if there is an in-flight local mutation queued for this map.
   */
  async checkMindMapExternalUpdate(
    id: string,
    knownMtimeMs: number | null,
    knownUpdatedAt: string | null,
  ): Promise<{
    changed: boolean;
    deleted: boolean;
    doc: MindMapDocument | null;
    mtimeMs: number | null;
  }> {
    assertValidEntityId(id);
    if (this.mindMapQueues.has(id)) {
      return {
        changed: false,
        deleted: false,
        doc: null,
        mtimeMs: knownMtimeMs,
      };
    }

    const mapPath = await this.getMindMapPath(id);
    if (!(await exists(mapPath))) {
      return {
        changed: true,
        deleted: true,
        doc: null,
        mtimeMs: null,
      };
    }

    const diskMtimeMs = await this.getFileMtimeMs(mapPath);
    if (
      knownMtimeMs !== null &&
      diskMtimeMs !== null &&
      diskMtimeMs === knownMtimeMs
    ) {
      return {
        changed: false,
        deleted: false,
        doc: null,
        mtimeMs: diskMtimeMs,
      };
    }

    const doc = await this.readMindMap(id);
    const afterMtime = this.getLastKnownFileMtime(mapPath) ?? diskMtimeMs;
    const changed =
      (knownMtimeMs !== null &&
        afterMtime !== null &&
        afterMtime !== knownMtimeMs) ||
      (doc !== null &&
        knownUpdatedAt !== null &&
        doc.updatedAt !== knownUpdatedAt) ||
      (knownUpdatedAt === null && doc !== null);

    return {
      changed,
      deleted: doc === null,
      doc,
      mtimeMs: afterMtime,
    };
  }

  private async writeMindMapFileOnly(mindMap: MindMapDocument): Promise<void> {
    assertValidEntityId(mindMap.id);
    const { root } = this.requireWorkspace();
    const mapPath = await join(root, "mindmaps", `${mindMap.id}.json`);
    await this.writeJsonAtomic(mapPath, mindMap);
    this.mindMapRevisions.set(
      mindMap.id,
      (this.mindMapRevisions.get(mindMap.id) ?? 0) + 1,
    );
  }

  async writeMindMap(mindMap: MindMapDocument): Promise<void> {
    await this.writeMindMapFileOnly(mindMap);
    await this.upsertIndexEntry({
      id: mindMap.id,
      type: "mindmap",
      title: mindMap.title,
      parentId: mindMap.parentId,
      tagIds: mindMap.tagIds,
      updatedAt: mindMap.updatedAt,
    });
  }

  async createMindMap(title?: string): Promise<MindMapDocument> {
    this.requireWorkspace();
    const now = new Date().toISOString();
    const cleanTitle = title?.trim() || "Adsız Harita";
    const id = generateUuid();

    const mindMap: MindMapDocument = {
      schemaVersion: 1,
      id,
      title: cleanTitle,
      parentId: null,
      tagIds: [],
      nodes: [
        {
          id: generateUuid(),
          type: "workspaceMindNode",
          position: { x: 0, y: 0 },
          data: {
            text: cleanTitle.slice(0, 280),
            links: [],
          },
        },
      ],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      createdAt: now,
      updatedAt: now,
    };

    await this.writeMindMap(mindMap);
    return mindMap;
  }

  async renameMindMap(mindMapId: string, title: string): Promise<MindMapDocument> {
    assertValidEntityId(mindMapId);
    return this.runMindMapMutation(mindMapId, async () => {
      const { metadata } = this.requireWorkspace();
      const existingDisk = await this.readMindMap(mindMapId);
      const indexEntry = metadata.index[mindMapId];

      if (!existingDisk && (!indexEntry || indexEntry.type !== "mindmap")) {
        throw new Error("Güncellenecek zihin haritası bulunamadı.");
      }

      const now = new Date().toISOString();
      const nextTitle = title.trim() || "Adsız Harita";
      const baseMap: MindMapDocument =
        existingDisk ??
        normalizeMindMapDocument(
          {
            id: mindMapId,
            title: indexEntry.title,
            parentId: indexEntry.parentId,
            tagIds: indexEntry.tagIds ?? [],
            createdAt: indexEntry.updatedAt || now,
            updatedAt: indexEntry.updatedAt || now,
          },
          mindMapId,
          indexEntry.title,
        );

      const updated: MindMapDocument = {
        ...baseMap,
        title: nextTitle,
        updatedAt: now,
      };

      await this.writeMindMap(updated);
      return updated;
    });
  }

  async saveMindMapState(
    mindMapId: string,
    state: {
      nodes: MindMapNodeRecord[];
      edges: MindMapEdgeRecord[];
      viewport: MindMapViewport;
    },
    expectedMtimeMs?: number | null,
  ): Promise<MindMapDocument | null> {
    assertValidEntityId(mindMapId);
    return this.runMindMapMutation(mindMapId, async () => {
      if (expectedMtimeMs !== undefined) {
        await this.assertNotExternallyModified(
          await this.getMindMapPath(mindMapId),
          expectedMtimeMs,
        );
      }
      const { metadata } = this.requireWorkspace();
      const indexEntry = metadata.index[mindMapId];
      if (!indexEntry || indexEntry.type !== "mindmap") {
        return null;
      }

      const existingDisk = await this.readMindMap(mindMapId);
      const now = new Date().toISOString();
      const baseMap: MindMapDocument =
        existingDisk ??
        normalizeMindMapDocument(
          {
            id: mindMapId,
            title: indexEntry.title,
            parentId: indexEntry.parentId,
            tagIds: indexEntry.tagIds ?? [],
            createdAt: indexEntry.updatedAt || now,
            updatedAt: indexEntry.updatedAt || now,
          },
          mindMapId,
          indexEntry.title,
        );

      const updated: MindMapDocument = {
        ...baseMap,
        nodes: normalizeMindMapNodes(state.nodes),
        edges: normalizeMindMapEdges(state.edges),
        viewport: normalizeMindMapViewport(state.viewport),
        updatedAt: now,
      };

      await this.writeMindMapFileOnly(updated);
      return updated;
    });
  }

  async deleteMindMap(id: string): Promise<void> {
    assertValidEntityId(id);
    return this.runMindMapMutation(id, async () => {
      const { root } = this.requireWorkspace();
      await this.removeIndexEntry(id);
      const mapPath = await join(root, "mindmaps", `${id}.json`);
      await this.deleteFileIfExists(mapPath);
    });
  }
}

export const storageService = new StorageService();
