# DESIGN.md — Visual & Interaction Constitution

## 1. Aesthetic Direction (Editorial Bento Layout)
- **Reference Quality:** Matte editorial workspace precision — calm 3-zone floating bento islands with clean tonal elevation and zero visual noise.
- **Anti-Slop Rules (STRICTLY BANNED):**
  - NO generic web-template linear gradients or uncontrolled rainbow/neon chrome. (Theme-curated organic ambient aurora halos and calibrated opacity-animated `.workspace-glow-row` / `.workspace-glow-pill` active cues are the intentional atmospheric lighting system.)
  - NO `backdrop-blur`, CSS `filter: blur()`, or glassmorphism (hurts mobile/tablet GPU performance).
  - NO emojis anywhere in the UI chrome. Use `lucide-react` icons exclusively (strokeWidth: `1.5`, size `15px`–`18px`).
  - NO AI-generated dummy text or placeholder clutter.

## 2. Color System (9-Theme Atmospheric Palette System)
- **Default Theme:** `editorial-night` ("Editoryal Gece" — Dark), selectable across 9 curated theme packs via the unified Palette Picker (`Tema Seç`) in the Bottom-Right Bento Dock (and mobile `TopBar`) or `Ayarlar → Tema Paleti`. Stored in `localStorage` (`workspace-theme` / `workspace-settings`) with automatic legacy migration (`dark` → `editorial-night`, `light` → `parchment`). `.dark` and `color-scheme: dark` remain active on the 8 dark themes; `parchment` removes `.dark` and sets `color-scheme: light`.
- **9 Curated Theme Packs (`data-theme` on `<html>`):**
  1. `editorial-night` (**Editoryal Gece** — Dark, default): `#16181D` base, `#7E82D4` lavender primary, `#D8885E` amber secondary, soft borders (`0.08`).
  2. `bloody-moon` (**Kızıl Ay** — Dark): `#151116` burgundy-slate base, `#CE8054` terracotta primary, `#B35340` crimson-rust & `#233342` night-navy secondaries.
  3. `deep-forest` (**Derin Orman** — Dark): `#0F1910` deep forest base, `#8DA750` asparagus-sage primary, `#537B2F` fern & `#E4EB9C` mindaro-lime highlights.
  4. `lillypad-garden` (**Nilüfer Bahçesi** — Dark): `#0B1B20` lagoon-petrol base, `#1CB6BB` turquoise primary, `#E9409B` lotus-pink & `#8B920A` lilypad-olive accents.
  5. `parchment` (**Parşömen & Ardıç** — Light): `#F1ECDB` warm candle-cream base, `#292F17` deep juniper ink, `#7E2625` crimson-bow primary, `#868859` botanical-leaf & `#3C1B0F` warm-wood accents.
  6. `dusty-navy` (**Gece & Gül Kurusu** — Dark): `#131A26` deep navy base, `#DB8084` dusty-rose primary, `#E4A93C` warm ochre & `#8FA1B1` mist-slate accents.
  7. `aurora-borealis` (**Kuzey Işıkları** — Dark): `#0F172A` polar-indigo base, `#79D695` aurora-green primary, `#317F82` boreal-teal & `#9F72BD` cosmic-violet accents.
  8. `amethyst-marble` (**Ametist Mermer** — Dark): `#161229` indigo-plum base, `#9475BF` amethyst primary, `#657EBE` periwinkle & `#F2E1AE` champagne-gold accents.
  9. `kachi-poppy` (**Kachi Çivit & Gelincik** — Dark): `#1A1622` dark plum-indigo base, `#CF4A4D` valiant-poppy primary, `#FFA67A` warm peach & `#817965` dried-herb sage accents.
