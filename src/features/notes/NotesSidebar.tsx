import { useEffect, useMemo, useRef } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import type {
  FolderRecord,
  TagDefinition,
  UuidIndexEntry,
} from "@/core/storage";
import { cn } from "@/lib/utils";
import { getTagDotColor } from "./tagColors";
import { TagPill } from "./TagPill";
import {
  buildNotesTree,
  compareTurkish,
  getFlattenedFolderOptions,
  type FolderOption,
  type FolderTreeNode,
} from "./treeUtils";

interface NotesSidebarProps {
  folders: Record<string, FolderRecord>;
  notes: UuidIndexEntry[];
  tags: Record<string, TagDefinition>;
  selectedNoteId: string | null;
  highlightedFolderId?: string | null;
  searchQuery: string;
  selectedTagIds: string[];
  expandedFolderIds: Set<string>;
  onSearchQueryChange: (value: string) => void;
  onToggleFilterTag: (tagId: string) => void;
  onClearFilters: () => void;
  onToggleFolderExpand: (folderId: string) => void;
  onSelectNote: (noteId: string) => void;
  onCreateNote: (parentId: string | null) => void;
  onCreateFolder: (parentId: string | null) => void;
  onRenameFolder: (folder: FolderRecord) => void;
  onDeleteFolder: (folder: FolderRecord) => void;
  onOpenFolderTags: (folder: FolderRecord) => void;
  onRenameNote: (note: UuidIndexEntry) => void;
  onMoveNote: (noteId: string, targetParentId: string | null) => void;
  onDeleteNote: (note: UuidIndexEntry) => void;
  onOpenNoteTags: (note: UuidIndexEntry) => void;
  onOpenTagManager: () => void;
  className?: string;
}

