import { at, pearl, xy, type Drawing, type Enamel, type XY } from './arcade-enamel'
import { PI, sin, tint } from './relic-ink'

// Broad, square-ended dark bars. Alternate silver links edge-on and
// face-on so they still read as a chain at the size of the full block.
function links(p: Enamel, a: XY, b: XY, droop: number, count: number) {
  const x = b[0] - a[0],
    y = b[1] - a[1]
  const f = at(a, Math.atan2(y, x))
  const length = Math.hypot(x, y)
  const c = (u: number) => f(length * u, -droop * sin(PI * u))
  for (let i = 0; i < count; i++) {
    const u = i / count,
      v = (i + 1) / count
    const l = c(u),
      r = c(v)
    const off = at(c((u + v) / 2), Math.atan2(r[1] - l[1], r[0] - l[0]))
    const radius = length / count / 2
    const line = (k: number) => off(radius * (k * 2 - 1), 0)
    if (i % 2 === 1) {
      p.stroke(
        1,
        2,
        line,
        () => 0.014,
        () => pearl.key,
      )
      p.stroke(
        2,
        2,
        line,
        () => 0.006,
        () => pearl.light,
      )
    } else {
      const loop = (q: number) => off((radius + 0.004) * Math.cos(2 * PI * q), 0.016 * sin(2 * PI * q))
      p.stroke(
        1,
        16,
        loop,
        () => 0.012,
        () => pearl.key,
      )
      p.stroke(
        2,
        16,
        loop,
        () => 0.005,
        (q) => tint(pearl.stripe, 0xfffff9, 0.23 + 0.7 * p.glow(q + 0.17 * i)),
      )
    }
  }
}

export const doubleTake: Drawing = (p) => {
  const { bend, follow } = p.motion
  const root: XY = [0.429, 0]
  const other = at(root, 0.57 * bend - 0.027)(0.281)
  links(p, root, other, 0.022 - 0.012 * bend, 7)
  p.bar(xy, -0.117, 0.443, 0.056, pearl, 0x1e2839)
  p.bar(at(other, 0.344 * bend + 0.94 * follow - 0.036), -0.013, 0.54, 0.056, pearl, 0x1e2839)
}
export const thirdRail: Drawing = (p) => {
  const { bend, follow } = p.motion
  const root: XY = [0.304, 0]
  const second = at(root, 0.51 * bend + 0.042)(0.164)
  const mid = at(second, 0.826 * bend + 0.063)
  const end = mid(0.306)
  const third = at(end, 0.273 * bend + 0.511 * follow + 0.075)(0.168)
  links(p, root, second, 0.009 - 0.006 * bend, 5)
  links(p, end, third, 0.008 - 0.005 * follow, 5)
  p.bar(xy, -0.121, 0.312, 0.048, pearl, 0xeaf0f3)
  p.bar(mid, -0.012, 0.318, 0.048, pearl, 0xeaf0f3)
  p.bar(at(third, 0.239 * bend + 0.97 * follow - 0.117), -0.01, 0.356, 0.048, pearl, 0xeaf0f3)
}
export const transfer: Drawing = (p) => {
  p.bar(xy, -0.154, 0.745, 0.048, pearl, 0x11232a)
  for (let i = 0; i < 5; i++) {
    const x = -0.086 + 0.043 * i
    p.stripe(xy, 12, x, x + 0.019, -0.034, 0.034, pearl.stripe, 0.024)
  }
}
