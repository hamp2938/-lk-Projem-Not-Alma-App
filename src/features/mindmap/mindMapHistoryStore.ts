import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { WorkspaceFlowEdge, WorkspaceFlowNode } from "./mindmapUtils";

export const MINDMAP_HISTORY_MAX_STEPS = 30;

export interface MindMapSnapshot {
  nodes: WorkspaceFlowNode[];
  edges: WorkspaceFlowEdge[];
}

interface MindMapHistoryEntry {
  past: MindMapSnapshot[];
  future: MindMapSnapshot[];
}

const entries = new Map<string, MindMapHistoryEntry>();
const listeners = new Set<() => void>();

let activeWorkspacePath: string | null | undefined = undefined;
let storeVersion = 0;

function emitChange(): void {
  storeVersion += 1;
  for (const listener of listeners) {
    listener();
  }
}

function getOrCreateEntry(mapId: string): MindMapHistoryEntry {
  let entry = entries.get(mapId);
  if (!entry) {
    entry = { past: [], future: [] };
    entries.set(mapId, entry);
  }
  return entry;
}

function pushBounded(
  stack: MindMapSnapshot[],
  snapshot: MindMapSnapshot,
): MindMapSnapshot[] {
  const next =
    stack.length >= MINDMAP_HISTORY_MAX_STEPS
      ? stack.slice(stack.length - (MINDMAP_HISTORY_MAX_STEPS - 1))
      : stack.slice();
  next.push(snapshot);
  return next;
}

/**
 * Deep-clones nodes & edges while stripping transient React Flow UI flags
 * (`selected`, `dragging`, `resizing`) so restored snapshots never get stuck.
 */
export function cloneMindMapSnapshot(
  nodes: WorkspaceFlowNode[],
  edges: WorkspaceFlowEdge[],
): MindMapSnapshot {
  return {
    nodes: nodes.map((node) => {
      const {
        selected: _selected,
        dragging: _dragging,
        resizing: _resizing,
        ...restNode
      } = node;
      return {
        ...restNode,
        selected: false,
        dragging: false,
        resizing: false,
        position: {
          x: node.position.x,
          y: node.position.y,
        },
        data: {
          text: node.data.text,
          links: (node.data.links ?? []).map((link) => ({ ...link })),
        },
      };
    }),
    edges: edges.map((edge) => {
      const { selected: _selected, ...restEdge } = edge;
      return {
        ...restEdge,
        selected: false,
        data: edge.data ? { ...edge.data } : undefined,
        style: edge.style ? { ...edge.style } : undefined,
      };
    }),
  };
}

export function haveNodePositionsChanged(
  before: WorkspaceFlowNode[],
  after: WorkspaceFlowNode[],
): boolean {
  if (before.length !== after.length) {
    return true;
  }
  const beforeMap = new Map<string, { x: number; y: number }>();
  for (const node of before) {
    beforeMap.set(node.id, node.position);
  }
  for (const node of after) {
    const prevPos = beforeMap.get(node.id);
    if (
      !prevPos ||
      Math.abs(prevPos.x - node.position.x) > 0.5 ||
      Math.abs(prevPos.y - node.position.y) > 0.5
    ) {
      return true;
    }
  }
  return false;
}

