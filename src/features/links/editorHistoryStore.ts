import { useEffect, useSyncExternalStore } from "react";
import { Extension, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { TipTapDocument } from "@/core/storage";

const MAX_HISTORY_SNAPSHOTS = 30;
const COALESCE_WINDOW_MS = 600;

interface HistoryEntry {
  past: TipTapDocument[];
  present: TipTapDocument;
  presentSig: string;
  presentLinkSig: string;
  future: TipTapDocument[];
  lastRecordedAt: number;
  lastWasLinkChange: boolean;
}

interface EditorHistoryBinding {
  getHistoryKey: () => string | null;
  suppressRecordRef: { current: boolean };
}

const entries = new Map<string, HistoryEntry>();
const listeners = new Set<() => void>();
const beforeNavigateFlushers = new Set<() => void>();
const editorBindings = new WeakMap<Editor, EditorHistoryBinding>();

let activeWorkspacePath: string | null | undefined = undefined;
let storeVersion = 0;

function emitChange(): void {
  storeVersion += 1;
  for (const listener of listeners) {
    listener();
  }
}

function cloneDoc(doc: TipTapDocument): TipTapDocument {
  if (typeof structuredClone === "function") {
    return structuredClone(doc);
  }
  return JSON.parse(JSON.stringify(doc)) as TipTapDocument;
}

function serializeDoc(doc: TipTapDocument): string {
  return JSON.stringify(doc);
}

function collectWorkspaceLinks(
  node: unknown,
  out: Array<{ targetType: string; targetId: string; label: string }>,
): void {
  if (!node || typeof node !== "object") {
    return;
  }
  const record = node as Record<string, unknown>;
  if (record.type === "workspaceLink") {
    const attrs = (record.attrs ?? {}) as Record<string, unknown>;
    out.push({
      targetType: typeof attrs.targetType === "string" ? attrs.targetType : "",
      targetId: typeof attrs.targetId === "string" ? attrs.targetId : "",
      label: typeof attrs.label === "string" ? attrs.label : "",
    });
  }
  if (Array.isArray(record.content)) {
    for (const child of record.content) {
      collectWorkspaceLinks(child, out);
    }
  }
}

export function getWorkspaceLinkSignature(doc: TipTapDocument): string {
  const links: Array<{ targetType: string; targetId: string; label: string }> =
    [];
  collectWorkspaceLinks(doc, links);
  return JSON.stringify(links);
}

export function getNoteHistoryKey(noteId: string): string {
  return `note:${noteId}`;
}

export function getAgendaHistoryKey(date: string, itemId: string): string {
  return `agenda:${date}:${itemId}`;
}

function createEntry(doc: TipTapDocument): HistoryEntry {
  const cloned = cloneDoc(doc);
  return {
    past: [],
    present: cloned,
    presentSig: serializeDoc(cloned),
    presentLinkSig: getWorkspaceLinkSignature(cloned),
    future: [],
    lastRecordedAt: 0,
    lastWasLinkChange: false,
  };
}

function pushCapped(stack: TipTapDocument[], doc: TipTapDocument): void {
  stack.push(cloneDoc(doc));
  if (stack.length > MAX_HISTORY_SNAPSHOTS) {
    stack.shift();
  }
}

export const editorHistoryStore = {
  syncWorkspacePath(workspacePath: string | null): void {
    if (
      activeWorkspacePath !== undefined &&
      activeWorkspacePath !== workspacePath
    ) {
      entries.clear();
      emitChange();
    }
    activeWorkspacePath = workspacePath;
  },

  clearAll(): void {
    if (entries.size === 0) return;
    entries.clear();
    emitChange();
  },

  ensureBaseline(key: string, doc: TipTapDocument): void {
    const sig = serializeDoc(doc);
    const existing = entries.get(key);
    if (!existing || existing.presentSig !== sig) {
      entries.set(key, createEntry(doc));
      emitChange();
    }
  },

  resetBaseline(key: string, doc: TipTapDocument): void {
    entries.set(key, createEntry(doc));
    emitChange();
  },

  deleteKey(key: string): void {
    if (entries.delete(key)) {
      emitChange();
    }
  },

  record(key: string, nextDoc: TipTapDocument, now = Date.now()): void {
    const nextSig = serializeDoc(nextDoc);
    const existing = entries.get(key);
    if (!existing) {
      entries.set(key, createEntry(nextDoc));
      emitChange();
      return;
    }
    if (existing.presentSig === nextSig) {
      return;
    }

    const nextLinkSig = getWorkspaceLinkSignature(nextDoc);
    const linkChanged = nextLinkSig !== existing.presentLinkSig;
    const shouldCoalesce =
      !linkChanged &&
      !existing.lastWasLinkChange &&
      existing.past.length > 0 &&
      now - existing.lastRecordedAt < COALESCE_WINDOW_MS;

    if (!shouldCoalesce) {
      pushCapped(existing.past, existing.present);
    }

    existing.present = cloneDoc(nextDoc);
    existing.presentSig = nextSig;
    existing.presentLinkSig = nextLinkSig;
    existing.future = [];
    existing.lastRecordedAt = now;
    existing.lastWasLinkChange = linkChanged;
    emitChange();
  },

  syncAfterNativeUndo(
    key: string,
    beforeDoc: TipTapDocument,
    afterDoc: TipTapDocument,
  ): void {
    const beforeSig = serializeDoc(beforeDoc);
    const afterSig = serializeDoc(afterDoc);
    if (beforeSig === afterSig) {
      return;
    }

    let entry = entries.get(key);
    if (!entry) {
      entry = createEntry(beforeDoc);
      entries.set(key, entry);
    }

    pushCapped(entry.future, beforeDoc);

    for (let i = entry.past.length - 1; i >= 0; i -= 1) {
      if (serializeDoc(entry.past[i]) === afterSig) {
        entry.past.splice(i);
        break;
      }
    }

    entry.present = cloneDoc(afterDoc);
    entry.presentSig = afterSig;
    entry.presentLinkSig = getWorkspaceLinkSignature(afterDoc);
    entry.lastRecordedAt = 0;
    entry.lastWasLinkChange = false;
    emitChange();
  },

  syncAfterNativeRedo(
    key: string,
    beforeDoc: TipTapDocument,
    afterDoc: TipTapDocument,
  ): void {
    const beforeSig = serializeDoc(beforeDoc);
    const afterSig = serializeDoc(afterDoc);
    if (beforeSig === afterSig) {
      return;
    }

    let entry = entries.get(key);
    if (!entry) {
      entry = createEntry(beforeDoc);
      entries.set(key, entry);
    }

    pushCapped(entry.past, beforeDoc);

    for (let i = entry.future.length - 1; i >= 0; i -= 1) {
      if (serializeDoc(entry.future[i]) === afterSig) {
        entry.future.splice(i);
        break;
      }
    }

    entry.present = cloneDoc(afterDoc);
    entry.presentSig = afterSig;
    entry.presentLinkSig = getWorkspaceLinkSignature(afterDoc);
    entry.lastRecordedAt = 0;
    entry.lastWasLinkChange = false;
    emitChange();
  },

  undo(key: string, currentDoc: TipTapDocument): TipTapDocument | null {
    const entry = entries.get(key);
    if (!entry || entry.past.length === 0) {
      return null;
    }

    const prevDoc = entry.past.pop()!;
    pushCapped(entry.future, currentDoc);

    const clonedPrev = cloneDoc(prevDoc);
    entry.present = clonedPrev;
    entry.presentSig = serializeDoc(clonedPrev);
    entry.presentLinkSig = getWorkspaceLinkSignature(clonedPrev);
    entry.lastRecordedAt = 0;
    entry.lastWasLinkChange = false;
    emitChange();

    return cloneDoc(clonedPrev);
  },

  redo(key: string, currentDoc: TipTapDocument): TipTapDocument | null {
    const entry = entries.get(key);
    if (!entry || entry.future.length === 0) {
      return null;
    }

    const nextDoc = entry.future.pop()!;
    pushCapped(entry.past, currentDoc);

    const clonedNext = cloneDoc(nextDoc);
    entry.present = clonedNext;
    entry.presentSig = serializeDoc(clonedNext);
    entry.presentLinkSig = getWorkspaceLinkSignature(clonedNext);
    entry.lastRecordedAt = 0;
    entry.lastWasLinkChange = false;
    emitChange();

    return cloneDoc(clonedNext);
  },

  canUndo(key: string | null | undefined): boolean {
    if (!key) return false;
    return (entries.get(key)?.past.length ?? 0) > 0;
  },

  canRedo(key: string | null | undefined): boolean {
    if (!key) return false;
    return (entries.get(key)?.future.length ?? 0) > 0;
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  getVersion(): number {
    return storeVersion;
  },
};

export function registerBeforeLinkNavigateFlusher(
  flusher: () => void,
): () => void {
  beforeNavigateFlushers.add(flusher);
  return () => {
    beforeNavigateFlushers.delete(flusher);
  };
}

export function flushBeforeLinkNavigate(): void {
  for (const flusher of beforeNavigateFlushers) {
    try {
      flusher();
    } catch {
      // Never block link navigation on a flush error
    }
  }
}

export function performEditorUndo(
  editor: Editor,
  historyKey: string | null,
  suppressRecordRef: { current: boolean },
): boolean {
  if (editor.can().undo()) {
    const beforeDoc = editor.getJSON() as TipTapDocument;
    suppressRecordRef.current = true;
    let didUndo = false;
    try {
      didUndo = editor.chain().focus().undo().run();
      if (didUndo && historyKey) {
        const afterDoc = editor.getJSON() as TipTapDocument;
        editorHistoryStore.syncAfterNativeUndo(historyKey, beforeDoc, afterDoc);
      }
    } finally {
      suppressRecordRef.current = false;
    }
    return didUndo;
  }

  if (!historyKey) {
    return false;
  }

  const currentDoc = editor.getJSON() as TipTapDocument;
  const prevDoc = editorHistoryStore.undo(historyKey, currentDoc);
  if (!prevDoc) {
    return false;
  }

  suppressRecordRef.current = true;
  try {
    editor
      .chain()
      .setMeta("addToHistory", false)
      .setContent(prevDoc, { emitUpdate: true })
      .focus()
      .run();
  } finally {
    suppressRecordRef.current = false;
  }
  return true;
}

export function performEditorRedo(
  editor: Editor,
  historyKey: string | null,
  suppressRecordRef: { current: boolean },
): boolean {
  if (editor.can().redo()) {
    const beforeDoc = editor.getJSON() as TipTapDocument;
    suppressRecordRef.current = true;
    let didRedo = false;
    try {
      didRedo = editor.chain().focus().redo().run();
      if (didRedo && historyKey) {
        const afterDoc = editor.getJSON() as TipTapDocument;
        editorHistoryStore.syncAfterNativeRedo(historyKey, beforeDoc, afterDoc);
      }
    } finally {
      suppressRecordRef.current = false;
    }
    return didRedo;
  }

  if (!historyKey) {
    return false;
  }

  const currentDoc = editor.getJSON() as TipTapDocument;
  const nextDoc = editorHistoryStore.redo(historyKey, currentDoc);
  if (!nextDoc) {
    return false;
  }

  suppressRecordRef.current = true;
  try {
    editor
      .chain()
      .setMeta("addToHistory", false)
      .setContent(nextDoc, { emitUpdate: true })
      .focus()
      .run();
  } finally {
    suppressRecordRef.current = false;
  }
  return true;
}

export function runEditorUndo(editor: Editor | null): boolean {
  if (!editor) return false;
  const binding = editorBindings.get(editor);
  if (!binding) {
    return editor.chain().focus().undo().run();
  }
  return performEditorUndo(
    editor,
    binding.getHistoryKey(),
    binding.suppressRecordRef,
  );
}

export function runEditorRedo(editor: Editor | null): boolean {
  if (!editor) return false;
  const binding = editorBindings.get(editor);
  if (!binding) {
    return editor.chain().focus().redo().run();
  }
  return performEditorRedo(
    editor,
    binding.getHistoryKey(),
    binding.suppressRecordRef,
  );
}

function isUndoKeyEvent(event: KeyboardEvent): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
    return false;
  }
  return event.code === "KeyZ" || event.key.toLowerCase() === "z";
}

