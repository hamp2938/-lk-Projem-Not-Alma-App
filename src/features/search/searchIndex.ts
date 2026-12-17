import {
  type AgendaItem,
  type StorageService,
  type WorkspaceMetadataFile,
} from "@/core/storage";
import {
  AGENDA_TYPE_META,
  extractTipTapPlainText,
} from "@/features/agenda/agendaUtils";
import {
  formatDateKey,
  formatTurkishFullDate,
  formatTurkishNumericDate,
  formatTurkishShortDate,
  getTodayDateKey,
  parseTurkishOrIsoDateInput,
  TR_MONTHS,
  TR_MONTHS_SHORT,
} from "@/features/agenda/dateUtils";

export type SearchModuleGroup = "notes" | "agenda" | "mindmap";
export type SearchScopeMode = "all" | "tags" | "agenda" | "mindmap";

export interface ParsedSearchQuery {
  raw: string;
  scope: SearchScopeMode;
  term: string;
  foldedTerm: string;
  hasPrefix: boolean;
}

export interface SearchResultItem {
  id: string;
  group: SearchModuleGroup;
  title: string;
  subtitle: string | null;
  snippet: string | null;
  meta: string | null;
  matchedTags?: string[];
  highlightTerm: string;
  score: number;
  recencyKey: string;
  navigation:
    | { section: "notes"; noteId: string; folderId: null }
    | { section: "agenda"; date: string; itemId: string | null }
    | { section: "mindmap"; mindMapId: string };
}

export interface SearchResultsBundle {
  parsed: ParsedSearchQuery;
  notes: SearchResultItem[];
  agenda: SearchResultItem[];
  mindmap: SearchResultItem[];
  totalCount: number;
}

const MAX_RESULTS_PER_GROUP = 5;
const SNIPPET_TARGET_LENGTH = 80;
const DISK_READ_BATCH_SIZE = 8;

/**
 * Normalizes text to NFC and applies Turkish locale-safe lowercasing
 * so İ/i, I/ı, Ş, Ğ, Ü, Ö, Ç fold reliably with 1-to-1 code-unit alignment.
 */
export function foldTurkish(value: string): string {
  return value.normalize("NFC").toLocaleLowerCase("tr-TR");
}

/**
 * Finds the first Turkish locale-safe match range [start, end) in NFC-normalized text.
 */
export function findTurkishMatchRange(
  text: string,
  term: string,
): { start: number; end: number; normalized: string } | null {
  const normalized = text.normalize("NFC");
  const foldedNeedle = foldTurkish(term).trim();
  if (!foldedNeedle) {
    return null;
  }

  const foldedText = normalized.toLocaleLowerCase("tr-TR");
  const idx = foldedText.indexOf(foldedNeedle);
  if (idx === -1) {
    return null;
  }

  // Guard against rare multi-code-unit case-fold shifts
  const end = Math.min(normalized.length, idx + foldedNeedle.length);
  return { start: idx, end, normalized };
}

export function parseSearchQuery(raw: string): ParsedSearchQuery {
  const trimmedStart = raw.trimStart();
  if (trimmedStart.startsWith("#")) {
    const term = trimmedStart.slice(1).trim();
    return {
      raw,
      scope: "tags",
      term,
      foldedTerm: foldTurkish(term),
      hasPrefix: true,
    };
  }
  if (trimmedStart.startsWith("@")) {
    const term = trimmedStart.slice(1).trim();
    return {
      raw,
      scope: "agenda",
      term,
      foldedTerm: foldTurkish(term),
      hasPrefix: true,
    };
  }
  if (trimmedStart.startsWith("/")) {
    const term = trimmedStart.slice(1).trim();
    return {
      raw,
      scope: "mindmap",
      term,
      foldedTerm: foldTurkish(term),
      hasPrefix: true,
    };
  }

  const term = raw.trim();
  return {
    raw,
    scope: "all",
    term,
    foldedTerm: foldTurkish(term),
    hasPrefix: false,
  };
}

/**
 * Extracts a concise ~80-character preview snippet centered around the matched phrase.
 */
