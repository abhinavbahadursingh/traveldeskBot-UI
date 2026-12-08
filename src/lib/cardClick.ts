import type { MouseEvent } from 'react';

/** A click anywhere on a card or row, except on its own buttons, links and fields, opens its
 *  popup. The card keeps a real button for the same popup, for keyboards and screen readers. */
export const cardClick = (open?: () => void) => open && ((e: MouseEvent) => {
  if (!(e.target as HTMLElement).closest('button, a, input, select, textarea, label')) open();
});
