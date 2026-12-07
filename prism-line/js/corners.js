// Hand-picked wall points with a softer hitbox. Where two strokes meet, the wall between them can
// come to a thin point that looks safe and kills. Each entry names one such point (a spot in the
// wall close to it, in letter-grid units) and a radius in world units: the hitbox there is rounded
// to that radius, so the tip of the point is drawn as wall but does not kill. The art is unchanged.
// Picked one by one with tools/sheet.html?soft=1; see DESIGN.md decision 18.
export const CORNERS = {
  // B, D, P, R: the counters' corners at the stem, where you cut from the stem into a bowl.
  B: [[3.6, 3.3, 26], [3.6, 9.8, 26], [3.6, 16.2, 26], [3.6, 24.7, 26]],
  D: [[3.6, 3.3, 26], [3.6, 24.7, 26]],
  P: [[3.6, 9.8, 26], [3.6, 16.2, 26], [3.6, 24.7, 26]],
  R: [[5.8, 4.3, 16], [3.6, 11.3, 16], [3.6, 17.7, 26], [3.6, 25.3, 26]],
  // Forks and crossings: the thin wall where two strokes split or join.
  K: [[5.0, 4.0, 16], [3.6, 6.7, 16], [3.6, 23.3, 16], [5.0, 26.0, 16]],
  M: [[3.1, 4.4, 16], [6.8, 4.4, 16], [3.0, 12.3, 16], [7.0, 12.3, 16], [5.0, 20.1, 16]],
  N: [[3.3, 14.0, 16], [6.7, 16.0, 16]],
  Q: [[4.6, 6.3, 16]],
  V: [[5.0, 14.3, 16]],
  W: [[3.4, 14.8, 16], [6.6, 14.8, 16]],
  X: [[5.0, 7.5, 16], [5.0, 22.5, 16]],
  Y: [[5.0, 21.6, 16]],
  prism: [[5.0, 14.7, 16], [7.4, 23.2, 16]],
  gem: [[4.6, 7.8, 16], [5.0, 18.9, 16]],
  focus: [[3.1, 9.4, 16], [6.8, 9.4, 16], [3.2, 16.8, 16]],
  mirror: [[5.1, 5.1, 16], [5.1, 24.9, 16]],
  waveguide: [[5.9, 5.4, 16], [5.7, 13.3, 16], [4.3, 16.7, 16], [4.1, 24.6, 16]],
  hourglass: [[5.0, 7.4, 16], [5.0, 21.7, 16]],
};

/** The rounding for one corner: the two track edges that meet nearest `h` (world units), and a
 *  circle of radius rho tangent to both. Returns null when there is no corner there. */
export function fillet(h, segs, half, rho) {
  const edges = [];
  for (const s of segs) {
    const dx = s[2] - s[0], dy = s[3] - s[1], l = dx * dx + dy * dy; if (!l) continue;
    const t = Math.max(0, Math.min(1, ((h[0] - s[0]) * dx + (h[1] - s[1]) * dy) / l));
    const qx = s[0] + t * dx, qy = s[1] + t * dy, d = Math.hypot(h[0] - qx, h[1] - qy);
    if (d < half - 8 || d > half + 40) continue;
    const n = [(h[0] - qx) / d, (h[1] - qy) / d];
    edges.push({ n, p: [qx + n[0] * half, qy + n[1] * half], gap: d - half });
  }
  edges.sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap));
  const e1 = edges[0], e2 = edges.find(e => Math.abs(e.n[0] * e1?.n[0] + e.n[1] * e1?.n[1]) < .97);
  if (!e1 || !e2) return null;
  // Corner V: where the two edge lines cross (each line: n · (p - e.p) = 0).
  const [a1, b1] = e1.n, c1 = a1 * e1.p[0] + b1 * e1.p[1], [a2, b2] = e2.n, c2 = a2 * e2.p[0] + b2 * e2.p[1];
  const det = a1 * b2 - a2 * b1; if (Math.abs(det) < 1e-6) return null;
  const V = [(c1 * b2 - c2 * b1) / det, (a1 * c2 - a2 * c1) / det];
  let b = [a1 + a2, b1 + b2]; const bl = Math.hypot(...b); b = [b[0] / bl, b[1] / bl];
  const k = rho / (a1 * b[0] + b1 * b[1]), C = [V[0] + b[0] * k, V[1] + b[1] * k];
  const T1 = [C[0] - a1 * rho, C[1] - b1 * rho], T2 = [C[0] - a2 * rho, C[1] - b2 * rho];
  return { V, C, T1, T2, rho, n1: e1.n, n2: e2.n, b };
}

const cross = (o, a, p) => (a[0] - o[0]) * (p[1] - o[1]) - (a[1] - o[1]) * (p[0] - o[0]);
/** Is (x, y) on the paper a rounded corner adds: inside the triangle V T1 T2, outside the circle? */
export function inFillet(f, x, y) {
  if (Math.hypot(x - f.C[0], y - f.C[1]) <= f.rho) return false;
  const p = [x, y], s1 = cross(f.V, f.T1, p), s2 = cross(f.T1, f.T2, p), s3 = cross(f.T2, f.V, p);
  return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
}
