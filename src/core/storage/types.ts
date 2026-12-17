export type WorkspaceSection = "notes" | "agenda" | "mindmap";

export type ThemeMode =
  | "editorial-night"
  | "bloody-moon"
  | "deep-forest"
  | "lillypad-garden"
  | "parchment"
  | "dusty-navy"
  | "aurora-borealis"
  | "amethyst-marble"
  | "kachi-poppy";

export type NoteBodyFont = "modern" | "editorial";

export type AmbientHalosMode = "animated" | "static" | "off";

export type CardTranslucencyMode = "vivid" | "balanced" | "matte";

export type CrossLinkTargetType = "note" | "folder" | "mindmap" | "agenda";

export interface CrossLinkRef {
  targetType: CrossLinkTargetType;
  targetId: string;
}

export interface LocalAppSettings {
  theme: ThemeMode;
  sidebarCollapsed: boolean;
  lastSection: WorkspaceSection;
  workspacePath: string | null;
  noteBodyFont: NoteBodyFont;
  drawerWidth: number;
  ambientHalos: AmbientHalosMode;
  cardTranslucency: CardTranslucencyMode;
}

export type IndexEntityType = "note" | "folder" | "mindmap";

export type TagColorKey =
  | "default"
  | "red"
  | "amber"
  | "green"
  | "blue"
  | "purple"
  | "muted";

export interface TagDefinition {
  id: string;
  name: string;
  color: TagColorKey;
  createdAt: string;
  updatedAt: string;
}

export interface FolderRecord {
  id: string;
  title: string;
  parentId: string | null;
  tagIds: string[];
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface UuidIndexEntry {
  id: string;
  type: IndexEntityType;
  title: string;
  parentId: string | null;
  tagIds: string[];
  updatedAt: string;
}

export interface WorkspaceMetadataFile {
  schemaVersion: 1;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
  folders: Record<string, FolderRecord>;
  tags: Record<string, TagDefinition>;
  index: Record<string, UuidIndexEntry>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  text?: string;
}

export interface TipTapDocument {
  type: "doc";
  content: TipTapNode[];
}

export interface NoteDocument {
  schemaVersion: 1;
  id: string;
  title: string;
  parentId: string | null;
  tagIds: string[];
  content: TipTapDocument;
  createdAt: string;
  updatedAt: string;
}

export type AgendaItemType = "event" | "task" | "note";

export type AgendaViewMode = "day" | "week" | "month";

export interface AgendaItem {
  id: string;
  date: string; // YYYY-MM-DD
  type: AgendaItemType;
  title: string;
  contentJson: TipTapDocument;
  time?: string | null; // Optional "HH:MM"
  completed: boolean;
  showInCalendar: boolean;
  links?: CrossLinkRef[];
  createdAt: string;
  updatedAt: string;
}

export interface AgendaDayDocument {
  schemaVersion: 1;
  date: string;
  items: AgendaItem[];
  updatedAt: string;
}

export type MindMapEdgeVariant = "default" | "smoothstep" | "straight";

export type MindMapEdgeLineStyle = "solid" | "dashed";

export interface WorkspaceMindNodeData extends Record<string, unknown> {
  text: string;
  links: CrossLinkRef[];
}

export interface MindMapEdgeData extends Record<string, unknown> {
  lineStyle?: MindMapEdgeLineStyle;
}

export interface MindMapViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface MindMapNodeRecord {
  id: string;
  type?: string;
  position: { x: number; y: number };
  data: Record<string, unknown>;
}

export interface MindMapEdgeRecord {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  type?: string;
  label?: string;
  data?: Record<string, unknown>;
}

export interface MindMapDocument {
  schemaVersion: 1;
  id: string;
  title: string;
  parentId: string | null;
  tagIds: string[];
  nodes: MindMapNodeRecord[];
  edges: MindMapEdgeRecord[];
  viewport: MindMapViewport;
  createdAt: string;
  updatedAt: string;
}
