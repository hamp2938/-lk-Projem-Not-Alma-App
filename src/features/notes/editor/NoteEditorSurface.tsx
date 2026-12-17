import { EditorContent, useEditorState, type Editor } from "@tiptap/react";
import type { NoteBodyFont } from "@/core/storage";
import { SelectionLinkBubbleMenu } from "@/features/links";

interface NoteEditorSurfaceProps {
  editor: Editor | null;
  noteBodyFont?: NoteBodyFont;
}

export function NoteEditorSurface({
  editor,
  noteBodyFont = "modern",
}: NoteEditorSurfaceProps) {
  const isEmpty = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) =>
      currentEditor ? currentEditor.isEmpty : true,
  });

  return (
    <div
      data-empty={isEmpty ? "true" : "false"}
      data-note-font={noteBodyFont}
      onClick={(e) => {
        if (!editor) return;
        if (e.target === e.currentTarget) {
          editor.commands.focus("end");
        }
      }}
      className="tiptap-editor-wrapper flex-1 cursor-text pb-16"
    >
      <EditorContent editor={editor} />
      <SelectionLinkBubbleMenu editor={editor} />
    </div>
  );
}
