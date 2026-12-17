import { useRef, useState, type ReactNode } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  BookOpen,
  Check,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Plus,
  Redo2,
  Strikethrough,
  Type,
  Underline,
  Undo2,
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
import {
  insertWorkspaceLinkAtRange,
  LinkTargetPickerContent,
  runEditorRedo,
  runEditorUndo,
  useSessionHistoryAvailability,
  type LinkTargetOption,
} from "@/features/links";
import type { NoteBodyFont } from "@/core/storage";
import { cn } from "@/lib/utils";
import {
  DEFAULT_FONT_SIZE,
  EDITOR_TEXT_COLORS,
  FONT_SIZE_STEPS,
  findEditorTextColor,
  parseFontSizePx,
  stepFontSize,
  type FontSizeStep,
} from "./editorConfig";

interface EditorToolbarProps {
  editor: Editor | null;
  historyKey?: string | null;
  noteBodyFont?: NoteBodyFont;
  onToggleNoteBodyFont?: () => void;
}

interface ToolbarState {
  fontSize: FontSizeStep;
  color: string | null;
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
  isStrike: boolean;
  textAlign: "left" | "center" | "right";
  isBulletList: boolean;
  isOrderedList: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

const DEFAULT_TOOLBAR_STATE: ToolbarState = {
  fontSize: DEFAULT_FONT_SIZE,
  color: null,
  isBold: false,
  isItalic: false,
  isUnderline: false,
  isStrike: false,
  textAlign: "left",
  isBulletList: false,
  isOrderedList: false,
  canUndo: false,
  canRedo: false,
};

const STRIP_BUTTON_BASE =
  "inline-flex shrink-0 items-center justify-center rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-35 h-9 w-9 sm:h-8 sm:w-8";

function StripDivider() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-px shrink-0 bg-bento-border sm:my-0.5 sm:h-px sm:w-5"
    />
  );
}

