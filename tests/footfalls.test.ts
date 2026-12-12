import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Euler, Group, InstancedMesh, Mesh, Vector3 } from 'three'
import { returnAt, touchBus } from '../src/action/bounds'
import { footfalls } from '../src/action/footfalls'
import { highBlue } from '../src/action/intercepts'
import { drawing } from '../src/action/motion'
import { road, type Stage } from '../src/action/stage'
import { expressClash, streetPosition } from '../src/action/street-motion'
import { proportions } from '../src/battle/cast-motion'
import { awning, blueArrival, deckFlex, decks, fireEscape, windowArrival } from '../src/battle/landings'
import { footprint, spring, taxiX, taxiZ } from '../src/battle/motor'

function roof(i: number, s: number) {
  const { heave, roll } = spring(i, s)
  return 1.491 + heave - 0.43 * roll
}

function rig() {
  const temp = new Group()
  const cleanup: (() => void)[] = []
  const play = footfalls({
    temp,
    m: { roof },
    ends: (f: () => void) => cleanup.push(f),
  } as unknown as Stage)
  const film = temp.children[0] as Mesh
  const drops = temp.children[1] as InstancedMesh
  function crests(t: number) {
    play(t)
    const g = film.geometry,
      count = g.drawRange.count
    if (!count) return []
    const points = g.getAttribute('position'),
      shine = g.getAttribute('shine')
    const last = g.index!.getX(count - 1)
    const out: Vector3[] = []
    for (let i = 0; i <= last; i++)
      if (shine.getW(i) > 0.03) out.push(new Vector3().fromBufferAttribute(points, i))
    return out
  }
  function dispose() {
    cleanup.forEach((f) => f())
    assert.equal(temp.children.length, 0)
  }
  return { play, drops, film, crests, dispose }
}

function sole(t: number, i: number, blue = false) {
  const role = blue ? 'blue' : 'hero'
  const { x, y, z, roll, turn, key } = blue ? highBlue(t) : streetPosition(t, roof)
  const leg = drawing(key, role).legs[i]
  return leg.ankle
    .clone()
    .lerp(leg.toe, 0.5)
    .multiplyScalar(proportions[role].scale)
    .applyEuler(new Euler(0, turn, roll, 'YXZ'))
    .add(new Vector3(x, y, z))
}

test('the first sheet departs from both ends of each bearing shoe, including the planted kick support', () => {
  const { crests, dispose } = rig()
  try {
    for (const [t, i] of [
      ...[0, 1, 2, 3, 4].map((j) => [footprint(j), 1 - (j % 2)]),
      [touchBus, 0],
      [returnAt, 0],
      [expressClash, 1],
      [awning, 0],
      [fireEscape, 1],
      [blueArrival, 0],
    ]) {
      const shoe = sole(t, i, t === blueArrival)
      const band = crests(t + 0.011)
      assert.ok(band.length > 80, 'no supported sheet at ' + t)
      const xs = band.map((p) => p.x - shoe.x)
      assert.ok(Math.min(...xs) < -0.089 && Math.max(...xs) > 0.089)
      // The leading ring expands fastest on a heavy landing. Its centre
      // must still lie inside the sole within the first exposure.
      const centre = band.reduce((v, p) => v.add(p), new Vector3()).divideScalar(band.length)
      assert.ok(Math.hypot(centre.x - shoe.x, centre.z - shoe.z) < 0.034, 'wrong origin at ' + t)
      for (const p of band)
        assert.ok(Math.hypot(p.x - shoe.x, p.z - shoe.z) < 0.293, 'stray water at ' + t)
    }
  } finally {
    dispose()
  }
})

