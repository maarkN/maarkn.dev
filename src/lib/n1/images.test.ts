import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SOURCES, VECTORS, WIDTHS, widthsFor } from "../../../scripts/n1-images";
import { cutStudioBlack } from "./cut";
import { N1_IMAGES, N1_VECTORS } from "./images";

const DIR = "src/assets/n1";

/** Size and alpha of a WebP, from its first chunk (VP8X, VP8L or VP8). */
function webpInfo(bytes: Buffer) {
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
  expect(bytes.subarray(8, 12).toString()).toBe("WEBP");
  const chunk = bytes.subarray(12, 16).toString();
  if (chunk === "VP8X") {
    return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1, alpha: (bytes[20] & 0x10) !== 0 };
  }
  if (chunk === "VP8L") {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, alpha: ((bits >> 28) & 1) === 1 };
  }
  expect(chunk).toBe("VP8 ");
  return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff, alpha: false };
}

/** Size of an AVIF (its `ispe` box) and whether it carries an alpha plane. */
function avifInfo(bytes: Buffer) {
  expect(bytes.subarray(4, 12).toString()).toMatch(/^ftypavi[fs]$/);
  const ispe = bytes.indexOf("ispe");
  expect(ispe).toBeGreaterThan(0);
  return {
    width: bytes.readUInt32BE(ispe + 8),
    height: bytes.readUInt32BE(ispe + 12),
    alpha: bytes.includes("urn:mpeg:mpegB:cicp:systems:auxiliary:alpha"),
  };
}

const hasDwebp = (() => {
  try {
    execFileSync("sh", ["-c", "command -v dwebp"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

describe("the widths of an image", () => {
  it("are the fixed ones below the original, and the original when it is well past them", () => {
    expect(WIDTHS).toEqual([640, 960, 1440, 1920]);
    expect(widthsFor(1024)).toEqual([640, 960]);
    expect(widthsFor(1402)).toEqual([640, 960, 1402]);
    expect(widthsFor(1536)).toEqual([640, 960, 1440]);
    expect(widthsFor(1920)).toEqual([640, 960, 1440, 1920]);
    expect(widthsFor(2600)).toEqual([640, 960, 1440, 1920, 2600]);
    expect(widthsFor(460)).toEqual([460]);
  });
});

describe("the images of N1", () => {
  it("are every original, each width in AVIF and WebP, and nothing else in the folder", () => {
    expect(Object.keys(N1_IMAGES)).toEqual(SOURCES.map(({ name }) => name));
    expect(Object.keys(N1_VECTORS)).toEqual(VECTORS.map(({ name }) => name));
    const expected = [
      ...Object.entries(N1_IMAGES).flatMap(([name, image]) =>
        image.variants.flatMap(({ width }) => [`${name}-${width}.avif`, `${name}-${width}.webp`]),
      ),
      ...Object.keys(N1_VECTORS).map((name) => `${name}.svg`),
    ];
    expect(readdirSync(DIR).sort()).toEqual(expected.sort());
  });

  it("never go above the original's width, and keep its proportion", () => {
    for (const [name, image] of Object.entries(N1_IMAGES)) {
      for (const { width } of image.variants) {
        expect(width, name).toBeLessThanOrEqual(image.width);
        const height = Math.round((image.height * width) / image.width);
        for (const info of [
          webpInfo(readFileSync(join(DIR, `${name}-${width}.webp`))),
          avifInfo(readFileSync(join(DIR, `${name}-${width}.avif`))),
        ]) {
          expect({ name, width: info.width, height: info.height }).toEqual({ name, width, height });
        }
      }
    }
  });

  it("carry alpha where the studio black was cut, in both formats, and only where some pixel needs it", () => {
    for (const { name, cut } of SOURCES) {
      const image = N1_IMAGES[name as keyof typeof N1_IMAGES];
      if (cut) expect(image.alpha, name).toBe(true);
      for (const { width } of image.variants) {
        expect(webpInfo(readFileSync(join(DIR, `${name}-${width}.webp`))).alpha, `${name}-${width}.webp`).toBe(image.alpha);
        expect(avifInfo(readFileSync(join(DIR, `${name}-${width}.avif`))).alpha, `${name}-${width}.avif`).toBe(image.alpha);
      }
    }
  });

  it.skipIf(!hasDwebp)("show the track through the car's corners and keep the car itself", () => {
    const work = mkdtempSync(join(tmpdir(), "n1-images-test-"));
    try {
      const pam = join(work, "top.pam");
      execFileSync("dwebp", [join(DIR, "top-640.webp"), "-pam", "-o", pam], { stdio: "ignore" });
      const bytes = readFileSync(pam);
      const data = bytes.subarray(bytes.indexOf("ENDHDR\n") + 7);
      const alphaAt = (x: number, y: number) => data[(y * 640 + x) * 4 + 3];
      for (const [x, y] of [[2, 2], [637, 2], [2, 957], [637, 957], [320, 4]]) expect(alphaAt(x, y), `${x},${y}`).toBe(0);
      // The cockpit, the nose and the sidepods.
      for (const [x, y] of [[320, 430], [320, 200], [210, 560], [430, 560]]) expect(alphaAt(x, y), `${x},${y}`).toBe(255);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  });
});

describe("cutStudioBlack", () => {
  /** A 5×5 picture: black border, a grey ring, black inside the ring. */
  function picture() {
    const rgba = new Uint8Array(5 * 5 * 4);
    for (let i = 0; i < 25; i++) {
      const x = i % 5;
      const y = Math.floor(i / 5);
      const ring = (x === 1 || x === 3 || y === 1 || y === 3) && x > 0 && x < 4 && y > 0 && y < 4;
      rgba.set(ring ? [120, 120, 120, 255] : [6, 8, 10, 255], i * 4);
    }
    return rgba;
  }
  const alpha = (rgba: Uint8Array, x: number, y: number) => rgba[(y * 5 + x) * 4 + 3];

  it("clears the black that touches the edges and keeps the black the shape encloses", () => {
    const rgba = picture();
    expect(cutStudioBlack(rgba, 5, 5)).toBe(16);
    expect(alpha(rgba, 0, 0)).toBe(0);
    expect(alpha(rgba, 4, 2)).toBe(0);
    expect(alpha(rgba, 1, 1)).toBe(255);
    expect(alpha(rgba, 2, 2)).toBe(255); // the visor
  });

  it("stops at the threshold: a dark grey at the edge stays", () => {
    const rgba = picture();
    rgba.set([14, 0, 0, 255], 0);
    cutStudioBlack(rgba, 5, 5);
    expect(alpha(rgba, 0, 0)).toBe(255);
    expect(alpha(rgba, 1, 0)).toBe(0);
  });
});
