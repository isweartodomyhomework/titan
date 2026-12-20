/**
 * Where a floating box (popover, hover card, tooltip, menu, select list)
 * sits. Dialogs, sheets and drawers and their dimmed backdrops are `z-50`;
 * a floating box is one step above them, so one opened from inside a dialog
 * is never drawn behind its backdrop (#1041). Equal layers are not enough:
 * the site-wide hover cards (item previews, player cards) are mounted once
 * for the whole page, so their box can already be in the page before the
 * dialog opens, and at an equal layer the later dialog covers it. The buy
 * layer (purchase.css) shares this step; toasts and the media viewer stay
 * above it.
 */
export const FLOATING_LAYER = "isolate z-60";
