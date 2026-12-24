export function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '');
}

/** A typed tag as the API stores it: label names hold only A-Z, digits and underscores. */
export function toLabelName(typed: string): string {
  return stripAccents(typed).replaceAll('-', '_');
}

/** Names with the same key are one label. */
export function labelKey(name: string): string {
  return toLabelName(name).toLowerCase();
}

export function isSameLabel(a: string, b: string): boolean {
  return labelKey(a) === labelKey(b);
}
