import { useMemo, useState } from "react";
import {
  MoreHorizontal,
  Network,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { UuidIndexEntry } from "@/core/storage";
import { compareTurkish, normalizeTr } from "@/features/notes/treeUtils";
import { cn } from "@/lib/utils";

interface MindMapSidebarProps {
  maps: UuidIndexEntry[];
  activeMapId: string | null;
  onSelectMap: (id: string) => void;
  onCreateMap: () => void;
  onRenameMap: (entry: UuidIndexEntry) => void;
  onDeleteMap: (entry: UuidIndexEntry) => void;
}

export function MindMapSidebar({
  maps,
  activeMapId,
  onSelectMap,
  onCreateMap,
  onRenameMap,
  onDeleteMap,
}: MindMapSidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredMaps = useMemo(() => {
    const q = normalizeTr(searchQuery.trim());
    const sorted = [...maps].sort((a, b) => compareTurkish(a.title, b.title));
    if (!q) {
      return sorted;
    }
    return sorted.filter((entry) => normalizeTr(entry.title).includes(q));
  }, [maps, searchQuery]);

  return (
    <aside
      aria-label="Zihin haritaları listesi"
      className="flex h-full min-h-0 w-full flex-col bg-transparent"
    >
      {/* Header */}
      <div className="flex h-11 shrink-0 items-center justify-between px-3.5 pt-1">
        <span className="text-[13px] font-semibold tracking-tight text-foreground">
          Zihin Haritaları
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onCreateMap}
              aria-label="Yeni zihin haritası"
              className="h-7 w-7 rounded-xl text-muted-foreground hover:text-foreground"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Yeni Zihin Haritası</TooltipContent>
        </Tooltip>
      </div>

      {/* Search */}
      <div className="shrink-0 px-3 pt-1 pb-2.5">
        <div className="flex h-9 items-center gap-1.5 rounded-xl border border-bento-border bg-background/55 px-2.5 transition-colors focus-within:border-accent-border">
          <Search
            className="h-3.5 w-3.5 shrink-0 text-subtle-foreground"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Harita ara..."
            aria-label="Zihin haritası ara"
            className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-foreground placeholder:text-subtle-foreground outline-none"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Aramayı temizle"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-subtle-foreground hover:text-foreground"
            >
              <X className="h-3 w-3" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* Map List */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2.5">
        {filteredMaps.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-3 py-8 text-center">
            <p className="text-xs text-muted-foreground">
              {maps.length === 0
                ? "Henüz zihin haritası yok."
                : "Eşleşen harita bulunamadı."}
            </p>
            {maps.length === 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCreateMap}
                className="mt-3 gap-1.5 rounded-xl text-xs"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Yeni Harita</span>
              </Button>
            )}
          </div>
        ) : (
          <ul className="space-y-1">
            {filteredMaps.map((entry) => {
              const isActive = entry.id === activeMapId;
              return (
                <li
                  key={entry.id}
                  data-active={isActive ? "true" : "false"}
                  className={cn(
                    "workspace-glow-row group flex min-h-[44px] items-center gap-1 rounded-xl border px-2.5 transition-colors duration-150 md:min-h-[36px]",
                    isActive
                      ? "border-transparent bg-accent-soft text-foreground"
                      : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectMap(entry.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left"
                  >
                    {isActive ? (
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full bg-primary"
                      />
                    ) : (
                      <Network
                        className="h-3.5 w-3.5 shrink-0 text-subtle-foreground"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate text-[13px] font-medium">
                      {entry.title}
                    </span>
                  </button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`${entry.title} seçenekleri`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-subtle-foreground opacity-100 transition-opacity hover:bg-accent hover:text-foreground md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 data-[state=open]:opacity-100"
                      >
                        <MoreHorizontal
                          className="h-3.5 w-3.5"
                          strokeWidth={1.5}
                        />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40 shadow-none">
                      <DropdownMenuItem onSelect={() => onRenameMap(entry)}>
                        <Pencil className="mr-2 h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Yeniden Adlandır</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => onDeleteMap(entry)}
                        className="text-destructive focus:text-destructive"
                      >
                        <Trash2 className="mr-2 h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Sil</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
