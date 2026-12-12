import assert from 'node:assert/strict'
import test from 'node:test'
import { Line3, Mesh, Vector3 } from 'three'
import { clamp, ease, type Role } from '../src/battle/cast-motion'
import { performer, roles } from '../src/battle/company'
import { defaultFocus, direct } from '../src/cast/take'
import { pressure, sampleAnchor, speedOfWave, type Track } from '../src/silk/patterns'
import { clothRate, makeTake } from '../src/silk/solve'
import { dress } from '../src/silk/surface'

// Move the attachment through a gust, roll, fall and long rest. The floor
// is fixed in world space even while the solver returns actor-local nodes.
const stress: Track = (t) => ({
  action: 'fall',
  phase: clamp((t - 0.35) / 1.32),
  seed: 0.73,
  wind: 0.9 + 0.41 * Math.sin(5.2 * t),
  lift: 0.4 * Math.exp(-((t - 0.32) ** 2) / 0.024),
  power: 0.483 * (1 - ease(0.35, 1.42, t)),
  root: [
    1.19 * ease(0.08, 1.65, t),
    0.34 * Math.sin(Math.PI * ease(0.01, 1.25, t)),
    0.42 * ease(0.23, 1.51, t),
  ],
  roll: 0.31 * Math.sin(Math.PI * ease(0.15, 1.16, t)),
  gusts: [{ centre: [1.21, 0.17, -0.2], start: 0.15, strength: 0.97 }],
})
const layers: Record<Role, number> = { hero: 2, white: 2, yellow: 2, blue: 1, red: 3 }
const zAxis = new Vector3(0, 0, 1)
const duration = 3.8

for (const role of roles) {
  test(
    role + ' fabric holds its pins, length and hem width through a moving fall and settles on the floor',
    () => {
      const take = makeTake(role, stress, duration)
      assert.equal(take.patterns.length, layers[role])
      // Render the last frame first, as a parallel export worker would. A
      // separate simulation begins at zero and stops between ticks.
      const end = take.read(duration).map((xs) => xs.slice())
      const replay = makeTake(role, stress, duration)
      const checks = [0, 0.315, 0.673, 0.802]
      for (const t of checks) assert.deepEqual(take.read(t), replay.read(t))
      const subframe = take.read(37.5 / clothRate)
      const before = take.read(37 / clothRate),
        after = take.read(38 / clothRate)
      for (const [j, xs] of subframe.entries()) {
        for (let k = 0; k < xs.length; k++)
          assert.equal(xs[k], Math.fround((before[j][k] + after[j][k]) / 2))
      }

      const sheets = take.patterns.map((pattern) => {
        const { columns, rows } = pattern
        const nodes = Array.from({ length: (columns + 1) * (rows + 1) }, () => new Vector3())
        return { pattern, nodes, peak: 0, settled: 0 }
      })
      const point = new Vector3(),
        nearest = new Vector3()
      for (let tick = 0; tick <= duration * clothRate; tick++) {
        const t = tick / clothRate
        const a = sampleAnchor(role, stress, t)
        const torso = new Line3(a.hip, a.shoulder)
        const frames = take.read(t)
        for (const [i, sheet] of sheets.entries()) {
          const { pattern: p, nodes } = sheet
          const stride = p.columns + 1
          const xs = frames[i]
          assert.equal(xs.length, 3 * nodes.length)
          const mid = p.columns / 2
          for (let k = 0; k < nodes.length; k++) {
            point
              .fromArray(xs, 3 * k)
              .applyAxisAngle(zAxis, a.roll)
              .add(a.root)
            if (k >= stride) {
              assert.ok(point.y >= 0.01899, 'free node under the floor at ' + t)
              // Inside the contact patch the floor can compress the air
              // gap. Everywhere else the head and torso repel the cloth.
              if (a.head.y > 0.27) assert.ok(point.distanceTo(a.head) >= 0.227)
              if (k >= 2 * stride) {
                torso.closestPointToPoint(point, true, nearest)
                assert.ok(point.distanceTo(nearest) >= 0.132)
              }
              if (tick) {
                const v = point.distanceTo(nodes[k]) * clothRate
                sheet.peak = Math.max(sheet.peak, v)
                if (t > duration - 0.38) sheet.settled = Math.max(sheet.settled, v)
              }
            }
            nodes[k].copy(point)
          }
          assert.ok(nodes[mid].distanceTo(a.knot) < 0.085, 'loose clasp at ' + t)
          let length = 0,
            width = 0
          for (let k = mid + stride; k < nodes.length; k += stride)
            length += nodes[k].distanceTo(nodes[k - stride])
          for (let k = nodes.length - stride + 1; k < nodes.length; k++)
            width += nodes[k].distanceTo(nodes[k - 1])
          assert.ok(
            length > 0.93 * p.length && length < (role === 'white' ? 1.3 : 1.2) * p.length,
            'warp at ' + t,
          )
          assert.ok(width > 0.78 * p.width && width < 1.17 * p.width, 'hem at ' + t)
        }
      }
      for (const { nodes, pattern, peak, settled } of sheets) {
        assert.ok(peak > 3 && peak < 18, 'velocity spike or frozen sheet')
        assert.ok(settled < peak * 0.1, 'no decay in the free edge')
        for (const node of nodes.slice(-pattern.columns - 1)) assert.ok(node.y < 0.18)
      }
      assert.deepEqual(take.read(duration + 1), end)
      assert.deepEqual(take.read(-1), replay.read(0))
      assert.throws(() => take.read(NaN), /time/)
    },
  )
}

