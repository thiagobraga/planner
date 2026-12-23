export function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '');
}

/** A typed tag as the API stores it: label names hold only A-Z, digits and underscores. */
export function toLabelName(typed: string): string {
  return stripAccents(typed).replaceAll('-', '_');
}

export function isSameLabel(a: string, b: string): boolean {
  return toLabelName(a).toLowerCase() === toLabelName(b).toLowerCase();
}