function isRedoKeyEvent(event: KeyboardEvent): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) {
    return false;
  }
  const key = event.key.toLowerCase();
  return (
    ((event.code === "KeyZ" || key === "z") && event.shiftKey) ||
    ((event.code === "KeyY" || key === "y") && !event.shiftKey)
  );
}

function isOtherEditableTarget(
  target: EventTarget | null,
  editorDom: HTMLElement | null,
): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (editorDom && (target === editorDom || editorDom.contains(target))) {
    return false;
  }
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  return Boolean(target.closest('[contenteditable="true"]'));
}

export function createSessionHistoryExtension(
  getHistoryKey: () => string | null,
  suppressRecordRef: { current: boolean },
) {
  return Extension.create({
    name: "sessionHistoryShortcuts",
    priority: 1000,

    onCreate() {
      editorBindings.set(this.editor, {
        getHistoryKey,
        suppressRecordRef,
      });
    },

    onDestroy() {
      editorBindings.delete(this.editor);
    },

    addProseMirrorPlugins() {
      const editor = this.editor;

      return [
        new Plugin({
          key: new PluginKey("sessionHistoryShortcuts"),
          props: {
            handleKeyDown: (_view, event) => {
              if (isUndoKeyEvent(event)) {
                event.preventDefault();
                performEditorUndo(editor, getHistoryKey(), suppressRecordRef);
                return true;
              }
              if (isRedoKeyEvent(event)) {
                event.preventDefault();
                performEditorRedo(editor, getHistoryKey(), suppressRecordRef);
                return true;
              }
              return false;
            },
          },
        }),
      ];
    },
  });
}

