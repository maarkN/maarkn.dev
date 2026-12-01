/**
 * Files for the sent-document tests: a PDF of the size a test needs, and the
 * first bytes of a PNG, which is what an image renamed to `.pdf` carries.
 */

/** A file that starts like a PDF, of exactly `size` bytes; `seed` makes two of them differ. */
export function pdfBytes(size = 1024, seed = 0): Uint8Array<ArrayBuffer> {
  const head = new TextEncoder().encode("%PDF-1.7\n");
  const bytes = new Uint8Array(size).fill(0x20);
  bytes.set(head.subarray(0, Math.min(head.length, size)));
  if (size > head.length) bytes[size - 1] = 0x30 + (seed % 10);
  return bytes;
}

export const PNG_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);

export const toBase64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
