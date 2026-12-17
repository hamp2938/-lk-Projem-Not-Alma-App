import { Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MindMapEdgeLineStyle, MindMapEdgeVariant } from "@/core/storage";
import { cn } from "@/lib/utils";
import {
  MINDMAP_EDGE_LABEL_MAX_CHARS,
  normalizeEdgeLineStyle,
  normalizeEdgeVariant,
  type WorkspaceFlowEdge,
} from "./mindmapUtils";

interface EdgeInspectorPanelProps {
  edge: WorkspaceFlowEdge;
  onUpdateEdge: (
    edgeId: string,
    patch: {
      type?: MindMapEdgeVariant;
      lineStyle?: MindMapEdgeLineStyle;
      label?: string;
    },
  ) => void;
  onDeleteEdge: (edgeId: string) => void;
  onClose: () => void;
}

const EDGE_TYPES: ReadonlyArray<{ id: MindMapEdgeVariant; label: string }> = [
  { id: "default", label: "Kıvrımlı" },
  { id: "smoothstep", label: "Köşeli" },
  { id: "straight", label: "Düz" },
];

const LINE_STYLES: ReadonlyArray<{ id: MindMapEdgeLineStyle; label: string }> = [
  { id: "solid", label: "Düz" },
  { id: "dashed", label: "Kesikli" },
];

export function EdgeInspectorPanel({
  edge,
  onUpdateEdge,
  onDeleteEdge,
  onClose,
}: EdgeInspectorPanelProps) {
  const currentType = normalizeEdgeVariant(edge.type);
  const currentLineStyle = normalizeEdgeLineStyle(edge.data?.lineStyle);
  const currentLabel = typeof edge.label === "string" ? edge.label : "";

  return (
    <aside
      aria-label="Bağlantı ayarları"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="flex shrink-0 flex-col border-t border-border/50 bg-drawer md:w-64 md:border-t-0 md:border-l"
    >
      <div className="flex h-10 items-center justify-between border-b border-border/40 px-3">
        <h2 className="text-[13px] font-medium tracking-tight text-foreground">
          Bağlantı Ayarları
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Denetçiyi kapat"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex flex-col gap-4 p-3">
        {/* Edge Type */}
        <div className="space-y-1.5">
          <span className="block text-[11px] font-medium text-muted-foreground">
            Bağlantı Tipi
          </span>
          <div className="grid grid-cols-3 gap-0.5 rounded-md bg-background/60 p-0.5">
            {EDGE_TYPES.map((option) => {
              const active = currentType === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onUpdateEdge(edge.id, { type: option.id })}
                  className={cn(
                    "h-[30px] rounded-sm px-2 text-[13px] font-medium transition-colors",
                    active
                      ? "bg-surface-elevated text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Line Style */}
        <div className="space-y-1.5">
          <span className="block text-[11px] font-medium text-muted-foreground">
            Çizgi Stili
          </span>
          <div className="grid grid-cols-2 gap-0.5 rounded-md bg-background/60 p-0.5">
            {LINE_STYLES.map((option) => {
              const active = currentLineStyle === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() =>
                    onUpdateEdge(edge.id, { lineStyle: option.id })
                  }
                  className={cn(
                    "h-[30px] rounded-sm px-2 text-[13px] font-medium transition-colors",
                    active
                      ? "bg-surface-elevated text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Edge Label */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="edge-label-input"
              className="block text-[11px] font-medium text-muted-foreground"
            >
              Etiket
            </label>
            {currentLabel.length > 40 && (
              <span className="font-mono text-[11px] text-subtle-foreground">
                {currentLabel.length}/{MINDMAP_EDGE_LABEL_MAX_CHARS}
              </span>
            )}
          </div>
          <div className="relative flex items-center">
            <Input
              id="edge-label-input"
              value={currentLabel}
              maxLength={MINDMAP_EDGE_LABEL_MAX_CHARS}
              onChange={(e) =>
                onUpdateEdge(edge.id, {
                  label: e.target.value.slice(0, MINDMAP_EDGE_LABEL_MAX_CHARS),
                })
              }
              placeholder="Kısa etiket..."
              className="h-8 pr-7 text-xs"
            />
            {currentLabel.length > 0 && (
              <button
                type="button"
                aria-label="Etiketi temizle"
                onClick={() => onUpdateEdge(edge.id, { label: "" })}
                className="absolute right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-sm text-subtle-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-border/50 pt-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onDeleteEdge(edge.id)}
            className="w-full justify-center gap-1.5 text-[13px] text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Bağlantıyı Sil</span>
          </Button>
        </div>
      </div>
    </aside>
  );
}