export function buildMatchSnippet(
  plainText: string,
  foldedTerm: string,
  maxLength = SNIPPET_TARGET_LENGTH,
): string | null {
  const cleaned = plainText.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!cleaned || !foldedTerm) {
    return null;
  }

  const folded = cleaned.toLocaleLowerCase("tr-TR");
  const matchIdx = folded.indexOf(foldedTerm);
  if (matchIdx === -1) {
    return null;
  }

  const leadChars = Math.max(16, Math.floor((maxLength - foldedTerm.length) * 0.38));
  let start = Math.max(0, matchIdx - leadChars);
  let end = Math.min(cleaned.length, start + maxLength);

  if (end - start < maxLength && start > 0) {
    start = Math.max(0, end - maxLength);
  }

  if (start > 0) {
    const nextSpace = cleaned.indexOf(" ", start);
    if (nextSpace !== -1 && nextSpace < matchIdx && nextSpace - start <= 12) {
      start = nextSpace + 1;
    }
  }

  if (end < cleaned.length) {
    const prevSpace = cleaned.lastIndexOf(" ", end);
    const matchEnd = matchIdx + foldedTerm.length;
    if (prevSpace > matchEnd && end - prevSpace <= 12) {
      end = prevSpace;
    }
  }

  const prefix = start > 0 ? "…" : "";
  const suffix = end < cleaned.length ? "…" : "";
  return `${prefix}${cleaned.slice(start, end).trim()}${suffix}`;
}

function truncateText(text: string, maxLength = SNIPPET_TARGET_LENGTH): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

function parseTurkishDatePhrase(raw: string): string | null {
  const direct = parseTurkishOrIsoDateInput(raw);
  if (direct) {
    return direct;
  }

  const folded = foldTurkish(raw).trim();
  if (!folded) {
    return null;
  }

  if (folded === "bugün") {
    return getTodayDateKey();
  }

  // Match "15 Aralık" or "15 Aralık 2026" or "15 Ara 2026"
  const match = /^(\d{1,2})\s+([a-zçğıöşü]+)(?:\s+(\d{4}))?$/u.exec(folded);
  if (!match) {
    return null;
  }

  const day = Number(match[1]);
  const monthToken = match[2];
  const year = match[3] ? Number(match[3]) : new Date().getFullYear();

  let monthIdx = TR_MONTHS.findIndex((m) => foldTurkish(m) === monthToken);
  if (monthIdx === -1) {
    monthIdx = TR_MONTHS_SHORT.findIndex((m) => foldTurkish(m) === monthToken);
  }
  if (monthIdx === -1 && monthToken.length >= 3) {
    monthIdx = TR_MONTHS.findIndex((m) => foldTurkish(m).startsWith(monthToken));
  }
  if (monthIdx === -1) {
    return null;
  }

  const month = monthIdx + 1;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return formatDateKey(year, month, day);
}

interface CachedNoteText {
  updatedAt: string;
  revision: number;
  plainText: string;
  foldedPlainText: string;
}

interface CachedMindMapNodes {
  updatedAt: string;
  revision: number;
  nodeTexts: string[];
  foldedNodeTexts: string[];
}

interface CachedAgendaEntry {
  item: AgendaItem;
  plainText: string;
  foldedTitle: string;
  foldedPlainText: string;
  dateSearchText: string;
  dateShortLabel: string;
  dateFullLabel: string;
}

class WorkspaceSearchIndexCache {
  private workspacePath: string | null = null;
  private lastSyncVersion = -1;
  private lastAgendaRevision = -1;
  private generation = 0;
  private inFlightGeneration = -1;
  private noteCache = new Map<string, CachedNoteText>();
  private mindMapCache = new Map<string, CachedMindMapNodes>();
  private agendaByDate = new Map<
    string,
    { revision: number; entries: CachedAgendaEntry[] }
  >();
  private agendaEntries: CachedAgendaEntry[] = [];
  private agendaLoaded = false;
  private inFlightRefresh: Promise<boolean> | null = null;

  reset(): void {
    this.generation += 1;
    this.inFlightRefresh = null;
    this.inFlightGeneration = -1;
    this.noteCache.clear();
    this.mindMapCache.clear();
    this.agendaByDate.clear();
    this.agendaEntries = [];
    this.agendaLoaded = false;
    this.lastAgendaRevision = -1;
  }

