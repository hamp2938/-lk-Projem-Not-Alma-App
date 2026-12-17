import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { Calendar, FileText, Folder, Network, Type, Unlink, X } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useNavigation } from "@/core/navigation";
import { useWorkspace, type CrossLinkTargetType } from "@/core/storage";
import { cn } from "@/lib/utils";
import { flushBeforeLinkNavigate } from "./editorHistoryStore";
import { resolveWorkspaceLink } from "./linkUtils";

const VALID_TARGET_TYPES = new Set<CrossLinkTargetType>([
  "note",
  "folder",
  "mindmap",
  "agenda",
]);

function normalizeTargetType(raw: unknown): CrossLinkTargetType {
  if (typeof raw === "string" && VALID_TARGET_TYPES.has(raw as CrossLinkTargetType)) {
    return raw as CrossLinkTargetType;
  }
  return "note";
}

function renderChipIcon(targetType: CrossLinkTargetType, exists: boolean) {
  const mutedClass = exists ? undefined : "text-subtle-foreground";

  if (targetType === "note") {
    return (
      <FileText
        className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground", mutedClass)}
        strokeWidth={1.5}
        aria-hidden="true"
      />
    );
  }
  if (targetType === "folder") {
    return (
      <Folder
        className={cn("h-3.5 w-3.5 shrink-0 text-primary", mutedClass)}
        strokeWidth={1.5}
        aria-hidden="true"
      />
    );
  }
  if (targetType === "mindmap") {
    return (
      <Network
        className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground", mutedClass)}
        strokeWidth={1.5}
        aria-hidden="true"
      />
    );
  }
  return (
    <Calendar
      className={cn("h-3.5 w-3.5 shrink-0 text-primary", mutedClass)}
      strokeWidth={1.5}
      aria-hidden="true"
    />
  );
}

export interface WorkspaceLinkChipBadgeProps {
  targetType: CrossLinkTargetType;
  targetId: string;
  label?: string;
  onRemove?: () => void;
  removeLabel?: string;
  onContextMenu?: (event: MouseEvent<HTMLSpanElement>) => void;
  className?: string;
}

