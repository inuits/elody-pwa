# Preview panel

The panel a list opens beside itself instead of navigating. Implemented by
`src/components/previews/PreviewWrapper.vue`, mounted by `ViewModesList.vue`
and `ViewModesTable.vue`.

## Anatomy
The shared panel shell: 1px `--color-border-panel`, `--radius-card`,
`--color-surface`, no shadow.
- Header band: `--color-surface-panel-header`, `--panel-header-pad`.
  - Title (`h3`): the configured `previewComponent.title`, else the
    entity's title; `--text-panel-title`, bold, `--color-text-panel-header`,
    truncated.
  - Position "6 / 22": the file's place in the whole list, across pages
    (`--text-table`, secondary ink). Hidden for a single entity, and while
    the list beside the preview is on show (the list already shows where
    you are).
  - "Actions ⌄" (`BaseContextMenuActions`): while a row click switches the
    preview (`actionOnClick: Navigate` or `OpenPreview`), the previewed row's
    actions move here. Download stays in the viewer toolbar.
  - "Open detail page": always its own `BaseButtonNew` (primary, sm) when
    the list navigates to its entities, never inside the menu.
  - Hide / show the list (ghost, sm, icon only; expand / compress icon):
    while rows follow the preview, desktop only. Hidden, the preview takes
    the full width; the arrows and "x / N" still move between files. Open
    by default, the choice is kept in `localStorage`
    (`elody-preview-list-hidden`, `usePreviewListHidden`).
  - Close × (`BaseButtonNew` ghost, sm, icon-only, named "Close preview").
- Body per type: column list, media viewer, map, history.
- Column-list bodies are compact (`EntityColumn` `compact` → `CompactPreview`):
  windows and list wrappers draw no card, band or collapse of their own; a
  list's label becomes a block heading (`h4`, `--text-table`, bold, body ink).
- Changes preview (`previewComponent.changesPreview`): the body splits 2fr | 3fr
  with a hairline; the right side shows the related entity's changed fields
  under the window's label as a block heading, then the changed lists
  (`ChangesPreview.vue`).

The header is the only close: lists inside a preview no longer carry their
own ×.

Rows beside an open preview (desktop, when a row click switches the
preview): no eye, no ⋮ and no "Actions" column header; the title is plain
body ink, not a link. Each row is focusable (`tabindex="0"`,
`aria-current` on the one on show) and Enter or Space shows it. The list's
pager shrinks to ‹ page n / N › and the page size hides. Small screens keep
the row's ⋮ sheet. The table view does the same: no download, ⋮ or eye
column in the rows or the header (`usePreviewRowSelection`).

The compact field grid shows every field, empty ones with the empty-value
label. When the panel is at least `@xs` wide (container `panel`), the
label/value pairs run in two columns; narrower, one. The changes preview
(notifications) always uses one column (`PreviewSingleColumn`). Lists, rich text and
coordinates span the full width. A lone panel in a horizontal-grid window
takes the preview's full width.

## Behaviour
- Opened from the row's eye: focus moves to the header. Opened by default
  on page load: focus stays where it is.
- Escape or × closes it and returns focus to that row's eye (found by
  `data-preview-for`, since the list re-renders when the preview opens).
- Clicking another row swaps the content; the title announces the change
  (`aria-live="polite"`).

## Split
The list and the preview share their container by container queries:
below 500px they stack; 500 / 630 / 830 / 1024px → 40/60, 35/65, 30/70,
25/75. A split nested inside a preview uses the same tiers against its own
container (`preview` container name). While a preview is open the list
shows only its first field (table: first column).

## Small screens
Below 768px (`isCompact`) the preview covers the page: a fixed
`role="dialog"` `aria-modal` overlay at `z-overlay`. It is not a
`showModal()` dialog, since the top layer would hide the dropdowns and
tooltips that teleport to body. A back button (‹) leads the
header instead of the ×, the header sticks while the metadata scrolls,
and a media viewer fills the screen (`--preview-viewer-height-compact`).
With more than one mediafile, a thumbnail strip under the viewer jumps
between them (`--thumb-strip-size`, `--thumb-strip-pad`): the list's
square IIIF crop, the one on screen ringed in accent and `aria-current`.
It replaces the viewer's ‹ › arrows (`hideNavigation` on `MediaViewerNew`).
A preview never opens by default there; only the row's eye opens it.

## Accessibility
- `role="complementary"`, named by the title (`aria-labelledby`).

## Not yet
- The window inside a preview repeats the entity title under the header
  (duplicate panel title, DS 4 panel shells step).