  private checkInvalidation(
    workspacePath: string | null,
    syncVersion: number,
  ): void {
    if (this.workspacePath !== workspacePath) {
      this.workspacePath = workspacePath;
      this.lastSyncVersion = syncVersion;
      this.reset();
      return;
    }

    if (this.lastSyncVersion !== syncVersion) {
      this.lastSyncVersion = syncVersion;
      this.reset();
    }
  }

  /**
   * Incrementally loads or refreshes plain text for Notes, Mind Map nodes, and Agenda files.
   * Returns true if any cached content changed during this pass.
   */
  async ensureWarm(params: {
    storage: StorageService;
    workspacePath: string | null;
    metadata: WorkspaceMetadataFile | null;
    syncVersion: number;
  }): Promise<boolean> {
    const { storage, workspacePath, metadata, syncVersion } = params;
    this.checkInvalidation(workspacePath, syncVersion);
    const gen = this.generation;

    if (!workspacePath || !metadata) {
      return false;
    }

    if (this.inFlightRefresh && this.inFlightGeneration === gen) {
      return this.inFlightRefresh;
    }

    const run = async (): Promise<boolean> => {
      let didChange = false;

      // 1. Prune deleted notes & collect stale/missing notes
      const noteEntries = Object.values(metadata.index).filter(
        (entry) => entry.type === "note",
      );
      const validNoteIds = new Set(noteEntries.map((entry) => entry.id));
      for (const cachedId of this.noteCache.keys()) {
        if (!validNoteIds.has(cachedId)) {
          this.noteCache.delete(cachedId);
          didChange = true;
        }
      }

      const staleNotes = noteEntries.filter((entry) => {
        const cached = this.noteCache.get(entry.id);
        const rev = storage.getNoteRevision(entry.id);
        return !cached || cached.updatedAt !== entry.updatedAt || cached.revision !== rev;
      });

      for (let i = 0; i < staleNotes.length; i += DISK_READ_BATCH_SIZE) {
        if (gen !== this.generation) {
          return false;
        }
        const batch = staleNotes.slice(i, i + DISK_READ_BATCH_SIZE);
        const results = await Promise.all(
          batch.map(async (entry) => {
            const revision = storage.getNoteRevision(entry.id);
            try {
              const doc = await storage.readNote(entry.id);
              const plainText = extractTipTapPlainText(doc?.content, metadata);
              return {
                id: entry.id,
                updatedAt: entry.updatedAt,
                revision,
                plainText,
                foldedPlainText: foldTurkish(plainText),
              };
            } catch {
              return null;
            }
          }),
        );

        if (gen !== this.generation) {
          return false;
        }

        for (const res of results) {
          if (!res) continue;
          this.noteCache.set(res.id, {
            updatedAt: res.updatedAt,
            revision: res.revision,
            plainText: res.plainText,
            foldedPlainText: res.foldedPlainText,
          });
          didChange = true;
        }
      }

      // 2. Prune deleted mind maps & collect stale/missing mind maps
      const mapEntries = Object.values(metadata.index).filter(
        (entry) => entry.type === "mindmap",
      );
      const validMapIds = new Set(mapEntries.map((entry) => entry.id));
      for (const cachedId of this.mindMapCache.keys()) {
        if (!validMapIds.has(cachedId)) {
          this.mindMapCache.delete(cachedId);
          didChange = true;
        }
      }

      const staleMaps = mapEntries.filter((entry) => {
        const cached = this.mindMapCache.get(entry.id);
        const rev = storage.getMindMapRevision(entry.id);
        return !cached || cached.updatedAt !== entry.updatedAt || cached.revision !== rev;
      });

      for (let i = 0; i < staleMaps.length; i += DISK_READ_BATCH_SIZE) {
        if (gen !== this.generation) {
          return false;
        }
        const batch = staleMaps.slice(i, i + DISK_READ_BATCH_SIZE);
        const results = await Promise.all(
          batch.map(async (entry) => {
            const revision = storage.getMindMapRevision(entry.id);
            try {
              const doc = await storage.readMindMap(entry.id);
              const nodeTexts: string[] = [];
              if (doc && Array.isArray(doc.nodes)) {
                for (const node of doc.nodes) {
                  const text =
                    typeof node.data?.text === "string"
                      ? node.data.text.replace(/\s+/g, " ").trim()
                      : "";
                  if (text) {
                    nodeTexts.push(text);
                  }
                }
              }
              return {
                id: entry.id,
                updatedAt: entry.updatedAt,
                revision,
                nodeTexts,
                foldedNodeTexts: nodeTexts.map((t) => foldTurkish(t)),
              };
            } catch {
              return null;
            }
          }),
        );

        if (gen !== this.generation) {
          return false;
        }

        for (const res of results) {
          if (!res) continue;
          this.mindMapCache.set(res.id, {
            updatedAt: res.updatedAt,
            revision: res.revision,
            nodeTexts: res.nodeTexts,
            foldedNodeTexts: res.foldedNodeTexts,
          });
          didChange = true;
        }
      }

      // 3. Incrementally refresh agenda items per date if not yet loaded or local agenda revision changed
      const currentAgendaRev = storage.getAgendaRevision();
      if (!this.agendaLoaded || this.lastAgendaRevision !== currentAgendaRev) {
        const dates = await storage.listAgendaDates();
        if (gen !== this.generation) {
          return false;
        }

        const validDates = new Set(dates);
        for (const cachedDate of this.agendaByDate.keys()) {
          if (!validDates.has(cachedDate)) {
            this.agendaByDate.delete(cachedDate);
            didChange = true;
          }
        }

        const staleDates = dates.filter((date) => {
          const cached = this.agendaByDate.get(date);
          const rev = storage.getAgendaDateRevision(date);
          return !cached || cached.revision !== rev;
        });

        for (let i = 0; i < staleDates.length; i += DISK_READ_BATCH_SIZE) {
          if (gen !== this.generation) {
            return false;
          }
          const batchDates = staleDates.slice(i, i + DISK_READ_BATCH_SIZE);
          const loadedDays = await Promise.all(
            batchDates.map(async (date) => {
              const revision = storage.getAgendaDateRevision(date);
              try {
                const doc = await storage.readAgendaDay(date);
                return { date, revision, doc, ok: true as const };
              } catch {
                return { date, revision, doc: null, ok: false as const };
              }
            }),
          );

          if (gen !== this.generation) {
            return false;
          }

          for (const res of loadedDays) {
            if (!res.ok) {
              continue;
            }
            const dayDoc = res.doc;
            if (!dayDoc || dayDoc.items.length === 0) {
              this.agendaByDate.set(res.date, {
                revision: res.revision,
                entries: [],
              });
              didChange = true;
              continue;
            }

            const dateFullLabel = formatTurkishFullDate(dayDoc.date);
            const dateShortLabel = formatTurkishShortDate(dayDoc.date);
            const numericDate = formatTurkishNumericDate(dayDoc.date);
            const dateSearchText = foldTurkish(
              `${dayDoc.date} ${numericDate} ${dateFullLabel} ${dateShortLabel}`,
            );

            const entries: CachedAgendaEntry[] = [];
            for (const item of dayDoc.items) {
              const plainText = extractTipTapPlainText(item.contentJson, metadata);
              entries.push({
                item,
                plainText,
                foldedTitle: foldTurkish(item.title),
                foldedPlainText: foldTurkish(plainText),
                dateSearchText,
                dateShortLabel,
                dateFullLabel,
              });
            }
            this.agendaByDate.set(res.date, {
              revision: res.revision,
              entries,
            });
            didChange = true;
          }
        }

        if (didChange || !this.agendaLoaded) {
          const rebuilt: CachedAgendaEntry[] = [];
          for (const bucket of this.agendaByDate.values()) {
            for (const entry of bucket.entries) {
              rebuilt.push(entry);
            }
          }
          this.agendaEntries = rebuilt;
        }
        this.agendaLoaded = true;
        this.lastAgendaRevision = currentAgendaRev;
      }

      return didChange;
    };

    const promise = run().finally(() => {
      if (this.inFlightRefresh === promise) {
        this.inFlightRefresh = null;
        this.inFlightGeneration = -1;
      }
    });

    this.inFlightRefresh = promise;
    this.inFlightGeneration = gen;
    return promise;
  }

