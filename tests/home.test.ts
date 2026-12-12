import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Group, Line3, Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Vector3 } from 'three'
import { cameraTransform } from '../src/studio/rig'
import { performer, type Performer } from '../src/battle/company'
import { proportions, type Role } from '../src/battle/cast-motion'
import type { Board } from '../src/battle/panel-renderer'
import { cues } from '../src/battle/story'
import { drawing } from '../src/action/motion'
import { skyCamera, skyPose } from '../src/action/sky-motion'
import { homePose, homeCamera, homeTouches, homePoints, homeShots, lastHits } from '../src/action/home'
import { stage } from '../src/action/stage'

const close = (a: number, b: number, limit = 1e-8) => assert.ok(Math.abs(a - b) < limit, a + ' vs ' + b)
const floor = 0.018
const roles = ['hero', 'red'] as const
function sample(t: number, role: (typeof roles)[number]) {
  const a = homePose(t, role),
    p = drawing(a.key, role)
  const e = new Euler(0, a.turn, a.roll, 'YXZ'),
    { scale, girth } = proportions[role]
  const root = new Vector3(...a.position)
  const world = (v: Vector3) =>
    v
      .clone()
      .multiply(new Vector3(a.face * scale, scale, scale))
      .applyEuler(e)
      .add(root)
  const nodes: [string, Vector3, number][] = [
    ['head', p.head, 0.224],
    ['hip', p.hip, 0.094 * girth],
    ['shoulder', p.shoulder, 0.102 * girth],
  ]
  for (const [i, l] of p.legs.entries()) {
    nodes.push(
      ['ankle' + i, l.ankle, 0.064],
      ['toe' + i, l.toe, 0.055],
      ['knee' + i, l.knee, 0.071 * girth],
    )
    close(l.knee.distanceTo(l.socket), 0.45)
    close(l.knee.distanceTo(l.ankle), 0.45)
  }
  for (const [i, l] of p.arms.entries()) {
    nodes.push(['wrist' + i, l.wrist, 0.058 * girth], ['elbow' + i, l.elbow, 0.061 * girth])
    close(l.elbow.distanceTo(l.start), 0.331)
    close(l.elbow.distanceTo(l.wrist), 0.331)
  }
  const mapped = nodes.map(([name, v, r]) => ({ name, v: world(v), r: r * scale }))
  const low = Math.min(...mapped.map(({ v, r }) => v.y - r))
  return { a, p, scale, girth, world, head: world(p.head), low, mapped }
}

test('the 107s landing joins the orbit exactly, then the lens follows the full eleven seconds without a cut', () => {
  assert.deepEqual(homeCamera(0), skyCamera(107))
  for (const role of roles) assert.deepEqual(homePose(0, role), skyPose(107, role))
  const camera = new PerspectiveCamera()
  let prior = homeCamera(0)
  const prev = new Map<string, Vector3>()
  for (let frame = 0; frame <= 660; frame++) {
    const t = frame / 60,
      shot = homeCamera(t)
    cameraTransform(camera, shot, 16 / 9)
    const shift = (k: 'position' | 'target') =>
      new Vector3(...prior[k]).distanceTo(new Vector3(...shot[k]))
    assert.ok(shift('position') < 0.25 && shift('target') < 0.2, 'camera jump at ' + frame)
    assert.ok(
      Math.abs(shot.fov - prior.fov) < 0.5 && Math.abs(shot.roll - prior.roll) < 1.02,
      'lens jump at ' + frame,
    )
    prior = shot
    for (const role of roles) {
      const a = sample(t, role)
      // Red enters from above and is deliberately allowed to leave frame
      // only once even the trailing limbs have passed the brass edge.
      if (role === 'red' && (t < 1.098 || t > 8.6)) continue
      for (const { name, v, r } of a.mapped) {
        const cam = v.clone().applyMatrix4(camera.matrixWorldInverse)
        const radius = (r * camera.projectionMatrix.elements[5]) / -cam.z
        const point = v.clone().project(camera)
        const key = role + name
        assert.ok(
          Math.abs(point.y) + radius < 0.96 && Math.abs(point.x) + (radius * 9) / 16 < 0.96,
          key + ' clipped at ' + frame,
        )
        const from = prev.get(key)
        if (from) {
          const pixels = Math.hypot((from.x - point.x) * 960, (from.y - point.y) * 540)
          const max = name === 'head' ? (role === 'hero' ? 26 : 71) : 100
          assert.ok(pixels < max, key + ' moves ' + pixels + 'px at ' + frame)
        }
        prev.set(key, point)
      }
    }
  }
})