- **Parameterized Bento Surface Translucency (`--panel-rgb`, `--canvas-rgb`):**
  - Every theme defines RGB channel tokens combined dynamically with `data-card-translucency` alphas (`--panel-alpha` / `--canvas-alpha`): `vivid` (`Belirgin`: `0.58` / `0.68`), `balanced` (`Dengeli`: `0.72` / `0.80`), `matte` (`Mat`: `0.88` / `0.92`) — translucent without `backdrop-blur`. Elevated popovers/dialogs remain solid (`--popover` / `--surface-elevated`).
- **Parameterized Zero-Blur Organic Aurora Halos (`--halo-1..4`):**
  - 4 overlapping irregular organic aurora shapes built with multi-stop elliptical `radial-gradient`s in a `fixed inset-0 z-0 pointer-events-none` layer. Switching any theme transforms all 4 aurora layers.
  - ZERO `filter: blur()` and ZERO `backdrop-blur`; shapes animate exclusively on the GPU compositor (`translate3d`/`rotate`/`scaleX`/`scaleY`) and auto-pause on `document.hidden` and `prefers-reduced-motion: reduce`.
  - Controlled via `Ayarlar → Arka Plan Haleleri` (`Hareketli` / `Sabit` / `Kapalı`, default `animated`) and `Ayarlar → Kart Saydamlığı` (`Belirgin` / `Dengeli` / `Mat`, default `vivid`).
- **Unified Theme-Aware Animated Glow Language (`--glow-rgb`, `.workspace-glow-row`, `.workspace-glow-pill`):**
  - Each theme defines a lifted `--glow-rgb` token. Active illumination renders on `::after` toggled by `data-active="true"`, animating GPU-composited `opacity` only (without permanent `will-change: opacity` on inactive rows/pills). `parchment` uses softer editorial opacities, and `prefers-reduced-motion: reduce` sets `transition-duration: 0ms`.
- **Dynamic Accent, Chip & Mind Map Tokens:**
  - `--accent-soft`, `--accent-border`, `--chip-*-*`, `--mindmap-dot`, and `--mindmap-edge` derive dynamically from each theme's `--primary`, `--foreground`, and `--muted-foreground` via `color-mix()`.
- **Editor Semantic Text Colors & 7 Tag Presets (NO RGB Wheel):**
  - Default, Red, Amber, Green, Blue, Purple, Muted Gray (`--editor-text-*`, `--tag-*`), calibrated for WCAG readability across all 8 dark themes and `parchment`.

## 3. Typography & Editor Scale
- **Primary UI Font (`--font-sans`):** `Plus Jakarta Sans` (`@fontsource-variable/plus-jakarta-sans`, 100% offline with Turkish glyphs).
- **Editorial Serif Font (`--font-editorial`):** `Newsreader` (`@fontsource-variable/newsreader`, 100% offline; used for Note titles, Agenda period headings, empty-state headers, editor headings, and optional editorial note body).
- **Tabular Numeric / Metadata Role (`--font-mono` & `.font-mono`):** Mapped to `Plus Jakarta Sans` with `font-variant-numeric: tabular-nums`. Strict monospace (`ui-monospace, Consolas, monospace`) is reserved for `.tiptap-editor code` and `pre`.
- **Editor Font Size Steps (Strict):** `12, 14, 16 (default), 18, 20, 24, 28, 32, 36` px with proportional `1.55` line height.

## 4. 3-Zone Editorial Bento Layout, Geometry & Tags
- **Component Source:** Use `shadcn/ui` primitives styled with these tokens.
- **Outer Frame & Bento Spacing:** Outer canvas (`#16181D` default dark / `#F1ECDB` `parchment` light) with `p-3 gap-3` spacing between floating `rounded-2xl` bento islands separated by `1px` hairline borders (`border-bento-border`).
- **Split Top Floating Capsules (`TopBar`):**
  - Left capsule (`rounded-2xl`): Back/Forward history arrows, breadcrumb, and inline expanding Live Global Search Bar (`GlobalSearchBar`, `w-[190px]` → `w-[300px]`, `Ctrl+K` hint, `×` clear) with Portal Bento dropdown (`createPortal(..., document.body)`, `.workspace-search-dropdown`, zero blur, keyboard navigation).
  - Right capsule (`rounded-2xl`): Contextual status & actions per view (Notes: `✓ Kaydedildi` / `Kaydedilemedi` / `Çakışma`, `Klasöre Taşı`, `Yenile`, Delete; Agenda: `< Bugün >` stepper, `Yenile`; Mind Map: `<Harita> · Kaydedildi/Kaydedilemedi/Çakışma`, `Yenile`, inline sync notice).
