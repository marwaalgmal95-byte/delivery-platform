// Centre and zoom that keep every point in view: <MasarMap markers={m} {...fitView(m)} />.
// Degrees are enough here: every trip is a few dozen kilometres.
export function fitView(points) {
  if (!points.length) return {};
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const [s, n, w, e] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const gap = Math.max(n - s, e - w, 0.01);
  return { center: [(s + n) / 2, (w + e) / 2], zoom: Math.max(7, Math.min(14, Math.floor(7.3 - Math.log2(gap)))) };
}
