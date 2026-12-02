import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function key(keyBase64: string): Buffer {
  const k = Buffer.from(keyBase64, "base64");
  if (k.length !== 32) throw new Error("BANK_TOKEN_KEY must be 32 bytes, base64-encoded");
  return k;
}

/** AES-256-GCM. Output: "v1.<iv>.<ciphertext>.<tag>" (base64url parts). */
export function encryptSecret(plain: string, keyBase64: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(keyBase64), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), ct.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}

export function decryptSecret(sealed: string, keyBase64: string): string {
  const [v, iv, ct, tag] = sealed.split(".");
  if (v !== "v1" || !iv || !ct || !tag) throw new Error("Unknown secret format");
  const decipher = createDecipheriv("aes-256-gcm", key(keyBase64), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}