export function NotesSidebar({
  folders,
  notes,
  tags,
  selectedNoteId,
  highlightedFolderId = null,
  searchQuery,
  selectedTagIds,
  expandedFolderIds,
  onSearchQueryChange,
  onToggleFilterTag,
  onClearFilters,
  onToggleFolderExpand,
  onSelectNote,
  onCreateNote,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onOpenFolderTags,
  onRenameNote,
  onMoveNote,
  onDeleteNote,
  onOpenNoteTags,
  onOpenTagManager,
  className,
}: NotesSidebarProps) {
  const sortedTags = useMemo(() => {
    return Object.values(tags).sort((a, b) => compareTurkish(a.name, b.name));
  }, [tags]);

  const tree = useMemo(
    () =>
      buildNotesTree(folders, notes, {
        searchQuery,
        selectedTagIds,
      }),
    [folders, notes, searchQuery, selectedTagIds],
  );

  const folderOptions = useMemo<FolderOption[]>(
    () => getFlattenedFolderOptions(folders),
    [folders],
  );

  const treeContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!highlightedFolderId) return;
    const container = treeContainerRef.current;
    if (!container) return;
    const row = container.querySelector<HTMLElement>(
      `[data-folder-id="${CSS.escape(highlightedFolderId)}"]`,
    );
    row?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [highlightedFolderId]);

  const totalItems = Object.keys(folders).length + notes.length;
  const isEmptyWorkspace = totalItems === 0;
  const isEmptyFilter =
    !isEmptyWorkspace &&
    tree.hasActiveFilter &&
    tree.rootFolders.length === 0 &&
    tree.rootNotes.length === 0;

  const renderNoteRow = (note: UuidIndexEntry, depth: number) => {
    const isSelected = selectedNoteId === note.id;
    const paddingLeft = 10 + depth * 14;
    const noteDirectTags = note.tagIds
      .map((id) => tags[id])
      .filter((t): t is TagDefinition => Boolean(t))
      .slice(0, 2);

    return (
      <div
        key={note.id}
        data-active={isSelected ? "true" : "false"}
        style={{ paddingLeft: `${paddingLeft}px` }}
        className={cn(
          "workspace-glow-row group flex min-h-[44px] items-center justify-between gap-1 rounded-xl border pr-1.5 transition-colors duration-150 md:min-h-0 md:h-[34px]",
          isSelected
            ? "border-transparent bg-accent-soft text-foreground"
            : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
      >
        <button
          type="button"
          onClick={() => onSelectNote(note.id)}
          className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-[13px] md:py-1"
        >
          <FileText
            className={cn(
              "h-3.5 w-3.5 shrink-0",
              isSelected ? "text-primary" : "text-muted-foreground",
            )}
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span className="truncate font-medium">{note.title}</span>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {noteDirectTags.length > 0 && (
            <span
              aria-hidden="true"
              className="flex items-center gap-1 pr-0.5 opacity-55 transition-opacity group-hover:opacity-100"
            >
              {noteDirectTags.map((tag) => (
                <span
                  key={tag.id}
                  className="h-[5px] w-[5px] rounded-full"
                  style={{ backgroundColor: getTagDotColor(tag.color) }}
                />
              ))}
            </span>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`${note.title} için işlemler`}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground opacity-80 transition-opacity hover:bg-accent hover:text-foreground md:h-6 md:w-6 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 data-[state=open]:opacity-100"
              >
                <MoreHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onRenameNote(note)}>
                <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Yeniden Adlandır</span>
              </DropdownMenuItem>

              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <FolderInput className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Klasöre Taşı</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-h-64 overflow-y-auto">
                  <DropdownMenuLabel>Hedef Klasör</DropdownMenuLabel>
                  <DropdownMenuItem
                    onClick={() => onMoveNote(note.id, null)}
                  >
                    <span className="flex flex-1 items-center gap-2">
                      <Folder className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Kök Dizin</span>
                    </span>
                    {note.parentId === null && (
                      <Check
                        className="h-3.5 w-3.5 text-primary"
                        strokeWidth={1.5}
                      />
                    )}
                  </DropdownMenuItem>

                  {folderOptions.length > 0 && <DropdownMenuSeparator />}

                  {folderOptions.map((option) => (
                    <DropdownMenuItem
                      key={option.id}
                      onClick={() => onMoveNote(note.id, option.id)}
                      style={{ paddingLeft: `${8 + option.depth * 12}px` }}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        <Folder
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={1.5}
                        />
                        <span className="truncate">{option.title}</span>
                      </span>
                      {note.parentId === option.id && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-primary"
                          strokeWidth={1.5}
                        />
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuItem onClick={() => onOpenNoteTags(note)}>
                <Tag className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Etiketler</span>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                variant="destructive"
                onClick={() => onDeleteNote(note)}
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Sil</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    );
  };

  const renderFolderNode = (node: FolderTreeNode, depth: number) => {
    const { folder, childFolders, notes: childNotes } = node;
    const isExpanded =
      tree.hasActiveFilter || expandedFolderIds.has(folder.id);
    const isHighlighted = highlightedFolderId === folder.id;
    const hasChildren = childFolders.length > 0 || childNotes.length > 0;
    const paddingLeft = 6 + depth * 14;
    const folderDirectTags = folder.tagIds
      .map((id) => tags[id])
      .filter((t): t is TagDefinition => Boolean(t))
      .slice(0, 2);

    return (
      <div key={folder.id}>
        <div
          data-folder-id={folder.id}
          data-active={isHighlighted ? "true" : "false"}
          style={{ paddingLeft: `${paddingLeft}px` }}
          className={cn(
            "workspace-glow-row group flex min-h-[44px] items-center justify-between gap-1 rounded-xl border pr-1.5 text-foreground transition-colors duration-150 md:min-h-0 md:h-[34px]",
            isHighlighted
              ? "border-transparent bg-accent-soft text-foreground"
              : "border-transparent hover:bg-accent",
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleFolderExpand(folder.id)}
              aria-label={
                isExpanded
                  ? `${folder.title} klasörünü daralt`
                  : `${folder.title} klasörünü genişlet`
              }
              aria-expanded={isExpanded}
              className="flex h-7 w-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground md:h-6"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              )}
            </button>

            <button
              type="button"
              onClick={() => onToggleFolderExpand(folder.id)}
              className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-left text-[13px] md:py-1"
            >
              {isExpanded ? (
                <FolderOpen
                  className="h-3.5 w-3.5 shrink-0 text-primary"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              ) : (
                <Folder
                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              )}
              <span className="truncate font-medium">{folder.title}</span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {folderDirectTags.length > 0 && (
              <span
                aria-hidden="true"
                className="flex items-center gap-1 pr-0.5 opacity-55 transition-opacity group-hover:opacity-100"
              >
                {folderDirectTags.map((tag) => (
                  <span
                    key={tag.id}
                    className="h-[5px] w-[5px] rounded-full"
                    style={{ backgroundColor: getTagDotColor(tag.color) }}
                  />
                ))}
              </span>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`${folder.title} klasörü işlemleri`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground opacity-80 transition-opacity hover:bg-accent hover:text-foreground md:h-6 md:w-6 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 data-[state=open]:opacity-100"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onCreateNote(folder.id)}>
                  <FilePlus2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Yeni Not Ekle</span>
                </DropdownMenuItem>

                <DropdownMenuItem onClick={() => onCreateFolder(folder.id)}>
                  <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Alt Klasör Ekle</span>
                </DropdownMenuItem>

                <DropdownMenuItem onClick={() => onRenameFolder(folder)}>
                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Yeniden Adlandır</span>
                </DropdownMenuItem>

                <DropdownMenuItem onClick={() => onOpenFolderTags(folder)}>
                  <Tag className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Etiketler</span>
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => onDeleteFolder(folder)}
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Sil</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {isExpanded && hasChildren && (
          <div className="space-y-0.5">
            {childFolders.map((child) => renderFolderNode(child, depth + 1))}
            {childNotes.map((childNote) => renderNoteRow(childNote, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      aria-label="Notlar ve klasörler listesi"
      className={cn(
        "relative flex h-full min-h-0 w-full flex-col bg-transparent",
        className,
      )}
    >
      {/* Top Toolbar */}
      <div className="flex h-11 shrink-0 items-center justify-between px-3.5 pt-1">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold tracking-tight text-foreground">
            Klasörler &amp; Notlar
          </span>
          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-background/70 px-1.5 font-mono text-[11px] text-muted-foreground">
            {notes.length}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => onCreateNote(null)}
                aria-label="Yeni Not"
                className="min-h-[40px] min-w-[40px] rounded-xl text-muted-foreground hover:text-foreground md:min-h-0 md:min-w-0 md:h-7 md:w-7"
              >
                <FilePlus2 className="h-4 w-4" strokeWidth={1.5} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Yeni Not</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => onCreateFolder(null)}
                aria-label="Yeni Klasör"
                className="min-h-[40px] min-w-[40px] rounded-xl text-muted-foreground hover:text-foreground md:min-h-0 md:min-w-0 md:h-7 md:w-7"
              >
                <FolderPlus className="h-4 w-4" strokeWidth={1.5} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Yeni Klasör</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onOpenTagManager}
                aria-label="Etiketleri Yönet"
                className="min-h-[40px] min-w-[40px] rounded-xl text-muted-foreground hover:text-foreground md:min-h-0 md:min-w-0 md:h-7 md:w-7"
              >
                <Tag className="h-4 w-4" strokeWidth={1.5} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Etiketleri Yönet</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Unified Quick Search & Inline Tag Filter Trigger */}
      <div className="shrink-0 space-y-2 px-3 pt-1 pb-2.5">
        <div className="flex h-9 items-center gap-1 rounded-xl border border-bento-border bg-background/55 px-2.5 transition-colors focus-within:border-accent-border">
          <Search
            className="h-3.5 w-3.5 shrink-0 text-subtle-foreground"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Ara..."
            aria-label="Başlıkta ara"
            className="h-full min-w-0 flex-1 bg-transparent px-1 text-[13px] text-foreground placeholder:text-subtle-foreground outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange("")}
              aria-label="Aramayı temizle"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
            >
              <X className="h-3 w-3" strokeWidth={1.5} />
            </button>
          )}

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Etiketlere göre filtrele"
                className={cn(
                  "inline-flex h-6 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                  selectedTagIds.length > 0
                    ? "bg-accent-soft text-primary"
                    : "bg-bento-card/80 text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <span>Etiketler</span>
                {selectedTagIds.length > 0 && (
                  <span className="font-mono text-[10px]">
                    ({selectedTagIds.length})
                  </span>
                )}
                <ChevronDown
                  className="h-3 w-3 opacity-70"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={6} className="w-56 p-1.5">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Etiket Filtresi
                </span>
                {selectedTagIds.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearFilters}
                    className="text-[11px] text-primary hover:underline"
                  >
                    Temizle
                  </button>
                )}
              </div>

              <div className="mt-0.5 max-h-56 space-y-0.5 overflow-y-auto">
                {sortedTags.length === 0 ? (
                  <p className="px-2 py-4 text-center text-[12px] text-muted-foreground">
                    Henüz etiket yok.
                  </p>
                ) : (
                  sortedTags.map((tag) => {
                    const active = selectedTagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => onToggleFilterTag(tag.id)}
                        aria-pressed={active}
                        className={cn(
                          "flex h-8 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-[13px] transition-colors duration-150",
                          active
                            ? "bg-accent text-foreground font-medium"
                            : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 shrink-0 rounded-full opacity-80"
                            style={{
                              backgroundColor: getTagDotColor(tag.color),
                            }}
                          />
                          <span className="truncate">
                            <span className="text-subtle-foreground">#</span>
                            {tag.name}
                          </span>
                        </span>
                        {active && (
                          <Check
                            className="h-3.5 w-3.5 shrink-0 text-primary"
                            strokeWidth={1.5}
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="mt-1 border-t border-border/40 pt-1">
                <button
                  type="button"
                  onClick={onOpenTagManager}
                  className="flex h-7 w-full items-center gap-2 rounded-lg px-2 text-left text-[12px] text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground"
                >
                  <Tag className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Etiketleri Yönet</span>
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {/* Active Tag Filter Chips (only shown while filtering) */}
        {selectedTagIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {selectedTagIds
              .map((id) => tags[id])
              .filter((t): t is TagDefinition => Boolean(t))
              .map((tag) => (
                <TagPill
                  key={tag.id}
                  tag={tag}
                  onRemove={() => onToggleFilterTag(tag.id)}
                />
              ))}
          </div>
        )}
      </div>

      {/* Hierarchical Tree */}
      <div ref={treeContainerRef} className="min-h-0 flex-1 overflow-y-auto px-2 pb-2.5">
        {isEmptyWorkspace ? (
          <div className="flex flex-col items-center justify-center px-3 py-10 text-center">
            <p className="text-xs text-muted-foreground">
              Henüz klasör veya not yok.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => onCreateNote(null)}
                className="gap-1"
              >
                <FilePlus2 className="h-3 w-3" strokeWidth={1.5} />
                <span>Yeni Not</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => onCreateFolder(null)}
                className="gap-1"
              >
                <FolderPlus className="h-3 w-3" strokeWidth={1.5} />
                <span>Yeni Klasör</span>
              </Button>
            </div>
          </div>
        ) : isEmptyFilter ? (
          <div className="flex flex-col items-center justify-center px-3 py-10 text-center">
            <p className="text-xs text-muted-foreground">
              Filtreye uyan öğe bulunamadı.
            </p>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={onClearFilters}
              className="mt-3"
            >
              Filtreleri Temizle
            </Button>
          </div>
        ) : (
          <div className="space-y-0.5">
            {tree.rootFolders.map((node) => renderFolderNode(node, 0))}
            {tree.rootNotes.map((note) => renderNoteRow(note, 0))}
          </div>
        )}
      </div>
    </aside>
  );
}
