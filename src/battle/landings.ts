import { BoxGeometry, Color, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Object3D } from 'three'
import { ease, hitStop } from './cast-motion'
import { outward } from './motor'

export const awning = 47.83,
  fireEscape = 49.109,
  windowArrival = 50.516,
  blueArrival = 51.694,
  echoParry = 52.283,
  palmOnSteel = 52.559,
  echoCounter = 53.084
const { sin, cos, min, max, exp, PI } = Math

// The steel and both sets of soles must share the same short hold.
// The airborne pieces retain the unwarped clock after the splice parts.
export const windowBeat = (sec: number) =>
  hitStop(hitStop(sec, echoParry, 0.063, 0.17), echoCounter, 0.068, 0.236)

// Deck height at the two front mounting bolts. The load stays on the
// brackets until toe-off. A small damped flex follows each return to rest.
function spring(t: number, at: number, amp: number) {
  const u = max(0, t - at)
  return -amp * exp(-9.31 * u) * sin(u * 28.5)
}
export function deckFlex(t: number, i: number) {
  if (i === 0) return spring(t, awning, 0.104)
  if (i === 1) return spring(t, fireEscape, 0.082)
  return (
    spring(t, windowArrival, 0.062) +
    spring(t, blueArrival, 0.079) +
    spring(t, echoParry + 0.061, 0.067) +
    spring(t, palmOnSteel, 0.023)
  )
}
export const decks = [
  { x: -1.961, y: 4.139, back: 3.275, front: 6.443, w: 3.842 },
  { x: -4.751, y: 8.52, back: 4.435, front: 6.513, w: 2.763 },
  { x: -7.812, y: 9.676, back: 3.212, front: 5.292, w: 2.516 },
  { x: -5.297, y: 9.676, back: 3.212, front: 5.292, w: 2.514 },
] as const

// The spring-loaded step runs on a pair of steel guides. The canvas
// landing jars it open. It retracts into its wall shoes after the launch,
// before the two upper bays drop. Keep the welded frame itself rigid.
const stroke = 1.199
export function serviceReach(t: number) {
  const opening = ease(awning + 0.052, 48.524, t)
  const closing = ease(49.531, 50.474, t)
  return stroke * opening * (1 - closing)
}

// X/Z travel from the fall, then the two components of the release impulse.
// The two lower ledges shear apart. The upper west bay bounces beside
// the coach as the east skims along the kerb, clear of the lead's foot.
const drift = [
  [1.379, 0.744, 0, 0],
  [-0.152, 1.077, 0, 0],
  [-0.113, 0.512, -1.142, 0.427],
  [0.068, 0.612, -0.239, 2.371],
] as const

// The steel landing by Pip's window fails first at the splice between
// the two bays. Each leaf rotates on its remaining wall bolts, shears
// free, and bounces on the sidewalk. The lower ledges hold until the
// radial wave reaches the facade. The flight is absolute under seeks.
export function deckPose(t: number, i: number) {
  const { x, y, back, front } = decks[i],
    depth = front - back
  const side = i % 2 ? 1 : -1
  const start = i >= 2 ? echoCounter + (i === 3 ? 0.107 : 0.194) : outward + 0.467 + 0.167 * i
  const age = max(0, t - start)
  const pivot = ease(0, 0.307, age),
    slip = max(0, age - 0.208)
  // The lower service step folds down against the wall when the east
  // splice lets go, then breaks free on the later street-level wave.
  const hang =
    i === 1 ? ease(echoCounter + 0.038, echoCounter + 0.349, t) * (1 - ease(0.039, 0.913, age)) : 0
  const slipPast = i === 3 ? 1.671 * ease(0.018, 0.397, age) * (1 - ease(0.827, 1.736, age)) : 0
  const hinge = 0.437 * pivot + 1.443 * hang
  const sink = deckFlex(windowBeat(t), i)
  const travel = min(slip, 1.846)
  const yaw = side * (i >= 2 ? 0.058 : 0.208) * travel
  const angle = hinge + travel * (0.652 + i * 0.062)
  const fallen = ease(1.026, 1.515, slip)
  const spin = side * (0.21 * pivot + (i === 3 ? 1.043 : 0.743) * travel) * (1 - fallen)
  const roll = angle * (1 - fallen) + (0.075 + side * 0.067) * fallen
  // Rotate around the wall bracket first, then around the frame itself.
  const drop = 0.5 * depth * sin(hinge) + 0.857 * slip + 5.798 * slip * slip
  const bound = 0.347 + 0.071 * i
  const landing =
    Math.sqrt((y - bound - 0.5 * depth * sin(0.437)) / 5.798 + 0.857 ** 2 / (4 * 5.798 ** 2)) -
    0.857 / (2 * 5.798)
  const bounce = max(0, slip - landing)
  const hop = max(0, bounce * (2.311 - 6.522 * bounce))
  const blast = max(0, t - outward - 0.471 - 0.067 * i)
  const rollOut = min(1.93, blast)
  const lift = max(0, rollOut * (7.842 - 5.307 * rollOut))
  const shock = i >= 2 ? rollOut : 0
  // The airborne leaves get a second impulse as the release passes them.
  // Stop tumbling on the first corner strike, rebound once, then lie
  // almost flush with the rubble. Yaw is free to slide a little longer.
  const strike = 7.842 / 5.307
  const settle = ease(strike - 0.416, strike + 0.049, shock)
  const flutter = max(0, shock - strike)
  const kick = max(0, flutter * (1.736 - 5.217 * flutter))
  const tumble = shock * (1 - settle) + 0.238 * kick
  const [dx, dz, scatter, across] = drift[i]
  return {
    // The skewed corner brushes over the awning as the splice passes it.
    x: x + dx * travel + scatter * shock - 0.046 * slipPast * ease(0.137, 0.687, slip),
    y: max(bound, y - drop) + sink + hop + (i >= 2 ? lift + kick : 0),
    z:
      back +
      (i === 1 ? serviceReach(t) - stroke : 0) +
      0.5 * depth * cos(hinge) +
      slipPast +
      dz * travel +
      across * shock,
    rx: roll + 0.82 * tumble,
    ry: yaw + side * 1.72 * shock,
    rz: spin + side * 0.38 * tumble,
    visible: t < 85.332,
  }
}

