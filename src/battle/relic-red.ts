import { coal, paper, tint, PI, sin, cos, type Ink, type Point, type Stroke } from './relic-ink'

const black = 0x080612
const wine = 0x7d082c
const red = 0xf70735
const coral = 0xff4b37
const flame = 0xffbd78

// The drawing knows the state of the ink, but nothing about cuts or
// clocks. A loose accessory in the kit starts whole and fully opened.
export type CrownWear = {
  unfurl: number
  fracture: number
  impulse: number
  orbit: number
  split: number
}
const fresh = { unfurl: 1, fracture: 0, impulse: 0, orbit: 0, split: 0 }

// Black ink gathers along an interrupted arc. The first and last tongues
// curl out, while the central stroke rises as the owner transforms.
export function blackCrown(pen: Ink, t: number, p: number, state: CrownWear = fresh) {
  const { unfurl, fracture, impulse, orbit, split } = state
  const y = 0.645 + 0.059 * sin(t) + 0.111 * p + 0.129 * (1 - unfurl)
  const z = -0.169
  const span = (0.413 + 0.087 * p) * (1 - 0.41 * split) * (1.221 - 0.221 * unfurl)
  const flare = tint(red, paper, impulse * 0.84)
  for (let i = -2; i <= 2; i++) {
    const dir = Math.sign(i)
    const a = 2 * t - 0.61 * i
    const intact = i === 0 ? 1 : 1 - split * (Math.abs(i) === 1 ? 0.79 : 0.94)
    const length = (0.412 + 0.588 * unfurl) * intact
    const height =
      length *
      (1 + 0.144 * impulse) *
      (i === 0 ? 0.479 : Math.abs(i) === 1 ? 0.266 : 0.371) *
      (0.76 + 0.59 * p + 0.093 * cos(a))
    const curl: Stroke = (u) => {
      const bleed = 0.043 * sin(7 * u - a) + 0.024 * cos(3 * u + t)
      const width =
        (0.719 + 0.281 * unfurl) *
        (0.28 + 0.72 * intact) *
        (0.114 + 0.04 * p) *
        (1 - u ** 1.5) *
        (0.95 + 0.146 * sin(9 * u + a))
      return [
        0.073 + span * i * 0.384 + (dir * (0.118 + 0.067 * p + 0.061 * impulse) + bleed) * u * length,
        y + 0.027 + 0.015 * i * i + u * height,
        z + 0.038 * cos(a - 2.6 * u),
        width,
        tint(black, i === 0 ? 0x32051b : coal, u),
      ]
    }
    pen.stroke(26, curl, 1.19, -0.013, flare)
    pen.stroke(26, curl, 1)
    pen.stroke(
      17,
      (u) => {
        const [x, cy, cz, w] = curl(0.18 + 0.64 * u)
        return [x - w * 0.54, cy, cz, w * 0.16 * sin(PI * u), tint(wine, red, u)]
      },
      1,
      0.012,
    )
    // A diagonal break, with a bright core. At rest the cuts cool
    // almost to black. They whiten again every time the ink flexes.
    const fault = Math.min(1, Math.max(0, fracture * 9 - [1, 3, 5, 4, 2][i + 2] + 1))
    const glow = tint(black, tint(red, paper, 0.19 + 0.81 * impulse), fault)
    const seam: Stroke = (u) => {
      const k = Math.round(4 * u)
      const [x, cy, cz, w] = curl([0.244, 0.413, 0.363, 0.509, 0.577][k] + 0.073 * cos(3 * i))
      const sign = i % 2 === 0 ? 1 : -1
      return [
        x + sign * w * [-0.961, -0.161, -0.047, 0.541, 0.893][k],
        cy,
        cz,
        (0.003 + 0.004 * sin(PI * u)) * intact,
        glow,
      ]
    }
    pen.stroke(4, seam, 1, 0.028)
    const [x, cy, cz] = curl(1)
    pen.spark(
      x,
      cy + 0.046 * length,
      cz,
      length * (0.027 + 0.026 * p + 0.009 * sin(a)),
      i === 0 ? flame : flare,
      t,
    )
  }
  const band: Stroke = (u) => [
    0.073 + span * (2 * u - 1),
    y + 0.096 * (2 * u - 1) ** 2,
    z,
    0.076 - 0.023 * u,
    black,
  ]
  pen.stroke(36, band, 1.19, 0.081, flare)
  pen.stroke(36, band, 1, 0.097)
  pen.stroke(36, band, 0.149, 0.115, tint(wine, red, impulse))
  const bandBreak = Math.min(1, Math.max(0, fracture * 9 - 5))
  for (const dir of [-1, 1]) {
    const crack: Stroke = (u) => {
      const x = dir * (0.197 + 0.013 * sin(t + dir) + [0.039, 0.004, 0.018, -0.033][Math.round(3 * u)])
      return [
        0.073 + x,
        y + 0.096 * (x / span) ** 2 + 0.123 * (u - 0.5),
        z,
        0.006,
        tint(black, tint(red, paper, impulse), bandBreak),
      ]
    }
    pen.stroke(3, crack, 1, 0.125)
  }
  const jewel = (u: number, v: number): Point => [0.073 + u, y + 0.027 + v, z]
  pen.triangle(jewel(0, 0.154), jewel(-0.097, 0), jewel(0, -0.116), coral, red, wine, 0.154)
  pen.triangle(jewel(0, 0.154), jewel(0.097, 0), jewel(0, -0.116), flame, red, wine, 0.154)
  // Three fine breaks reach the jewel only after all five tongues
  // and the band have opened. They survive the tumble to the wood.
  for (let i = 0; i < 3; i++) {
    const amount = Math.max(0, Math.min(1, 9 * fracture - 6 - i))
    const angle = (2 * PI * i) / 3 + 0.376
    const cut: Stroke = (u) => {
      const along = 0.104 * u,
        across = [0, 0.006, -0.013, 0.003][Math.round(3 * u)]
      const at = jewel(
        along * cos(angle) - across * sin(angle),
        along * sin(angle) + across * cos(angle),
      )
      return [...at, (0.01 - 0.006 * u) * amount, tint(black, paper, impulse)]
    }
    pen.stroke(3, cut, 1, 0.161)
  }
  pen.spark(0.073, y + 0.039, z, 0.059 + 0.012 * cos(2 * t), paper, 0, 0.164)
  for (const dir of [-1, 1]) {
    // Short hooks hug the temple. The old lower loops ran across the
    // other actor's face whenever the pair closed to the same plane.
    const hook: Stroke = (u) => [
      0.073 + dir * (0.181 + 0.114 * sin(1.916 * u) + 0.008 * sin(t + dir) * u) * (1 - 0.354 * split),
      y + 0.025 - 0.142 * u + 0.017 * sin(PI * u),
      z,
      0.026 * (1 - u * u),
      tint(black, red, u ** 3),
    ]
    pen.stroke(22, hook, 1, 0.051)
  }
  // These slivers pass behind the points on the back of their orbit.
  // Leave them degenerate at the jewel when the ink is unbroken.
  for (let j = 0; j < 6; j++) {
    const turn = t + (PI * j) / 3
    const lift = orbit * Math.min(1, Math.max(0, 9 * fracture - j))
    const x = 0.073 + lift * (span + 0.074 + 0.067 * impulse) * cos(turn)
    const cy = y + lift * (0.265 + 0.116 * sin(turn) + 0.084 * cos(3 * turn))
    const cz = z + 0.157 * sin(turn)
    const mark = (a: number, b: number): Point => [
      x + lift * (a * cos(3 * turn) - b * sin(3 * turn)),
      cy + lift * (a * sin(3 * turn) + b * cos(3 * turn)),
      cz,
    ]
    pen.quad(mark(-0.017, 0), mark(-0.031, 0.076), mark(0.03, 0.022), mark(0.032, -0.041), black, wine)
    pen.triangle(mark(-0.031, 0.076), mark(0.03, 0.022), mark(0.032, -0.041), flare, red, wine, 0.009)
  }
}
