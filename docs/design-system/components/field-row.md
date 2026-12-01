# Field row

One metadata field on a detail page: label above value, editable in place.
Implemented by `src/components/metadata/MetadataWrapper.vue` (with
`MetadataTitle.vue` for the label). Part of
[per-field editing](../patterns/per-field-editing.md).

## When to use
Every single-valued metadata field and every relation field on a detail page.
Interdependent fields use the group form card; repeating values use the
repeatable row group.

## Anatomy
- **Label line:** the label, then its adornments in this order:
  - required `*`, or the one-of-required `◦` (named by the rule);
  - help `?`, 14px, so it doesn't outgrow the label (the pencil is 12px);
  - locale chip (multilingual fields).
- **Value:** the rendered value. When it is editable in place:
  - a dashed underline under the value text, with square ends. Chip values
    (dropdowns, pills) and tables have no underline, since their shape
    already marks them. An empty value ("Geen waarde") has no underline (E12);
  - a pencil on the right, always visible, so editability never depends on
    hovering. It sits right after the value: chips that wrap onto several
    lines are hugged to their widest line (`wrappedChipsWidth`), and a
    read-only chip list has no empty search box after its chips;
  - a hover wash behind the whole value. The wash extends
    `--field-value-pad-x` beyond the text on both sides, while the text stays
    aligned with the label. A read-only dropdown display is transparent, so
    the wash shows through it.
- Text values, chip values and read-only values all share the same minimum
  row height, so rows line up whatever the field type.

## Tokens
| Token | Role |
|---|---|
| `--text-label`, `--color-text-field-label` | label |
| `--color-danger` | required marker |
| `--text-value`, `--color-text-secondary` | value |
| `--color-border-dashed` | editable underline |
| `--color-surface-editable-hover` | hover wash |
| `--field-value-pad-x` | how far the wash extends beyond the value |
| `--field-value-pad-y` | how far the wash extends above and below the value |
| `--field-value-min-height` | minimum height of every value row, text or chips |
| `--field-label-gap` | space under the label, so the hover wash and focus ring clear it |
| `--color-text-subtle` | pencil |
| `--opacity-empty` | empty value ("Geen waarde") |
| `--color-success` | the check of a read-only checkbox value ("Ja"); "Nee" shows a cross in the value colour, both at the value size (`MetadataYesNo.vue`) |

## Checkbox values toggle in one click
An editable checkbox value shows its box with "Ja"/"Nee" and no pencil. The
row is a `role="checkbox"` with `aria-checked`, named after the field. A click,
Space or Enter flips the value and saves it at once, with no editor and no
✓/× (E20). It still takes the edit scope, so a changed field that is open
saves first. While the save runs, more clicks are ignored. On success it shows
the saved check and announces the save. On failure the value flips back
and the error shows under the row (`role="alert"`, linked through
`aria-describedby`). A read-only checkbox keeps the ✓ Ja / × Nee text.

## When a value is editable in place
All of these must hold (`fieldEditability.ts`):
- the field type has an inline editor:
  - text, number, date, textarea;
  - checkbox, dropdown;
  - metadata dropdowns;
  - relation dropdowns and relation tables (rows with metadata, such as
    authors with their function) that save as the entity's own relations;
  - coordinates (shown as "latitude, longitude");
- the field isn't marked non-editable or read-only for the user;
- it isn't locked or masked;
- the user may update the entity;
- it isn't metadata on a relation (on a list row that is
  `ListItemInlineField`, below). Fields in a repeatable panel edit in their own
  row (see the [inline editor](./inline-editor.md)). A multilingual field edits
  in the selected language: the save sends `{ key, value, lang }`, and while it
  is open a chip shows that language instead of the language picker. In a
  repeatable row a multilingual field stays read-only, since the row saves its
  whole list without a language;
- the page-wide edit mode is off. Its "Bewerk metadata" button is hidden
  unless the entity type turns it on in its page config
  (`entityPageConfig[type].hasEditMetadataButton: true`). A column of the
  multi-entity view (WEM overview) follows its own entity's type.

Anything else renders as plain text, with no button role and no hover cue.

## On a list row
A value shown on a list row can also be edited in place when it lives on the
relation between the row's entity and the page's entity, such as a contact
person's role or function in an organization (`ListItemInlineField.vue`).
- It needs an input field of an inline-editable type, a relation from the row
  back to the page's entity, and the right to update the page's entity.
- The row is a link: a click on the value or in its editor stays there; a
  click anywhere else on the row still opens the entity.
- Saving sends that one key on that one relation (stored on the row's
  entity), with the field's validation. The list refreshes and the usual
  notification shows.

A value of the row's own entity is edited the same way when its teaser
config sets `editFormQuery` (a notification's status on the overview,
`ListItemEditableValue.vue`): the field's input comes from that form, saving
sends that one key as the row entity's metadata, and the row's `readOnly`
decides whether it is editable (no page entity to ask). It replaces the edit
modal this used to open.

## Value types
- **URL:** link ink, opens in a new tab, followed by an external-link glyph
  (`aria-hidden`).
- **Copy:** fields configured with `copyToClipboard` get a copy button
  (`BaseCopyToClipboard`, a real `<button>` named "Kopieer"), always visible
  like the pencil. After copying, a check and
  a `role="status"` "Gekopieerd" show for 2s in place of the old toast. A
  failed copy still shows an error toast (E17).
- Coordinates show as text only (E15). Image thumbnails are deferred (E16).

## States
| State | Cue |
|---|---|
| resting | dashed underline under the text + pencil |
| hover | wash behind the value |
| focus | the global focus ring |
| empty | "Geen waarde" at `--opacity-empty` |
| read-only | plain value, no underline, no hover |
| editing | the [inline editor](./inline-editor.md) replaces the value |
| saved | a `--color-success` check replaces the pencil for 2s (`SAVED_FLASH_MS`, `useSavedFlash`), then fades; the panel header shows the same check for 2s after any row inside saves, WYSIWYG fields included. The check is `aria-hidden`; the `role="status"` "Opgeslagen" announces the save |

## Behaviour and keyboard
- Click, Enter or Space on an editable value opens its edit scope. A link or
  the copy button inside the value keeps its own click and Enter; Enter and
  Space open the editor only when the value itself has focus.
- An edit scope ends with its field: when a field unmounts with its editor
  open (a refetch, paging, a closed panel), its scope is released.
- A changed query or hash on the same record never asks about unsaved
  changes; moving to another record does. A click on
  a relation chip still navigates to the related entity; a plain-text relation
  doesn't navigate, so clicking it opens the editor, and so does a click on a
  chip's value box (a page number).
- Only one scope edits at a time. If another scope is open and unchanged, it
  closes. If it has changes, it stays open and gets focus back. Nothing is
  saved or discarded implicitly.

## Accessibility
- An editable value is `role="button"`, focusable, named "{label}, bewerken".
- The pencil is decorative (`aria-hidden`).
- The required `*` and the one-of marker are part of the label line. The
  one-of marker has an accessible name.

## Copy
| Key | NL | EN fallback |
|---|---|---|
| `inline-edit.edit-field` | bewerken | edit |
| `metadata.labels.one-of-required` | (existing) | |

## Implementation
`MetadataWrapper.vue` decides editability and opens the scope through
`useEditScope` (`src/composables/useEditScope.ts`). Tests:
`src/components/metadata/tests/MetadataWrapper.test.ts`,
`MetadataTitle.test.ts`, `fieldEditability.test.ts`.
