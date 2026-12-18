/**
 * The cut of the studio renders (the car seen from above, the car of the wind
 * tunnel, the helmet): the black that touches the edges of the picture becomes
 * transparent, and the black inside it (the visor, the tyres, the vents, the
 * shadows) stays. A 4-neighbour flood fill from every edge pixel whose
 * brightest channel is below `threshold`. The prototype did this in the
 * browser on every load; scripts/n1-images.ts does it once.
 *
 * Changes `rgba` in place and returns how many pixels it cleared.
 */
export function cutStudioBlack(rgba: Uint8Array, width: number, height: number, threshold = 14): number {
  const queue = new Uint32Array(width * height);
  let head = 0;
  let end = 0;
  const add = (i: number) => {
    const j = i * 4;
    if (rgba[j + 3] && Math.max(rgba[j], rgba[j + 1], rgba[j + 2]) < threshold) {
      rgba[j + 3] = 0;
      queue[end++] = i;
    }
  };
  for (let x = 0; x < width; x++) {
    add(x);
    add(width * (height - 1) + x);
  }
  for (let y = 0; y < height; y++) {
    add(y * width);
    add(y * width + width - 1);
  }
  while (head < end) {
    const i = queue[head++];
    const x = i % width;
    if (x) add(i - 1);
    if (x < width - 1) add(i + 1);
    if (i >= width) add(i - width);
    if (i < width * (height - 1)) add(i + width);
  }
  return end;
}
