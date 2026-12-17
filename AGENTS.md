# AGENTS.md — Personal Workspace App (PC First, Android Ready)

## 1. Project Identity & Core Stack
- **Goal:** Ultra-stable, fast, offline-first personal workspace combining Rich Notes, Unified Agenda/Calendar, and Mind Maps with zero-broken-link UUID cross-referencing.
- **Tech Stack:** Tauri v2 + React + TypeScript + Vite + Tailwind CSS + shadcn/ui + Lucide Icons.
- **Core Libraries:**
  - Rich Text Editor: `@tiptap/react` (stored natively as TipTap JSON, NEVER Markdown/HTML).
  - Mind Map: `@xyflow/react` + `dagre` (for auto-layout).
- **Target Devices:** Windows Desktop (primary build first), later packaged for Android via Tauri v2 (Samsung Galaxy A37 5G and Redmi Pad SE — mid-range hardware).

## 2. Hard Architectural Constraints (DO NOT VIOLATE)
- **UI Language:** 100% Turkish for all visible labels, menus, placeholders, tooltips, and dialogs. Code, comments, and filenames remain in English.
- **Storage Format (Option A Sync-Safe):** Every entity MUST be saved as an individual human-readable `.json` file inside a user-selected local workspace folder so Syncthing / Google Drive Desktop can sync without conflicts:
  - `workspace.json` (global metadata, folder tree, tag definitions, UUID lookup index)
  - `notes/<uuid>.json` (TipTap JSON document + note metadata)
  - `agenda/<YYYY-MM-DD>.json` (daily agenda/calendar items array)
  - `mindmaps/<uuid>.json` (nodes, edges, viewport state)
- **No Tag Inheritance:** Folders and Notes can both have colored named tags, but notes NEVER inherit tags from their parent folder.
- **UUID Linking:** Cross-links store only `{ targetType, targetId }` (UUID or `YYYY-MM-DD`). Display titles resolve dynamically from the index so renaming/moving never breaks links.
- **Scope Freeze (v1):** NO image uploads, NO file attachments, NO cloud APIs/OAuth, NO AI-generated placeholder clutter.
- **Performance (Redmi Pad SE Guard):** ZERO `backdrop-blur` anywhere in CSS. Enable `onlyRenderVisibleElements` on React Flow. Avoid heavy box-shadows.
- **Design Compliance:** Always read and obey `DESIGN.md` before building or editing any UI component.

## 3. Token & Execution Protocol
1. **Read First:** Before scanning the codebase, read this `AGENTS.md` (especially Section 4) to locate exact files. Do NOT recursively read unrelated files.
2. **Error Loop Guard:** If a build or runtime error persists after 2 fix attempts, STOP immediately, explain the blocker clearly, and ask the user before retrying.
3. **Minimal Output:** Keep terminal/tool noise minimal.
4. **User Reporting Language:** Write your final summary to the user in **Turkish**, maximum 4 concise bullet points (what was done + how to test).
5. **Map Maintenance:** Whenever asked to close a phase, update Section 4 below with a 1-line summary of each new/modified module and mark the phase completed.

