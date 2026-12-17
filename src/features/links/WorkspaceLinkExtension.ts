import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import type { CrossLinkTargetType } from "@/core/storage";
import { WorkspaceLinkChip } from "./WorkspaceLinkChip";

export interface InsertWorkspaceLinkOptions {
  targetType: CrossLinkTargetType;
  targetId: string;
  label: string;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    workspaceLink: {
      insertWorkspaceLink: (options: InsertWorkspaceLinkOptions) => ReturnType;
      removeWorkspaceLinkAt: (pos: number) => ReturnType;
      unlinkWorkspaceLinkAt: (pos: number, fallbackText?: string) => ReturnType;
    };
  }
}

export const WorkspaceLink = Node.create({
  name: "workspaceLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      targetType: {
        default: "note",
        parseHTML: (element) =>
          element.getAttribute("data-target-type") || "note",
        renderHTML: (attributes) => ({
          "data-target-type": String(attributes.targetType ?? "note"),
        }),
      },
      targetId: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-target-id") || "",
        renderHTML: (attributes) => ({
          "data-target-id": String(attributes.targetId ?? ""),
        }),
      },
      label: {
        default: "",
        parseHTML: (element) =>
          element.getAttribute("data-label") || element.textContent || "",
        renderHTML: (attributes) => ({
          "data-label": String(attributes.label ?? ""),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-workspace-link]" }];
  },

  renderHTML({ HTMLAttributes }) {
    const label =
      typeof HTMLAttributes["data-label"] === "string" &&
      HTMLAttributes["data-label"]
        ? HTMLAttributes["data-label"]
        : typeof HTMLAttributes["data-target-id"] === "string"
          ? HTMLAttributes["data-target-id"]
          : "";

    return [
      "span",
      mergeAttributes({ "data-workspace-link": "" }, HTMLAttributes),
      label,
    ];
  },

  renderText({ node }) {
    const label =
      typeof node.attrs.label === "string" ? node.attrs.label.trim() : "";
    const targetId =
      typeof node.attrs.targetId === "string" ? node.attrs.targetId.trim() : "";
    return label || targetId;
  },

  addCommands() {
    return {
      insertWorkspaceLink:
        (options) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: {
              targetType: options.targetType,
              targetId: options.targetId,
              label: options.label,
            },
          });
        },
      removeWorkspaceLinkAt:
        (pos) =>
        ({ state, tr, dispatch }) => {
          if (pos < 0 || pos >= state.doc.content.size) {
            return false;
          }
          const node = state.doc.nodeAt(pos);
          if (!node || node.type.name !== this.name) {
            return false;
          }
          if (dispatch) {
            tr.delete(pos, pos + node.nodeSize);
            dispatch(tr);
          }
          return true;
        },
      unlinkWorkspaceLinkAt:
        (pos, fallbackText) =>
        ({ state, tr, dispatch }) => {
          if (pos < 0 || pos >= state.doc.content.size) {
            return false;
          }
          const node = state.doc.nodeAt(pos);
          if (!node || node.type.name !== this.name) {
            return false;
          }
          const rawLabel =
            typeof node.attrs.label === "string" ? node.attrs.label.trim() : "";
          const fallback = (fallbackText ?? "").trim();
          const targetId =
            typeof node.attrs.targetId === "string"
              ? node.attrs.targetId.trim()
              : "";
          const plainText = rawLabel || fallback || targetId;

          if (dispatch) {
            if (plainText) {
              tr.replaceWith(
                pos,
                pos + node.nodeSize,
                state.schema.text(plainText),
              );
            } else {
              tr.delete(pos, pos + node.nodeSize);
            }
            dispatch(tr);
          }
          return true;
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(WorkspaceLinkChip);
  },
});