test('fixed heel prints and two distinct skips lead to a physical exit past x=17', () => {
  for (let f = 0; f <= 1200; f++) {
    const t = f / 120
    for (const role of roles) {
      const a = sample(t, role)
      if (t <= 8.6 || role === 'hero') assert.ok(a.low >= floor - 1e-7, role + ' below floor at ' + f)
      // Exclude the two-foot slide, when both heel marks spark.
      const stance =
        role === 'hero'
          ? t < 4.64 || t >= 5.145
          : (t >= 1.11 && t < 2.694) || (t >= 3.54 && t < 5.808) || (t >= 6.487 && t < 7.208)
      if (!stance) continue
      close(a.low, floor)
      const b = sample(t + 1 / 120, role)
      const step = a.p.legs.map(({ ankle }, i) => a.world(ankle).distanceTo(b.world(b.p.legs[i].ankle)))
      assert.ok(Math.min(...step) < 0.001, role + ' skating at ' + f)
    }
  }
  for (const i of [0, 3, 6, 8, 9]) {
    const at = lastHits[i]
    const { mapped, low } = sample(at, 'red')
    close(low, floor)
    const atImpact = mapped.find(
      ({ v, r }) => v.distanceTo(new Vector3(...homePoints[i]).add(new Vector3(0, r, 0))) < 1e-6,
    )
    assert.ok(atImpact, 'floor impact ' + i + ' misses the drawing')
    if (i === 8) assert.equal(atImpact.name, 'wrist1')
    if (i === 9) assert.ok(atImpact.name.startsWith('toe'))
    assert.ok(sample(at - 0.016, 'red').low > floor + 0.025)
    if (i >= 8) assert.ok(sample(at + 0.016, 'red').low > floor + 0.025)
  }
  const old = sample(8.621, 'red'),
    gone = sample(9.3, 'red')
  assert.ok(old.mapped.every(({ v, r }) => v.x - r > 17))
  assert.ok(gone.mapped.every(({ v, r }) => v.x - r > 21))
  assert.ok(sample(10.23, 'red').low < 0)
})

