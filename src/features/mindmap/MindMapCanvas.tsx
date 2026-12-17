import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  addEdge,
  Background,
  BackgroundVariant,
  ConnectionMode,
  Panel,
  ReactFlow,
  type Connection,
  type OnEdgesChange,
  type OnNodesChange,
  type ReactFlowInstance,
  type Viewport,
} from "@xyflow/react";
import {
  AlertCircle,
  Maximize2,
  Minus,
  MoveHorizontal,
  MoveVertical,
  Plus,
  Redo2,
  Undo2,
} from "lucide-react";
import { BentoTopBarBeforeRefresh } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ExternalModificationError,
  registerBeforeCloseFlusher,
  useWorkspace,
  type CrossLinkRef,
  type MindMapDocument,
  type MindMapEdgeLineStyle,
  type MindMapEdgeVariant,
} from "@/core/storage";
import { registerBeforeLinkNavigateFlusher } from "@/features/links";
import { EdgeInspectorPanel } from "./EdgeInspectorPanel";
import { cn } from "@/lib/utils";
import { applyDagreLayout } from "./layoutUtils";
import { MindMapNodeProvider } from "./MindMapNodeContext";
import {
  clampNodeText,
  createFlowEdge,
  createFlowNode,
  getEdgeStyleProps,
  MINDMAP_EDGE_LABEL_MAX_CHARS,
  normalizeEdgeLineStyle,
  normalizeEdgeVariant,
  toFlowEdges,
  toFlowNodes,
  toStoredEdges,
  toStoredNodes,
  type WorkspaceFlowEdge,
  type WorkspaceFlowNode,
} from "./mindmapUtils";
import { WorkspaceMindNode } from "./WorkspaceMindNode";
import {
  cloneMindMapSnapshot,
  haveNodePositionsChanged,
  useMindMapHistory,
  type MindMapSnapshot,
} from "./mindMapHistoryStore";

const NODE_TYPES = {
  workspaceMindNode: WorkspaceMindNode,
} as const;

const PRO_OPTIONS = { hideAttribution: true } as const;
const DELETE_KEY_CODE = ["Backspace", "Delete"];

const AUTOSAVE_DELAY_MS = 500;
const EDGE_LABEL_COALESCE_MS = 600;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  return Boolean(target.closest('[contenteditable="true"], [role="textbox"]'));
}

interface MindMapCanvasProps {
  mindMapId: string;
  mapTitle: string;
  onRenameMap: () => void;
  onBackToList: () => void;
}

