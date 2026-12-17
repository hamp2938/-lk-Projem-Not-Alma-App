import { Extension, type Editor } from "@tiptap/core";

function isInEmptyListItem(editor: Editor): boolean {
  const { selection } = editor.state;
  if (!selection.empty) {
    return false;
  }

  const { $from } = selection;
  if ($from.parent.type.name !== "paragraph") {
    return false;
  }

  if ($from.parent.content.size !== 0 || $from.parentOffset !== 0) {
    return false;
  }

  for (let depth = $from.depth; depth >= 1; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === "listItem") {
      return node.childCount === 1;
    }
  }

  return false;
}

export const ListBehavior = Extension.create({
  name: "listBehavior",
  priority: 1000,

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (!this.editor.isActive("listItem")) {
          return false;
        }
        this.editor.commands.sinkListItem("listItem");
        return true;
      },

      "Shift-Tab": () => {
        if (!this.editor.isActive("listItem")) {
          return false;
        }
        this.editor.commands.liftListItem("listItem");
        return true;
      },

      Enter: () => {
        if (!isInEmptyListItem(this.editor)) {
          return false;
        }
        return this.editor.commands.liftListItem("listItem");
      },

      Backspace: () => {
        if (!isInEmptyListItem(this.editor)) {
          return false;
        }
        return this.editor.commands.liftListItem("listItem");
      },
    };
  },
});