export function useWindowEditorHistoryShortcuts(editor: Editor | null): void {
  useEffect(() => {
    if (!editor) return;

    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || editor.isDestroyed) {
        return;
      }

      const isUndo = isUndoKeyEvent(event);
      const isRedo = !isUndo && isRedoKeyEvent(event);
      if (!isUndo && !isRedo) {
        return;
      }

      // Never intercept Undo/Redo while a modal dialog is open
      if (
        typeof document !== "undefined" &&
        document.querySelector('[role="dialog"], [role="alertdialog"]')
      ) {
        return;
      }

      const editorDom = editor.view?.dom ?? null;
      if (
        isOtherEditableTarget(event.target, editorDom) ||
        isOtherEditableTarget(document.activeElement, editorDom)
      ) {
        return;
      }

      const handled = isUndo ? runEditorUndo(editor) : runEditorRedo(editor);
      if (handled) {
        event.preventDefault();
      }
    };

    window.addEventListener("keydown", handleWindowKeyDown);
    return () => {
      window.removeEventListener("keydown", handleWindowKeyDown);
    };
  }, [editor]);
}

export function useSessionHistoryAvailability(historyKey: string | null): {
  canUndo: boolean;
  canRedo: boolean;
} {
  useSyncExternalStore(
    editorHistoryStore.subscribe,
    editorHistoryStore.getVersion,
    editorHistoryStore.getVersion,
  );

  return {
    canUndo: editorHistoryStore.canUndo(historyKey),
    canRedo: editorHistoryStore.canRedo(historyKey),
  };
}
