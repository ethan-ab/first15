// X Snowflakes encode milliseconds since X's epoch above the low 22 bits.
// Always decode both IDs before rounding the elapsed time to whole seconds.
export function postMillis(id) {
  return Number(BigInt(id) >> 22n) + 1288834974657;
}

export function elapsedSeconds(post, origin) {
  return Math.floor((postMillis(post) - postMillis(origin)) / 1000);
}