- **3-Zone Workspace Body:**
  - **Zone 1 (Left Vertical Floating Action Strip, `rounded-2xl`):** View-specific vertical strip — Notes (`46px` `EditorToolbar`), Agenda (`Günlük / Haftalık / Aylık` + type filters), Mind Map (`46px` Undo/Redo, `+ Düğüm Ekle`, `Yatay/Dikey Hizala`, Zoom/Fit).
  - **Zone 2 (Center Editorial Workspace Card, `rounded-2xl`, `bg-bento-canvas`):** Theme-driven translucent reading/writing/agenda/canvas card (`--surface-elevated` `#252933` is reserved for elevated popovers/dialogs in `editorial-night`), `Newsreader` headings, and dotted mind map canvas (`onlyRenderVisibleElements`).
  - **Zone 3 (Right Bento Column, `284px–296px`, `flex-col gap-3`):**
    - Top-Right Card (`flex-1 rounded-2xl`): `Klasörler & Notlar`, `Takvim Görünürlük Listesi`, or `Zihin Haritaları`.
    - Bottom-Right Card (`shrink-0 rounded-2xl`): Optional `Etiketler & Araçlar` in Notes (pinned `+ Etiket` Portal popover + `grid-cols-2 max-h-[96px]` scrollable tag grid) above the 3 module switchers (`Notlar`, `Ajanda`, `Zihin Haritası`) and `Tema Seç` / `Ayarlar`.
- **Note Header, Tags, Agenda Composer & Mind Map Nodes:**
  - Note Detail header shows subtle folder location, inline editable `Newsreader` title, and `Son güncelleme` timestamp flowing directly into the TipTap editor with whitespace only (strictly no folder-to-note tag inheritance).
  - Agenda quick composer is a single-line tonal bar (`rounded-xl`) with type dropdown, Enter-to-submit input, and quiet clock/calendar triggers.
  - Mind Map Nodes use `rounded-xl`, `px-4 py-3`, `bg-bento-card`, lavender selection ring, hover-revealed handles, and inline action row (`Bağla`, edit, `+`, delete).
- **Touch & Mobile Readiness (`< 900px`):** Right Bento Column collapses into a slide-over drawer over a flat dark scrim (zero `backdrop-blur`), while `MobileNav` provides a floating bottom capsule with `44px` tap targets.

## 5. Cross-Link Inline Chip Specifications (NO Plain Underlined Links)
Every internal cross-link renders as a compact inline interactive capsule (`rounded-md`, `px-1.5 py-0.5`, `13px`–`14px`):
- **Note (`note`):** `FileText` icon + soft neutral tonal fill + hairline border.
- **Folder (`folder`):** `Folder` icon + soft neutral tonal fill + `2px` left lavender accent border.
- **Mind Map (`mindmap`):** `Network` icon + transparent fill + soft dashed 1px border.
- **Calendar / Agenda (`agenda`):** `Calendar` icon + borderless soft lavender-tinted fill + tabular-nums date styling.
- **1-Click Removal & Unlink Controls:** Editable inline chips reveal a hover **`×`** (`title="Düz metne çevir"`), Mind Map attachments use `title="Bağlantıyı kaldır"`, right-clicking a TipTap chip opens a solid `bg-popover` Turkish menu, and `editorHistoryStore` preserves `Ctrl+Z` / `Ctrl+Y` across link navigation.