// Treat each ink stroke as a capsule. This catches a pass through the
// middle of a forearm which a socket-only distance check would miss.
function capsules(s: ReturnType<typeof sample>) {
  const { world, p, girth, scale } = s
  const segment = (name: string, a: Vector3, b: Vector3, r: number) => {
    const start = world(a)
    return { name, start, axis: world(b).sub(start), r: r * scale }
  }
  const list = [
    segment('head', p.head, p.head, 0.224),
    segment('core', p.hip, p.shoulder, 0.098 * girth),
    segment('neck', p.shoulder, p.head, 0.068 * girth),
  ]
  for (const i of [0, 1]) {
    const a = p.arms[i],
      l = p.legs[i]
    list.push(
      segment('arm' + i, a.start, a.elbow, 0.061 * girth),
      segment('forearm' + i, a.elbow, a.wrist, 0.058 * girth),
      segment('thigh' + i, l.socket, l.knee, 0.071 * girth),
      segment('shin' + i, l.knee, l.ankle, 0.067 * girth),
      segment('sole' + i, l.ankle, l.toe, 0.058),
    )
  }
  return list
}
type Ink = ReturnType<typeof capsules>[number]
function gap(a: Ink, b: Ink) {
  const clamp = (v: number) => Math.max(0, Math.min(1, v))
  const w = a.start.clone().sub(b.start)
  const u = a.axis,
    v = b.axis,
    x = u.dot(u),
    y = u.dot(v),
    z = v.dot(v),
    d = u.dot(w),
    e = v.dot(w),
    det = x * z - y * y
  let t = det < 1e-8 ? 0 : clamp((y * e - z * d) / det)
  let s = z > 1e-8 ? clamp((e + y * t) / z) : 0
  if (x > 1e-8) t = clamp((y * s - d) / x)
  if (z > 1e-8) s = clamp((e + y * t) / z)
  return w.addScaledVector(u, t).addScaledVector(v, -s).length() - a.r - b.r
}
test('the free elbow stays on its arc and the last gather keeps a wrist clear of the knee', () => {
  const camera = new PerspectiveCamera()
  const pixels = new Vector3(960, 540, 0)
  for (const [first, last] of [
    [6782, 6806],
    [6837, 6852],
  ]) {
    let previous: Vector3[] | undefined
    for (let tick = first * 8; tick <= last * 8; tick++) {
      const t = tick / 480 - 107
      const hero = sample(t, 'hero')
      cameraTransform(camera, homeCamera(t), 16 / 9)
      const project = (v: Vector3) => v.clone().project(camera).multiply(pixels)
      const arm = hero.p.arms[0]
      const elbow = project(hero.world(arm.elbow))
      const limbs = [arm.start, arm.wrist].map((v) => project(hero.world(v)).sub(elbow))
      for (const [i, v] of limbs.entries()) {
        if (previous) assert.ok(v.angleTo(previous[i]) < 0.062, 'elbow overshoot at ' + tick / 8)
      }
      previous = limbs
      if (first < 6837) continue
      const body = capsules(hero).filter((v) => !v.name.includes('arm'))
      const unit =
        (540 * camera.projectionMatrix.elements[5]) /
        -hero.head.clone().applyMatrix4(camera.matrixWorldInverse).z
      const clear = hero.p.arms.some(({ wrist }) => {
        const point = project(hero.world(wrist))
        return body.every(({ start, axis, r }) => {
          const bone = new Line3(project(start), project(start.clone().add(axis)))
          return (
            point.distanceTo(bone.closestPointToPoint(point, true, new Vector3())) > unit * (r + 0.058)
          )
        })
      })
      assert.ok(clear, 'both hands buried at ' + tick / 8)
    }
  }
})

test('the duck clears Red’s hand and all four scoring contacts touch the other body without interpenetration', () => {
  assert.deepEqual(lastHits, [1.11, 1.874, 2.694, 3.54, 4.637, 5.808, 6.487, 7.208, 7.932, 8.34, 9.017])
  for (let f = 120; f <= 912; f++) {
    const t = f / 120
    const left = sample(t, 'hero'),
      right = sample(t, 'red')
    assert.ok(left.head.distanceTo(right.head) > 0.544, 'heads overlapping at ' + t)
    const red = capsules(right)
    for (const a of capsules(left))
      for (const b of red) {
        assert.ok(gap(a, b) > -0.001, a.name + ' crosses ' + b.name + ' at ' + t)
      }
  }
  const duck = sample(lastHits[1], 'hero'),
    pass = sample(lastHits[1], 'red')
  const hand = pass.world(pass.p.arms[1].wrist)
  assert.ok(hand.x < duck.head.x && hand.y - duck.head.y > 0.39)
  assert.ok(duck.head.y < 0.8)
  assert.deepEqual(
    homeTouches.map((v) => v.index),
    [2, 4, 5, 7],
  )
  for (const { at, role, index, arm, u } of homeTouches) {
    for (const dt of [0, 1 / 60, 2 / 60, 0.042]) {
      const lead = sample(at + dt, role),
        other = sample(at + dt, role === 'hero' ? 'red' : 'hero')
      const wrist = lead.world(lead.p.arms[arm].wrist)
      const core = other.world(other.p.hip).lerp(other.world(other.p.shoulder), u)
      const mark = new Vector3(...homePoints[index])
      const r = 0.058 * lead.scale * lead.girth
      const s = (0.094 + 0.008 * u) * other.scale * other.girth
      close(wrist.distanceTo(mark), r)
      close(core.distanceTo(mark), s)
      close(wrist.distanceTo(core), r + s)
    }
    for (const delta of [-0.098, 0.169]) {
      const lead = sample(at + delta, role),
        other = sample(at + delta, role === 'hero' ? 'red' : 'hero')
      const core = other.world(other.p.hip).lerp(other.world(other.p.shoulder), u)
      assert.ok(lead.world(lead.p.arms[arm].wrist).distanceTo(core) > 0.466)
    }
  }
})