export function WorkspaceLinkChipBadge({
  targetType: rawTargetType,
  targetId,
  label = "",
  onRemove,
  removeLabel = "Bağlantıyı kaldır",
  onContextMenu,
  className,
}: WorkspaceLinkChipBadgeProps) {
  const { metadata } = useWorkspace();
  const { navigateToCrossLink } = useNavigation();

  const targetType = normalizeTargetType(rawTargetType);
  const resolved = resolveWorkspaceLink(
    { targetType, targetId, label },
    metadata,
  );

  const handleActivate = () => {
    if (!resolved.exists) {
      return;
    }
    flushBeforeLinkNavigate();
    navigateToCrossLink({ targetType, targetId });
  };

  const handleMouseDown = (event: MouseEvent<HTMLSpanElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleClick = (event: MouseEvent<HTMLSpanElement>) => {
    event.preventDefault();
    event.stopPropagation();
    handleActivate();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      handleActivate();
    }
  };

  const variantClass = resolved.exists
    ? `workspace-link-chip--${targetType}`
    : "workspace-link-chip--deleted";

  const trimmedLabel = label.trim();
  const isCustomAgendaLabel =
    targetType === "agenda" &&
    resolved.exists &&
    trimmedLabel.length > 0 &&
    trimmedLabel !== targetId;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="link"
          tabIndex={resolved.exists ? 0 : -1}
          aria-disabled={resolved.exists ? undefined : "true"}
          aria-label={
            resolved.exists
              ? `${resolved.typeLabel}: ${resolved.liveTitle}`
              : "Silinmiş öğe"
          }
          onMouseDown={handleMouseDown}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          onContextMenu={onContextMenu}
          className={cn(
            "group/chip workspace-link-chip max-w-full",
            variantClass,
            className,
          )}
        >
          {renderChipIcon(targetType, resolved.exists)}

          {!resolved.exists ? (
            <span className="inline-flex min-w-0 items-center gap-1">
              {trimmedLabel && trimmedLabel !== "Silinmiş öğe" && (
                <span className="max-w-[140px] truncate line-through opacity-75">
                  {trimmedLabel}
                </span>
              )}
              <span>Silinmiş öğe</span>
            </span>
          ) : targetType === "agenda" ? (
            isCustomAgendaLabel ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <span className="truncate">{trimmedLabel}</span>
                <span className="font-mono text-[11px] opacity-80">
                  {targetId}
                </span>
              </span>
            ) : (
              <span className="font-mono text-[12px]">{targetId}</span>
            )
          ) : (
            <span className="truncate">{resolved.displayLabel}</span>
          )}

          {onRemove && (
            <button
              type="button"
              title={removeLabel}
              aria-label={removeLabel}
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onRemove();
              }}
              className="-mr-0.5 ml-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-subtle-foreground opacity-0 transition-opacity duration-150 hover:bg-foreground/10 hover:text-destructive focus-visible:opacity-100 focus-visible:outline-1 focus-visible:outline-ring group-hover/chip:opacity-80 group-focus-within/chip:opacity-80 hover:!opacity-100"
            >
              <X className="h-2.5 w-2.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6}>
        <div className="flex flex-col gap-0.5">
          <span>{resolved.tooltipTitle}</span>
          {resolved.tooltipDetail && (
            <span className="text-[11px] opacity-80">
              {resolved.tooltipDetail}
            </span>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

const CONTEXT_MENU_WIDTH = 176;
const CONTEXT_MENU_HEIGHT = 76;

export function WorkspaceLinkChip({ node, editor, getPos }: NodeViewProps) {
  const { metadata } = useWorkspace();
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const targetType = normalizeTargetType(node.attrs.targetType);
  const targetId =
    typeof node.attrs.targetId === "string" ? node.attrs.targetId : "";
  const label = typeof node.attrs.label === "string" ? node.attrs.label : "";

  const isEditable = editor?.isEditable ?? false;

  useEffect(() => {
    if (!menuPos) return;

    const handlePointerDown = (event: globalThis.MouseEvent) => {
      if (
        menuRef.current &&
        event.target instanceof Node &&
        menuRef.current.contains(event.target)
      ) {
        return;
      }
      setMenuPos(null);
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuPos(null);
      }
    };

    const handleDismiss = () => setMenuPos(null);

    window.addEventListener("mousedown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("scroll", handleDismiss, true);
    window.addEventListener("blur", handleDismiss);

    return () => {
      window.removeEventListener("mousedown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("scroll", handleDismiss, true);
      window.removeEventListener("blur", handleDismiss);
    };
  }, [menuPos]);

  const resolvePos = (): number | null => {
    if (typeof getPos !== "function") return null;
    const pos = getPos();
    return typeof pos === "number" ? pos : null;
  };

  const handleRemove = () => {
    setMenuPos(null);
    const pos = resolvePos();
    if (pos === null || !editor) return;
    editor.chain().focus().removeWorkspaceLinkAt(pos).run();
  };

  const handleUnlinkToText = () => {
    setMenuPos(null);
    const pos = resolvePos();
    if (pos === null || !editor) return;
    const resolved = resolveWorkspaceLink(
      { targetType, targetId, label },
      metadata,
    );
    const fallbackText = label.trim() || resolved.displayLabel;
    editor.chain().focus().unlinkWorkspaceLinkAt(pos, fallbackText).run();
  };

  const handleContextMenu = (event: MouseEvent<HTMLSpanElement>) => {
    if (!isEditable) return;
    event.preventDefault();
    event.stopPropagation();

    const maxX = Math.max(8, window.innerWidth - CONTEXT_MENU_WIDTH - 8);
    const maxY = Math.max(8, window.innerHeight - CONTEXT_MENU_HEIGHT - 8);
    setMenuPos({
      x: Math.min(Math.max(8, event.clientX), maxX),
      y: Math.min(Math.max(8, event.clientY), maxY),
    });
  };

  return (
    <NodeViewWrapper as="span" className="inline" contentEditable={false}>
      <WorkspaceLinkChipBadge
        targetType={targetType}
        targetId={targetId}
        label={label}
        onRemove={isEditable ? handleUnlinkToText : undefined}
        removeLabel="Düz metne çevir"
        onContextMenu={isEditable ? handleContextMenu : undefined}
      />

      {menuPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Bağlantı seçenekleri"
            style={{
              position: "fixed",
              left: `${menuPos.x}px`,
              top: `${menuPos.y}px`,
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className="z-50 min-w-[172px] rounded-xl border border-bento-border bg-popover p-1 text-[13px] text-popover-foreground"
          >
            <button
              type="button"
              role="menuitem"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleRemove();
              }}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-destructive transition-colors duration-150 hover:bg-destructive/10 focus-visible:bg-destructive/10 focus-visible:outline-none"
            >
              <Unlink
                className="h-3.5 w-3.5 shrink-0"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Bağlantıyı kaldır</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleUnlinkToText();
              }}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-foreground transition-colors duration-150 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
            >
              <Type
                className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Düz metne çevir</span>
            </button>
          </div>,
          document.body,
        )}
    </NodeViewWrapper>
  );
}
