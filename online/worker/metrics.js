export const sum = (xs) => xs.reduce((s, n) => s + n, 0);
export function median(xs) {
  let a = xs.filter((x) => x != null).sort((x, y) => x - y),
    i = a.length >> 1;
  return a.length ? (a[i] + a[(a.length - 1) >> 1]) / 2 : null;
}
export const rate = (a, b) => (a == null || !b ? null : a / b);
