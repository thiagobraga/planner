import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { isLinkTemplate, isSafeUrl, resolveFieldLink } from "../customField/link.js";

const PR = "https://github.com/acme/app/pull/{value}";

describe("resolveFieldLink", () => {
  it("prefers the value's own link, then the template, then the value itself", () => {
    const own = "https://design.penpot.app/#/view?page=login";
    expect(resolveFieldLink("Login screen", own, PR)).toEqual({ href: own, display: "Login screen" });
    expect(resolveFieldLink("649", null, PR)).toEqual({ href: "https://github.com/acme/app/pull/649", display: "649" });
    expect(resolveFieldLink("https://docs.example.com:8443/a?b=c", null, null))
      .toEqual({ href: "https://docs.example.com:8443/a?b=c", display: "docs.example.com:8443" });
    expect(resolveFieldLink("just text", null, null)).toEqual({ href: null, display: "just text" });
  });

  it("keeps the slashes of a branch name and escapes everything else", () => {
    expect(resolveFieldLink("feat/a b?c#d&e", null, "https://github.com/acme/app/tree/{value}").href)
      .toBe("https://github.com/acme/app/tree/feat/a%20b%3Fc%23d%26e");
    expect(resolveFieldLink("50%2F", null, "https://x.example/{value}").href).toBe("https://x.example/50%252F");
    expect(resolveFieldLink("$&", null, "https://x.example/{value}/{value}").href).toBe("https://x.example/%24%26/%24%26");
  });

  it("gives no link for an address that is not plain http(s), wherever it comes from", () => {
    for (const unsafe of ["javascript:alert(1)", "data:text/html,x", "https://user:pw@evil.example/", "//evil.example", "https:/\\evil.example", "ftp://x.example/"]) {
      expect(resolveFieldLink("x", unsafe, null), unsafe).toEqual({ href: null, display: "x" });
      expect(resolveFieldLink(unsafe, null, null), unsafe).toEqual({ href: null, display: unsafe });
    }
    expect(resolveFieldLink("evil", null, "https://{value}.example/").href).toBeNull();
    expect(resolveFieldLink("alert(1)", null, "javascript:{value}").href).toBeNull();
  });

  it("never lets a value leave the template's host", async () => {
    await fc.assert(
      fc.property(
        fc.string({ unit: "grapheme", minLength: 1, maxLength: 60 }),
        fc.constantFrom("https://host.example/{value}", "https://host.example?q={value}", "https://host.example#{value}", "https://host.example/a/{value}/b"),
        (value, template) => {
          expect(new URL(resolveFieldLink(value, null, template).href!).origin).toBe("https://host.example");
        },
      ),
    );
  });
});

describe("isLinkTemplate", () => {
  it.each([
    PR,
    "http://localhost:3000/t/{value}",
    "https://x.example?q={value}",
    "https://x.example#{value}",
    "HTTPS://x.example/{value}?again={value}",
  ])("accepts %s", (template) => expect(isLinkTemplate(template)).toBe(true));

  it.each([
    "https://x.example/no-placeholder",
    "https://{value}/",
    "https://{value}.example/",
    "https://x.example{value}/",
    "https://x.example:{value}/",
    "https://{value}@x.example/{value}",
    "https://user@x.example/{value}",
    "https://user:pw@x.example/{value}",
    "https://x.example\\{value}",
    "https://x.example/a\\{value}",
    "https://x.example/a {value}",
    "https://x.example/\t{value}",
    " https://x.example/{value}",
    "javascript:alert({value})",
    "ftp://x.example/{value}",
    "https:x.example/{value}",
    "https:///{value}",
    "{value}",
    "",
  ])("rejects %j", (template) => expect(isLinkTemplate(template)).toBe(false));
});

describe("isSafeUrl", () => {
  it.each(["https://x.example", "http://x.example/a?b#c", "https://x.example/@name"])("accepts %s", (url) => expect(isSafeUrl(url)).toBe(true));

  it.each([
    "javascript:alert(1)", "java\nscript:alert(1)", "https://", "https:///x", "https:x.example", "/relative", "x.example",
    "https://user@x.example", "https://@x.example", "https://x.example/a b", "https://x.example\\@evil.example", "https://x.example:99999/",
  ])("rejects %j", (url) => expect(isSafeUrl(url)).toBe(false));
});

it("links nowhere rather than to an address of unbounded size", () => {
  const template = `https://example.com/${"{value}".repeat(289)}`;
  expect(isLinkTemplate(template)).toBe(true);
  expect(resolveFieldLink("\u4e2d".repeat(500), null, template).href).toBeNull();
  expect(resolveFieldLink("\u4e2d".repeat(500), null, "https://example.com/{value}").href).toHaveLength(20 + 4500);
});
