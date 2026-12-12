import { cos, sin, TAU, tint, type Ink, type Point } from './relic-ink'

// The figures have flat ink and a paper outline. Their hand props use
// the same stroke language with one moving reflection, even in close-up.
export type XY = [number, number]
export type Movement = { bend: number; follow: number }
export type Drawing = (paint: Enamel) => void
export type Palette = {
  key: number
  stripe: number
  light: number
  shade: number
}
export const pearl: Palette = { key: 0x091522, stripe: 0x21c8b7, light: 0x9cfff2, shade: 0x28414a }
export const gold: Palette = { key: 0x22131b, stripe: 0xffb017, light: 0xffef97, shade: 0x75372a }
export const ice: Palette = { key: 0x070b2a, stripe: 0x2488ff, light: 0x77edff, shade: 0x1d3978 }
export const ruby: Palette = { key: 0x0f0610, stripe: 0xfb253d, light: 0xff9f86, shade: 0x592032 }
export const xy = (x: number, y = 0): XY => [x, y]
export const at = (origin: XY, angle: number) => {
  const c = cos(angle),
    s = sin(angle)
  return (x: number, y = 0): XY => [origin[0] + c * x - s * y, origin[1] + s * x + c * y]
}
export type Plane = (x: number, y: number) => XY
const point = (p: XY): Point => [p[0], p[1], 0]
// The cel shader applies these layers along the view ray. The fist
// overlaps the printed grip on either side of the action plane.
const depth = (layer: number) => -0.024 + layer * 0.00135

export class Enamel {
  constructor(
    readonly pen: Ink,
    readonly phase: number,
    readonly power: number,
    readonly motion: Movement,
  ) {}

  glow(u: number) {
    return (0.32 + 0.64 * this.power) * (0.5 + 0.5 * cos(this.phase - TAU * u)) ** 6 + 0.04 * this.power
  }
  tri(layer: number, a: XY, b: XY, c: XY, color: number, mid = color, end = color) {
    this.pen.triangle(point(a), point(b), point(c), color, mid, end, depth(layer))
  }
  quad(layer: number, a: XY, b: XY, c: XY, d: XY, color: number, end = color) {
    this.pen.quad(point(a), point(b), point(c), point(d), color, end, depth(layer))
  }
  stroke(
    layer: number,
    steps: number,
    path: (u: number) => XY,
    radius: (u: number) => number,
    color: (u: number) => number,
  ) {
    this.pen.stroke(
      steps,
      (u) => {
        const [x, y] = path(u)
        return [x, y, 0, radius(u), color(u)]
      },
      1,
      depth(layer),
    )
  }
  stripe(
    f: Plane,
    layer: number,
    x: number,
    end: number,
    min: number,
    max: number,
    color: number,
    skew = 0,
  ) {
    this.quad(layer, f(x, min), f(end, min), f(end + skew, max), f(x + skew, max), color)
  }
  // An unbroken strip with short radiused corners. Each cap has two
  // contrasting rings so the silhouette survives a bright shop window.
  bar(f: Plane, x: number, end: number, r: number, palette: Palette, fill: number, layer = 5) {
    const { key, stripe, light, shade } = palette
    const band = (depth: number, lo: number, hi: number, d: number, ink: number) => {
      this.stripe(f, depth, lo + d * 0.43, hi - d * 0.43, -d, d, ink)
      for (const sign of [-1, 1]) {
        const c = (sign === 1 ? hi : lo) - sign * d * 0.43
        const rim = (q: number) => f(c + sign * d * 0.43 * cos(q), d * sin(q))
        for (let i = 0; i < 8; i++) {
          this.tri(depth, f(c, 0), rim((i / 8 - 0.5) * Math.PI), rim(((i + 1) / 8 - 0.5) * Math.PI), ink)
        }
      }
    }
    band(layer, x, end, r, key)
    band(layer + 1, x + 0.009, end - 0.009, r - 0.011, fill)
    this.stripe(f, layer + 2, x + 0.026, end - 0.026, -r + 0.01, -r * 0.27, shade)
    this.stripe(
      f,
      layer + 2,
      x + 0.022,
      end - 0.022,
      r * 0.39,
      r - 0.012,
      tint(0xe4f6ff, 0xffffff, this.glow(0.52)),
    )
    for (const sign of [-1, 1]) {
      const draw = (u: number, v: number) => f((sign === 1 ? x : end) + u * sign, v)
      this.stripe(draw, layer + 3, 0.017, 0.089, -r + 0.006, r - 0.006, key)
      this.stripe(draw, layer + 4, 0.02, 0.064, -r + 0.01, r - 0.01, stripe)
      this.stripe(draw, layer + 5, 0.023, 0.04, -r + 0.01, r - 0.01, light)
      this.stripe(draw, layer + 4, 0.077, 0.089, -r + 0.01, r - 0.01, stripe)
    }
    // Painted glints follow the bank. The outside edge of a rigid drawing
    // remains straight throughout, independent of the animation clock.
    const u = 0.5 + 0.13 * this.motion.bend + 0.11 * this.motion.follow
    const m = (end - x - 0.2) * u + x + 0.1
    this.stripe(
      f,
      layer + 3,
      m - 0.041,
      m - 0.017,
      -r + 0.012,
      r - 0.013,
      tint(fill, 0xffffff, 0.2 + 0.65 * this.glow(u)),
      0.038,
    )
  }
}

