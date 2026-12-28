# Viewer toolbar

The bar over every media viewer. Implemented by
`src/components/ViewerToolbar.vue` (image mode, wired to OpenSeadragon by
`IIIFViewer.vue`; `mode="pdf"` in `PDFViewer.vue`; `mode="text"` in `TextViewer.vue`; `mode="av"` in
`AudioAndVideoPlayer.vue`). `PdfToolbar` is gone.

## When to use
- Over any viewer surface: one toolbar everywhere, never a per-viewer bar.
- Not for actions on the mediafile record itself (those live in the panel or
  list row).

## Anatomy
A white bar across the top of the viewer, soft shadow. Viewer operations on
the left, the file arrows (when the selection has several mediafiles) in the
middle, context actions on the right. Below 768px the bar sits at the
bottom of the viewer, within thumb reach, and scrolls sideways if the tools
don't fit.

| Mode | Left | Right |
|---|---|---|
| image | zoom out, zoom % (floating), zoom in, rotate, crop / cancel crop (when selecting), download, recrop, original/cropped | IIIF operations, Reset (full bar only); fullscreen last |
| av | play / pause, time / duration, seek slider, mute, speed, download | fullscreen last (video only) |
| text | zoom in, zoom out (text size 50–300% in 25% steps), download | — |
| pdf | zoom out, zoom % (floating), zoom in, download | ‹ page-number input / count › (arrows disabled at the ends; a typed page is clamped); fullscreen last |

### Floating (every mode; recrop modal; embed)
The tools sit in a capsule over the bottom of the image, always visible:
`--radius-pill`, 1px subtle border, `--shadow-overlay`, inset by
`--viewer-float-offset`, padded by `--viewer-float-padding`. Order: zoom
out, zoom %, zoom in, then rotate, crop tools, download, recrop, the pdf
pager, More, and fullscreen last. The zoom % (`viewer-button--text`,
tabular figures) shows the zoom the viewer reports (image: OpenSeadragon's
image zoom; pdf: render scale; text: font size) and resets the view on
click (named `entity.reset-viewer`), so the capsule has no separate Reset.
It only shows once the viewer has reported a zoom. The file arrows sit on the image edges as round
`--viewer-edge-arrow-size` buttons, so they never move. A cropped file gets
a "Cropped | Original" pill switch top-left (`aria-pressed` on the option on
show) instead of the text button. In pdf mode the page controls
(‹ n / N ›) close the capsule. Text and pdf content keep
`--viewer-float-clearance` free at the bottom so the capsule never covers
the last lines. The file arrows sit on the edges for every file type.
Only the embedded viewer page (`EmbeddedViewer`) still uses the bar.

In av mode the capsule sits at the bottom like every other mode and
replaces the browser's native controls (no `controls` attribute). Order:
play / pause, elapsed / total time (tabular figures, `h:mm:ss` past an
hour), a seek slider (`<input type="range">`, `--viewer-seek-width`,
`--color-accent`, named "Seek", `aria-valuetext` the time), mute
(`aria-pressed`), playback speed (0.5× to 2×, one click steps to the next,
after 2× back to 0.5×), download, and fullscreen last for a video (the
video stage goes fullscreen, capsule included). Clicking the video toggles
play. An audio file shows a centred music icon (and its filename, unless
`hideFilename`) no wider than `--viewer-audio-max-width`, inset by
`--viewer-audio-inset` so the edge arrows never touch it, with the capsule
at the bottom of the stage.