  /**
   * Executes a synchronous, non-blocking search against metadata + cached plain text.
   */
  search(params: {
    query: string;
    metadata: WorkspaceMetadataFile | null;
    workspacePath: string | null;
    syncVersion: number;
  }): SearchResultsBundle {
    const { query, metadata, workspacePath, syncVersion } = params;
    this.checkInvalidation(workspacePath, syncVersion);

    const parsed = parseSearchQuery(query);
    if (!metadata) {
      return {
        parsed,
        notes: [],
        agenda: [],
        mindmap: [],
        totalCount: 0,
      };
    }

    if (!parsed.foldedTerm && !parsed.hasPrefix) {
      return {
        parsed,
        notes: [],
        agenda: [],
        mindmap: [],
        totalCount: 0,
      };
    }

    const notes =
      parsed.scope === "all" || parsed.scope === "tags"
        ? this.searchNotes(metadata, parsed)
        : [];
    const agenda =
      parsed.scope === "all" || parsed.scope === "agenda"
        ? this.searchAgenda(parsed)
        : [];
    const mindmap =
      parsed.scope === "all" || parsed.scope === "mindmap"
        ? this.searchMindMaps(metadata, parsed)
        : [];

    return {
      parsed,
      notes,
      agenda,
      mindmap,
      totalCount: notes.length + agenda.length + mindmap.length,
    };
  }

