import { describe, it, expect } from "vitest";
import { canDecrypt, decryptToken, encryptToken } from "../tokenEncryption.js";

const KEY = Buffer.alloc(32, 1);
const OTHER_KEY = Buffer.alloc(32, 2);
const TOKEN = "1//refresh-token";
const CONNECTION = "0b0c7a52-6f43-4b8e-9d43-0a6c6f0f9d11";

function flipLastByte(part: string): string {
  const bytes = Buffer.from(part, "base64url");
  bytes[bytes.length - 1] ^= 1;
  return bytes.toString("base64url");
}

describe("token encryption", () => {
  it("round-trips a token without exposing it in the stored value", () => {
    const stored = encryptToken(KEY, TOKEN, CONNECTION);
    expect(stored).not.toContain(TOKEN);
    expect(decryptToken(KEY, stored, CONNECTION)).toBe(TOKEN);
  });

  it("never produces the same value twice", () => {
    expect(encryptToken(KEY, TOKEN, CONNECTION)).not.toBe(encryptToken(KEY, TOKEN, CONNECTION));
  });

  it("reports a value from another key by key id, without trying to read it", () => {
    const stored = encryptToken(OTHER_KEY, TOKEN, CONNECTION);
    const keyId = stored.split(".")[0];
    expect(canDecrypt(KEY, stored)).toBe(false);
    expect(canDecrypt(OTHER_KEY, stored)).toBe(true);
    expect(() => decryptToken(KEY, stored, CONNECTION)).toThrow(`unknown key ${keyId}`);
  });

  it("rejects a value whose key id was swapped for the current one", () => {
    const [, ...rest] = encryptToken(OTHER_KEY, TOKEN, CONNECTION).split(".");
    const [currentId] = encryptToken(KEY, TOKEN, CONNECTION).split(".");
    expect(() => decryptToken(KEY, [currentId, ...rest].join("."), CONNECTION)).toThrow();
  });

  it.each([1, 2, 3])("rejects a value when part %i was changed", (index) => {
    const parts = encryptToken(KEY, TOKEN, CONNECTION).split(".");
    parts[index] = flipLastByte(parts[index]);
    expect(() => decryptToken(KEY, parts.join("."), CONNECTION)).toThrow();
  });

  it("rejects a value moved to another connection", () => {
    const stored = encryptToken(KEY, TOKEN, CONNECTION);
    expect(() => decryptToken(KEY, stored, "another-connection")).toThrow();
  });
});
