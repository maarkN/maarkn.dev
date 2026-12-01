import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/**
 * AES-256-GCM for the Google credential, with the key from the environment
 * (`GOOGLE_CALENDAR_TOKEN_KEY`), separate from `AUTH_SECRET` so either can be
 * replaced alone. Replacing this one means connecting again: what the old key
 * sealed no longer opens.
 *
 *   gcm1.<key id>.<iv>.<tag>.<ciphertext>        (base64url, 12-byte IV)
 *
 * The key id is an HMAC of the key, not the key: it lets the backoffice say
 * "the key changed, connect again" instead of a generic failure. The database
 * refuses any value that does not start with `gcm1.` (CHECK of the migration),
 * and a Google refresh token never does.
 *
 * The additional data binds a sealed value to what it is (`purpose`): a sealed
 * OAuth state cookie cannot be replayed as a refresh token, nor the reverse.
 */

const VERSION = "gcm1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

export type CipherPurpose = "refresh_token" | "oauth_state";

export class TokenCipherError extends Error {
  constructor(readonly reason: "malformed" | "key_changed" | "tampered") {
    super(
      reason === "key_changed"
        ? "A chave de cifra mudou: conecte a conta de novo."
        : "Valor cifrado inválido.",
    );
    this.name = "TokenCipherError";
  }
}

/** Public, stable fingerprint of a key. Eight bytes of an HMAC; reveals nothing of it. */
export function keyId(key: Buffer): string {
  return createHmac("sha256", key).update("maarkn.dev google-calendar key id").digest("base64url").slice(0, 11);
}

export function seal(plain: string, key: Buffer, purpose: CipherPurpose): string {
  if (key.length !== 32) throw new Error("A chave de cifra precisa de 32 bytes.");
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(`${VERSION}:${purpose}`, "utf8"));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [
    VERSION,
    keyId(key),
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    body.toString("base64url"),
  ].join(".");
}

export function open(sealed: string, key: Buffer, purpose: CipherPurpose): string {
  const parts = sealed.split(".");
  if (parts.length !== 5 || parts[0] !== VERSION) throw new TokenCipherError("malformed");
  const [, id, ivText, tagText, bodyText] = parts as [string, string, string, string, string];
  if (id !== keyId(key)) throw new TokenCipherError("key_changed");
  const iv = Buffer.from(ivText, "base64url");
  const tag = Buffer.from(tagText, "base64url");
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw new TokenCipherError("malformed");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(`${VERSION}:${purpose}`, "utf8"));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(Buffer.from(bodyText, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    throw new TokenCipherError("tampered");
  }
}
