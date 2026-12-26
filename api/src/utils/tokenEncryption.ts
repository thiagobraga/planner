import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Names a key without revealing it, so that a later rotation can tell values apart. */
function keyIdOf(key: Buffer): string {
  return crypto.createHash("sha256").update("planner-token-key-id:").update(key).digest("hex").slice(0, 8);
}

/** `ownerId` is authenticated with the value, so it cannot be moved to another row. */
export function encryptToken(key: Buffer, token: string, ownerId: string): string {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(ownerId));
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url"));
  return [keyIdOf(key), ...parts].join(".");
}

export function canDecrypt(key: Buffer, stored: string): boolean {
  return stored.split(".")[0] === keyIdOf(key);
}

export function decryptToken(key: Buffer, stored: string, ownerId: string): string {
  const [keyId = "", iv = "", tag = "", ciphertext = ""] = stored.split(".");
  if (!canDecrypt(key, stored)) throw new Error(`Token was encrypted with unknown key ${keyId}`);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(iv, "base64url"), { authTagLength: TAG_BYTES });
  decipher.setAAD(Buffer.from(ownerId));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
}
