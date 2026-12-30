export const isTypingTarget = (event: Event): boolean =>
  !!(event.target as HTMLElement | null)?.closest?.(
    "input, textarea, select, [contenteditable]",
  );
