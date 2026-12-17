import type { FolderRecord, UuidIndexEntry } from "@/core/storage";

export interface FolderTreeNode {
  folder: FolderRecord;
  childFolders: FolderTreeNode[];
  notes: UuidIndexEntry[];
}

export interface NotesTreeResult {
  rootFolders: FolderTreeNode[];
  rootNotes: UuidIndexEntry[];
  hasActiveFilter: boolean;
  totalMatches: number;
}

export interface FolderOption {
  id: string;
  title: string;
  depth: number;
}

export function compareTurkish(a: string, b: string): number {
  return a.localeCompare(b, "tr-TR", { sensitivity: "base" });
}

export function normalizeTr(value: string): string {
  return value.trim().toLocaleLowerCase("tr-TR");
}

function sortFolders(a: FolderRecord, b: FolderRecord): number {
  if (a.order !== b.order) {
    return a.order - b.order;
  }
  return compareTurkish(a.title, b.title);
}

function sortNotes(a: UuidIndexEntry, b: UuidIndexEntry): number {
  return compareTurkish(a.title, b.title);
}

/**
 * Builds a hierarchical folder + note tree with strict NO-INHERITANCE filtering:
 * notes match ONLY against their own title and own tagIds, never parent folder tagIds.
 */
export function buildNotesTree(
  foldersMap: Record<string, FolderRecord>,
  notesList: UuidIndexEntry[],
  options: { searchQuery: string; selectedTagIds: string[] },
): NotesTreeResult {
  const normalizedQuery = normalizeTr(options.searchQuery);
  const selectedTagIds = options.selectedTagIds;
  const hasActiveFilter =
    normalizedQuery.length > 0 || selectedTagIds.length > 0;

  const matchesEntity = (title: string, tagIds: string[]): boolean => {
    if (normalizedQuery.length > 0) {
      if (!normalizeTr(title).includes(normalizedQuery)) {
        return false;
      }
    }
    if (selectedTagIds.length > 0) {
      for (const tagId of selectedTagIds) {
        if (!tagIds.includes(tagId)) {
          return false;
        }
      }
    }
    return true;
  };

  const foldersByParent = new Map<string | null, FolderRecord[]>();
  for (const folder of Object.values(foldersMap)) {
    const parentKey =
      folder.parentId && foldersMap[folder.parentId] ? folder.parentId : null;
    const list = foldersByParent.get(parentKey) ?? [];
    list.push(folder);
    foldersByParent.set(parentKey, list);
  }
  for (const list of foldersByParent.values()) {
    list.sort(sortFolders);
  }

  const notesByParent = new Map<string | null, UuidIndexEntry[]>();
  for (const note of notesList) {
    if (note.type !== "note") {
      continue;
    }
    const parentKey =
      note.parentId && foldersMap[note.parentId] ? note.parentId : null;
    const list = notesByParent.get(parentKey) ?? [];
    list.push(note);
    notesByParent.set(parentKey, list);
  }
  for (const list of notesByParent.values()) {
    list.sort(sortNotes);
  }

  let totalMatches = 0;
  const visitedFolders = new Set<string>();

  const buildFolderNode = (folder: FolderRecord): FolderTreeNode | null => {
    if (visitedFolders.has(folder.id)) {
      return null;
    }
    visitedFolders.add(folder.id);

    const rawChildFolders = foldersByParent.get(folder.id) ?? [];
    const visibleChildFolders: FolderTreeNode[] = [];
    for (const child of rawChildFolders) {
      const built = buildFolderNode(child);
      if (built) {
        visibleChildFolders.push(built);
      }
    }

    const rawNotes = notesByParent.get(folder.id) ?? [];
    const visibleNotes = hasActiveFilter
      ? rawNotes.filter((note) => matchesEntity(note.title, note.tagIds))
      : rawNotes;

    if (hasActiveFilter) {
      const folderDirectMatch = matchesEntity(folder.title, folder.tagIds);
      if (folderDirectMatch) {
        totalMatches += 1;
      }
      totalMatches += visibleNotes.length;

      if (
        !folderDirectMatch &&
        visibleChildFolders.length === 0 &&
        visibleNotes.length === 0
      ) {
        return null;
      }
    }

    return {
      folder,
      childFolders: visibleChildFolders,
      notes: visibleNotes,
    };
  };

  const rootFolders: FolderTreeNode[] = [];
  for (const folder of foldersByParent.get(null) ?? []) {
    const built = buildFolderNode(folder);
    if (built) {
      rootFolders.push(built);
    }
  }

  const rawRootNotes = notesByParent.get(null) ?? [];
  const rootNotes = hasActiveFilter
    ? rawRootNotes.filter((note) => matchesEntity(note.title, note.tagIds))
    : rawRootNotes;

  if (hasActiveFilter) {
    totalMatches += rootNotes.length;
  }

  return {
    rootFolders,
    rootNotes,
    hasActiveFilter,
    totalMatches,
  };
}

export function getFlattenedFolderOptions(
  foldersMap: Record<string, FolderRecord>,
): FolderOption[] {
  const byParent = new Map<string | null, FolderRecord[]>();
  for (const folder of Object.values(foldersMap)) {
    const parentKey =
      folder.parentId && foldersMap[folder.parentId] ? folder.parentId : null;
    const list = byParent.get(parentKey) ?? [];
    list.push(folder);
    byParent.set(parentKey, list);
  }
  for (const list of byParent.values()) {
    list.sort(sortFolders);
  }

  const result: FolderOption[] = [];
  const visited = new Set<string>();

  const walk = (parentId: string | null, depth: number) => {
    for (const folder of byParent.get(parentId) ?? []) {
      if (visited.has(folder.id)) {
        continue;
      }
      visited.add(folder.id);
      result.push({ id: folder.id, title: folder.title, depth });
      walk(folder.id, depth + 1);
    }
  };

  walk(null, 0);
  return result;
}

export function getFolderBreadcrumb(
  parentId: string | null,
  foldersMap: Record<string, FolderRecord>,
): FolderRecord[] {
  const trail: FolderRecord[] = [];
  const visited = new Set<string>();
  let currentId = parentId;

  while (currentId && foldersMap[currentId] && !visited.has(currentId)) {
    visited.add(currentId);
    const folder = foldersMap[currentId];
    trail.unshift(folder);
    currentId = folder.parentId;
  }

  return trail;
}

export function getFolderAncestorIds(
  folderId: string | null,
  foldersMap: Record<string, FolderRecord>,
): string[] {
  const ids: string[] = [];
  const visited = new Set<string>();
  let currentId = folderId;

  while (currentId && foldersMap[currentId] && !visited.has(currentId)) {
    visited.add(currentId);
    ids.unshift(currentId);
    currentId = foldersMap[currentId].parentId;
  }

  return ids;
}

export function getTagUsageCounts(
  foldersMap: Record<string, FolderRecord>,
  notesList: UuidIndexEntry[],
): Record<string, { folderCount: number; noteCount: number }> {
  const counts: Record<string, { folderCount: number; noteCount: number }> = {};

  const ensure = (id: string) => {
    if (!counts[id]) {
      counts[id] = { folderCount: 0, noteCount: 0 };
    }
    return counts[id];
  };

  for (const folder of Object.values(foldersMap)) {
    for (const tagId of folder.tagIds) {
      ensure(tagId).folderCount += 1;
    }
  }

  for (const note of notesList) {
    if (note.type !== "note") {
      continue;
    }
    for (const tagId of note.tagIds) {
      ensure(tagId).noteCount += 1;
    }
  }

  return counts;
}