test('the live stage uses these sockets, launches a separate crown and can rewind the entire exit', () => {
  const actors: Performer[] = []
  const leads = new Group(),
    plane = new PlaneGeometry()
  const b = {
    scene: new Group(),
    leads,
    marks: {
      group: new Group(),
      stroke: () => new Mesh(plane),
      shade: () => new Group(),
      bead: () => new Group(),
      flare() {},
    },
    model: { tower: new Group(), cab() {}, windowAt() {}, pane: { pose() {} } },
    place(role: Role) {
      const f = performer(role)
      actors.push(f)
      return f
    },
    aim() {},
  } as unknown as Board
  const d = stage(b, cues[33])
  try {
    const play = homeShots(d)
    const crown = leads.getObjectByName('Black Crown')!
    const head = new Vector3()
    function show(t: number) {
      d.animate(107 + t)
      play(t % 4, 0, 107 + t)
      const [a, b] = actors
      b.sockets.head.getWorldPosition(head)
      if (t <= 7.224) close(head.distanceTo(crown.position), 0)
      for (const f of [a, b]) {
        const predicted = sample(t, f.role as 'hero' | 'red')
        close(f.sockets.head.getWorldPosition(new Vector3()).distanceTo(predicted.head), 0)
      }
      crown.updateMatrix()
      return { matrix: crown.matrix.toArray(), poses: d.snapshots() }
    }
    for (const { at, role, arm, wrist } of homeTouches) {
      show(at)
      const a = actors[role === 'hero' ? 0 : 1]
      const actual = (arm ? a.sockets.right : a.sockets.left).getWorldPosition(new Vector3())
      close(actual.distanceTo(wrist), 0)
    }
    const crest = show(7.965)
    assert.ok(crown.visible && crown.position.distanceTo(head) > 1)
    // Sample the projected ink plane used by the crown shader. Its curls
    // can extend well outside the circular outline around Red's head.
    const ink = crown.children[0] as Mesh
    const material = ink.material as import('three').ShaderMaterial
    const points = ink.geometry.getAttribute('position')
    const camera = new PerspectiveCamera()
    const local = new Matrix4()
    for (let frame = 66; frame / 60 < lastHits[10]; frame++) {
      const t = frame / 60
      show(t)
      cameraTransform(camera, homeCamera(t), 16 / 9)
      const m = local.multiplyMatrices(camera.matrixWorldInverse, crown.matrix).elements
      const n = camera.projectionMatrix.elements
      const band = material.uniforms.band.value
      const topX = m[6] * m[12] - m[4] * m[14],
        topY = m[6] * m[13] - m[5] * m[14]
      const ratio = crown.scale.y / Math.hypot(topX, topY)
      let bound = 0
      for (let j = 0; j < points.count; j++) {
        const x = (points.getX(j) - 0.073) * ratio,
          y = (points.getY(j) - band + 0.155) * ratio
        const sx = (n[0] * (m[12] + x * topY + y * topX)) / -m[14]
        const sy = (n[5] * (m[13] - x * topX + y * topY)) / -m[14]
        bound = Math.max(bound, Math.abs(sx), Math.abs(sy))
      }
      assert.ok(bound < 0.96, 'crown clipped at ' + frame)
    }
    show(lastHits[10])
    const band = material.uniforms.band.value
    const angle = crown.rotation.z,
      scale = crown.scale.y
    let bottom = Infinity,
      x = 0
    for (let j = 0; j < points.count; j++) {
      const dx = (points.getX(j) - 0.073) * scale,
        dy = (points.getY(j) - band + 0.155) * scale
      const y = crown.position.y + dx * Math.sin(angle) + dy * Math.cos(angle)
      if (y < bottom) {
        bottom = y
        x = crown.position.x + dx * Math.cos(angle) - dy * Math.sin(angle)
      }
    }
    close(bottom, homePoints[10][1], 1e-5)
    close(x, homePoints[10][0], 1e-5)
    show(9.23)
    assert.equal(crown.visible, false)
    show(0.216)
    assert.deepEqual(show(7.965), crest)
  } finally {
    d.dispose()
    for (const f of actors) f.dispose()
    plane.dispose()
  }
})
