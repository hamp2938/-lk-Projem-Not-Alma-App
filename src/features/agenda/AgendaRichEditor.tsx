import { useEffect, useMemo, useRef, useState } from "react";
import { Underline } from "@tiptap/extension-underline";
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Italic,
  Link2,
  List,
  ListOrdered,
  Strikethrough,
  Underline as UnderlineIcon,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useWorkspace, type TipTapDocument } from "@/core/storage";
import {
  createSessionHistoryExtension,
  editorHistoryStore,
  LinkTargetPickerContent,
  SelectionLinkBubbleMenu,
  useWindowEditorHistoryShortcuts,
  WorkspaceLink,
  type LinkTargetOption,
} from "@/features/links";
import { normalizeTipTapContent } from "@/features/notes/editor/editorConfig";
import { FormattingShortcuts } from "@/features/notes/editor/extensions/FormattingShortcuts";
import { ListBehavior } from "@/features/notes/editor/extensions/ListBehavior";
import { cn } from "@/lib/utils";

interface AgendaRichEditorProps {
  historyKey: string;
  initialContent: TipTapDocument;
  onChange: (doc: TipTapDocument) => void;
  saveStatus?: "idle" | "saving" | "saved";
}

interface SelectionSnapshot {
  from: number;
  to: number;
  selectedText: string;
}

interface MiniToolbarProps {
  editor: Editor | null;
  isLinkPickerOpen: boolean;
  onLinkPickerOpenChange: (nextOpen: boolean) => void;
}

