# Progress bar

A horizontal bar for work whose size is known. Implemented by
`src/components/ProgressBar.vue`.

## When to use
- Uploads: the fill is the share of bytes sent, over all files.
- Not for waits of unknown length. Use the [spinner](spinner.md).

## Busy
Everything sent so far still has to be processed by the server. With `busy`, a
light segment slides over the bar and the fill keeps its value. With reduced
motion the segment is hidden.

## Tokens
| Token | Role |
|---|---|
| `--color-surface-sunken` | track |
| `--color-commit` | fill |
| `--progress-bar-segment-width` | width of the busy segment |
| `--progress-bar-segment-color` | colour of the busy segment |
| `--progress-bar-busy-duration` | one pass of the busy segment |

## Implementation
```vue
<ProgressBar :progress="40" :busy="isWaiting" />
```
Tests: `src/components/__tests__/ProgressBar.test.ts`.