  private searchNotes(
    metadata: WorkspaceMetadataFile,
    parsed: ParsedSearchQuery,
  ): SearchResultItem[] {
    const { foldedTerm, term, scope } = parsed;
    const results: SearchResultItem[] = [];

    for (const entry of Object.values(metadata.index)) {
      if (entry.type !== "note") {
        continue;
      }

      const folderTitle = entry.parentId
        ? (metadata.folders[entry.parentId]?.title ?? null)
        : null;
      const directTagNames = entry.tagIds
        .map((tagId) => metadata.tags[tagId]?.name)
        .filter((name): name is string => Boolean(name));

      // # prefix: search ONLY tags and tagged notes
      if (scope === "tags") {
        if (directTagNames.length === 0) {
          continue;
        }

        if (!foldedTerm) {
          results.push({
            id: `note:${entry.id}`,
            group: "notes",
            title: entry.title || "Adsız Not",
            subtitle: folderTitle ?? "Kök Dizin",
            snippet: null,
            meta: folderTitle ?? "Not",
            matchedTags: directTagNames.slice(0, 3),
            highlightTerm: "",
            score: 200,
            recencyKey: entry.updatedAt,
            navigation: { section: "notes", noteId: entry.id, folderId: null },
          });
          continue;
        }

        let bestTagScore = 0;
        const matchedTags: string[] = [];
        for (const tagName of directTagNames) {
          const foldedTag = foldTurkish(tagName);
          if (foldedTag === foldedTerm) {
            bestTagScore = Math.max(bestTagScore, 500);
            matchedTags.push(tagName);
          } else if (foldedTag.startsWith(foldedTerm)) {
            bestTagScore = Math.max(bestTagScore, 420);
            matchedTags.push(tagName);
          } else if (foldedTag.includes(foldedTerm)) {
            bestTagScore = Math.max(bestTagScore, 340);
            matchedTags.push(tagName);
          }
        }

        if (bestTagScore === 0) {
          continue;
        }

        results.push({
          id: `note:${entry.id}`,
          group: "notes",
          title: entry.title || "Adsız Not",
          subtitle: folderTitle ?? "Kök Dizin",
          snippet: null,
          meta: folderTitle ?? "Not",
          matchedTags: matchedTags.slice(0, 3),
          highlightTerm: term,
          score: bestTagScore,
          recencyKey: entry.updatedAt,
          navigation: { section: "notes", noteId: entry.id, folderId: null },
        });
        continue;
      }

      // Standard search across title, folder name, tag names, and body plain text
      const titleText = entry.title || "Adsız Not";
      const foldedTitle = foldTurkish(titleText);
      const foldedFolder = folderTitle ? foldTurkish(folderTitle) : "";
      const cached = this.noteCache.get(entry.id);

      let score = 0;
      if (foldedTitle === foldedTerm) {
        score = Math.max(score, 500);
      } else if (foldedTitle.startsWith(foldedTerm)) {
        score = Math.max(score, 420);
      } else if (foldedTitle.includes(foldedTerm)) {
        score = Math.max(score, 340);
      }

      const matchedTags: string[] = [];
      for (const tagName of directTagNames) {
        const foldedTag = foldTurkish(tagName);
        if (foldedTag.includes(foldedTerm)) {
          matchedTags.push(tagName);
          score = Math.max(score, foldedTag === foldedTerm ? 270 : 230);
        }
      }

      let folderMatched = false;
      if (foldedFolder && foldedFolder.includes(foldedTerm)) {
        folderMatched = true;
        score = Math.max(score, 220);
      }

      let bodySnippet: string | null = null;
      if (cached && cached.foldedPlainText.includes(foldedTerm)) {
        bodySnippet = buildMatchSnippet(cached.plainText, foldedTerm);
        score = Math.max(score, 120);
      }

      if (score === 0) {
        continue;
      }

      const subtitle =
        folderTitle && folderMatched
          ? `Klasör: ${folderTitle}`
          : folderTitle ?? null;

      results.push({
        id: `note:${entry.id}`,
        group: "notes",
        title: titleText,
        subtitle,
        snippet: bodySnippet,
        meta: folderTitle ?? "Not",
        matchedTags: matchedTags.length > 0 ? matchedTags.slice(0, 3) : undefined,
        highlightTerm: term,
        score,
        recencyKey: entry.updatedAt,
        navigation: { section: "notes", noteId: entry.id, folderId: null },
      });
    }

    return sortAndCapResults(results, MAX_RESULTS_PER_GROUP);
  }