function AgendaMiniToolbar({
  editor,
  isLinkPickerOpen,
  onLinkPickerOpenChange,
}: MiniToolbarProps) {
  const savedSelectionRef = useRef<SelectionSnapshot | null>(null);
  const [savedSelection, setSavedSelection] =
    useState<SelectionSnapshot | null>(null);

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      isBold: current ? current.isActive("bold") : false,
      isItalic: current ? current.isActive("italic") : false,
      isUnderline: current ? current.isActive("underline") : false,
      isStrike: current ? current.isActive("strike") : false,
      isBulletList: current ? current.isActive("bulletList") : false,
      isOrderedList: current ? current.isActive("orderedList") : false,
    }),
  });

  const captureSelectionSnapshot = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const selectedText =
      from !== to ? editor.state.doc.textBetween(from, to, " ") : "";
    const snapshot: SelectionSnapshot = { from, to, selectedText };
    savedSelectionRef.current = snapshot;
    setSavedSelection(snapshot);
  };

  const clearSelectionSnapshot = () => {
    savedSelectionRef.current = null;
    setSavedSelection(null);
  };

  const handleLinkOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      if (!savedSelectionRef.current) {
        captureSelectionSnapshot();
      }
    } else {
      clearSelectionSnapshot();
    }
    onLinkPickerOpenChange(nextOpen);
  };

  const handleSelectTarget = (target: LinkTargetOption) => {
    if (!editor) return;
    const snapshot = savedSelectionRef.current ?? {
      from: editor.state.selection.from,
      to: editor.state.selection.to,
      selectedText:
        editor.state.selection.from !== editor.state.selection.to
          ? editor.state.doc.textBetween(
              editor.state.selection.from,
              editor.state.selection.to,
              " ",
            )
          : "",
    };

    const docSize = editor.state.doc.content.size;
    const from = Math.max(0, Math.min(snapshot.from, docSize));
    const to = Math.max(from, Math.min(snapshot.to, docSize));
    const trimmedText = snapshot.selectedText.trim();
    const label =
      trimmedText ||
      (target.targetType === "agenda" ? target.targetId : target.title);

    const nextChar =
      to < docSize ? editor.state.doc.textBetween(to, to + 1, "") : "";
    const needsTrailingSpace = !/^\s$/.test(nextChar);

    const content: Array<Record<string, unknown>> = [
      {
        type: "workspaceLink",
        attrs: {
          targetType: target.targetType,
          targetId: target.targetId,
          label,
        },
      },
    ];

    if (needsTrailingSpace) {
      content.push({ type: "text", text: " " });
    }

    editor
      .chain()
      .focus()
      .setTextSelection({ from, to })
      .insertContent(content)
      .run();

    clearSelectionSnapshot();
    onLinkPickerOpenChange(false);
  };

  const buttons = [
    {
      key: "bold",
      label: "Kalın (Ctrl+B)",
      icon: Bold,
      active: state?.isBold ?? false,
      onClick: () => editor?.chain().focus().toggleBold().run(),
    },
    {
      key: "italic",
      label: "İtalik (Ctrl+I)",
      icon: Italic,
      active: state?.isItalic ?? false,
      onClick: () => editor?.chain().focus().toggleItalic().run(),
    },
    {
      key: "underline",
      label: "Altı çizili (Ctrl+U)",
      icon: UnderlineIcon,
      active: state?.isUnderline ?? false,
      onClick: () => editor?.chain().focus().toggleUnderline().run(),
    },
    {
      key: "strike",
      label: "Üstü çizili (Ctrl+Shift+S)",
      icon: Strikethrough,
      active: state?.isStrike ?? false,
      onClick: () => editor?.chain().focus().toggleStrike().run(),
    },
    {
      key: "bulletList",
      label: "Madde işaretli liste",
      icon: List,
      active: state?.isBulletList ?? false,
      onClick: () => editor?.chain().focus().toggleBulletList().run(),
    },
    {
      key: "orderedList",
      label: "Numaralı liste",
      icon: ListOrdered,
      active: state?.isOrderedList ?? false,
      onClick: () => editor?.chain().focus().toggleOrderedList().run(),
    },
  ] as const;

  return (
    <div
      role="toolbar"
      aria-label="Kayıt biçimlendirme araçları"
      className="flex flex-wrap items-center gap-0.5 pb-1"
    >
      {buttons.map((item) => {
        const Icon = item.icon;
        return (
          <Tooltip key={item.key}>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={!editor}
                onMouseDown={(e) => e.preventDefault()}
                onClick={item.onClick}
                aria-label={item.label}
                aria-pressed={item.active}
                className={cn(
                  "inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs transition-colors duration-150 disabled:opacity-40",
                  item.active
                    ? "bg-accent text-primary"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">{item.label}</TooltipContent>
          </Tooltip>
        );
      })}

      <span aria-hidden="true" className="mx-1 h-3.5 w-px bg-border/60" />

      <Popover open={isLinkPickerOpen} onOpenChange={handleLinkOpenChange}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                type="button"
                disabled={!editor}
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureSelectionSnapshot();
                }}
                aria-label="Bağla (Ctrl+Shift+K)"
                className={cn(
                  "inline-flex h-[30px] shrink-0 items-center justify-center gap-1 rounded-md border border-transparent px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40",
                  isLinkPickerOpen
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <Link2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Bağla</span>
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={6}>
            Bağla (Ctrl+Shift+K)
          </TooltipContent>
        </Tooltip>

        <PopoverContent
          align="start"
          sideOffset={6}
          className="w-[340px] max-w-[calc(100vw-24px)] p-0"
        >
          {isLinkPickerOpen && (
            <LinkTargetPickerContent
              selectedText={savedSelection?.selectedText ?? ""}
              onSelectTarget={handleSelectTarget}
              onClose={() => {
                clearSelectionSnapshot();
                onLinkPickerOpenChange(false);
                editor?.commands.focus();
              }}
            />
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function AgendaRichEditor({
  historyKey,
  initialContent,
  onChange,
}: AgendaRichEditorProps) {
  const { workspacePath } = useWorkspace();
  const onChangeRef = useRef(onChange);
  const historyKeyRef = useRef(historyKey);
  const suppressRecordRef = useRef(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const isLinkPickerOpenRef = useRef(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isLinkPickerOpen, setIsLinkPickerOpen] = useState(false);

  editorHistoryStore.syncWorkspacePath(workspacePath);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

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

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        underline: false,
        link: false,
        heading: false,
        blockquote: false,
        codeBlock: false,
        horizontalRule: false,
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
      ListBehavior,
      FormattingShortcuts,
      sessionHistoryExtension,
      WorkspaceLink,
    ],
    content: normalizeTipTapContent(initialContent),
    editorProps: {
      attributes: {
        class: "tiptap-editor tiptap-editor-compact focus:outline-none",
        "aria-label": "Kayıt detayı",
      },
    },
    onCreate: ({ editor: current }) => {
      editorHistoryStore.ensureBaseline(
        historyKeyRef.current,
        current.getJSON() as TipTapDocument,
      );
    },
    onUpdate: ({ editor: current }) => {
      const json = current.getJSON() as TipTapDocument;
      if (!suppressRecordRef.current) {
        editorHistoryStore.record(historyKeyRef.current, json);
      }
      onChangeRef.current(json);
    },
  });

  const isEmpty = useEditorState({
    editor,
    selector: ({ editor: current }) => (current ? current.isEmpty : true),
  });

  useWindowEditorHistoryShortcuts(editor);

  const handleLinkPickerOpenChange = (nextOpen: boolean) => {
    isLinkPickerOpenRef.current = nextOpen;
    setIsLinkPickerOpen(nextOpen);
    if (!nextOpen) {
      window.requestAnimationFrame(() => {
        if (isLinkPickerOpenRef.current) return;
        const activeEl = document.activeElement;
        const stillInside =
          Boolean(editor?.isFocused) ||
          Boolean(activeEl && rootRef.current?.contains(activeEl));
        if (!stillInside) {
          setIsFocused(false);
        }
      });
    }
  };

  return (
    <div
      ref={rootRef}
      onFocus={() => setIsFocused(true)}
      onBlur={(e) => {
        if (isLinkPickerOpenRef.current) {
          return;
        }
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocused(false);
        }
      }}
      className="min-w-0 w-full"
    >
      <div
        data-compact="true"
        data-empty={isEmpty ? "true" : "false"}
        onClick={(e) => {
          if (!editor) return;
          if (e.target === e.currentTarget) {
            editor.commands.focus("end");
          }
        }}
        className="tiptap-editor-wrapper cursor-text py-1"
      >
        <EditorContent editor={editor} />
        <SelectionLinkBubbleMenu editor={editor} />
      </div>

      {(isFocused || isLinkPickerOpen) && (
        <div className="pt-1">
          <AgendaMiniToolbar
            editor={editor}
            isLinkPickerOpen={isLinkPickerOpen}
            onLinkPickerOpenChange={handleLinkPickerOpenChange}
          />
        </div>
      )}
    </div>
  );
}