test('a pulse reaches either corner of the great cape before reaching the other corner or clasp', () => {
  const steady: Track = () => ({ action: 'idle', phase: 0, clock: 0, wind: 1 })
  const calm = makeTake('blue', steady, 0.34)
  const { rows, columns } = calm.patterns[0]
  const corner = (xs: Float32Array, side: number) =>
    new Vector3().fromArray(xs, 3 * (rows * (columns + 1) + side * columns))
  const start = calm.read(0)[0]
  for (const side of [0, 1]) {
    const near = corner(start, side),
      far = corner(start, 1 - side)
    const source = near.clone().addScaledVector(near.clone().sub(far).normalize(), 0.376)
    const gust: Track = (t) => ({
      ...steady(t),
      gusts: [{ centre: source.toArray(), start: 0, strength: 1 }],
    })
    const hit = makeTake('blue', gust, 0.34)
    const arrival = near.distanceTo(source) / speedOfWave
    const first = Math.floor(arrival * clothRate) / clothRate
    assert.deepEqual(hit.read(first), calm.read(first))
    const t = 0.1
    assert.ok(pressure(near.distanceTo(source), t) > 0)
    assert.equal(pressure(far.distanceTo(source), t), 0)
    assert.equal(pressure(sampleAnchor('blue', steady, t).knot.distanceTo(source), t), 0)
    assert.ok(pressure(near.distanceTo(source), t + 0.18) < 0)
    // Tension transfers some motion to the far corner before the pressure
    // front arrives. A single per-actor or per-sheet impulse fails this.
    const delta = (side: number, t: number) =>
      corner(hit.read(t)[0], side).distanceTo(corner(calm.read(t)[0], side))
    assert.ok(delta(side, t) > 0.02 && delta(1 - side, t) < 0.004)
    assert.ok(delta(1 - side, 0.33) > 0.12)
  }
})

test('full fabric replaces only the fast streamers, updates in place and releases its meshes', () => {
  for (const role of roles) {
    const actor = performer(role)
    const at: Track = (t) => ({
      action: 'ascend',
      phase: ease(0, 0.42, t) * 0.61,
      power: ease(0, 0.42, t),
    })
    const take = makeTake(role, at, 0.42, true)
    const original = actor.costume.children.map((node) => node.visible)
    const fast = actor.costume.children.filter((node) => node.name.includes(' streamer '))
    assert.ok(fast.length > 0)
    const cloth = dress(actor, take)
    assert.equal(cloth.group.parent, actor.body)
    cloth.seek(0)
    const drawn = () => cloth.group.children.filter((node) => node.visible)
    assert.equal(drawn().length, layers[role])
    const meshes = cloth.group.children.slice()
    const count = role === 'hero' ? 6 : layers[role]
    assert.equal(meshes.length, count)
    cloth.seek(0.42)
    assert.equal(drawn().length, count)
    assert.ok(fast.every((node) => !node.visible))
    let freed = 0
    const buffers = meshes.map((mesh, i) => {
      assert.ok(mesh instanceof Mesh)
      const g = mesh.geometry
      g.addEventListener('dispose', () => freed++)
      mesh.material.addEventListener('dispose', () => freed++)
      const pos = g.getAttribute('position')
      assert.ok(pos.count > take.read(0.42)[i].length / 3)
      assert.ok(g.getAttribute('normal').array.every(Number.isFinite))
      assert.ok(pos.array.every(Number.isFinite))
      for (let j = 0; j < pos.count; j++) assert.ok(pos.getY(j) >= 0.01299)
      return { pos, copy: pos.array.slice() }
    })
    cloth.seek(0.11)
    assert.notDeepEqual(buffers[0].pos.array, buffers[0].copy)
    cloth.seek(0.42)
    for (const { pos, copy } of buffers) assert.deepEqual(pos.array, copy)
    cloth.dispose()
    assert.equal(freed, count * 2)
    assert.equal(cloth.group.parent, null)
    assert.ok(meshes.every((mesh) => !mesh.parent))
    assert.deepEqual(
      actor.costume.children.map((node) => node.visible),
      original,
    )
    actor.dispose()
  }
})

test('looping bench takes meet at frame zero even at an inexact binary frame boundary', () => {
  const partialTick = makeTake('white', stress, 0.257, false, true)
  assert.deepEqual(partialTick.read(0.257), partialTick.read(0))
  for (const [role, action] of [
    ['hero', 'spin'],
    ['white', 'brace'],
    ['blue', 'run'],
  ] as const) {
    const plan = direct({
      mode: 'cycle',
      role,
      action,
      focus: defaultFocus[role],
      items: [],
      energy: 0,
      wind: 100,
    })
    const take = makeTake(role, plan.at, plan.duration, false, plan.repeat)
    const start = take.read(0)
    const end = take.read(plan.duration)
    const prior = take.read(plan.duration - 1 / clothRate),
      next = take.read(1 / clothRate)
    for (const [i, xs] of start.entries()) {
      let seam = 0,
        step = 0
      for (let j = 0; j < xs.length; j++) {
        seam = Math.max(seam, Math.abs(xs[j] - end[i][j]))
        step = Math.max(step, Math.abs(xs[j] - prior[i][j]), Math.abs(xs[j] - next[i][j]))
      }
      assert.ok(seam < 1e-6, role + ' ' + action + ' seam: ' + seam + ' m')
      assert.ok(step > 0.0001 && step < 0.065, role + ' ' + action + ' stopped or jumped near the seam')
    }
  }
})