export const mindMapHistoryStore = {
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

  /**
   * Initializes an empty entry ONLY if `mapId` is missing.
   * Never clears or overwrites existing session history on remount/navigation.
   */
  ensureEntry(mapId: string): void {
    if (!entries.has(mapId)) {
      entries.set(mapId, { past: [], future: [] });
    }
  },

  pushPrebuiltSnapshot(mapId: string, snapshot: MindMapSnapshot): void {
    const entry = getOrCreateEntry(mapId);
    entry.past = pushBounded(
      entry.past,
      cloneMindMapSnapshot(snapshot.nodes, snapshot.edges),
    );
    entry.future = [];
    emitChange();
  },

  pushSnapshot(
    mapId: string,
    nodes: WorkspaceFlowNode[],
    edges: WorkspaceFlowEdge[],
  ): void {
    mindMapHistoryStore.pushPrebuiltSnapshot(
      mapId,
      cloneMindMapSnapshot(nodes, edges),
    );
  },

  undo(
    mapId: string,
    currentNodes: WorkspaceFlowNode[],
    currentEdges: WorkspaceFlowEdge[],
  ): MindMapSnapshot | null {
    const entry = entries.get(mapId);
    if (!entry || entry.past.length === 0) {
      return null;
    }
    const previous = entry.past[entry.past.length - 1];
    entry.past = entry.past.slice(0, -1);
    entry.future = pushBounded(
      entry.future,
      cloneMindMapSnapshot(currentNodes, currentEdges),
    );
    emitChange();
    return cloneMindMapSnapshot(previous.nodes, previous.edges);
  },

  redo(
    mapId: string,
    currentNodes: WorkspaceFlowNode[],
    currentEdges: WorkspaceFlowEdge[],
  ): MindMapSnapshot | null {
    const entry = entries.get(mapId);
    if (!entry || entry.future.length === 0) {
      return null;
    }
    const next = entry.future[entry.future.length - 1];
    entry.future = entry.future.slice(0, -1);
    entry.past = pushBounded(
      entry.past,
      cloneMindMapSnapshot(currentNodes, currentEdges),
    );
    emitChange();
    return cloneMindMapSnapshot(next.nodes, next.edges);
  },

  clearMap(mapId: string): void {
    if (entries.delete(mapId)) {
      emitChange();
    }
  },

  canUndo(mapId: string): boolean {
    const entry = entries.get(mapId);
    return Boolean(entry && entry.past.length > 0);
  },

  canRedo(mapId: string): boolean {
    const entry = entries.get(mapId);
    return Boolean(entry && entry.future.length > 0);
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

export function useMindMapHistory(
  mapId: string,
  workspacePath: string | null,
) {
  useEffect(() => {
    mindMapHistoryStore.syncWorkspacePath(workspacePath);
  }, [workspacePath]);

  useEffect(() => {
    mindMapHistoryStore.ensureEntry(mapId);
  }, [mapId]);

  useSyncExternalStore(
    mindMapHistoryStore.subscribe,
    mindMapHistoryStore.getVersion,
    mindMapHistoryStore.getVersion,
  );

  const canUndo = mindMapHistoryStore.canUndo(mapId);
  const canRedo = mindMapHistoryStore.canRedo(mapId);

  const pushPrebuiltSnapshot = useCallback(
    (snapshot: MindMapSnapshot) => {
      mindMapHistoryStore.pushPrebuiltSnapshot(mapId, snapshot);
    },
    [mapId],
  );

  const pushSnapshot = useCallback(
    (nodes: WorkspaceFlowNode[], edges: WorkspaceFlowEdge[]) => {
      mindMapHistoryStore.pushSnapshot(mapId, nodes, edges);
    },
    [mapId],
  );

  const undo = useCallback(
    (
      currentNodes: WorkspaceFlowNode[],
      currentEdges: WorkspaceFlowEdge[],
    ): MindMapSnapshot | null => {
      return mindMapHistoryStore.undo(mapId, currentNodes, currentEdges);
    },
    [mapId],
  );

  const redo = useCallback(
    (
      currentNodes: WorkspaceFlowNode[],
      currentEdges: WorkspaceFlowEdge[],
    ): MindMapSnapshot | null => {
      return mindMapHistoryStore.redo(mapId, currentNodes, currentEdges);
    },
    [mapId],
  );

  const clearMap = useCallback(() => {
    mindMapHistoryStore.clearMap(mapId);
  }, [mapId]);

  return {
    canUndo,
    canRedo,
    pushSnapshot,
    pushPrebuiltSnapshot,
    undo,
    redo,
    clearMap,
  };
}
