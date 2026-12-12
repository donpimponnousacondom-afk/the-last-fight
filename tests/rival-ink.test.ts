import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Euler, Group, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { cameraTransform } from '../src/studio/rig'
import { proportions } from '../src/battle/cast-motion'
import { drawing } from '../src/action/motion'
import { makeArcade } from '../src/battle/arcade-gear'
import { crownRise, crownWear, inkFan } from '../src/action/rival-ink'
import { crownAt } from '../src/action/rival-motion'
import { duelHits } from '../src/action/rival-duel'
import { homeCamera, homePose, lastHits, poseCrown } from '../src/action/home'
import type { Stage } from '../src/action/stage'

const table = [107 + lastHits[2], 107 + lastHits[5], 107 + lastHits[7]] as const

test('each of the six meetings opens a visible fault in the same forehead print', () => {
  const item = makeArcade('black-crown')
  item.mount()
  try {
    const mesh = item.body.children[0] as Mesh
    const points = mesh.geometry.getAttribute('position')
    const ink = mesh.geometry.getAttribute('color')
    const material = mesh.material as import('three').ShaderMaterial
    assert.equal(material.defines.FOREHEAD, 1)
    assert.equal(material.uniforms.worn.value, 1)
    const pose = (s: number) => {
      item.animate(0, 0.71, crownWear(s, s >= 107 ? table : undefined))
      assert.equal(mesh.geometry.getAttribute('position'), points)
      return [points.array.slice(), ink.array.slice()]
    }
    const initial = pose(duelHits[0] - 0.05)
    let before = initial
    for (const [i, t] of duelHits.entries()) {
      assert.ok(crownAt(t) > 0.4 && crownAt(t) < 0.56)
      const spike = pose(t + 0.043)
      const after = pose(t + 0.29)
      assert.notDeepEqual(spike[0], after[0])
      assert.notDeepEqual(before[1], after[1])
      assert.ok(Math.abs(crownWear(t + 0.29).fracture - (i + 1) / 9) < 1e-8)
      before = after
    }
    assert.equal(crownRise(86), 1)
    const orbit = pose(88)
    assert.deepEqual(pose(92), orbit)
    const final = pose(114.24)
    assert.deepEqual(pose(duelHits[0] - 0.05), initial)
    assert.deepEqual(pose(114.24), final)
    assert.ok(crownWear(114.45, table).split === 1)
  } finally {
    item.dispose()
  }
})

test('the short temple hooks clear the face and the printed band stays in front of it', () => {
  const item = makeArcade('black-crown')
  try {
    item.mount()
    const mesh = item.body.children[0] as Mesh
    const points = mesh.geometry.getAttribute('position')
    const material = mesh.material as import('three').ShaderMaterial
    for (let i = 0; i < 60; i++) {
      item.animate(i * 0.04, i / 60, crownWear(88))
      const band = material.uniforms.band.value
      let front = 0
      for (let j = 0; j < points.count; j++) {
        const x = points.getX(j) - 0.073,
          y = points.getY(j) - band + 0.155
        assert.ok(y > 0.02, 'low hook on ' + i)
        const depth = 0.248 + points.getZ(j) + 0.169
        if (Math.abs(x) < 0.23 && y < 0.22 && depth > 0.319) front++
      }
      assert.ok(front > 60)
    }
  } finally {
    item.dispose()
  }
})