  private searchAgenda(parsed: ParsedSearchQuery): SearchResultItem[] {
    const { foldedTerm, term } = parsed;
    const results: SearchResultItem[] = [];

    if (!foldedTerm) {
      // "@" prefix with empty query: show upcoming / most recent agenda items + today jump
      const sortedEntries = [...this.agendaEntries].sort((a, b) => {
        if (a.item.date !== b.item.date) {
          return b.item.date.localeCompare(a.item.date);
        }
        return b.item.updatedAt.localeCompare(a.item.updatedAt);
      });

      for (const entry of sortedEntries.slice(0, MAX_RESULTS_PER_GROUP)) {
        const typeLabel = AGENDA_TYPE_META[entry.item.type].shortLabel;
        results.push({
          id: `agenda:${entry.item.date}:${entry.item.id}`,
          group: "agenda",
          title: entry.item.title || typeLabel,
          subtitle: entry.plainText ? truncateText(entry.plainText, 72) : null,
          snippet: null,
          meta: entry.item.time
            ? `${entry.dateShortLabel} · ${entry.item.time}`
            : entry.dateShortLabel,
          highlightTerm: "",
          score: 200,
          recencyKey: `${entry.item.date}T${entry.item.updatedAt}`,
          navigation: {
            section: "agenda",
            date: entry.item.date,
            itemId: entry.item.id,
          },
        });
      }

      if (results.length === 0) {
        const today = getTodayDateKey();
        results.push({
          id: `agenda-date:${today}`,
          group: "agenda",
          title: formatTurkishFullDate(today),
          subtitle: "Bugünün ajandasına git",
          snippet: null,
          meta: "Bugün",
          highlightTerm: "",
          score: 200,
          recencyKey: today,
          navigation: { section: "agenda", date: today, itemId: null },
        });
      }

      return results;
    }

    const matchedDates = new Set<string>();
    for (const entry of this.agendaEntries) {
      let score = 0;

      if (entry.foldedTitle === foldedTerm) {
        score = Math.max(score, 500);
      } else if (entry.foldedTitle.startsWith(foldedTerm)) {
        score = Math.max(score, 420);
      } else if (entry.foldedTitle.includes(foldedTerm)) {
        score = Math.max(score, 340);
      }

      const dateMatched = entry.dateSearchText.includes(foldedTerm);
      if (dateMatched) {
        score = Math.max(score, 240);
      }

      let bodySnippet: string | null = null;
      if (entry.foldedPlainText.includes(foldedTerm)) {
        bodySnippet = buildMatchSnippet(entry.plainText, foldedTerm);
        score = Math.max(score, 140);
      }

      if (score === 0) {
        continue;
      }

      matchedDates.add(entry.item.date);
      const typeLabel = AGENDA_TYPE_META[entry.item.type].shortLabel;

      results.push({
        id: `agenda:${entry.item.date}:${entry.item.id}`,
        group: "agenda",
        title: entry.item.title || typeLabel,
        subtitle: dateMatched ? entry.dateFullLabel : typeLabel,
        snippet: bodySnippet,
        meta: entry.item.time
          ? `${entry.dateShortLabel} · ${entry.item.time}`
          : entry.dateShortLabel,
        highlightTerm: term,
        score,
        recencyKey: `${entry.item.date}T${entry.item.updatedAt}`,
        navigation: {
          section: "agenda",
          date: entry.item.date,
          itemId: entry.item.id,
        },
      });
    }

    // If user typed a valid Turkish or ISO date (e.g. "15 Aralık", "2026-12-15", "15.12.2026"),
    // always ensure they can jump directly to that day even if it has no saved items yet.
    const parsedDate = parseTurkishDatePhrase(term);
    if (parsedDate && !matchedDates.has(parsedDate)) {
      results.push({
        id: `agenda-date:${parsedDate}`,
        group: "agenda",
        title: formatTurkishFullDate(parsedDate),
        subtitle: "Ajanda gününe git",
        snippet: null,
        meta: formatTurkishNumericDate(parsedDate),
        highlightTerm: term,
        score: 360,
        recencyKey: `${parsedDate}T9999`,
        navigation: { section: "agenda", date: parsedDate, itemId: null },
      });
    }

    return sortAndCapResults(results, MAX_RESULTS_PER_GROUP);
  }

