import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

export const FormattingShortcuts = Extension.create({
  name: "formattingShortcuts",
  priority: 1000,

  addProseMirrorPlugins() {
    const editor = this.editor;

    return [
      new Plugin({
        key: new PluginKey("formattingShortcuts"),
        props: {
          handleKeyDown: (_view, event) => {
            if (
              !(event.ctrlKey || event.metaKey) ||
              event.altKey ||
              event.shiftKey
            ) {
              return false;
            }

            const key = event.key.toLowerCase();
            const code = event.code;

            if (code === "KeyB" || key === "b") {
              event.preventDefault();
              editor.chain().focus().toggleBold().run();
              return true;
            }

            if (code === "KeyI" || key === "i" || key === "ı" || key === "i̇") {
              event.preventDefault();
              editor.chain().focus().toggleItalic().run();
              return true;
            }

            if (code === "KeyU" || key === "u") {
              event.preventDefault();
              editor.chain().focus().toggleUnderline().run();
              return true;
            }

            return false;
          },
        },
      }),
    ];
  },
});
