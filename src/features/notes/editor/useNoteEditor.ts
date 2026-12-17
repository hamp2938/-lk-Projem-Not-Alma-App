import { useEffect, useMemo, useRef } from "react";
import { Color } from "@tiptap/extension-color";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { Underline } from "@tiptap/extension-underline";
import { useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useWorkspace, type TipTapDocument } from "@/core/storage";
import {
  createSessionHistoryExtension,
  editorHistoryStore,
  WorkspaceLink,
} from "@/features/links";
import { normalizeTipTapContent } from "./editorConfig";
import { FontSize } from "./extensions/FontSize";
import { FormattingShortcuts } from "./extensions/FormattingShortcuts";
import { ListBehavior } from "./extensions/ListBehavior";

interface UseNoteEditorOptions {
  historyKey: string;
  initialContent: TipTapDocument;
  onContentChange: (content: TipTapDocument) => void;
}

export function useNoteEditor({
  historyKey,
  initialContent,
  onContentChange,
}: UseNoteEditorOptions): Editor | null {
  const { workspacePath } = useWorkspace();
  const onContentChangeRef = useRef(onContentChange);
  const historyKeyRef = useRef(historyKey);
  const suppressRecordRef = useRef(false);

  editorHistoryStore.syncWorkspacePath(workspacePath);

  useEffect(() => {
    onContentChangeRef.current = onContentChange;
  }, [onContentChange]);

  useEffect(() => {
    historyKeyRef.current = historyKey;
  }, [historyKey]);

  const sessionHistoryExtension = useMemo(
    () =>
      createSessionHistoryExtension(
        () => historyKeyRef.current,
        suppressRecordRef,
      ),
    [],
  );

  return useEditor({
    extensions: [
      StarterKit.configure({
        underline: false,
        link: false,
        bulletList: {
          keepMarks: true,
          keepAttributes: false,
        },
        orderedList: {
          keepMarks: true,
          keepAttributes: false,
        },
      }),
      Underline,
      TextStyle,
      Color,
      FontSize,
      TextAlign.configure({
        types: ["paragraph", "heading"],
        alignments: ["left", "center", "right"],
        defaultAlignment: "left",
      }),
      ListBehavior,
      FormattingShortcuts,
      sessionHistoryExtension,
      WorkspaceLink,
    ],
    content: normalizeTipTapContent(initialContent),
    editorProps: {
      attributes: {
        class: "tiptap-editor focus:outline-none",
        "aria-label": "Not içeriği",
      },
    },
    onCreate: ({ editor }) => {
      editorHistoryStore.ensureBaseline(
        historyKeyRef.current,
        editor.getJSON() as TipTapDocument,
      );
    },
    onUpdate: ({ editor }) => {
      const json = editor.getJSON() as TipTapDocument;
      if (!suppressRecordRef.current) {
        editorHistoryStore.record(historyKeyRef.current, json);
      }
      onContentChangeRef.current(json);
    },
  });
}