The floating capsule hides when idle, for every mode: it shows for 3 s
when the viewer mounts or the file changes (`mediafileId`), then fades out
(`opacity-0`, `pointer-events-none`, `--transition-duration-ui`; no fade
under `prefers-reduced-motion`). A pointer move or a tap on the viewer (the
capsule's positioned parent, listened in the capture phase so canvases
can't swallow it) shows it again, and it hides 3 s after the last one. It
stays while the pointer is on it, while focus is inside it (keyboard users
never lose it), while its More menu is open, and while the viewer passes
`keepVisible` (audio and video: while paused). The fixed bar never hides.

Every icon button has a `BaseTooltip` with its name (same text as its
`aria-label`); no native `title`. They sit above the button
(`enableAutoPlacement: false`) and show at once (`showDelay: 0`): the icons
are unlabeled, so the name should not wait. Download stays in the toolbar, also in a preview. A client's row menu
should not repeat it.

In the floating capsule the toolbar measures its viewer (ResizeObserver
on its parent) and folds the least needed tools into a labelled "More ⌄"
menu (`media-viewer.more`, `BaseContextMenu`), never a bare ⋮:

| Viewer width | Inline |
|---|---|
| 42rem and up | everything |
| 28rem to 42rem | without rotate, image operations |
| under 28rem | also without download and recrop |

Zoom, fullscreen, crop selection, the pdf pager and the speed always stay
inline. Floating, rotate and the zoom % reset are not handed to
OpenSeadragon: they emit `rotate` / `reset` and `IIIFViewer` calls the
viewport, so the same action works from the menu. The full bar never folds.

While an image has not loaded its first tile (after a file switch or a
cropped/original switch) `IIIFViewer` shows a centred accent
`SpinnerLoader`; it goes on the first `tile-loaded`, or on `open-failed`.

The viewer background is the transparency checkerboard (`checkboard`) only
for formats that can be transparent (png, gif, webp, svg, tiff); every
other file sits on `--color-surface-muted`.

OpenSeadragon writes an inline `display: inline-block` on the buttons it
binds (zoom, fullscreen, rotate, reset), so `.viewer-button` forces
`display: flex` to keep their icons centred.

## Tokens
| Token | Role |
|---|---|
| `--viewer-toolbar-height` | bar height |
| `--viewer-button-width`, `--viewer-button-height` | icon button box (20px icon) |
| `--viewer-button-radius` | hover wash shape |
| `--viewer-text-button-padding-x` | text buttons (zoom %, Reset, original/cropped) |
| `--viewer-page-input-width` | PDF page-number input (on `--color-surface-muted`) |
| `--viewer-seek-width` | av seek slider (shrinks when the capsule is tight) |
| `--viewer-float-offset` | floating capsule, crop switch and edge arrows: inset from the image edge |
| `--viewer-float-padding` | inside the floating capsule and crop switch |
| `--viewer-edge-arrow-size` | round file arrows on the image edges |
| `--viewer-audio-inset` | side space around the audio player, clear of the edge arrows |
| `--viewer-audio-max-width` | widest the audio player gets |
| `--viewer-float-clearance` | free space under pdf and text content so the floating capsule never covers it |
| `--viewer-banner-accent-width` | warn banner under the bar: `--color-warning-bg` with a `--color-warning` left bar, body ink, `role="status"` |
| `--color-accent-wash` | hover |
| `--color-text-disabled` | disabled icon |

## Accessibility
- `role="toolbar"` named "Viewer actions" (`media-viewer.toolbar`).
- Every button is a real `<button>` with an `aria-label`; OpenSeadragon's own
  button titles are set to the same translated names.
- Entering fullscreen is announced in a `role="status"` region inside the
  viewer element (OpenSeadragon detaches the rest of the page). PDF uses the
  browser's fullscreen on the viewer element, announced the same way.
- The page input is named "Page number"; the arrows "Previous page" / "Next page".

## Maps
`maps/MapChrome.vue` sits inside every OpenLayers map (`WktMap`, `PointMap`,
`HeatMap`, which pass `:controls="[]"`): a white capsule top-left with the
same `.viewer-button` zoom in / zoom out (and fullscreen where the map had
it), and an attribution that never collapses (`map-viewer.md`). Each map is a
`role="region"` named "Map". The feature popup is `maps/MapFeaturePopUp.vue`:
`role="dialog"` named by the feature's first value, a named close button,
Escape closes, overlay radius and shadow.

Geometry and site dots use the client accent (stroke, 25% fill), read with
`readCssToken()`. Set an OpenLayers style function on the layer instance, not
as `:style` on the vue3-openlayers component: Vue normalises `style` on any
component and drops functions.