test('the film sticks to live suspension, follows the ventilator depression, and stops at deck edges', () => {
  const { crests, dispose } = rig()
  const check = (s: number, base: number) => {
    const points = crests(s)
    const low = Math.min(...points.map((p) => p.y))
    assert.ok(Math.abs(low - base - 0.005) < 0.0008, 'height at ' + s)
    return points
  }
  try {
    for (let i = 0; i < 5; i++) {
      const s = footprint(i) + 0.074
      for (const p of check(s, roof(i, s) + 0.019)) assert.ok(Math.abs(p.x - taxiX(i)) < 1.05)
    }
    check(touchBus + 0.0545, 3.13)
    for (const [i, t] of [awning, fireEscape, windowArrival, blueArrival].entries()) {
      const s = t + 0.087
      const { x, y, w, back, front } = decks[i]
      const points = check(s, y + deckFlex(s, i))
      for (const p of points) assert.ok(Math.abs(p.x - x) < w / 2 && p.z >= back && p.z <= front)
    }
    check(expressClash + 0.082, road)
  } finally {
    dispose()
  }
})

test('droplets arc, skip on wet ground, and keep falling over the diorama lip', () => {
  const { play, drops, dispose } = rig()
  const lead = (age: number) => {
    play(returnAt + age)
    return new Vector3().fromArray(drops.instanceMatrix.array, 12)
  }
  try {
    const a = lead(0.06),
      b = lead(0.08),
      c = lead(0.1)
    assert.ok(Math.abs((a.y - 2 * b.y + c.y) / 0.02 ** 2 + 17.22) < 0.015)
    assert.ok(c.x > b.x && b.x > a.x)
    const down = lead(0.134),
      up = lead(0.154)
    assert.ok(down.y >= road && up.y > down.y + 0.002)
    assert.ok(up.x > down.x && up.x - down.x < 0.61 * (b.x - a.x))
    play(returnAt + 0.319)
    const low = []
    for (let j = 0; j < drops.count; j++) {
      const p = new Vector3().fromArray(drops.instanceMatrix.array, j * 16 + 12)
      if (p.y < road - 0.014) low.push(p)
    }
    assert.ok(low.length > 0 && low.every((p) => p.z > 13.6))
  } finally {
    dispose()
  }
})

test('a rebounding cab catches the skips without beads tunnelling through the rising roof', () => {
  const { play, drops, dispose } = rig()
  const p = new Vector3()
  try {
    for (let i = 0; i < 5; i++) {
      let samples = 0
      for (let k = 1; k < 240; k++) {
        const t = footprint(i) + k / 480
        play(t)
        const support = roof(i, t) + 0.019
        for (let j = 0; j < drops.count; j++) {
          p.fromArray(drops.instanceMatrix.array, j * 16 + 12)
          if (Math.abs(p.x - taxiX(i)) > 1.05 || Math.abs(p.z - taxiZ) > 0.7055) continue
          samples++
          assert.ok(p.y >= support - 0.0002, 'submerged bead on cab ' + i + ' at ' + t)
        }
      }
      assert.ok(samples > 4500)
    }
  } finally {
    dispose()
  }
})

test('permuted shutter samples replay both water meshes exactly and clear after the arrival', () => {
  const { play, film, drops, dispose } = rig()
  const pose = (t: number) => {
    play(t)
    const g = film.geometry,
      n = g.index!.getX(g.drawRange.count - 1) + 1
    assert.ok(g.drawRange.count > 0 && n <= g.attributes.position.count)
    assert.ok(drops.count > 0 && drops.count <= drops.instanceMatrix.count)
    assert.deepEqual(g.boundingSphere!.center, drops.boundingSphere!.center)
    return [
      g.boundingSphere!.center.toArray(),
      g.attributes.position.array.slice(0, n * 3),
      g.attributes.shine.array.slice(0, n * 4),
      drops.instanceMatrix.array.slice(0, drops.count * 16),
      drops.instanceColor!.array.slice(0, drops.count * 3),
    ]
  }
  try {
    const times = [
      footprint(2),
      footprint(4),
      touchBus,
      returnAt,
      expressClash,
      awning,
      fireEscape,
      windowArrival,
      blueArrival,
    ]
    const before = times.map((s) => pose(s + 0.081456))
    for (const i of [7, 0, 3, 6, 8, 2, 4, 5, 1]) assert.deepEqual(pose(times[i] + 0.081456), before[i])
    for (const s of [54, 30]) {
      play(s)
      assert.equal(film.visible, false)
      assert.equal(drops.visible, false)
    }
  } finally {
    dispose()
  }
})