export function MindMapCanvas({
  mindMapId,
  mapTitle,
  onRenameMap,
  onBackToList,
}: MindMapCanvasProps) {
  const {
    storage,
    workspacePath,
    focusCheckVersion,
    reportExternalFileRefresh,
  } = useWorkspace();
  const {
    canUndo,
    canRedo,
    pushSnapshot,
    pushPrebuiltSnapshot,
    undo: undoHistory,
    redo: redoHistory,
    clearMap: clearHistory,
  } = useMindMapHistory(mindMapId, workspacePath);

  const [nodes, setNodes] = useState<WorkspaceFlowNode[]>([]);
  const [edges, setEdges] = useState<WorkspaceFlowEdge[]>([]);
  const [initialViewport, setInitialViewport] = useState<Viewport>({
    x: 0,
    y: 0,
    zoom: 1,
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const isLoadedRef = useRef(false);
  isLoadedRef.current = isLoaded;
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [activeStripTool, setActiveStripTool] = useState<
    "add" | "LR" | "TB" | null
  >(null);
  const [externalConflict, setExternalConflict] = useState<{
    doc: MindMapDocument | null;
    deleted: boolean;
    mtimeMs: number | null;
  } | null>(null);

  const rfInstanceRef = useRef<ReactFlowInstance<
    WorkspaceFlowNode,
    WorkspaceFlowEdge
  > | null>(null);
  const mapTitleRef = useRef(mapTitle);
  const nodesRef = useRef<WorkspaceFlowNode[]>([]);
  const edgesRef = useRef<WorkspaceFlowEdge[]>([]);
  const viewportRef = useRef<Viewport>({ x: 0, y: 0, zoom: 1 });
  const debounceTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<boolean>(false);
  const saveSeqRef = useRef(0);
  const inflightSaveRef = useRef<Promise<unknown> | null>(null);
  const loadedMtimeRef = useRef<number | null>(null);
  const loadedUpdatedAtRef = useRef<string | null>(null);
  const externalConflictRef = useRef(externalConflict);
  externalConflictRef.current = externalConflict;
  const lastHandledSyncVersionRef = useRef(focusCheckVersion);
  const suppressViewportSaveUntilRef = useRef(0);
  const editingNodeIdRef = useRef<string | null>(null);
  const editingListenersRef = useRef(new Set<() => void>());
  const dragStartSnapshotRef = useRef<MindMapSnapshot | null>(null);

  const getEditingNodeId = useCallback(() => editingNodeIdRef.current, []);

  const subscribeEditingNode = useCallback((listener: () => void) => {
    editingListenersRef.current.add(listener);
    return () => {
      editingListenersRef.current.delete(listener);
    };
  }, []);

  const setEditingNodeId = useCallback((nextId: string | null) => {
    if (editingNodeIdRef.current === nextId) {
      return;
    }
    editingNodeIdRef.current = nextId;
    for (const listener of editingListenersRef.current) {
      listener();
    }
  }, []);
  const deleteBatchPushedRef = useRef<boolean>(false);
  const lastEdgeLabelEditRef = useRef<{
    edgeId: string;
    timestamp: number;
  } | null>(null);

  mapTitleRef.current = mapTitle;
  nodesRef.current = nodes;
  edgesRef.current = edges;

  const flushSave = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (!pendingSaveRef.current) {
      return;
    }
    pendingSaveRef.current = false;
    const seq = saveSeqRef.current;
    setSaveState("saving");
    setSaveError(null);
    try {
      const savePromise = storage.saveMindMapState(
        mindMapId,
        {
          nodes: toStoredNodes(nodesRef.current),
          edges: toStoredEdges(edgesRef.current),
          viewport: viewportRef.current,
        },
        loadedMtimeRef.current,
      );
      inflightSaveRef.current = savePromise;
      const savedDoc = await savePromise;
      if (savedDoc) {
        loadedUpdatedAtRef.current = savedDoc.updatedAt;
        const mapPath = await storage.getMindMapPath(mindMapId);
        loadedMtimeRef.current = storage.getLastKnownFileMtime(mapPath);
      }
      if (saveSeqRef.current === seq && !pendingSaveRef.current) {
        setSaveState("saved");
      }
    } catch (err) {
      if (err instanceof ExternalModificationError) {
        // File changed on disk after it was loaded: never overwrite, show conflict.
        pendingSaveRef.current = true;
        let conflict: {
          doc: MindMapDocument | null;
          deleted: boolean;
          mtimeMs: number | null;
        };
        try {
          const { doc, mtimeMs } =
            await storage.readMindMapAfterPendingSavesWithMeta(mindMapId);
          conflict = { doc, deleted: doc === null, mtimeMs };
        } catch {
          conflict = { doc: null, deleted: false, mtimeMs: null };
        }
        setSaveState("idle");
        setExternalConflict(conflict);
        return;
      }
      pendingSaveRef.current = true;
      setSaveState("error");
      setSaveError(
        err instanceof Error
          ? err.message
          : "Zihin haritası kaydedilemedi.",
      );
    }
  }, [mindMapId, storage]);

  const scheduleSave = useCallback(() => {
    pendingSaveRef.current = true;
    saveSeqRef.current += 1;
    setSaveError(null);
    if (externalConflictRef.current !== null) {
      // Conflict banner is active: keep the edit pending but never auto-save.
      return;
    }
    setSaveState("saving");
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      void flushSave();
    }, AUTOSAVE_DELAY_MS);
  }, [flushSave]);

  // Load map document once per mount (component is keyed by mindMapId).
  // Never depend on metadata/index so auto-save updatedAt writes do not reload or clear selection.
  useEffect(() => {
    let cancelled = false;
    setIsLoaded(false);
    setLoadError(null);
    setSaveError(null);
    setSelectedEdgeId(null);
    setEditingNodeId(null);
    pendingSaveRef.current = false;
    loadedMtimeRef.current = null;
    loadedUpdatedAtRef.current = null;
    setExternalConflict(null);
    dragStartSnapshotRef.current = null;
    lastEdgeLabelEditRef.current = null;

    void (async () => {
      try {
        const { doc, mtimeMs } =
          await storage.readMindMapAfterPendingSavesWithMeta(mindMapId);
        if (cancelled) return;

        if (doc) {
          loadedMtimeRef.current = mtimeMs;
          loadedUpdatedAtRef.current = doc.updatedAt;
          const loadedNodes = toFlowNodes(doc.nodes);
          const loadedEdges = toFlowEdges(doc.edges);
          nodesRef.current = loadedNodes;
          edgesRef.current = loadedEdges;
          viewportRef.current = doc.viewport;
          setNodes(loadedNodes);
          setEdges(loadedEdges);
          setInitialViewport(doc.viewport);
          setIsLoaded(true);
        } else {
          const fallbackNode = createFlowNode(
            { x: 0, y: 0 },
            mapTitleRef.current || "Adsız Harita",
          );
          const fallbackNodes = [fallbackNode];
          nodesRef.current = fallbackNodes;
          edgesRef.current = [];
          viewportRef.current = { x: 0, y: 0, zoom: 1 };
          setNodes(fallbackNodes);
          setEdges([]);
          setInitialViewport({ x: 0, y: 0, zoom: 1 });
          setIsLoaded(true);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Zihin haritası yüklenirken hata oluştu.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mindMapId, storage]);

  // External sync guard: check active mind map on focus / manual refresh
  useEffect(() => {
    if (
      focusCheckVersion === 0 ||
      focusCheckVersion === lastHandledSyncVersionRef.current
    ) {
      return;
    }
    lastHandledSyncVersionRef.current = focusCheckVersion;
    if (!isLoaded) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const res = await storage.checkMindMapExternalUpdate(
          mindMapId,
          loadedMtimeRef.current,
          loadedUpdatedAtRef.current,
        );
        if (cancelled || !res.changed) {
          return;
        }

        if (!pendingSaveRef.current && externalConflictRef.current === null) {
          if (res.deleted) {
            setLoadError("Bu zihin haritası diskte harici olarak silindi.");
            reportExternalFileRefresh("Harici değişiklik algılandı");
            return;
          }
          if (res.doc) {
            loadedMtimeRef.current = res.mtimeMs;
            loadedUpdatedAtRef.current = res.doc.updatedAt;
            const nextNodes = toFlowNodes(res.doc.nodes);
            const nextEdges = toFlowEdges(res.doc.edges);
            nodesRef.current = nextNodes;
            edgesRef.current = nextEdges;
            viewportRef.current = res.doc.viewport;
            setNodes(nextNodes);
            setEdges(nextEdges);
            setSelectedEdgeId(null);
            setEditingNodeId(null);
            clearHistory();
            suppressViewportSaveUntilRef.current = Date.now() + 250;
            void rfInstanceRef.current?.setViewport(res.doc.viewport);
            setSaveState("idle");
            setExternalConflict(null);
            reportExternalFileRefresh("Zihin haritası diskten yenilendi");
          }
          return;
        }

        if (debounceTimerRef.current !== null) {
          window.clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = null;
        }
        setSaveState("idle");
        setExternalConflict({
          doc: res.doc,
          deleted: res.deleted,
          mtimeMs: res.mtimeMs,
        });
      } catch {
        // Ignore transient sync check errors
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    clearHistory,
    focusCheckVersion,
    isLoaded,
    mindMapId,
    reportExternalFileRefresh,
    storage,
  ]);

  // Flush pending save before desktop window close or cross-link navigation.
  useEffect(() => {
    const flushForCloseOrNav = async () => {
      if (externalConflictRef.current !== null) {
        return;
      }
      await flushSave();
      if (inflightSaveRef.current) {
        await inflightSaveRef.current.catch(() => undefined);
      }
    };
    const unregisterClose = registerBeforeCloseFlusher(flushForCloseOrNav);
    const unregisterLink = registerBeforeLinkNavigateFlusher(() => {
      void flushForCloseOrNav();
    });
    return () => {
      unregisterClose();
      unregisterLink();
    };
  }, [flushSave]);

  // Flush any pending 500ms debounced save on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (externalConflictRef.current !== null) {
        return;
      }
      if (pendingSaveRef.current) {
        pendingSaveRef.current = false;
        void storage
          .saveMindMapState(
            mindMapId,
            {
              nodes: toStoredNodes(nodesRef.current),
              edges: toStoredEdges(edgesRef.current),
              viewport: viewportRef.current,
            },
            loadedMtimeRef.current,
          )
          .catch(() => undefined);
      }
    };
  }, [mindMapId, storage]);

  const pushDeleteBatchSnapshot = useCallback(
    (prevNodes: WorkspaceFlowNode[], prevEdges: WorkspaceFlowEdge[]) => {
      if (deleteBatchPushedRef.current) {
        return;
      }
      deleteBatchPushedRef.current = true;
      lastEdgeLabelEditRef.current = null;
      pushSnapshot(prevNodes, prevEdges);
      queueMicrotask(() => {
        deleteBatchPushedRef.current = false;
      });
    },
    [pushSnapshot],
  );

  const handleNodesChange = useCallback<OnNodesChange<WorkspaceFlowNode>>(
    (changes) => {
      const prevNodes = nodesRef.current;
      const nextNodes = changes.applyTo(prevNodes);
      const hasRemovedNode = changes.getByType("remove").length > 0;
      if (hasRemovedNode) {
        pushDeleteBatchSnapshot(prevNodes, edgesRef.current);
      }

      nodesRef.current = nextNodes;
      setNodes(nextNodes);

      const hasStructuralChange =
        hasRemovedNode ||
        changes.getByType("add").length > 0 ||
        changes.getByType("replace").length > 0;
      if (hasStructuralChange) {
        scheduleSave();
      }
    },
    [pushDeleteBatchSnapshot, scheduleSave],
  );

  const handleEdgesChange = useCallback<OnEdgesChange<WorkspaceFlowEdge>>(
    (changes) => {
      const prevEdges = edgesRef.current;
      const nextEdges = changes.applyTo(prevEdges);
      const hasRemovedEdge = changes.getByType("remove").length > 0;
      if (hasRemovedEdge) {
        pushDeleteBatchSnapshot(nodesRef.current, prevEdges);
      }

      edgesRef.current = nextEdges;
      setEdges(nextEdges);

      const newlySelected = nextEdges.find((e) => e.selected);
      if (newlySelected) {
        setSelectedEdgeId(newlySelected.id);
      } else {
        setSelectedEdgeId((prev) =>
          prev && nextEdges.some((e) => e.id === prev) ? prev : null,
        );
      }

      const hasStructuralChange =
        hasRemovedEdge ||
        changes.getByType("add").length > 0 ||
        changes.getByType("replace").length > 0;
      if (hasStructuralChange) {
        scheduleSave();
      }
    },
    [pushDeleteBatchSnapshot, scheduleSave],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) {
        return;
      }
      pushSnapshot(nodesRef.current, edgesRef.current);
      lastEdgeLabelEditRef.current = null;
      const newEdge = createFlowEdge({
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle,
        targetHandle: connection.targetHandle,
      });
      const nextEdges = addEdge(newEdge, edgesRef.current);
      edgesRef.current = nextEdges;
      setEdges(nextEdges);
      scheduleSave();
    },
    [pushSnapshot, scheduleSave],
  );

  const updateNodeText = useCallback(
    (nodeId: string, nextText: string) => {
      const clamped = clampNodeText(nextText);
      const currentNode = nodesRef.current.find((n) => n.id === nodeId);
      if (!currentNode || currentNode.data.text === clamped) {
        return;
      }
      pushSnapshot(nodesRef.current, edgesRef.current);
      lastEdgeLabelEditRef.current = null;
      const nextNodes = nodesRef.current.map((node) =>
        node.id === nodeId
          ? { ...node, data: { ...node.data, text: clamped } }
          : node,
      );
      nodesRef.current = nextNodes;
      setNodes(nextNodes);
      scheduleSave();
    },
    [pushSnapshot, scheduleSave],
  );

  const addNodeLink = useCallback(
    (nodeId: string, link: CrossLinkRef) => {
      const currentNode = nodesRef.current.find((n) => n.id === nodeId);
      if (!currentNode) {
        return;
      }
      const existing = currentNode.data.links ?? [];
      const alreadyExists = existing.some(
        (item) =>
          item.targetType === link.targetType &&
          item.targetId === link.targetId,
      );
      if (alreadyExists) {
        return;
      }
      pushSnapshot(nodesRef.current, edgesRef.current);
      lastEdgeLabelEditRef.current = null;
      const nextNodes = nodesRef.current.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              data: { ...node.data, links: [...existing, link] },
            }
          : node,
      );
      nodesRef.current = nextNodes;
      setNodes(nextNodes);
      scheduleSave();
    },
    [pushSnapshot, scheduleSave],
  );

  const removeNodeLink = useCallback(
    (nodeId: string, link: CrossLinkRef) => {
      const currentNode = nodesRef.current.find((n) => n.id === nodeId);
      if (!currentNode) {
        return;
      }
      const existing = currentNode.data.links ?? [];
      const nextLinks = existing.filter(
        (item) =>
          !(
            item.targetType === link.targetType &&
            item.targetId === link.targetId
          ),
      );
      if (nextLinks.length === existing.length) {
        return;
      }
      pushSnapshot(nodesRef.current, edgesRef.current);
      lastEdgeLabelEditRef.current = null;
      const nextNodes = nodesRef.current.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              data: { ...node.data, links: nextLinks },
            }
          : node,
      );
      nodesRef.current = nextNodes;
      setNodes(nextNodes);
      scheduleSave();
    },
    [pushSnapshot, scheduleSave],
  );

  const addChildNode = useCallback(
    (sourceNodeId: string) => {
      const source = nodesRef.current.find((n) => n.id === sourceNodeId);
      if (!source) {
        return;
      }
      pushSnapshot(nodesRef.current, edgesRef.current);
      lastEdgeLabelEditRef.current = null;
      const siblingCount = edgesRef.current.filter(
        (e) => e.source === sourceNodeId,
      ).length;
      const newNode = createFlowNode(
        {
          x: source.position.x + 310,
          y: source.position.y + siblingCount * 100,
        },
        "",
      );
      const newEdge = createFlowEdge({
        source: sourceNodeId,
        target: newNode.id,
        sourceHandle: "right",
        targetHandle: "left",
      });

      const nextNodes = [
        ...nodesRef.current.map((n) => ({ ...n, selected: false })),
        { ...newNode, selected: true },
      ];
      const nextEdges = [...edgesRef.current, newEdge];
      nodesRef.current = nextNodes;
      edgesRef.current = nextEdges;
      setNodes(nextNodes);
      setEdges(nextEdges);
      setSelectedEdgeId(null);
      setEditingNodeId(newNode.id);
      scheduleSave();
    },
    [pushSnapshot, scheduleSave],
  );

  const deleteNode = useCallback(
    (nodeId: string) => {
      if (!nodesRef.current.some((n) => n.id === nodeId)) {
        return;
      }
      pushSnapshot(nodesRef.current, edgesRef.current);
      lastEdgeLabelEditRef.current = null;
      const nextNodes = nodesRef.current.filter((n) => n.id !== nodeId);
      const nextEdges = edgesRef.current.filter(
        (e) => e.source !== nodeId && e.target !== nodeId,
      );
      nodesRef.current = nextNodes;
      edgesRef.current = nextEdges;
      setNodes(nextNodes);
      setEdges(nextEdges);
      setSelectedEdgeId((prev) =>
        prev && nextEdges.some((e) => e.id === prev) ? prev : null,
      );
      if (editingNodeIdRef.current === nodeId) {
        setEditingNodeId(null);
      }
      scheduleSave();
    },
    [pushSnapshot, scheduleSave, setEditingNodeId],
  );

  const handleAddStandaloneNode = useCallback(() => {
    pushSnapshot(nodesRef.current, edgesRef.current);
    lastEdgeLabelEditRef.current = null;
    const instance = rfInstanceRef.current;
    let position = { x: 80, y: 80 };

    if (instance) {
      const center = instance.screenToFlowPosition({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      });
      const offset = (nodesRef.current.length % 5) * 24;
      position = {
        x: Math.round(center.x - 120 + offset),
        y: Math.round(center.y - 40 + offset),
      };
    }

    const newNode = createFlowNode(position, "");
    const nextNodes = [
      ...nodesRef.current.map((n) => ({ ...n, selected: false })),
      { ...newNode, selected: true },
    ];
    nodesRef.current = nextNodes;
    setNodes(nextNodes);
    setSelectedEdgeId(null);
    setEditingNodeId(newNode.id);
    setActiveStripTool("add");
    scheduleSave();
  }, [pushSnapshot, scheduleSave, setEditingNodeId]);

  const handleApplyLayout = useCallback(
    (direction: "LR" | "TB") => {
      if (nodesRef.current.length === 0) {
        return;
      }
      pushSnapshot(nodesRef.current, edgesRef.current);
      lastEdgeLabelEditRef.current = null;
      const laidOut = applyDagreLayout(
        nodesRef.current,
        edgesRef.current,
        direction,
      );
      nodesRef.current = laidOut.nodes;
      edgesRef.current = laidOut.edges;
      setNodes(laidOut.nodes);
      setEdges(laidOut.edges);
      setActiveStripTool(direction);
      scheduleSave();
      window.requestAnimationFrame(() => {
        void rfInstanceRef.current?.fitView({ padding: 0.18, duration: 180 });
      });
    },
    [pushSnapshot, scheduleSave],
  );

  const handleUpdateEdge = useCallback(
    (
      edgeId: string,
      patch: {
        type?: MindMapEdgeVariant;
        lineStyle?: MindMapEdgeLineStyle;
        label?: string;
      },
    ) => {
      const targetEdge = edgesRef.current.find((edge) => edge.id === edgeId);
      if (!targetEdge) {
        return;
      }
      const prevType = normalizeEdgeVariant(targetEdge.type);
      const prevLineStyle = normalizeEdgeLineStyle(targetEdge.data?.lineStyle);
      const prevLabel =
        typeof targetEdge.label === "string" && targetEdge.label.length > 0
          ? targetEdge.label
          : undefined;

      const nextType =
        patch.type !== undefined ? normalizeEdgeVariant(patch.type) : prevType;
      const nextLineStyle =
        patch.lineStyle !== undefined
          ? normalizeEdgeLineStyle(patch.lineStyle)
          : prevLineStyle;
      const rawNextLabel =
        patch.label !== undefined
          ? patch.label.slice(0, MINDMAP_EDGE_LABEL_MAX_CHARS)
          : prevLabel;
      const nextLabel =
        typeof rawNextLabel === "string" && rawNextLabel.length > 0
          ? rawNextLabel
          : undefined;

      if (
        nextType === prevType &&
        nextLineStyle === prevLineStyle &&
        nextLabel === prevLabel
      ) {
        return;
      }

      const isLabelOnly =
        patch.label !== undefined &&
        patch.type === undefined &&
        patch.lineStyle === undefined;
      if (isLabelOnly) {
        const now = Date.now();
        const prevEdit = lastEdgeLabelEditRef.current;
        const shouldCoalesce =
          prevEdit !== null &&
          prevEdit.edgeId === edgeId &&
          now - prevEdit.timestamp < EDGE_LABEL_COALESCE_MS;
        if (!shouldCoalesce) {
          pushSnapshot(nodesRef.current, edgesRef.current);
        }
        lastEdgeLabelEditRef.current = { edgeId, timestamp: now };
      } else {
        pushSnapshot(nodesRef.current, edgesRef.current);
        lastEdgeLabelEditRef.current = null;
      }

      const nextEdges = edgesRef.current.map((edge) => {
        if (edge.id !== edgeId) {
          return edge;
        }
        return {
          ...edge,
          type: nextType,
          label: nextLabel,
          data: { ...edge.data, lineStyle: nextLineStyle },
          ...getEdgeStyleProps(nextLineStyle),
        };
      });
      edgesRef.current = nextEdges;
      setEdges(nextEdges);
      scheduleSave();
    },
    [pushSnapshot, scheduleSave],
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      if (!edgesRef.current.some((e) => e.id === edgeId)) {
        return;
      }
      pushSnapshot(nodesRef.current, edgesRef.current);
      lastEdgeLabelEditRef.current = null;
      const nextEdges = edgesRef.current.filter((e) => e.id !== edgeId);
      edgesRef.current = nextEdges;
      setEdges(nextEdges);
      setSelectedEdgeId((prev) => (prev === edgeId ? null : prev));
      scheduleSave();
    },
    [pushSnapshot, scheduleSave],
  );

  const handleUndo = useCallback(() => {
    if (!isLoadedRef.current) {
      return;
    }
    const restored = undoHistory(nodesRef.current, edgesRef.current);
    if (!restored) {
      return;
    }
    lastEdgeLabelEditRef.current = null;
    dragStartSnapshotRef.current = null;
    nodesRef.current = restored.nodes;
    edgesRef.current = restored.edges;
    setNodes(restored.nodes);
    setEdges(restored.edges);
    setSelectedEdgeId((prev) =>
      prev && restored.edges.some((e) => e.id === prev) ? prev : null,
    );
    if (
      editingNodeIdRef.current &&
      !restored.nodes.some((n) => n.id === editingNodeIdRef.current)
    ) {
      setEditingNodeId(null);
    }
    scheduleSave();
  }, [scheduleSave, setEditingNodeId, undoHistory]);

  const handleRedo = useCallback(() => {
    if (!isLoadedRef.current) {
      return;
    }
    const restored = redoHistory(nodesRef.current, edgesRef.current);
    if (!restored) {
      return;
    }
    lastEdgeLabelEditRef.current = null;
    dragStartSnapshotRef.current = null;
    nodesRef.current = restored.nodes;
    edgesRef.current = restored.edges;
    setNodes(restored.nodes);
    setEdges(restored.edges);
    setSelectedEdgeId((prev) =>
      prev && restored.edges.some((e) => e.id === prev) ? prev : null,
    );
    if (
      editingNodeIdRef.current &&
      !restored.nodes.some((n) => n.id === editingNodeIdRef.current)
    ) {
      setEditingNodeId(null);
    }
    scheduleSave();
  }, [redoHistory, scheduleSave, setEditingNodeId]);

  // Global keyboard undo/redo with strict Focus & Dialog Guard
  useEffect(() => {
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isLoadedRef.current) {
        return;
      }
      if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        return;
      }
      const key = event.key.toLowerCase();
      const isUndo =
        !event.shiftKey && (event.code === "KeyZ" || key === "z");
      const isRedo =
        (event.shiftKey && (event.code === "KeyZ" || key === "z")) ||
        (!event.shiftKey && (event.code === "KeyY" || key === "y"));
      if (!isUndo && !isRedo) {
        return;
      }
      if (
        typeof document !== "undefined" &&
        document.querySelector('[role="dialog"], [role="alertdialog"]')
      ) {
        return;
      }
      if (
        isEditableTarget(event.target) ||
        isEditableTarget(document.activeElement)
      ) {
        return;
      }
      event.preventDefault();
      if (isUndo) {
        handleUndo();
      } else {
        handleRedo();
      }
    };

    window.addEventListener("keydown", onWindowKeyDown);
    return () => {
      window.removeEventListener("keydown", onWindowKeyDown);
    };
  }, [handleRedo, handleUndo]);

  const handleCanvasKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (isEditableTarget(event.target)) {
      return;
    }

    if (event.key === "Escape") {
      setSelectedEdgeId(null);
      setEditingNodeId(null);
      if (nodesRef.current.some((n) => n.selected)) {
        const clearedNodes = nodesRef.current.map((n) =>
          n.selected ? { ...n, selected: false } : n,
        );
        nodesRef.current = clearedNodes;
        setNodes(clearedNodes);
      }
      if (edgesRef.current.some((e) => e.selected)) {
        const clearedEdges = edgesRef.current.map((e) =>
          e.selected ? { ...e, selected: false } : e,
        );
        edgesRef.current = clearedEdges;
        setEdges(clearedEdges);
      }
      return;
    }

    const selectedNodes = nodesRef.current.filter((n) => n.selected);
    if (selectedNodes.length === 1) {
      const activeNode = selectedNodes[0];
      if (event.key === "Tab") {
        event.preventDefault();
        addChildNode(activeNode.id);
      } else if (event.key === "Enter") {
        event.preventDefault();
        setEditingNodeId(activeNode.id);
      }
    }
  };

  const nodeActions = useMemo(
    () => ({
      updateNodeText,
      addNodeLink,
      removeNodeLink,
      addChildNode,
      deleteNode,
      getEditingNodeId,
      subscribeEditingNode,
      setEditingNodeId,
    }),
    [
      updateNodeText,
      addNodeLink,
      removeNodeLink,
      addChildNode,
      deleteNode,
      getEditingNodeId,
      subscribeEditingNode,
      setEditingNodeId,
    ],
  );

  const selectedEdge = useMemo(
    () => edges.find((edge) => edge.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId],
  );

  if (loadError) {
    return (
      <div className="flex h-full flex-1 flex-col items-center justify-center rounded-2xl border border-bento-border bg-bento-canvas p-6 text-center">
        <p className="text-sm font-medium text-destructive">{loadError}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBackToList}
          className="mt-3 rounded-xl min-[900px]:hidden"
        >
          Haritalara Dön
        </Button>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:gap-3"
      onKeyDown={handleCanvasKeyDown}
    >
      {/* Top-Right Floating Capsule Status: Map Title · Kaydedildi */}
      <BentoTopBarBeforeRefresh>
        <div className="hidden items-center gap-1.5 px-1.5 text-[12px] text-muted-foreground sm:inline-flex">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onRenameMap}
                className="max-w-[140px] truncate rounded-md px-1 py-0.5 font-medium text-foreground transition-colors hover:bg-accent"
              >
                {mapTitle}
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              Haritayı yeniden adlandır
            </TooltipContent>
          </Tooltip>
          <span aria-hidden="true" className="text-subtle-foreground">
            ·
          </span>
          <span
            aria-live="polite"
            className={cn(
              "font-mono text-[11px]",
              externalConflict !== null
                ? "text-[var(--editor-text-amber)]"
                : saveState === "error"
                  ? "text-destructive"
                  : "text-subtle-foreground",
            )}
          >
            {externalConflict !== null
              ? "Çakışma"
              : saveState === "error"
                ? "Kaydedilemedi"
                : saveState === "saving"
                  ? "Kaydediliyor..."
                  : "Kaydedildi"}
          </span>
        </div>
      </BentoTopBarBeforeRefresh>

      {/* Left Vertical Floating Strip: Undo/Redo, Add Node, Layout, Zoom */}
      <aside
        role="toolbar"
        aria-label="Zihin haritası araç çubuğu"
        aria-orientation="vertical"
        className="flex shrink-0 items-center gap-1 overflow-x-auto rounded-2xl border border-bento-border bg-bento-panel px-2 py-1.5 sm:w-[46px] sm:flex-col sm:overflow-x-hidden sm:overflow-y-auto sm:px-0 sm:py-2.5"
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              disabled={!canUndo}
              onClick={handleUndo}
              aria-label="Geri Al"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35 sm:h-8 sm:w-8"
            >
              <Undo2 className="h-[15px] w-[15px]" strokeWidth={1.5} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Geri Al (Ctrl+Z)
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              disabled={!canRedo}
              onClick={handleRedo}
              aria-label="Yinele"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35 sm:h-8 sm:w-8"
            >
              <Redo2 className="h-[15px] w-[15px]" strokeWidth={1.5} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Yinele (Ctrl+Y)
          </TooltipContent>
        </Tooltip>

        <span
          aria-hidden="true"
          className="h-4 w-px shrink-0 bg-bento-border sm:my-0.5 sm:h-px sm:w-5"
        />

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={handleAddStandaloneNode}
              aria-label="Düğüm Ekle"
              aria-pressed={activeStripTool === "add"}
              data-active={activeStripTool === "add" ? "true" : "false"}
              className={cn(
                "workspace-glow-pill inline-flex shrink-0 items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:w-8 sm:flex-col sm:px-0 sm:py-2",
                activeStripTool === "add"
                  ? "bg-accent-soft text-primary"
                  : "text-foreground hover:bg-accent-soft hover:text-primary",
              )}
            >
              <Plus className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={1.75} />
              <span className="sm:[writing-mode:vertical-rl]">Düğüm Ekle</span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Yeni Düğüm Ekle
          </TooltipContent>
        </Tooltip>

        <span
          aria-hidden="true"
          className="h-4 w-px shrink-0 bg-bento-border sm:my-0.5 sm:h-px sm:w-5"
        />

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => handleApplyLayout("LR")}
              aria-label="Yatay Hizala"
              aria-pressed={activeStripTool === "LR"}
              data-active={activeStripTool === "LR" ? "true" : "false"}
              className={cn(
                "workspace-glow-pill inline-flex shrink-0 items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:w-8 sm:flex-col sm:px-0 sm:py-2",
                activeStripTool === "LR"
                  ? "bg-accent-soft text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <MoveHorizontal className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              <span className="sm:[writing-mode:vertical-rl]">Yatay Hizala</span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Soldan sağa otomatik hizala
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => handleApplyLayout("TB")}
              aria-label="Dikey Hizala"
              aria-pressed={activeStripTool === "TB"}
              data-active={activeStripTool === "TB" ? "true" : "false"}
              className={cn(
                "workspace-glow-pill inline-flex shrink-0 items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:w-8 sm:flex-col sm:px-0 sm:py-2",
                activeStripTool === "TB"
                  ? "bg-accent-soft text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <MoveVertical className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              <span className="sm:[writing-mode:vertical-rl]">Dikey Hizala</span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Yukarıdan aşağıya otomatik hizala
          </TooltipContent>
        </Tooltip>

        <span
          aria-hidden="true"
          className="h-4 w-px shrink-0 bg-bento-border sm:my-0.5 sm:h-px sm:w-5"
        />

        <div className="flex shrink-0 items-center gap-0.5 sm:mt-auto sm:flex-col">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Yakınlaştır"
                onClick={() => void rfInstanceRef.current?.zoomIn()}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground sm:h-8 sm:w-8"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              Yakınlaştır
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Uzaklaştır"
                onClick={() => void rfInstanceRef.current?.zoomOut()}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground sm:h-8 sm:w-8"
              >
                <Minus className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              Uzaklaştır
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Ekrana sığdır"
                onClick={() =>
                  void rfInstanceRef.current?.fitView({
                    padding: 0.18,
                    duration: 180,
                  })
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground sm:h-8 sm:w-8"
              >
                <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              Ekrana Sığdır
            </TooltipContent>
          </Tooltip>
        </div>
      </aside>

      {/* Center Bento Mind Map Canvas Card */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-bento-border bg-bento-canvas">
        {/* External Sync Conflict Banner */}
        {externalConflict && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-bento-border bg-bento-panel px-4 py-2 text-xs"
          >
            <div className="flex min-w-0 items-center gap-2 text-foreground">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-[var(--editor-text-amber)]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>
                {externalConflict.deleted
                  ? "Bu zihin haritası diskte harici olarak silindi. Yerel değişiklikler henüz yazılmadı."
                  : "Bu zihin haritası diskte harici olarak güncellendi. Yeni verinin üzerine yazılmadı."}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {!externalConflict.deleted && externalConflict.doc && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    const externalDoc = externalConflict.doc;
                    if (!externalDoc) return;
                    if (debounceTimerRef.current !== null) {
                      window.clearTimeout(debounceTimerRef.current);
                      debounceTimerRef.current = null;
                    }
                    pendingSaveRef.current = false;
                    loadedMtimeRef.current = externalConflict.mtimeMs;
                    loadedUpdatedAtRef.current = externalDoc.updatedAt;
                    const nextNodes = toFlowNodes(externalDoc.nodes);
                    const nextEdges = toFlowEdges(externalDoc.edges);
                    nodesRef.current = nextNodes;
                    edgesRef.current = nextEdges;
                    viewportRef.current = externalDoc.viewport;
                    setNodes(nextNodes);
                    setEdges(nextEdges);
                    setSelectedEdgeId(null);
                    setEditingNodeId(null);
                    clearHistory();
                    suppressViewportSaveUntilRef.current = Date.now() + 250;
                    void rfInstanceRef.current?.setViewport(externalDoc.viewport);
                    setSaveState("idle");
                    setExternalConflict(null);
                    reportExternalFileRefresh("Zihin haritası diskten yenilendi");
                  }}
                >
                  Diskteki Sürümü Yükle
                </Button>
              )}
              <Button
                type="button"
                size="xs"
                onClick={() => {
                  // Explicit user choice: acknowledge the disk version and overwrite it.
                  loadedMtimeRef.current = externalConflict.mtimeMs;
                  setExternalConflict(null);
                  pendingSaveRef.current = true;
                  void flushSave();
                }}
              >
                Yerel Değişikliği Kaydet
              </Button>
            </div>
          </div>
        )}

        {/* Save Error Banner */}
        {saveError && !externalConflict && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-bento-border bg-bento-panel px-4 py-2 text-xs"
          >
            <div className="flex min-w-0 items-center gap-2 text-destructive">
              <AlertCircle
                className="h-4 w-4 shrink-0"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span className="truncate">{saveError}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => {
                  pendingSaveRef.current = true;
                  void flushSave();
                }}
              >
                Tekrar Dene
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setSaveError(null)}
              >
                Kapat
              </Button>
            </div>
          </div>
        )}

        {/* Canvas + Contextual Edge Inspector */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="relative min-h-0 min-w-0 flex-1">
            {!isLoaded ? (
              <div className="flex h-full items-center justify-center">
                <span className="text-xs text-muted-foreground">
                  Harita yükleniyor...
                </span>
              </div>
            ) : (
              <MindMapNodeProvider value={nodeActions}>
                <ReactFlow<WorkspaceFlowNode, WorkspaceFlowEdge>
                  className="workspace-mindmap-flow"
                  nodes={nodes}
                  edges={edges}
                  nodeTypes={NODE_TYPES}
                  defaultViewport={initialViewport}
                  onlyRenderVisibleElements
                  connectionMode={ConnectionMode.Loose}
                  deleteKeyCode={DELETE_KEY_CODE}
                  minZoom={0.2}
                  maxZoom={2}
                  proOptions={PRO_OPTIONS}
                  onInit={(instance) => {
                    rfInstanceRef.current = instance;
                  }}
                  onNodesChange={handleNodesChange}
                  onEdgesChange={handleEdgesChange}
                  onConnect={handleConnect}
                  onNodeDragStart={() => {
                    dragStartSnapshotRef.current = cloneMindMapSnapshot(
                      nodesRef.current,
                      edgesRef.current,
                    );
                  }}
                  onNodeDragStop={() => {
                    const startSnapshot = dragStartSnapshotRef.current;
                    dragStartSnapshotRef.current = null;
                    if (
                      startSnapshot &&
                      haveNodePositionsChanged(
                        startSnapshot.nodes,
                        nodesRef.current,
                      )
                    ) {
                      pushPrebuiltSnapshot(startSnapshot);
                      lastEdgeLabelEditRef.current = null;
                      scheduleSave();
                    }
                  }}
                  onSelectionDragStart={() => {
                    dragStartSnapshotRef.current = cloneMindMapSnapshot(
                      nodesRef.current,
                      edgesRef.current,
                    );
                  }}
                  onSelectionDragStop={() => {
                    const startSnapshot = dragStartSnapshotRef.current;
                    dragStartSnapshotRef.current = null;
                    if (
                      startSnapshot &&
                      haveNodePositionsChanged(
                        startSnapshot.nodes,
                        nodesRef.current,
                      )
                    ) {
                      pushPrebuiltSnapshot(startSnapshot);
                      lastEdgeLabelEditRef.current = null;
                      scheduleSave();
                    }
                  }}
                  onNodeClick={() => {
                    setSelectedEdgeId(null);
                  }}
                  onEdgeClick={(_event, edge) => {
                    setSelectedEdgeId(edge.id);
                    setEditingNodeId(null);
                  }}
                  onPaneClick={() => {
                    setSelectedEdgeId(null);
                    setEditingNodeId(null);
                  }}
                  onMoveEnd={(_event, viewport) => {
                    viewportRef.current = viewport;
                    if (Date.now() < suppressViewportSaveUntilRef.current) {
                      return;
                    }
                    scheduleSave();
                  }}
                >
                  <Background
                    variant={BackgroundVariant.Dots}
                    gap={20}
                    size={1.2}
                    color="var(--mindmap-dot)"
                  />

                  <Panel position="top-left" className="m-3.5">
                    <button
                      type="button"
                      onClick={onRenameMap}
                      aria-label="Haritayı yeniden adlandır"
                      className="rounded-lg px-1.5 py-0.5 text-[12px] text-subtle-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      Zihin Haritası · {mapTitle}
                    </button>
                  </Panel>
                </ReactFlow>
              </MindMapNodeProvider>
            )}
          </div>

          {selectedEdge && (
            <EdgeInspectorPanel
              edge={selectedEdge}
              onUpdateEdge={handleUpdateEdge}
              onDeleteEdge={handleDeleteEdge}
              onClose={() => setSelectedEdgeId(null)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
