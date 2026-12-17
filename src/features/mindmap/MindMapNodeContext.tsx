import { createContext, useContext, useSyncExternalStore } from "react";
import type { CrossLinkRef } from "@/core/storage";

export interface MindMapNodeActions {
  updateNodeText: (nodeId: string, nextText: string) => void;
  addNodeLink: (nodeId: string, link: CrossLinkRef) => void;
  removeNodeLink: (nodeId: string, link: CrossLinkRef) => void;
  addChildNode: (sourceNodeId: string) => void;
  deleteNode: (nodeId: string) => void;
  getEditingNodeId: () => string | null;
  subscribeEditingNode: (listener: () => void) => () => void;
  setEditingNodeId: (nodeId: string | null) => void;
}

const MindMapNodeContext = createContext<MindMapNodeActions | null>(null);

export const MindMapNodeProvider = MindMapNodeContext.Provider;

export function useMindMapNodeActions(): MindMapNodeActions {
  const ctx = useContext(MindMapNodeContext);
  if (!ctx) {
    throw new Error(
      "useMindMapNodeActions yalnızca MindMapNodeProvider içinde kullanılabilir.",
    );
  }
  return ctx;
}

export function useIsNodeEditing(nodeId: string): boolean {
  const actions = useMindMapNodeActions();
  return useSyncExternalStore(
    actions.subscribeEditingNode,
    () => actions.getEditingNodeId() === nodeId,
    () => false,
  );
}
