/**
 * Shift + right click always belongs to the browser, so its own menu (inspect,
 * copy link, spellcheck) stays reachable over every custom menu in the app.
 */
export function isNativeContextMenu(event: { shiftKey: boolean }): boolean {
  return event.shiftKey;
}

/**
 * A touch long press makes some browsers fire `contextmenu`. Holding a row
 * picks it up for dragging instead, so that event must not open a menu.
 */
export function isTouchContextMenu(event: { nativeEvent: Event }): boolean {
  return (event.nativeEvent as PointerEvent).pointerType === 'touch';
}
