import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { keyId, open, seal, TokenCipherError } from "@/lib/google-calendar/token-cipher";

const key = randomBytes(32);
const token = `test-refresh-${randomBytes(18).toString("base64url")}`;

describe("the token cipher", () => {
  it("opens what it sealed, and the sealed value does not contain the token", () => {
    const sealed = seal(token, key, "refresh_token");
    expect(sealed.startsWith("gcm1.")).toBe(true);
    expect(sealed).not.toContain(token);
    expect(sealed).not.toContain(Buffer.from(token).toString("base64"));
    expect(sealed).not.toContain(Buffer.from(token).toString("base64url"));
    expect(open(sealed, key, "refresh_token")).toBe(token);
  });

  it("never seals the same value the same way twice", () => {
    expect(seal(token, key, "refresh_token")).not.toBe(seal(token, key, "refresh_token"));
  });

  it("says the key changed when another key reads it", () => {
    const sealed = seal(token, key, "refresh_token");
    expect(() => open(sealed, randomBytes(32), "refresh_token")).toThrow(TokenCipherError);
    try {
      open(sealed, randomBytes(32), "refresh_token");
    } catch (err) {
      expect((err as TokenCipherError).reason).toBe("key_changed");
    }
  });

  it("refuses a value that was changed, or sealed for something else", () => {
    const sealed = seal(token, key, "refresh_token");
    const parts = sealed.split(".");
    const body = Buffer.from(parts[4]!, "base64url");
    body[0] ^= 1;
    parts[4] = body.toString("base64url");
    expect(() => open(parts.join("."), key, "refresh_token")).toThrow(TokenCipherError);
    expect(() => open(sealed, key, "oauth_state")).toThrow(TokenCipherError);
    expect(() => open("1//plain-token", key, "refresh_token")).toThrow(TokenCipherError);
  });

  it("names the key without revealing it", () => {
    expect(keyId(key)).toBe(keyId(Buffer.from(key)));
    expect(keyId(key)).not.toContain(key.toString("base64url").slice(0, 11));
    expect(keyId(key)).not.toBe(keyId(randomBytes(32)));
  });
});