  private searchMindMaps(
    metadata: WorkspaceMetadataFile,
    parsed: ParsedSearchQuery,
  ): SearchResultItem[] {
    const { foldedTerm, term } = parsed;
    const results: SearchResultItem[] = [];

    for (const entry of Object.values(metadata.index)) {
      if (entry.type !== "mindmap") {
        continue;
      }

      const titleText = entry.title || "Adsız Harita";
      const cached = this.mindMapCache.get(entry.id);

      if (!foldedTerm) {
        const nodeCount = cached?.nodeTexts.length ?? 0;
        results.push({
          id: `mindmap:${entry.id}`,
          group: "mindmap",
          title: titleText,
          subtitle: nodeCount > 0 ? `${nodeCount} düğüm` : null,
          snippet: null,
          meta: "Harita",
          highlightTerm: "",
          score: 200,
          recencyKey: entry.updatedAt,
          navigation: { section: "mindmap", mindMapId: entry.id },
        });
        continue;
      }

      const foldedTitle = foldTurkish(titleText);
      let score = 0;

      if (foldedTitle === foldedTerm) {
        score = Math.max(score, 500);
      } else if (foldedTitle.startsWith(foldedTerm)) {
        score = Math.max(score, 420);
      } else if (foldedTitle.includes(foldedTerm)) {
        score = Math.max(score, 340);
      }

      let matchedNodeLabel: string | null = null;
      if (cached) {
        for (let i = 0; i < cached.foldedNodeTexts.length; i++) {
          const foldedNode = cached.foldedNodeTexts[i];
          if (foldedNode.includes(foldedTerm)) {
            const rawNode = cached.nodeTexts[i];
            matchedNodeLabel =
              rawNode.length > SNIPPET_TARGET_LENGTH
                ? buildMatchSnippet(rawNode, foldedTerm) ??
                  truncateText(rawNode, SNIPPET_TARGET_LENGTH)
                : rawNode;
            score = Math.max(score, foldedNode.startsWith(foldedTerm) ? 260 : 210);
            break;
          }
        }
      }

      if (score === 0) {
        continue;
      }

      results.push({
        id: `mindmap:${entry.id}`,
        group: "mindmap",
        title: titleText,
        subtitle: matchedNodeLabel ? `Düğüm: ${matchedNodeLabel}` : null,
        snippet: null,
        meta: "Harita",
        highlightTerm: term,
        score,
        recencyKey: entry.updatedAt,
        navigation: { section: "mindmap", mindMapId: entry.id },
      });
    }

    return sortAndCapResults(results, MAX_RESULTS_PER_GROUP);
  }
}

function sortAndCapResults(
  items: SearchResultItem[],
  limit: number,
): SearchResultItem[] {
  return items
    .sort((a, b) => {
      if (a.score !== b.score) {
        return b.score - a.score;
      }
      return b.recencyKey.localeCompare(a.recencyKey);
    })
    .slice(0, limit);
}

export const workspaceSearchIndex = new WorkspaceSearchIndexCache();