// Before ejection the crown is supposed to overlap the head. Immediately
// after, the foot swinging over Red used to look like it caught the crown.
test('the ejected crown clears the face and both turning feet in projection', () => {
  const item = makeArcade('black-crown')
  const head = new Group(),
    camera = new PerspectiveCamera()
  item.mount()
  try {
    const mesh = item.body.children[0] as Mesh
    const points = mesh.geometry.getAttribute('position')
    const material = mesh.material as import('three').ShaderMaterial
    for (let frame = 6861; frame <= 6880; frame++) {
      const t = frame / 60 - 107
      const red = homePose(t, 'red'),
        rig = drawing(red.key, 'red')
      cameraTransform(camera, homeCamera(t), 16 / 9)
      poseCrown(item, head, t, red.roll, homePose(t, 'hero').position[2])
      item.body.updateMatrix()
      const m = new Matrix4().multiplyMatrices(camera.matrixWorldInverse, item.body.matrix).elements
      const bx = m[6] * m[12] - m[4] * m[14],
        by = m[6] * m[13] - m[5] * m[14]
      const ratio = item.body.scale.y / Math.hypot(bx, by)
      const n = camera.projectionMatrix.elements
      const joint = (v: Vector3, r: number) => {
        const scale = proportions.red.scale * red.scale
        const world = v
          .clone()
          .multiply(new Vector3(red.face * scale, scale, scale))
          .applyEuler(new Euler(0, red.turn, red.roll, 'YXZ'))
          .add(new Vector3(...red.position))
        const px = (540 * n[5]) / -world.applyMatrix4(camera.matrixWorldInverse).z
        return { x: world.x * px, y: world.y * px, radius: scale * r * px }
      }
      const joints = [
        joint(rig.head, 0.224),
        ...rig.legs.flatMap((l) => [
          joint(l.knee, 0.071 * proportions.red.girth),
          joint(l.ankle, 0.064),
          joint(l.toe, 0.055),
        ]),
      ]
      let gap = Infinity
      for (let j = 0; j < points.count; j++) {
        const u = (points.getX(j) - 0.073) * ratio,
          v = (points.getY(j) - material.uniforms.band.value + 0.155) * ratio
        const px = (540 * n[5]) / -m[14]
        const x = px * (m[12] + u * by + v * bx),
          y = px * (m[13] - u * bx + v * by)
        for (const p of joints) gap = Math.min(gap, Math.hypot(x - p.x, y - p.y) - p.radius)
      }
      assert.ok(gap > 25, 'crown catches Red at frame ' + frame)
    }
  } finally {
    item.dispose()
  }
})

test('ejected ink fans travel ballistically, bounce, settle or clear the brass edge, and rewind exactly', () => {
  for (const air of [true, false]) {
    const leads = new Group()
    const cleanup: (() => void)[] = []
    const d = { b: { leads }, ends: (f: () => void) => cleanup.push(f) } as unknown as Stage
    const origin = air ? new Vector3(13.039, 1.706, 2.631) : new Vector3(14.937, 0.018, 2.733)
    const floor = 0.018,
      at = air ? 7.224 : lastHits[10]
    const play = inkFan(d, origin, floor, at, air)
    const mesh = leads.children[0] as Mesh
    const points = mesh.geometry.getAttribute('position')
    assert.equal(points.count, 12 * (air ? 29 : 21))
    const sample = (dt: number) => {
      play(at + dt)
      return points.array.slice()
    }
    sample(-1 / 60)
    assert.equal(mesh.visible, false)
    const later = sample(0.257)
    assert.equal(mesh.visible, true)
    if (air) {
      // A spinning triangle's origin lies on the long edge. Recover
      // that point before measuring acceleration, not one rotating tip.
      const y = (dt: number) => {
        play(at + dt)
        return (points.getY(0) + 0.855 * points.getY(2)) / 1.855
      }
      const acceleration = (y(0.34) - 2 * y(0.24) + y(0.14)) / 0.01
      assert.ok(Math.abs(acceleration + 18.937) < 0.001)
      let left = Infinity,
        right = -Infinity
      for (let j = 0; j < points.count; j++) {
        left = Math.min(left, points.getX(j))
        right = Math.max(right, points.getX(j))
      }
      assert.ok(left < -0.8 && right > 1.3)
    }
    sample(1.76)
    let off = false
    for (let j = 0; j < points.count; j++) {
      const x = points.getX(j) + origin.x,
        y = points.getY(j) + origin.y
      if (x < 16.75) assert.ok(y >= floor - 1e-6 && y < floor + 0.045)
      if (y < 0) {
        off = true
        assert.ok(x > 17)
      }
    }
    assert.equal(off, true)
    assert.deepEqual(sample(0.257), later)
    cleanup.forEach((f) => f())
    assert.equal(leads.children.length, 0)
  }
})