## 4. Architecture & File Map (Updated by Agent After Each Phase)
- **Completed Phases:** Phase 0 (App Shell & Design System), Phase 1 (Local JSON Storage & UUID Index), Phase 2 (Folders, Notes & Tags + Audit Hardening), Phase 3 (TipTap Rich Text Editor), Phase 4 (Unified Agenda & Calendar), Phase 5 (UUID Cross-Linking & Custom Chips), Phase 6 (Mind Map Engine), Phase 7 (Sync Safety, UI/Typography & Editorial Bento Overhaul, 9-Theme Atmospheric Palette, Animated Glow Language, Live Global Search Bar, Standalone Windows Packaging), Phase 7.6 (Desktop Data Safety, Accuracy & Performance Hardening).
- **In Progress:** None.
- **Version History:** Managed via Git + GitHub (`main` branch, pre-hardening tag `pre-hardening-v1`). Legacy pre-Git snapshots in `backups/` are gitignored.
- **Directory Map:**
  - `AGENTS.md` — Project rules, architecture constraints, and living file map.
  - `DESIGN.md` — Visual design constitution (Editorial Bento, 9-theme atmospheric palette, typography, bento shell, link chip specs, anti-slop rules).
  - `guncelle.bat` & `app/CalismaOrtami.exe` — 1-click Turkish Windows rebuild/update script and standalone release binary (gitignored).
  - `package.json`, `tsconfig.json`, `vite.config.ts`, `components.json`, `index.html` — Tauri v2 + React 19 + Vite + Tailwind v4 + shadcn/ui config and Turkish root HTML with FOUC-prevention theme restore.
  - `src/main.tsx` & `src/App.tsx` — Entry point loading offline `Plus Jakarta Sans` + `Newsreader` fonts and wrapping `AppShell` in `WorkspaceProvider`.
  - `src/index.css` — Tailwind v4 theme tokens, 9-theme atmospheric palette (`--glow-rgb`, `--panel-rgb`, `--canvas-rgb`, `--halo-1..4`), 3-level card translucency, zero-blur aurora halos, GPU-composited opacity glow classes (`.workspace-glow-row` / `.workspace-glow-pill` without idle `will-change`), TipTap/editorial styles, and link chip styles.
  - `src/lib/utils.ts` — `cn` class-name merge helper.
  - `src/components/ui/` — Audited shadcn/ui primitives (`button`, `tooltip`, `separator`, `dialog`, `input`, `popover`, `dropdown-menu`, `alert-dialog`) with zero `backdrop-blur` and Turkish labels.
  - `src/components/layout/` — 3-Zone Editorial Bento shell:
    - `AppShell.tsx` — Bento frame over zero-blur aurora backdrop, portal slots (`BentoTopBarBeforeRefresh`, `BentoTopBarAfterRefresh`, `BentoRightTopCard`, `BentoRightBottomExtra`), `< 900px` slide-over drawer, and storage gate.
    - `TopBar.tsx`, `Sidebar.tsx`, `MobileNav.tsx` — Split floating top capsules (Back/Forward, breadcrumb, inline `GlobalSearchBar`, contextual actions, `Yenile`), Bottom-Right Bento Dock, and `< 900px` bottom navigation.
    - `ThemePickerPopover.tsx`, `SettingsDialog.tsx`, `WorkspaceOnboarding.tsx` — 9-theme `Tema Seç` popover, `Ayarlar` dialog (theme, `Arka Plan Haleleri`, `Kart Saydamlığı`, workspace folder), and onboarding/error recovery.
  - `src/core/storage/` — Local JSON storage layer:
    - `types.ts` & `settings.ts` — Workspace, note, agenda, mind map schemas and `localStorage` preferences with legacy theme migration.
    - `StorageService.ts` — Atomic `.tmp` + `rename` writes, per-entity queues (`noteQueues`, `agendaQueues`, `mindMapQueues`, `metaQueue`), decoupled content/viewport writes (`writeNoteFileOnly`, `writeMindMapFileOnly`) with per-entity revision counters, deadlock-free `deleteTag`, `Promise.allSettled` agenda range reads, and `mtimeMs` conflict guards (`ExternalModificationError`).
    - `closeFlushRegistry.ts` — Centralized `registerBeforeCloseFlusher` / `flushAllBeforeClose` coordinator for window-close and `pagehide`/`visibilitychange` flushes.
    - `WorkspaceProvider.tsx` — Workspace lifecycle, `focusCheckVersion` (lightweight active-file focus checks) vs `syncVersion` (cache-invalidating disk changes), and unified `onCloseRequested` / `pagehide` flush wiring.
  - `src/core/theme/useTheme.ts` — 9-theme pack registry (`THEME_PACKS`, `getThemePack`, `isLightTheme`) and `useTheme` hook.
  - `src/core/navigation/` — `types.ts`, `useNavigationHistory.ts`, `NavigationProvider.tsx` (100-entry Back/Forward stack, `navigateToCrossLink`, `Alt+←`/`Alt+→`).
  - `src/features/search/` — `searchIndex.ts` (generation-guarded incremental Turkish `tr-TR` cache with per-entity/per-date revision tracking) and `GlobalSearchBar.tsx` (inline expanding `TopBar` search capsule with Portal Bento dropdown).
  - `src/features/links/` — `editorHistoryStore.ts` (session-persisted TipTap undo/redo + `Ctrl+Z`/`Ctrl+Y`), `WorkspaceLinkExtension.ts`, `WorkspaceLinkChip.tsx` (4 chip variants, hover `×` unlink/remove, right-click menu), `LinkTargetPickerContent.tsx`, `SelectionLinkBubbleMenu.tsx`, `linkUtils.ts` (dynamic UUID title resolution).
  - `src/features/notes/` — `NotesView.tsx`, `NotesSidebar.tsx`, `NoteDetailView.tsx` (honest save-error banner/TopBar state + close/nav flush), `editor/` (TipTap v3 toolbar, `FontSize`, `FormattingShortcuts`, `ListBehavior`), `TagManagerDialog.tsx`, `TagPickerPopover.tsx`, `TagAssignmentDialog.tsx`, `TagPill.tsx`, `tagColors.ts`, `NamePromptDialog.tsx`, `DeleteConfirmDialog.tsx`, `treeUtils.ts`.
  - `src/features/agenda/` — `AgendaView.tsx`, `useAgendaData.ts` (focus-check sync), `DailyAgendaView.tsx`, `WeeklyAgendaView.tsx`, `MonthlyAgendaView.tsx`, `AgendaItemRow.tsx` (save-error feedback + close/nav flush), `AgendaRichEditor.tsx`, `QuickAddBar.tsx`, `CalendarVisibilityPanel.tsx`, `dateUtils.ts`, `agendaUtils.ts`.
  - `src/features/mindmap/` — `MindMapView.tsx`, `MindMapSidebar.tsx`, `MindMapCanvas.tsx` (`onlyRenderVisibleElements`, `dagre` auto-layout, conflict-safe second-sync guard, save-error UI, unified close/nav flush), `WorkspaceMindNode.tsx`, `EdgeInspectorPanel.tsx`, `MindMapNodeContext.tsx`, `mindMapHistoryStore.ts`, `mindmapUtils.ts`, `layoutUtils.ts`.
  - `src-tauri/` — Tauri v2 Rust backend (`Cargo.toml`, `src/lib.rs`, `capabilities/default.json`, `tauri.conf.json`).
