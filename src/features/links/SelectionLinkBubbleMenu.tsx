import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TextSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { Link2 } from "lucide-react";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import { LinkTargetPickerContent } from "./LinkTargetPickerContent";
import { insertWorkspaceLinkAtRange, type LinkTargetOption } from "./linkUtils";

interface SelectionLinkBubbleMenuProps {
  editor: Editor | null;
}

interface FloatingPosition {
  left: number;
  top: number;
  placement: "above" | "below";
}

export function SelectionLinkBubbleMenu({
  editor,
}: SelectionLinkBubbleMenuProps) {
  const [visible, setVisible] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [position, setPosition] = useState<FloatingPosition>({
    left: 0,
    top: 0,
    placement: "above",
  });

  const pickerOpenRef = useRef(false);
  pickerOpenRef.current = pickerOpen;

  const capturedRangeRef = useRef<{
    from: number;
    to: number;
    text: string;
  }>({ from: 0, to: 0, text: "" });

  const updateMenuState = useCallback(
    (forceShowForShortcut = false) => {
      if (!editor || editor.isDestroyed) {
        setVisible(false);
        return;
      }

      if (pickerOpenRef.current && !forceShowForShortcut) {
        return;
      }

      const { selection } = editor.state;
      const isTextSelection = selection instanceof TextSelection;
      const hasRange = !selection.empty && isTextSelection;
      const selectedText = hasRange
        ? editor.state.doc.textBetween(selection.from, selection.to, " ")
        : "";

      if (!forceShowForShortcut) {
        if (!editor.isFocused || !hasRange || selectedText.trim().length === 0) {
          setVisible(false);
          return;
        }
      } else if (!editor.isFocused) {
        return;
      }

      try {
        const startCoords = editor.view.coordsAtPos(selection.from);
        const endCoords = editor.view.coordsAtPos(selection.to);

        const rawCenterX = (startCoords.left + endCoords.right) / 2;
        const clampedX = Math.max(
          72,
          Math.min(window.innerWidth - 72, rawCenterX),
        );

        const placeBelow = startCoords.top < 96;
        const top = placeBelow ? endCoords.bottom + 8 : startCoords.top - 8;

        setPosition({
          left: clampedX,
          top,
          placement: placeBelow ? "below" : "above",
        });
        setVisible(true);
      } catch {
        setVisible(false);
      }
    },
    [editor],
  );

  useEffect(() => {
    if (!editor) return;

    const handleSelectionOrTransaction = () => {
      updateMenuState(false);
    };

    const handleBlur = () => {
      window.setTimeout(() => {
        if (!pickerOpenRef.current) {
          setVisible(false);
        }
      }, 120);
    };

    const handleViewportChange = () => {
      if (visible || pickerOpenRef.current) {
        updateMenuState(pickerOpenRef.current);
      }
    };

    editor.on("selectionUpdate", handleSelectionOrTransaction);
    editor.on("transaction", handleSelectionOrTransaction);
    editor.on("focus", handleSelectionOrTransaction);
    editor.on("blur", handleBlur);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      editor.off("selectionUpdate", handleSelectionOrTransaction);
      editor.off("transaction", handleSelectionOrTransaction);
      editor.off("focus", handleSelectionOrTransaction);
      editor.off("blur", handleBlur);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [editor, updateMenuState, visible]);

  // Ctrl+Shift+K / Cmd+Shift+K shortcut inside the focused editor
  useEffect(() => {
    if (!editor) return;

    const dom = editor.view.dom;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.shiftKey &&
        !event.altKey &&
        (event.key.toLowerCase() === "k" || event.code === "KeyK")
      ) {
        event.preventDefault();
        event.stopPropagation();
        const { from, to } = editor.state.selection;
        const text =
          from !== to ? editor.state.doc.textBetween(from, to, " ") : "";
        capturedRangeRef.current = { from, to, text };
        updateMenuState(true);
        setPickerOpen(true);
      }
    };

    dom.addEventListener("keydown", handleKeyDown);
    return () => {
      dom.removeEventListener("keydown", handleKeyDown);
    };
  }, [editor, updateMenuState]);

  const handleOpenPicker = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const text =
      from !== to ? editor.state.doc.textBetween(from, to, " ") : "";
    capturedRangeRef.current = { from, to, text };
    setPickerOpen(true);
  };

  const handleSelectTarget = (target: LinkTargetOption) => {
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
    setPickerOpen(false);
    setVisible(false);
  };

  if ((!visible && !pickerOpen) || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      style={{
        position: "fixed",
        left: `${position.left}px`,
        top: `${position.top}px`,
        transform:
          position.placement === "above"
            ? "translate(-50%, -100%)"
            : "translate(-50%, 0)",
        zIndex: 40,
      }}
    >
      <Popover
        open={pickerOpen}
        onOpenChange={(nextOpen) => {
          setPickerOpen(nextOpen);
          if (!nextOpen) {
            updateMenuState(false);
          }
        }}
      >
        <PopoverAnchor asChild>
          <div className="inline-flex items-center rounded-lg border border-border/80 bg-popover p-0.5 text-popover-foreground">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleOpenPicker();
              }}
              aria-label="Seçili metni bağla"
              className="inline-flex h-[30px] items-center gap-1.5 rounded-md px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              <Link2 className="h-3.5 w-3.5 text-primary" strokeWidth={1.5} />
              <span>Bağla</span>
              <span className="font-mono text-[10px] text-subtle-foreground">
                Ctrl+Shift+K
              </span>
            </button>
          </div>
        </PopoverAnchor>

        <PopoverContent
          align="center"
          side={position.placement === "above" ? "top" : "bottom"}
          sideOffset={6}
          className="w-[340px] max-w-[calc(100vw-24px)] p-0"
        >
          {pickerOpen && (
            <LinkTargetPickerContent
              selectedText={capturedRangeRef.current.text}
              onSelectTarget={handleSelectTarget}
              onClose={() => {
                setPickerOpen(false);
                setVisible(false);
                editor?.commands.focus();
              }}
            />
          )}
        </PopoverContent>
      </Popover>
    </div>,
    document.body,
  );
}
