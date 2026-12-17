import { memo, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Link2, Pencil, Plus, Trash2 } from "lucide-react";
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
  LinkTargetPickerContent,
  WorkspaceLinkChipBadge,
  type LinkTargetOption,
} from "@/features/links";
import { cn } from "@/lib/utils";
import {
  useIsNodeEditing,
  useMindMapNodeActions,
} from "./MindMapNodeContext";
import {
  clampNodeText,
  MINDMAP_COUNTER_THRESHOLD,
  MINDMAP_NODE_MAX_CHARS,
  type WorkspaceFlowNode,
} from "./mindmapUtils";

function WorkspaceMindNodeInner({
  id,
  data,
  selected,
}: NodeProps<WorkspaceFlowNode>) {
  const {
    updateNodeText,
    addNodeLink,
    removeNodeLink,
    addChildNode,
    deleteNode,
    setEditingNodeId,
  } = useMindMapNodeActions();

  const isEditing = useIsNodeEditing(id);
  const [draftText, setDraftText] = useState(() => clampNodeText(data.text));
  const [isLinkPickerOpen, setIsLinkPickerOpen] = useState(false);
  const [savedSelectedText, setSavedSelectedText] = useState("");
  const isLinkPickerOpenRef = useRef(false);
  const savedSelectionRef = useRef<{
    draftText: string;
    selectionStart: number;
    selectionEnd: number;
    selectedText: string;
  } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraftText(clampNodeText(data.text));
    }
  }, [data.text, isEditing]);

  useEffect(() => {
    if (!selected) {
      isLinkPickerOpenRef.current = false;
      setIsLinkPickerOpen(false);
      savedSelectionRef.current = null;
      setSavedSelectedText("");
    }
  }, [selected]);

  useEffect(() => {
    if (isEditing) {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
        el.style.height = "auto";
        el.style.height = `${el.scrollHeight}px`;
      }
    }
  }, [isEditing]);

  const commitDraft = (overrideText?: string) => {
    const clamped = clampNodeText(overrideText ?? draftText);
    if (clamped !== data.text) {
      updateNodeText(id, clamped);
    }
    if (isEditing) {
      setEditingNodeId(null);
    }
  };

  const captureTextareaSelection = () => {
    const el = textareaRef.current;
    if (!isEditing || !el) {
      savedSelectionRef.current = null;
      setSavedSelectedText("");
      return;
    }
    const selectionStart = el.selectionStart ?? draftText.length;
    const selectionEnd = el.selectionEnd ?? draftText.length;
    const selectedText =
      selectionStart !== selectionEnd
        ? draftText.slice(selectionStart, selectionEnd)
        : "";
    savedSelectionRef.current = {
      draftText,
      selectionStart,
      selectionEnd,
      selectedText,
    };
    setSavedSelectedText(selectedText);
  };

  const handleTextareaBlur = () => {
    if (isLinkPickerOpenRef.current || isLinkPickerOpen) {
      return;
    }
    commitDraft();
  };

  const handleTextareaChange = (value: string) => {
    const clamped = clampNodeText(value);
    setDraftText(clamped);
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  };

  const handleTextareaKeyDown = (
    event: KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      commitDraft();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setDraftText(clampNodeText(data.text));
      setEditingNodeId(null);
    }
  };

  const handleLinkPickerOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      if (!savedSelectionRef.current) {
        captureTextareaSelection();
      }
      isLinkPickerOpenRef.current = true;
      setIsLinkPickerOpen(true);
      return;
    }

    const preserved = savedSelectionRef.current;
    isLinkPickerOpenRef.current = false;
    setIsLinkPickerOpen(false);
    savedSelectionRef.current = null;
    setSavedSelectedText("");

    if (isEditing) {
      window.requestAnimationFrame(() => {
        if (isLinkPickerOpenRef.current) return;
        const el = textareaRef.current;
        if (el && document.activeElement !== el) {
          commitDraft(preserved?.draftText);
        }
      });
    }
  };

  const handleCloseLinkPicker = () => {
    const preserved = savedSelectionRef.current;
    isLinkPickerOpenRef.current = false;
    setIsLinkPickerOpen(false);
    savedSelectionRef.current = null;
    setSavedSelectedText("");

    if (isEditing) {
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        if (preserved) {
          const maxLen = el.value.length;
          const start = Math.max(0, Math.min(preserved.selectionStart, maxLen));
          const end = Math.max(start, Math.min(preserved.selectionEnd, maxLen));
          el.setSelectionRange(start, end);
        }
      });
    }
  };

  const handleSelectLinkTarget = (target: LinkTargetOption) => {
    const pendingText = clampNodeText(
      savedSelectionRef.current?.draftText ?? draftText,
    );
    if (isEditing && pendingText !== data.text) {
      updateNodeText(id, pendingText);
    }
    addNodeLink(id, {
      targetType: target.targetType,
      targetId: target.targetId,
    });
    savedSelectionRef.current = null;
    setSavedSelectedText("");
    isLinkPickerOpenRef.current = false;
    setIsLinkPickerOpen(false);
    if (isEditing) {
      setEditingNodeId(null);
    }
  };

  const activeText = isEditing ? draftText : data.text;
  const charCount = activeText.length;
  const showCounter = charCount > MINDMAP_COUNTER_THRESHOLD;
  const counterClass =
    charCount >= MINDMAP_NODE_MAX_CHARS
      ? "text-destructive"
      : charCount > 260
        ? "text-[var(--editor-text-amber)]"
        : "text-subtle-foreground";

  const links = data.links ?? [];

  return (
    <div
      className={cn(
        "group relative w-[248px] rounded-xl border bg-bento-card text-card-foreground shadow-none transition-colors duration-150",
        selected
          ? "border-primary/90 ring-2 ring-accent-border/45"
          : "border-bento-border hover:border-foreground/20",
      )}
    >
      {/* 4-way loose handles */}
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />

      <div className="px-4 py-3">
        {isEditing ? (
          <textarea
            ref={textareaRef}
            value={draftText}
            maxLength={MINDMAP_NODE_MAX_CHARS}
            rows={2}
            onChange={(e) => handleTextareaChange(e.target.value)}
            onBlur={handleTextareaBlur}
            onKeyDown={handleTextareaKeyDown}
            onPointerDown={(e) => e.stopPropagation()}
            placeholder="Düğüm metni..."
            aria-label="Düğüm metni"
            className="nodrag nopan nowheel w-full resize-none overflow-hidden border-0 bg-transparent p-0 text-[13px] leading-[1.5] text-foreground outline-none placeholder:text-subtle-foreground"
          />
        ) : (
          <div
            onDoubleClick={(e) => {
              e.stopPropagation();
              setDraftText(clampNodeText(data.text));
              setEditingNodeId(id);
            }}
            className="min-h-[20px] cursor-text select-none text-[13px] leading-[1.5] whitespace-pre-wrap break-words"
          >
            {data.text ? (
              <span className="text-foreground">{data.text}</span>
            ) : (
              <span className="text-subtle-foreground">
                Metin eklemek için çift tıklayın...
              </span>
            )}
          </div>
        )}

        {showCounter && (
          <div className="mt-1 flex justify-end">
            <span
              className={cn(
                "font-mono text-[11px] tabular-nums",
                counterClass,
              )}
            >
              {charCount}/{MINDMAP_NODE_MAX_CHARS}
            </span>
          </div>
        )}

        {links.length > 0 && (
          <div
            className="nodrag nopan mt-2 flex flex-wrap gap-1"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {links.map((link) => (
              <WorkspaceLinkChipBadge
                key={`${link.targetType}:${link.targetId}`}
                targetType={link.targetType}
                targetId={link.targetId}
                onRemove={() => removeNodeLink(id, link)}
              />
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div
          className="nodrag nopan flex items-center justify-between gap-1 border-t border-bento-border px-2.5 py-1.5"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <Popover
            open={isLinkPickerOpen}
            onOpenChange={handleLinkPickerOpenChange}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Düğüme bağlantı ekle"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  captureTextareaSelection();
                }}
                className={cn(
                  "inline-flex h-[30px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-1 focus-visible:outline-ring",
                  isLinkPickerOpen && "bg-accent text-foreground",
                )}
              >
                <Link2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Bağla</span>
              </button>
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="start"
              sideOffset={6}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="w-80 p-0 shadow-none"
            >
              {isLinkPickerOpen && (
                <LinkTargetPickerContent
                  selectedText={savedSelectedText}
                  onSelectTarget={handleSelectLinkTarget}
                  onClose={handleCloseLinkPicker}
                />
              )}
            </PopoverContent>
          </Popover>

          <div className="flex items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Metni düzenle"
                  onClick={() => {
                    setDraftText(clampNodeText(data.text));
                    setEditingNodeId(id);
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Metni düzenle</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Bağlı düğüm ekle"
                  onClick={() => addChildNode(id)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                Bağlı düğüm ekle (Tab)
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Düğümü sil"
                  onClick={() => deleteNode(id)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Düğümü sil</TooltipContent>
            </Tooltip>
          </div>
        </div>
      )}
    </div>
  );
}

export const WorkspaceMindNode = memo(WorkspaceMindNodeInner);
