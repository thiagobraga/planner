import { describe, it, expect } from 'vitest';
import { matchKey, createMatcherState, DEFAULT_BINDINGS, CHORD_WINDOW_MS } from '../shortcuts.js';

/** Presses the keys one after another and returns what the last one does. */
function press(keys: string[], { isTextInputFocused = false, gap = 100 } = {}) {
  let state = createMatcherState();
  let action: string | null = null;
  keys.forEach((key, i) => {
    ({ action, nextState: state } = matchKey(DEFAULT_BINDINGS, state, { key, isTextInputFocused, timestamp: i * gap }));
  });
  return action;
}

describe('shortcuts matcher', () => {
  it.each([
    [['q'], 'quickAdd:open'],
    [['/'], 'search:focus'],
    [['?'], 'help:open'],
    [['Enter'], 'task:editSelected'],
    [['Delete'], 'task:confirmDelete'],
    [['Escape'], 'dialog:close'],
    [['g', 'i'], 'navigate:inbox'],
    [['g', 'd'], 'navigate:daily'],
    [['g', 'h'], 'navigate:habits'],
    [['g', 's'], 'navigate:settings'],
    [['v', 'l'], 'view:layout:list'],
    [['v', 'k'], 'view:layout:columns'],
    [['v', 't'], 'view:layout:table'],
    [['v', 'c'], 'view:layout:calendar'],
    [['v', 's'], 'view:style'],
    [['v', '3'], 'view:range:3'],
    [['v', 'w'], 'view:range:w'],
    [['v', 'm'], 'view:range:m'],
    [['v', 'f'], 'view:fullWidth'],
    [['t'], 'view:today'],
    [['['], 'view:previous'],
    [[']'], 'view:next'],
  ])('%j runs %s', (keys, action) => {
    expect(press(keys)).toBe(action);
  });

  it.each([['q'], ['Enter'], ['Delete'], ['t'], ['g', 'i']])('ignores %s while typing', (...keys) => {
    expect(press(keys, { isTextInputFocused: true })).toBeNull();
  });

  it('drops a chord that is too slow or ends in an unknown key', () => {
    expect(press(['g', 'i'], { gap: CHORD_WINDOW_MS + 1 })).toBeNull();
    expect(press(['g', 'x', 'i'])).toBeNull();
  });
});
