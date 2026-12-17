import { useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Link2 } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { LinkTargetPickerContent } from "./LinkTargetPickerContent";
import { insertWorkspaceLinkAtRange, type LinkTargetOption } from "./linkUtils";

interface LinkPickerTriggerButtonProps {
  editor: Editor | null;
  variant?: "default" | "compact";
}

export function LinkPickerTriggerButton({
  editor,
  variant = "default",
}: LinkPickerTriggerButtonProps) {
  const [open, setOpen] = useState(false);
  const capturedRangeRef = useRef<{
    from: number;
    to: number;
    text: string;
  }>({ from: 0, to: 0, text: "" });

  const captureCurrentSelection = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const text =
      from !== to ? editor.state.doc.textBetween(from, to, " ") : "";
    capturedRangeRef.current = { from, to, text };
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      captureCurrentSelection();
    }
    setOpen(nextOpen);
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
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={!editor}
              onMouseDown={(e) => {
                e.preventDefault();
                captureCurrentSelection();
              }}
              aria-label="Bağla (Ctrl+Shift+K)"
              className={cn(
                "inline-flex shrink-0 items-center justify-center gap-1 rounded-md border border-transparent font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40",
                variant === "compact"
                  ? "h-[30px] px-2 text-xs"
                  : "min-h-[44px] px-2 text-[13px] md:min-h-0 md:h-[30px]",
              )}
            >
              <Link2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Bağla</span>
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side={variant === "compact" ? "top" : "bottom"} sideOffset={6}>
          Bağla (Ctrl+Shift+K)
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-[340px] max-w-[calc(100vw-24px)] p-0"
      >
        {open && (
          <LinkTargetPickerContent
            selectedText={capturedRangeRef.current.text}
            onSelectTarget={handleSelectTarget}
            onClose={() => {
              setOpen(false);
              editor?.commands.focus();
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}
