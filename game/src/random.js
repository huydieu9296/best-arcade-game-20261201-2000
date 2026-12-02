// A small seeded random number generator (sfc32): the same seed gives the same game,
// which is what makes the screenshot scenes repeatable.
export function createRandom(seed) {
  let a = seed | 0;
  let b = (seed ^ 0x9e3779b9) | 0;
  let c = (seed ^ 0x85ebca6b) | 0;
  let d = (seed ^ 0xc2b2ae35) | 0;
  return function random() {
    const t = (a + b + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return ((t >>> 0) / 4294967296);
  };
}

/** A random value in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one entry of `list` at random. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}