interface ToolbarButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={active}
          data-active={active ? "true" : "false"}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClick}
          className={cn(
            "workspace-glow-pill",
            STRIP_BUTTON_BASE,
            active
              ? "bg-accent-soft text-primary"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

export function EditorToolbar({
  editor,
  historyKey = null,
  noteBodyFont = "modern",
  onToggleNoteBodyFont,
}: EditorToolbarProps) {
  const [colorOpen, setColorOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const sessionHistory = useSessionHistoryAvailability(historyKey);
  const capturedRangeRef = useRef<{ from: number; to: number; text: string }>({
    from: 0,
    to: 0,
    text: "",
  });

  const state = useEditorState({
    editor,
    selector: ({ editor: currentEditor }): ToolbarState => {
      if (!currentEditor) {
        return DEFAULT_TOOLBAR_STATE;
      }

      const textStyleAttrs = currentEditor.getAttributes("textStyle") as {
        fontSize?: unknown;
        color?: unknown;
      };

      const textAlign: ToolbarState["textAlign"] = currentEditor.isActive({
        textAlign: "center",
      })
        ? "center"
        : currentEditor.isActive({ textAlign: "right" })
          ? "right"
          : "left";

      return {
        fontSize: parseFontSizePx(textStyleAttrs.fontSize),
        color:
          typeof textStyleAttrs.color === "string"
            ? textStyleAttrs.color
            : null,
        isBold: currentEditor.isActive("bold"),
        isItalic: currentEditor.isActive("italic"),
        isUnderline: currentEditor.isActive("underline"),
        isStrike: currentEditor.isActive("strike"),
        textAlign,
        isBulletList: currentEditor.isActive("bulletList"),
        isOrderedList: currentEditor.isActive("orderedList"),
        canUndo: currentEditor.can().chain().focus().undo().run(),
        canRedo: currentEditor.can().chain().focus().redo().run(),
      };
    },
  });

  const toolbarState = state ?? DEFAULT_TOOLBAR_STATE;
  const canUndo = toolbarState.canUndo || sessionHistory.canUndo;
  const canRedo = toolbarState.canRedo || sessionHistory.canRedo;
  const activeColorPreset = findEditorTextColor(toolbarState.color);
  const minFontSize = FONT_SIZE_STEPS[0];
  const maxFontSize = FONT_SIZE_STEPS[FONT_SIZE_STEPS.length - 1];

  const handleStepFontSize = (delta: -1 | 1) => {
    if (!editor) return;
    const next = stepFontSize(toolbarState.fontSize, delta);
    if (next === DEFAULT_FONT_SIZE) {
      editor.chain().focus().unsetFontSize().run();
    } else {
      editor.chain().focus().setFontSize(`${next}px`).run();
    }
  };

  const captureCurrentSelection = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const text =
      from !== to ? editor.state.doc.textBetween(from, to, " ") : "";
    capturedRangeRef.current = { from, to, text };
  };

  const handleLinkOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      captureCurrentSelection();
    }
    setLinkOpen(nextOpen);
  };

  const handleSelectLinkTarget = (target: LinkTargetOption) => {
    if (!editor) return;
    insertWorkspaceLinkAtRange(
      editor,
      {
        from: capturedRangeRef.current.from,
        to: capturedRangeRef.current.to,
      },
      target,
      capturedRangeRef.current.text,
    );
    setLinkOpen(false);
  };

  return (
    <aside
      role="toolbar"
      aria-label="Metin biçimlendirme araç çubuğu"
      aria-orientation="vertical"
      className="flex shrink-0 items-center gap-1 overflow-x-auto rounded-2xl border border-bento-border bg-bento-panel px-2 py-1.5 sm:w-[46px] sm:flex-col sm:overflow-x-hidden sm:overflow-y-auto sm:px-0 sm:py-2.5"
    >
      {/* Undo / Redo */}
      <ToolbarButton
        label="Geri al (Ctrl+Z)"
        disabled={!editor || !canUndo}
        onClick={() => {
          runEditorUndo(editor);
        }}
      >
        <Undo2 className="h-[15px] w-[15px]" strokeWidth={1.5} />
      </ToolbarButton>

      <ToolbarButton
        label="Yinele (Ctrl+Y)"
        disabled={!editor || !canRedo}
        onClick={() => {
          runEditorRedo(editor);
        }}
      >
        <Redo2 className="h-[15px] w-[15px]" strokeWidth={1.5} />
      </ToolbarButton>

      <StripDivider />

      {/* Font Size Stepper (- 16 +) */}
      <div
        role="group"
        aria-label="Yazı boyutu"
        className="flex shrink-0 items-center gap-0.5 sm:flex-col"
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Yazı boyutunu küçült"
              disabled={!editor || toolbarState.fontSize <= minFontSize}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleStepFontSize(-1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-35 sm:h-6 sm:w-7"
            >
              <Minus className="h-3 w-3" strokeWidth={1.5} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Yazı boyutunu küçült
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <span
              aria-live="polite"
              className="w-6 select-none text-center font-mono text-[11px] font-medium tabular-nums text-foreground"
            >
              {toolbarState.fontSize}
            </span>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Yazı boyutu (px)
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Yazı boyutunu büyüt"
              disabled={!editor || toolbarState.fontSize >= maxFontSize}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleStepFontSize(1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-35 sm:h-6 sm:w-7"
            >
              <Plus className="h-3 w-3" strokeWidth={1.5} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Yazı boyutunu büyüt
          </TooltipContent>
        </Tooltip>
      </div>

      <StripDivider />

      {/* Inline Marks */}
      <ToolbarButton
        label="Kalın (Ctrl+B)"
        active={toolbarState.isBold}
        disabled={!editor}
        onClick={() => editor?.chain().focus().toggleBold().run()}
      >
        <Bold className="h-[15px] w-[15px]" strokeWidth={1.75} />
      </ToolbarButton>

      <ToolbarButton
        label="İtalik (Ctrl+I)"
        active={toolbarState.isItalic}
        disabled={!editor}
        onClick={() => editor?.chain().focus().toggleItalic().run()}
      >
        <Italic className="h-[15px] w-[15px]" strokeWidth={1.5} />
      </ToolbarButton>

      <ToolbarButton
        label="Altı çizili (Ctrl+U)"
        active={toolbarState.isUnderline}
        disabled={!editor}
        onClick={() => editor?.chain().focus().toggleUnderline().run()}
      >
        <Underline className="h-[15px] w-[15px]" strokeWidth={1.5} />
      </ToolbarButton>

      <ToolbarButton
        label="Üstü çizili (Ctrl+Shift+S)"
        active={toolbarState.isStrike}
        disabled={!editor}
        onClick={() => editor?.chain().focus().toggleStrike().run()}
      >
        <Strikethrough className="h-[15px] w-[15px]" strokeWidth={1.5} />
      </ToolbarButton>

      {/* 7 Theme-Aware Text Colors */}
      <Popover open={colorOpen} onOpenChange={setColorOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Metin rengi"
                aria-expanded={colorOpen}
                data-active={
                  colorOpen || activeColorPreset.key !== "default"
                    ? "true"
                    : "false"
                }
                disabled={!editor}
                onMouseDown={(e) => e.preventDefault()}
                className={cn(
                  "workspace-glow-pill",
                  STRIP_BUTTON_BASE,
                  "flex-col gap-0.5",
                  colorOpen || activeColorPreset.key !== "default"
                    ? "bg-accent-soft text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <Type className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span
                  aria-hidden="true"
                  className="h-[2.5px] w-3.5 rounded-full"
                  style={{ backgroundColor: activeColorPreset.cssVar }}
                />
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Metin rengi
          </TooltipContent>
        </Tooltip>

        <PopoverContent
          side="right"
          align="start"
          sideOffset={8}
          className="w-44 p-1.5"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <div className="space-y-0.5" role="menu" aria-label="Metin renkleri">
            {EDITOR_TEXT_COLORS.map((preset) => {
              const isSelected = activeColorPreset.key === preset.key;
              return (
                <button
                  key={preset.key}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setColorOpen(false);
                    if (!editor) return;
                    if (preset.value === null) {
                      editor.chain().focus().unsetColor().run();
                    } else {
                      editor.chain().focus().setColor(preset.value).run();
                    }
                  }}
                  className="flex min-h-[34px] w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors hover:bg-accent md:min-h-0 md:h-[30px]"
                >
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0 rounded-full border border-bento-border"
                      style={{ backgroundColor: preset.cssVar }}
                    />
                    <span className="text-foreground">{preset.label}</span>
                  </span>
                  {isSelected && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-primary"
                      strokeWidth={1.5}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>

      <StripDivider />

      {/* Text Alignment */}
      <ToolbarButton
        label="Sola hizala"
        active={toolbarState.textAlign === "left"}
        disabled={!editor}
        onClick={() => editor?.chain().focus().setTextAlign("left").run()}
      >
        <AlignLeft className="h-[15px] w-[15px]" strokeWidth={1.5} />
      </ToolbarButton>

      <ToolbarButton
        label="Ortala"
        active={toolbarState.textAlign === "center"}
        disabled={!editor}
        onClick={() => editor?.chain().focus().setTextAlign("center").run()}
      >
        <AlignCenter className="h-[15px] w-[15px]" strokeWidth={1.5} />
      </ToolbarButton>

      <ToolbarButton
        label="Sağa hizala"
        active={toolbarState.textAlign === "right"}
        disabled={!editor}
        onClick={() => editor?.chain().focus().setTextAlign("right").run()}
      >
        <AlignRight className="h-[15px] w-[15px]" strokeWidth={1.5} />
      </ToolbarButton>

      <StripDivider />

      {/* Lists */}
      <ToolbarButton
        label="Madde işaretli liste"
        active={toolbarState.isBulletList}
        disabled={!editor}
        onClick={() => editor?.chain().focus().toggleBulletList().run()}
      >
        <List className="h-[15px] w-[15px]" strokeWidth={1.5} />
      </ToolbarButton>

      <ToolbarButton
        label="Numaralı liste"
        active={toolbarState.isOrderedList}
        disabled={!editor}
        onClick={() => editor?.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="h-[15px] w-[15px]" strokeWidth={1.5} />
      </ToolbarButton>

      <StripDivider />

      {/* Cross-Link Trigger (vertical pill matching reference strip) */}
      <Popover open={linkOpen} onOpenChange={handleLinkOpenChange}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                type="button"
                disabled={!editor}
                data-active={linkOpen ? "true" : "false"}
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureCurrentSelection();
                }}
                aria-label="Bağla (Ctrl+Shift+K)"
                className={cn(
                  "workspace-glow-pill inline-flex shrink-0 items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-35 sm:w-8 sm:flex-col sm:px-0 sm:py-2",
                  linkOpen
                    ? "bg-accent-soft text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <Link2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                <span className="sm:[writing-mode:vertical-rl]">Bağla</span>
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Bağla (Ctrl+Shift+K)
          </TooltipContent>
        </Tooltip>

        <PopoverContent
          side="right"
          align="end"
          sideOffset={8}
          className="w-[340px] max-w-[calc(100vw-24px)] p-0"
        >
          {linkOpen && (
            <LinkTargetPickerContent
              selectedText={capturedRangeRef.current.text}
              onSelectTarget={handleSelectLinkTarget}
              onClose={() => {
                setLinkOpen(false);
                editor?.commands.focus();
              }}
            />
          )}
        </PopoverContent>
      </Popover>

      {onToggleNoteBodyFont && (
        <>
          <StripDivider />
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onToggleNoteBodyFont}
                aria-label="Not gövde yazı tipini değiştir"
                aria-pressed={noteBodyFont === "editorial"}
                data-active={noteBodyFont === "editorial" ? "true" : "false"}
                className={cn(
                  "workspace-glow-pill inline-flex shrink-0 items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:w-8 sm:flex-col sm:px-0 sm:py-2",
                  noteBodyFont === "editorial"
                    ? "bg-accent-soft text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                <span className="sm:[writing-mode:vertical-rl]">
                  {noteBodyFont === "editorial" ? "Editoryal" : "Modern"}
                </span>
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              Gövde yazı tipi:{" "}
              {noteBodyFont === "editorial"
                ? "Editoryal (Modern'e geç)"
                : "Modern (Editoryal'e geç)"}
            </TooltipContent>
          </Tooltip>
        </>
      )}
    </aside>
  );
}