// A single uninterrupted bright shape, with the faction colour confined
// to the base and one long, fine stroke. The graphic stays distinct from
// skin and silk throughout the sweep. No free-floating light shapes.
export function foil(
  p: Enamel,
  paint: Palette,
  length: number,
  bow: number,
  width: number,
  guard: number,
  obsidian = false,
) {
  const { key, shade, stripe, light } = paint
  const quill = (u: number, v: number): XY => {
    const taper = 1 - 0.316 * u
    return [0.103 + (length - 0.103) * u, bow * u * u + v * width * taper]
  }
  const main = obsidian ? 0x180d1d : 0xf4f8fd
  const mid = obsidian ? 0x580f25 : 0x9eb4cd
  const tip = quill(1, 0.68)
  const rows = [
    [-1, 1, key],
    [-0.81, 0.785, main],
    [-0.81, -0.32, obsidian ? stripe : 0xffffff],
    [-0.32, -0.06, obsidian ? light : mid],
    [0.46, 0.785, obsidian ? 0x6a1939 : 0x57708f],
    [0.31, 0.44, stripe],
  ]
  for (const [j, [lo, hi, ink]] of rows.entries()) {
    const last = j === 0 ? 0.89 : j === 1 ? 0.88 : 0.81
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * last,
        b = ((i + 1) / 8) * last
      const color = (x: number) => tint(ink, 0xffffff, j < 2 || obsidian ? 0 : p.glow(x) * 0.68)
      p.quad(1 + j, quill(a, lo), quill(a, hi), quill(b, hi), quill(b, lo), color(a), color(b))
    }
    const point =
      j === 0 ? tip : quill(j === 1 ? 0.978 : 0.928, j === 1 ? 0.56 : (lo + hi) * 0.136 + 0.33)
    p.tri(j + 1, quill(last, lo), quill(last, hi), point, ink, ink, ink)
  }
  const flash = 0.44 + 0.16 * p.motion.bend - 0.151 * p.motion.follow
  p.quad(
    7,
    quill(flash - 0.061, -0.78),
    quill(flash - 0.019, -0.78),
    quill(flash + 0.069, 0.76),
    quill(flash + 0.028, 0.76),
    tint(main, light, p.glow(0.1)),
    obsidian ? stripe : 0xffffff,
  )
  p.bar(xy, -0.184, 0.135, 0.045, paint, key, 4)
  for (let i = 0; i < 5; i++) {
    const x = -0.117 + i * 0.044
    p.stripe(xy, 10, x, x + 0.015, -0.034, 0.034, stripe, 0.024)
  }
  // Strong transverse graphic at the wrist. The small octagon can be
  // read even when the character is outlined against the matching cape.
  const cross = (z: number, r: number, w: number, fill: number) => {
    p.stripe(xy, z, 0.128 - w, 0.128 + w, -r * 0.808, r * 0.808, fill)
    for (const s of [-1, 1]) {
      p.quad(
        z,
        [0.128 - w, s * r * 0.808],
        [0.128 + w, s * r * 0.808],
        [0.128 + w * 0.605, s * r],
        [0.128 - w * 0.605, s * r],
        fill,
      )
    }
  }
  cross(11, guard, 0.033, key)
  cross(12, guard - 0.012, 0.021, stripe)
  p.stripe(xy, 13, 0.131, 0.142, -guard * 0.803, guard * 0.819, light)
  p.stripe(xy, 12, 0.158, 0.2, -width * 0.922, width * 0.928, shade)
  p.stripe(xy, 13, 0.167, 0.187, -width * 0.91, width * 0.904, stripe)
}
export function line(p: Enamel, paint: Palette, from: number, end: number, core: number) {
  p.bar(xy, from, end, 0.048, paint, core)
  const { key, stripe, light } = paint
  for (const x of [from + 0.126, end - 0.157]) {
    p.stripe(xy, 11, x, x + 0.018, -0.044, 0.044, stripe)
    p.stripe(xy, 11, x + 0.027, x + 0.036, -0.042, 0.042, light)
  }
  p.stripe(xy, 11, -0.148, 0.148, -0.046, 0.046, key)
  for (let j = 0; j < 7; j++) {
    const x = -0.141 + j * 0.039
    p.stripe(xy, 12, x, x + 0.015, -0.036, 0.036, j === 0 || j === 6 ? light : stripe, 0.026)
  }
}
