import type { TaskFieldValue } from "../../contracts/customField.js";

const PLACEHOLDER = "{value}";
// Fits the longest template with the longest value once, encoded. A template that repeats the value could go far beyond.
const MAX_HREF = 8192;
// Scheme and host with no credentials, and whatever ends the host.
const HTTP_HOST = /^https?:\/\/[^/?#\\\s@{}]+(?=[/?#]|$)/i;
const HTTP_HOST_THEN_MORE = /^https?:\/\/[^/?#\\\s@{}]+[/?#]/i;
// URL parsers drop tabs and newlines and read "\" as "/", so an address with
// any of them can open somewhere other than where it seems to point.
const REWRITTEN_BY_PARSERS = /[\s\\\p{Cc}]/u;

function parseHttpUrl(address: string): URL | null {
  if (REWRITTEN_BY_PARSERS.test(address) || !HTTP_HOST.test(address)) return null;
  return URL.parse(address);
}

/** A complete http(s) address without credentials. */
export function isSafeUrl(address: string): boolean {
  return parseHttpUrl(address) !== null;
}

function expand(template: string, value: string): string {
  const encoded = encodeURIComponent(value).replaceAll("%2F", "/");
  return template.replaceAll(PLACEHOLDER, () => encoded);
}

/** A safe address whose `{value}` comes only after the host, so a value can never choose where the link goes. */
export function isLinkTemplate(template: string): boolean {
  return HTTP_HOST_THEN_MORE.test(template) && template.includes(PLACEHOLDER) && isSafeUrl(expand(template, "x"));
}

/**
 * Where a value links to: its own address, then the field's template, then the
 * value itself when it is an address. Anything unsafe links nowhere.
 */
export function resolveFieldLink(
  value: string,
  url: string | null,
  template: string | null,
): Pick<TaskFieldValue, "href" | "display"> {
  if (url !== null) return { href: parseHttpUrl(url)?.href ?? null, display: value };
  if (template !== null) {
    const href = isLinkTemplate(template) ? parseHttpUrl(expand(template, value))?.href : undefined;
    return { href: href && href.length <= MAX_HREF ? href : null, display: value };
  }
  const own = parseHttpUrl(value);
  return own ? { href: own.href, display: own.host } : { href: null, display: value };
}
