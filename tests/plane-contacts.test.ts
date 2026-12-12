import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Line3, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { cameraTransform } from '../src/studio/rig'
import { performer, type Performer } from '../src/battle/company'
import { proportions } from '../src/battle/cast-motion'
import type { Board } from '../src/battle/panel-renderer'
import { cues } from '../src/battle/story'
import { exitRoute, firstStep, platformContacts, stationBeat } from '../src/action/ascent'
import { inspectors, sentry, stationContact } from '../src/action/inspectors'
import {
  checkAt,
  closeEcho,
  echoBlue,
  echoCamera,
  echoContact,
  echoLead,
  lastEcho,
} from '../src/action/last-echo'
import { turnStart } from '../src/action/orbit'
import { rivalLead } from '../src/action/rival-motion'
import { road, stage } from '../src/action/stage'
import type { Key } from '../src/silk/patterns'

const position = (a: Performer, key: keyof Performer['sockets']) =>
  a.sockets[key].getWorldPosition(new Vector3())
const palm = (a: Performer, side: 0 | 1) => position(a, side ? 'right' : 'left')
const facing = (a: Performer) =>
  a.body
    .localToWorld(new Vector3(1, 0, 0))
    .sub(a.body.position)
    .normalize()
const joints = (a: Performer) => [
  a.body.position.clone(),
  position(a, 'core'),
  position(a, 'head'),
  palm(a, 0),
  palm(a, 1),
]
const near = (a: number, b: number, e = 1e-7) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`)

// Use the shot directors, real rigs, stage transforms, rescue and relay code.
// Only sets, lighting marks and the separate fabric simulation are omitted.
function rehearsal() {
  const cast: Performer[] = []
  const leads = new Group()
  const d = stage(
    {
      scene: new Group(),
      leads,
      aim() {},
      marks: { group: new Group(), shade: () => new Group(), flare() {}, stroke: () => new Group() },
      place(role: Performer['role']) {
        const actor = performer(role)
        leads.add(actor.body)
        cast.push(actor)
        return actor
      },
    } as unknown as Board,
    cues[5],
  )
  const hero = d.cast('hero')
  const draw = (f: Performer, key: Key, seconds: number) => {
    f.pose(key.clock ?? seconds, key.action, key.phase, key.power, key.blend, key.drawing)
  }
  d.tailor =
    (actor, track) =>
    (t, x, y, z, options = {}) => {
      d.locate(actor, x, y, z, options)
      draw(actor, track(t), t)
    }
  d.effect = () => () => new Group()
  const station = inspectors(d, hero)
  const [, west, east, ...rest] = cast
  const ranks = rest.slice(0, -2),
    [left, right] = rest.slice(-2)
  const echo = lastEcho(d, hero)
  const [blue, ally] = cast.slice(-2)
  function seek(s: number) {
    d.animate(s)
    if (s < 70) {
      const r = exitRoute(s)
      d.locate(hero, r.x, r.y, r.z, { turn: r.turn })
      draw(hero, r.key, s - 15)
      station(s)
    } else {
      const e = echoLead(s - 70)
      d.locate(hero, e.x, road + e.step, e.z, { turn: e.turn })
      draw(hero, rivalLead(s - turnStart), s - turnStart)
      echo(s - 70)
    }
  }
  function dispose() {
    d.dispose()
    for (const actor of cast) actor.dispose()
  }
  return { seek, hero, west, east, blue, ranks, left, right, ally, dispose }
}

test('all six contacts meet on their near surfaces, hold, and separate without crossing through', (t) => {
  const r = rehearsal()
  t.after(r.dispose)
  const { hero, west, east, blue, seek } = r
  const cues = [
    [platformContacts[0], east, 1, 0, 'check', 0.054],
    [platformContacts[1], west, 1, null, 'catchA', 0.054],
    [platformContacts[2], east, 0, 1, 'catchB', 0.054],
    [platformContacts[3], east, 1, null, 'finish', 0.069],
    [70 + checkAt, blue, 0, 1, 'clash', 0.047],
    [70 + echoContact, blue, 1, null, 'hit', 0.082],
  ] as const
  for (const [at, other, hand, second, id, hold] of cues) {
    seek(at)
    const here = palm(hero, hand)
    const target = () => (second === null ? position(other, 'core') : palm(other, second))
    const there = target()
    const dir = Math.sign(other.body.position.x - hero.body.position.x)
    assert.ok(hero.body.visible && other.body.visible)
    if (second === null) {
      const inset = here.distanceTo(there)
      assert.ok(inset > 0.045 && inset < 0.09, `torso at ${at} gap ${inset}`)
      assert.ok((there.x - here.x) * dir > 0.035)
    } else {
      near(here.distanceTo(there), 0)
      assert.ok(
        other.armOrigin(second).distanceTo(there) <= 0.662 * proportions[other.role].scale + 1e-8,
      )
    }
    assert.ok(hero.armOrigin(hand).distanceTo(here) <= 0.6620001)
    const point =
      id === 'hit' || id === 'clash'
        ? closeEcho(hero, blue, at - 70)[id]
        : stationContact(hero, west, east, at)[id]
    near(point.distanceTo(here), 0)
    // Sample the contact switch on both sides at a fraction of a shutter.
    for (const dt of [-1e-6, 1e-6, 0.016, hold * 0.64, hold - 1e-6]) {
      seek(at + dt)
      near(palm(hero, hand).distanceTo(here), 0, 3e-6)
      near(target().distanceTo(there), 0, 3e-6)
    }
    let gap = 0
    for (let n = -10; n <= 10; n++) {
      seek(at + n / 60)
      const a = palm(hero, hand),
        b = target()
      assert.ok((b.x - a.x) * dir >= -1e-7, `${id} passed through on frame ${n}`)
      assert.ok(
        facing(hero).x * dir > 0.76 && facing(other).x * dir < -0.98,
        `${id} turned on frame ${n}`,
      )
      const heads = position(hero, 'head').sub(position(other, 'head'))
      assert.ok(Math.hypot(heads.x, heads.y) > 0.224 * (1 + proportions[other.role].scale) + 0.018)
      const next = a.distanceTo(b)
      if (n > 0) assert.ok(next >= gap - 1e-7, `${id} snapped back on frame ${n}`)
      if (Math.abs(n) === 10) assert.ok(next > 0.25)
      gap = next
    }
    seek(at)
    near(palm(hero, hand).distanceTo(here), 0)
    near(target().distanceTo(there), 0)
  }
})

test('principal actors move continuously through both shots, including lane changes and retreat grips', (t) => {
  const r = rehearsal()
  t.after(r.dispose)
  const { hero, west, east, blue, seek } = r
  for (const [start, end, actors] of [
    [15, firstStep, [hero, west, east]],
    [70, 76, [hero, blue]],
  ] as const) {
    const last = new Map<Performer, Vector3[]>()
    for (let n = 0; n <= Math.round(60 * (end - start)); n++) {
      const s = start + n / 60
      seek(s)
      for (const actor of actors) {
        if (!actor.body.visible) continue
        const now = [...joints(actor), facing(actor)]
        const prev = last.get(actor)
        if (prev) {
          // At 60 Hz a sprint moves the root up to .25 m in one frame.
          const limits = [0.27, 0.28, 0.35, 0.56, 0.56, 0.22]
          for (let k = 0; k < now.length; k++)
            assert.ok(now[k].distanceTo(prev[k]) < limits[k], `${actor.body.name} joint ${k} at ${s}`)
        }
        last.set(actor, now)
      }
      if (start === 15) {
        const clock = stationBeat(s)
        for (const [actor, side] of [
          [west, -1],
          [east, 1],
        ] as const) {
          if (!actor.body.visible) continue
          const expected = sentry(clock, side)
          near(actor.body.position.z, expected.z)
          if (clock < (side < 0 ? 22.786 : 25.02)) near(actor.body.position.x, expected.x)
        }
      } else {
        const b = echoBlue(s - 70)
        near(blue.body.position.distanceTo(new Vector3(b.x, b.y, b.z)), 0)
      }
      for (const [down, helper, from, to] of [
        [west, r.left, 24.44, 26.036],
        [east, r.right, 26.402, 27.34],
        [blue, r.ally, 74.32, 75.71],
      ] as const) {
        if (s < from || s > to) continue
        assert.ok(helper.body.visible && down.body.visible)
        const clasp = palm(down, 0),
          support = palm(helper, 0)
        near(clasp.distanceTo(palm(helper, 1)), 0)
        const arm = new Line3(clasp, down.elbow(0))
        near(arm.closestPointToPoint(support, true, new Vector3()).distanceTo(support), 0)
      }
    }
  }
})

test('each of the ten flanking actors releases continuously when the wave reaches its own lane', (t) => {
  const r = rehearsal()
  t.after(r.dispose)
  assert.equal(r.ranks.length, 10)
  r.ranks.forEach((f, j) => {
    const k = j % 5,
      x = j < 5 ? 1.13 - 1.11 * k : 5.991 + 1.161 * k
    const hit = 25.02 + Math.abs(x - 4.241) / 14.42
    // Invert the brief time hold to exercise the exact live director.
    let a = hit,
      b = hit + 0.25
    for (let n = 0; n < 36; n++) {
      const m = (a + b) * 0.5
      if (stationBeat(m) < hit) a = m
      else b = m
    }
    r.seek(a - 1e-6)
    const before = joints(f)
    near(f.body.position.x, x)
    r.seek(b + 1e-6)
    const after = joints(f)
    before.forEach((point, i) => assert.ok(point.distanceTo(after[i]) < 0.00003))
    r.seek(b + 0.13)
    assert.ok((f.body.position.x - x) * Math.sign(x - 4.241) > 0.4)
  })
})

test('Blue’s silver cel leaves the wrist without crossing either head, even between exposures', (t) => {
  const { seek, hero, blue, dispose } = rehearsal()
  t.after(dispose)
  seek(71)
  const prop = blue.sockets.right.children.find((c) => c.userData.relic === 'blue-hour')!
  const mesh = prop.children[0] as Mesh
  const transform = (at: number) => {
    seek(at)
    prop.updateWorldMatrix(true, false)
    return prop.matrixWorld.clone()
  }
  const last = transform(70 + checkAt)
  assert.equal(prop.parent, blue.sockets.right)
  const first = transform(70 + checkAt + 0.047 + 1e-6)
  assert.notEqual(prop.parent, blue.sockets.right)
  last.elements.forEach((v, i) => near(v, first.elements[i], 0.0001))
  const camera = new PerspectiveCamera()
  const viewport = new Vector3(960, 540, 0)
  const point = new Vector3()
  for (let n = 4220 * 4; n <= 4296 * 4; n++) {
    const sec = n / 240
    seek(sec)
    cameraTransform(camera, echoCamera(sec - 70), 16 / 9)
    mesh.updateWorldMatrix(true, false)
    assert.ok(prop.visible)
    const xy = mesh.geometry.attributes.position
    for (const actor of [hero, blue]) {
      const head = position(actor, 'head')
      const depth = -head.clone().applyMatrix4(camera.matrixWorldInverse).z
      const radius =
        (540 * 0.224 * proportions[actor.role].scale) / (Math.tan((camera.fov * Math.PI) / 360) * depth)
      const centre = head.project(camera).multiply(viewport)
      let closest = Infinity
      for (let j = 0; j < xy.count; j++) {
        // Arcade pigment projects through a single plane at local Z=0.
        point
          .fromBufferAttribute(xy, j)
          .setZ(0)
          .applyMatrix4(mesh.matrixWorld)
          .project(camera)
          .multiply(viewport)
        closest = Math.min(closest, point.distanceTo(centre))
      }
      assert.ok(closest > radius + 5, 'silver cel touches ' + actor.role + ' at ' + sec)
    }
  }
  assert.deepEqual(transform(70 + checkAt), last)
})

test('the heel clears the duck, the next step plants, then the counter lands', (t) => {
  const { seek, hero, blue, dispose } = rehearsal()
  t.after(dispose)
  const locks = new Map<number, Vector3>()
  let last: Vector3[] | undefined
  let pass = Infinity
  const gap = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.y - b.y)
  for (let n = 0; n < 3 * 480; n++) {
    const s = n / 480
    seek(70 + s)
    for (const [a, b, leg] of [
      [0, 0.257, 1],
      [0.89, 1.67, 0],
      [1.9, 2.96, 0],
    ] as const) {
      if (s < a || s > b) continue
      const toe = hero.toe(leg)
      if (!locks.has(a)) locks.set(a, toe)
      near(locks.get(a)!.distanceTo(toe), 0)
    }
    if (s < 0.9) continue
    const h = position(hero, 'head'),
      q = position(blue, 'head')
    const joints = [h, q]
    for (const side of [0, 1] as const) {
      joints.push(hero.elbow(side), blue.elbow(side), hero.toe(side), blue.toe(side))
      assert.ok(gap(palm(hero, side), q) > 0.38, 'hand crosses Blue at ' + s)
    }
    if (last)
      for (const [i, v] of last.entries())
        assert.ok(joints[i].distanceTo(v) < 0.055, 'joint flip at ' + s)
    last = joints
    if (s > 1.49 && s < 1.78) pass = Math.min(pass, gap(h, blue.toe(0)))
  }
  assert.ok(pass > 0.333 && pass < 0.395, 'the passing heel should skim the white rim')
})
