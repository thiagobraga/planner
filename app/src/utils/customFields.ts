/** The address when it opens a web page, else null: anything else a value holds must never become a link. */
export function httpHref(href: string | null): string | null {
  return href && /^https?:\/\//i.test(href) ? href : null;
}