// Riveted shop canopy, service stair and two-bay catwalk. Use one draw for
// all the pieces of a welded section, including the perforated tread edges.
export function makeLandings() {
  const root = new Group()
  root.name = 'Lafayette · service platforms'
  const steel = new MeshStandardMaterial({ roughness: 0.371, metalness: 0.413 })
  const stock = new BoxGeometry()
  const pieces = decks.map(({ w, front, back }, i) => {
    const depth = front - back
    const arrays: Matrix4[] = [],
      colors: number[] = []
    const part = new Object3D()
    function add(
      x: number,
      y: number,
      z: number,
      b: number,
      h: number,
      l: number,
      color: number,
      roll = 0,
      pitch = 0,
    ) {
      part.position.set(x, y, z)
      part.scale.set(b, h, l)
      part.rotation.set(pitch, 0, roll)
      part.updateMatrix()
      arrays.push(part.matrix.clone())
      colors.push(color)
    }
    const ink = 0x20232b,
      slate = 0x323944,
      edge = 0x78797e,
      rust = 0x704536
    const half = w * 0.5,
      tip = depth * 0.5
    // Double channel at each end, a narrow water line above a faded red
    // primer edge, pressed open grating, tie plates and paired bolt heads.
    for (const z of [-tip + 0.063, tip - 0.063]) {
      add(0, -0.094, z, w, 0.151, 0.078, ink)
      add(0, -0.034, z, w, 0.044, 0.127, slate)
      add(0, -0.172, z, w, 0.038, 0.125, ink)
      add(0, -0.018, z + 0.04, w, 0.009, 0.031, edge)
    }
    for (let j = 0; j < 7; j++) {
      const x = (j / 6 - 0.5) * (w - 0.114)
      add(x, -0.098, 0, 0.082, 0.14, depth - 0.072, ink)
      add(x, -0.094, tip - 0.016, 0.135, 0.134, 0.021, j % 2 ? slate : ink)
      for (const a of [-1, 1]) add(x + a * 0.04, -0.079, tip + 0.001, 0.021, 0.022, 0.021, edge)
    }
    const n = Math.ceil(w / 0.071)
    for (let j = 0; j < n; j++) {
      const x = (j / (n - 1) - 0.5) * (w - 0.043)
      add(x, -0.032, 0, 0.042, 0.054, depth - 0.167, j % 7 ? slate : edge)
    }
    for (let j = 0; j < 4; j++) add(0, -0.072, (j / 3 - 0.5) * (depth - 0.462), w, 0.04, 0.027, slate)
    for (const sign of [-1, 1]) {
      const x = sign * (half - 0.082)
      add(x, -0.411, -tip + 0.047, 0.178, 0.931, 0.088, slate)
      add(
        x,
        -0.53,
        0,
        0.084,
        0.085,
        Math.hypot(0.778, depth - 0.229),
        ink,
        0,
        -Math.atan2(0.778, depth - 0.229),
      )
      for (const y of [-0.117, -0.765]) add(x, y, -tip + 0.105, 0.064, 0.061, 0.061, rust)
      if (i === 0) {
        add(
          x,
          0.837,
          0.016,
          0.029,
          0.035,
          Math.hypot(1.573, depth - 0.089),
          edge,
          0,
          Math.atan2(1.573, depth - 0.089),
        )
        add(x, 0.046, tip - 0.112, 0.102, 0.136, 0.096, slate)
      }
    }
    if (i === 0) {
      add(0, -0.064, 0, w - 0.048, 0.062, depth - 0.115, 0x3e594e)
      add(0, -0.166, tip - 0.055, w, 0.032, 0.141, 0xc89047)
      for (let j = 0; j < 27; j++)
        add(
          ((j - 13) * (w - 0.15)) / 26,
          -0.245,
          tip - 0.029,
          0.135,
          0.166,
          0.064,
          j % 2 ? 0x233d34 : 0x344c3c,
        )
    } else {
      // Guard the wall side. The front run has already separated at its
      // rusty flanges, leaving the feet visible against the brick.
      for (let j = 0; j < 13; j++)
        add((j / 12 - 0.5) * (w - 0.16), 0.394, -tip + 0.35, 0.024, 0.825, 0.025, ink)
      add(0, 0.823, -tip + 0.35, w, 0.048, 0.042, slate)
      add(0, 0.855, -tip + 0.351, w, 0.016, 0.027, edge)
      for (const s of [-1, 1]) {
        const x = (half - 0.09) * s
        // A torn-away guard leaves a flush plate and two sheared rivets.
        add(x, -0.004, tip - 0.137, 0.104, 0.022, 0.081, rust)
        for (const a of [-1, 1]) add(x + a * 0.029, 0.01, tip - 0.137, 0.018, 0.009, 0.018, edge)
      }
      if (i === 1 || i === 2) {
        const ladderX = i === 1 ? 0.83 : -0.916
        for (const x of [ladderX - 0.247, ladderX + 0.247])
          add(x, -0.791, tip - 0.159, 0.052, 1.423, 0.058, slate)
        for (let j = 0; j < 5; j++)
          add(ladderX, -0.317 - j * 0.249, tip - 0.132, 0.517, 0.039, 0.043, j === 4 ? rust : ink)
      }
    }
    const body = new InstancedMesh(stock, steel, arrays.length)
    arrays.forEach((v, j) => {
      body.setMatrixAt(j, v)
      body.setColorAt(j, new Color(colors[j]))
    })
    body.name = ['Shop canopy', 'Service step', 'West landing', 'East landing'][i]
    body.castShadow = body.receiveShadow = true
    root.add(body)
    return body
  })
  const slides = new InstancedMesh(stock, steel, 4)
  slides.name = 'Double return runners'
  pieces[1].add(slides)
  const change = new Matrix4()
  for (let i = 0; i < 4; i++) slides.setColorAt(i, new Color(i % 2 ? 0x838991 : 0x272b35))
  slides.frustumCulled = false
  slides.castShadow = slides.receiveShadow = true
  function pose(t: number) {
    const reach = serviceReach(t)
    slides.visible = reach > 0.0001
    if (slides.visible) {
      const centre = -0.5 * (decks[1].front - decks[1].back + reach)
      for (let j = 0; j < 4; j++) {
        change.makeScale(j % 2 ? 0.105 : 0.163, j % 2 ? 0.14 : 0.064, reach + 0.021)
        change.setPosition((j >= 2 ? 1 : -1) * 1.107, j % 2 ? -0.113 : -0.207, centre)
        slides.setMatrixAt(j, change)
      }
      slides.instanceMatrix.needsUpdate = true
    }
    for (const [i, piece] of pieces.entries()) {
      const p = deckPose(t, i)
      piece.position.set(p.x, p.y, p.z)
      piece.rotation.set(p.rx, p.ry, p.rz, 'YXZ')
      piece.visible = p.visible
    }
  }
  pose(0)
  return {
    root,
    pose,
    dispose() {
      root.removeFromParent()
      slides.dispose()
      for (const leaf of pieces) leaf.dispose()
      steel.dispose()
      stock.dispose()
    },
  }
}
