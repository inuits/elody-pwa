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
| image | fullscreen, zoom in, zoom out, rotate, crop / cancel crop (when selecting), download, recrop, original/cropped | IIIF operations, Reset |
| av | download (transport, scrubber, volume and video fullscreen are the browser's native controls) | — |
| text | zoom in, zoom out (text size 50–300% in 25% steps), download | — |
| pdf | fullscreen, zoom in, zoom out, download | ‹ page-number input / count › (arrows disabled at the ends; a typed page is clamped) |

### Floating (image, pdf and text; recrop modal; embed)
The tools sit in a capsule over the bottom of the image, always visible:
`--radius-pill`, 1px subtle border, `--shadow-overlay`, inset by
`--viewer-float-offset`, padded by `--viewer-float-padding`. Reset is an
icon button there. The file arrows sit on the image edges as round
`--viewer-edge-arrow-size` buttons, so they never move. A cropped file gets
a "Cropped | Original" pill switch top-left (`aria-pressed` on the option on
show) instead of the text button. In pdf mode the page controls
(‹ n / N ›) close the capsule. Text and pdf content keep
`--viewer-float-clearance` free at the bottom so the capsule never covers
the last lines. The file arrows sit on the edges for every file type.
Only the old `MediaViewer` still uses the bar.

In av mode the capsule sits at the top (`top-(--viewer-float-offset)`), so
it never covers the player's own controls. It holds Download and the
playback speed (0.5× to 2×, one click steps to the next, after 2× back to
0.5×). Transport, volume and fullscreen stay with the native player. An
audio file shows as a centred player (icon, filename, player) no wider than
`--viewer-audio-max-width`, inset by `--viewer-audio-inset` so the edge
arrows never touch it.

Every icon button has a `BaseTooltip` with its name (same text as its
`aria-label`); no native `title`. They sit above the button
(`enableAutoPlacement: false`) and show at once (`showDelay: 0`): the icons
are unlabeled, so the name should not wait. Download stays in the toolbar, also in a preview. A client's row menu
should not repeat it.

OpenSeadragon writes an inline `display: inline-block` on the buttons it
binds (zoom, fullscreen, rotate, reset), so `.viewer-button` forces
`display: flex` to keep their icons centred.

## Tokens
| Token | Role |
|---|---|
| `--viewer-toolbar-height` | bar height |
| `--viewer-button-width`, `--viewer-button-height` | icon button box (20px icon) |
| `--viewer-button-radius` | hover wash shape |
| `--viewer-text-button-padding-x` | text buttons (Reset, original/cropped) |
| `--viewer-page-input-width` | PDF page-number input (on `--color-surface-muted`) |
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

