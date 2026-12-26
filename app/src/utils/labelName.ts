export function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '');
}

/** A typed tag as the API stores it: label names hold only A-Z, digits and underscores. */
export function toLabelName(typed: string): string {
  return stripAccents(typed).replaceAll('-', '_');
}

/** The name a typed tag would be created with, or null when the API would refuse it. */
export function newLabelName(typed: string): string | null {
  const name = toLabelName(typed);
  return /^[a-zA-Z0-9_]{1,60}$/.test(name) ? name : null;
}

/** Names with the same key are one label. */
export function labelKey(name: string): string {
  return toLabelName(name).toLowerCase();
}

export function isSameLabel(a: string, b: string): boolean {
  return labelKey(a) === labelKey(b);
}
