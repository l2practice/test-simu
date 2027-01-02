/** Document scanner: four corners in, flat page out. */
export type Pt = { x: number; y: number }

/** Solves the 3×3 homography that maps the output rectangle onto the four chosen corners (TL, TR, BR, BL). */
export function homography(w: number, h: number, q: Pt[]): number[] {
  const src = [[0, 0], [w, 0], [w, h], [0, h]], A: number[][] = []
  src.forEach(([x, y], i) => { const { x: u, y: v } = q[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]) })
  for (let c = 0; c < 8; c++) {
    let p = c
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r
    ;[A[c], A[p]] = [A[p], A[c]]
    for (let r = 0; r < 8; r++) if (r !== c) { const k = A[r][c] / A[c][c]; for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j] }
  }
  return [...A.map((r, i) => r[8] / r[i]), 1]
}

export function flatten(src: HTMLCanvasElement, q: Pt[], enhance: boolean): HTMLCanvasElement {
  const d = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
  let w = Math.max(d(q[0], q[1]), d(q[3], q[2])), h = Math.max(d(q[0], q[3]), d(q[1], q[2]))
  const k = Math.min(1, 2000 / Math.max(w, h)); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k))
  const H = homography(w, h, q), s = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, src.width, src.height), out = new ImageData(w, h)
  const S = s.data, O = out.data, sw = s.width, sh = s.height
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
    const z = H[6] * x + H[7] * y + 1, u = Math.min(sw - 1.001, Math.max(0, (H[0] * x + H[1] * y + H[2]) / z)), v = Math.min(sh - 1.001, Math.max(0, (H[3] * x + H[4] * y + H[5]) / z))
    const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, i = (y0 * sw + x0) * 4
    for (let c = 0; c < 3; c++) O[o + c] = (S[i + c] * (1 - fx) + S[i + 4 + c] * fx) * (1 - fy) + (S[i + sw * 4 + c] * (1 - fx) + S[i + sw * 4 + 4 + c] * fx) * fy
    O[o + 3] = 255
  }
  if (enhance) {
    // Stretch contrast between the 2nd and 90th percentile, so grey paper turns white and print stays dark.
    const hist = new Uint32Array(256)
    for (let i = 0; i < O.length; i += 4) hist[(O[i] * 0.3 + O[i + 1] * 0.59 + O[i + 2] * 0.11) | 0]++
    const at = (p: number) => { let n = w * h * p, i = 0; while (i < 255 && (n -= hist[i]) > 0) i++; return i }
    const lo = at(0.02), hi = Math.max(lo + 40, at(0.9))
    for (let i = 0; i < O.length; i += 4) for (let c = 0; c < 3; c++) O[i + c] = ((O[i + c] - lo) * 255) / (hi - lo)
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.putImageData(out, 0, 0)
  return c
}
export const toJpeg = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('encode'))), 'image/jpeg', 0.88))
