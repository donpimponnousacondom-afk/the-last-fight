import { ink, clearance, legGap } from './ink-plane'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Euler, Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { exitRoute, platformKick, riser, stationBeat, tread } from '../src/action/ascent'
import { railCamera, stationFrame } from '../src/action/rail-camera'
import { stationPasses } from '../src/action/rail-passes'
import { inspectors } from '../src/action/inspectors'
import { drawing } from '../src/action/motion'
import { platform, stage } from '../src/action/stage'
import { performer, type Performer } from '../src/battle/company'
import { proportions } from '../src/battle/cast-motion'
import type { Board } from '../src/battle/panel-renderer'
import { cues } from '../src/battle/story'
import { pressureSpeed } from '../src/battle/pressure'
import { readProject } from '../src/studio/project'
import { cameraTransform } from '../src/studio/rig'
import type { Vec3 } from '../src/studio/tracks'

const track = railCamera(readProject(JSON.parse(readFileSync('public/shots/arrival.json', 'utf8'))))
const lens = new PerspectiveCamera()
const pixels = new Vector3(960, 540, 0)
const socket = (a: Performer, key: 'head' | 'core') => a.sockets[key].getWorldPosition(new Vector3())
const project = (at: Vector3) => at.clone().project(lens).multiply(pixels)
const radius = (p: Vector3, r: number) =>
  (540 * r) / (-p.clone().applyMatrix4(lens.matrixWorldInverse).z * Math.tan((lens.fov * Math.PI) / 360))

// Real actors, relays and director, omitting only the set, cloth and light marks.
function rehearsal() {
  const cast: Performer[] = []
  const leads = new Group()
  const d = stage(
    {
      scene: new Group(),
      leads,
      aim(position: Vec3, target: Vec3, fov: number, roll: number) {
        cameraTransform(lens, { position, target, fov, roll }, 16 / 9)
      },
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
  let crest = 0
  d.effect = (x) => (age) => {
    if (x === 4.241) crest = pressureSpeed * age
    return leads
  }
  const hero = d.cast('hero')
  const station = inspectors(d, hero)
  const [, west, east, ...rest] = cast
  const ranks = rest.slice(0, 10),
    carrier = rest[11]
  function seek(sec: number) {
    const r = exitRoute(sec)
    d.animate(sec)
    d.locate(hero, r.x, r.y, r.z, { turn: r.turn })
    const pose = drawing(r.key)
    hero.pose(r.t, r.key.action, r.key.phase, r.key.power, r.key.blend, pose)
    station(sec)
    stationFrame(d, track, sec)
    return { r, pose, crest }
  }
  function dispose() {
    d.dispose()
    for (const a of cast) a.dispose()
  }
  return { cast, hero, west, east, ranks, carrier, seek, dispose }
}

function sameInk(prop: Group, before: Vector3[], tolerance: number, at: number) {
  const after = ink(prop)
  assert.equal(after.length, before.length)
  for (const [j, point] of before.entries())
    assert.ok(point.distanceTo(after[j]) < tolerance, prop.name + ' vertex ' + j + ' jumped at ' + at)
}

test('the subway lead plants real soles, keeps fixed limb lengths and never flips a joint between exposures', () => {
  const marks = new Map<number, Vector3>()
  let last: Vector3[] | undefined
  for (let i = 15 * 480; i <= 30 * 480; i++) {
    const sec = i / 480,
      r = exitRoute(sec),
      p = drawing(r.key)
    const local = (v: Vector3) =>
      v
        .clone()
        .applyEuler(new Euler(0, r.turn, 0))
        .add(new Vector3(r.x, r.y, r.z))
    const now = [local(p.head)]
    for (const l of p.legs) {
      now.push(local(l.toe), local(l.knee))
      if (sec >= 15.15) {
        assert.ok(Math.abs(l.socket.distanceTo(l.knee) - 0.45) < 1e-6)
        assert.ok(Math.abs(l.ankle.distanceTo(l.knee) - 0.45) < 1e-6)
      }
    }
    for (const arm of p.arms) {
      now.push(local(arm.wrist), local(arm.elbow))
      if (sec >= 15.15) {
        assert.ok(Math.abs(arm.start.distanceTo(arm.elbow) - 0.331) < 1e-6)
        assert.ok(Math.abs(arm.wrist.distanceTo(arm.elbow) - 0.331) < 1e-6)
      }
    }
    if (last)
      last.forEach((v, k) => {
        // A bad pole can flip just one elbow as the wrist passes the lens.
        const cross = k >= 5 && sec >= 23.55 && sec <= 24.48
        assert.ok(now[k].distanceTo(v) < (cross ? 14 / 480 : 0.079), 'joint ' + k + ' popped at ' + sec)
      })
    last = now
    for (const [a, b, leg] of [
      [15.16, 15.59, 1],
      [15.59, 15.99, 0],
      [16.01, 16.39, 1],
      [16.39, 16.79, 0],
      [17.78, 20.54, 1],
      [22.65, 22.94, 0],
      [23.25, 24.12, 1],
      [24.44, 24.65, 1],
      [24.9, 25.36, 0],
    ] as const) {
      if (r.t < a || r.t > b) continue
      const toe = local(p.legs[leg].toe)
      if (!marks.has(a)) marks.set(a, toe)
      assert.ok(marks.get(a)!.distanceTo(toe) < 1e-7, 'slipped on tile at ' + sec)
    }
  }
})

test('the added kick reaches the scout and holds both bodies, then the pressure front hits each rank in order', (t) => {
  const { seek, hero, east, ranks, dispose } = rehearsal()
  t.after(dispose)
  seek(platformKick)
  const toe = hero.toe(0),
    core = socket(east, 'core')
  assert.ok(core.x > toe.x && core.distanceTo(toe) > 0.046 && core.distanceTo(toe) < 0.086)
  for (const after of [0.005, 0.017, 0.033]) {
    seek(platformKick + after)
    assert.ok(hero.toe(0).distanceTo(toe) < 1e-7)
    assert.ok(socket(east, 'core').distanceTo(core) < 1e-7)
  }
  seek(platformKick + 0.157)
  assert.ok(socket(east, 'core').x - core.x > 0.36)
  const loose = [1, 4, 6, 9]
  for (const j of loose) {
    const k = j % 5,
      x = j < 5 ? 1.13 - 1.11 * k : 5.991 + 1.161 * k
    const gap = Math.abs(x - 4.241)
    let a = 25.02,
      b = 25.91
    for (let i = 0; i < 36; i++) {
      const mid = (a + b) * 0.5
      if (stationBeat(mid) < 25.02 + gap / 14.42) a = mid
      else b = mid
    }
    const prop = ranks[j].held.get(j === 4 ? 'left' : 'right')!.body
    const point = new Vector3(0.38, 0.05, 0)
    const before = seek(a - 1e-7)
    assert.ok(Math.abs(before.crest - gap) < 0.00001)
    const origin = prop.localToWorld(point.clone())
    const print = ink(prop)
    seek(b + 1e-7)
    sameInk(prop, print, 1e-5, b)
    assert.ok(origin.distanceTo(prop.localToWorld(point.clone())) < 0.00001)
    seek(b + 1.2)
    assert.ok(Math.abs(prop.localToWorld(point.clone()).y - platform) < 0.028)
    seek(a - 1e-7)
    sameInk(prop, print, 1e-7, a)
    assert.ok(origin.distanceTo(prop.localToWorld(point.clone())) < 1e-7)
  }
})

test('all linked sections stay continuous through both handovers and reverse seeks', (t) => {
  const { seek, hero, east, west, dispose } = rehearsal()
  t.after(dispose)
  seek(21.3)
  const props = [west.held.get('right')!.body, east.held.get('left')!.body]
  for (const [i, [at, catchAt]] of stationPasses.entries()) {
    const hand = i === 0 ? 'right' : 'left'
    const prop = props[i]
    // Release follows the 54 ms hold. The catch uses the recovered clock.
    for (const edge of [at + 0.054, catchAt]) {
      seek(edge - 1e-8)
      const print = ink(prop)
      const parent = prop.parent
      if (edge < catchAt) assert.ok(parent === (i === 0 ? west : east).sockets[hand])
      seek(edge + 1e-8)
      assert.ok(prop.parent !== parent)
      if (edge === catchAt) assert.ok(prop.parent === hero.sockets[hand])
      sameInk(prop, print, 1e-5, edge)
      seek(29.771)
      seek(edge - 1e-8)
      sameInk(prop, print, 1e-7, edge)
    }
  }
})

test('the linked print clears both legs as the hero winds up, extends and takes the second handoff', (t) => {
  const { seek, dispose, west, hero } = rehearsal()
  t.after(dispose)
  seek(21.3)
  const prop = west.held.get('right')!.body
  const mesh = prop.children[0] as Mesh
  const xy = ink(prop)
  for (let n = 23.5 * 120; n <= 24.75 * 120; n++) {
    const s = n / 120
    const { pose } = seek(s)
    for (const p of ink(prop, xy)) p.project(lens).multiply(pixels)
    const head = socket(hero, 'head')
    const hand = hero.sockets.left.getWorldPosition(new Vector3())
    assert.ok(
      project(head).distanceTo(project(hand)) > radius(head, 0.245) + radius(hand, 0.06) + 3,
      'lost the far hand at ' + s,
    )
    const gap = legGap(mesh, xy, pose, hero.body, lens)
    assert.ok(gap > 12, 'linked silhouette only ' + gap + ' px clear at ' + s)
  }
})

test('all six station props clear visible faces, tiles, steps and globe lights at 120 Hz', (t) => {
  const { seek, hero, cast, east, west, ranks, dispose } = rehearsal()
  t.after(dispose)
  seek(21.3)
  const props = [
    west.held.get('right')!.body,
    east.held.get('left')!.body,
    ...[1, 4, 6, 9].map((j) => ranks[j].held.get(j === 4 ? 'left' : 'right')!.body),
  ]
  const bounds = new Box3(),
    points = props.map((prop) => ink(prop))
  for (let n = 16 * 120; n <= 30 * 120; n++) {
    const s = n / 120
    const { r } = seek(s)
    if (s >= 24.72 && s <= 25.21) {
      const hand = east.sockets.right.getWorldPosition(new Vector3())
      const head = socket(hero, 'head')
      assert.ok(
        project(hand).distanceTo(project(head)) > radius(head, 0.245) + radius(hand, 0.06),
        'the recovering arm crosses the hero at ' + s,
      )
    }
    if (s >= 28.65 && s <= 29.8) {
      // Each sheet can turn edge-on during the roll, but never both at once.
      const facing = (prop: Group) => Math.abs(prop.worldToLocal(lens.position.clone()).normalize().z)
      assert.ok(Math.max(facing(props[0]), facing(props[1])) > 0.28, 'lost both profiles at ' + s)
    }
    const keepClear = []
    for (const [i, actor] of cast.entries()) {
      if (!actor.body.visible) continue
      const head = socket(actor, 'head'),
        centre = project(head)
      const padding = radius(head, 0.245 * proportions[actor.role].scale * Math.abs(actor.body.scale.y))
      if (padding > 0 && Math.abs(centre.x) < 1123 && Math.abs(centre.y) < 632)
        keepClear.push({ centre, padding, name: actor.role + i })
    }
    if (s >= 29.24)
      for (const x of [21.66, 23.94]) {
        const globe = new Vector3(x, 2.016, 0.14)
        keepClear.push({ centre: project(globe), padding: radius(globe, 0.213), name: 'lamp' })
      }
    for (const [i, prop] of props.entries()) {
      if (!prop.visible || !prop.parent?.visible || prop.parent.parent?.visible === false) continue
      const mesh = prop.children[0] as Mesh
      const xy = ink(prop, points[i])
      let low = Infinity
      bounds.makeEmpty()
      for (const p of xy) {
        let floor = i < 2 ? r.y : platform
        // A leading wrist reaches over the next riser before the toe lands.
        if (p.x > 21.65 && p.x < 23.97 && p.z >= 0 && p.z < 40 * tread)
          floor = Math.max(floor, -0.0325 - Math.floor(p.z / tread) * riser)
        low = Math.min(low, p.y - floor)
        bounds.expandByPoint(p.project(lens).multiply(pixels))
      }
      assert.ok(low > 0.012, prop.name + ' clips the floor at ' + s)
      for (const { centre, padding, name } of keepClear) {
        if (bounds.distanceToPoint(centre) > padding) continue
        assert.ok(clearance(mesh, xy, centre) > padding, prop.name + ' crosses ' + name + ' at ' + s)
      }
    }
  }
})

test('the bound clears the rescue team and the stair globes miss the hero throughout the camera arc', (t) => {
  const { seek, hero, carrier, dispose } = rehearsal()
  t.after(dispose)
  for (const [start, end] of [
    [25.72, 26.06],
    [29.24, 30],
  ]) {
    for (let n = Math.ceil(start * 240); n <= end * 240; n++) {
      const s = n / 240
      const { pose } = seek(s)
      const legs = pose.legs
        .flatMap((l) => [l.knee, l.toe])
        .map((v) => hero.body.localToWorld(v.clone()))
      if (s < 27) {
        const worker = socket(carrier, 'head')
        for (const p of legs)
          assert.ok(
            project(p).distanceTo(project(worker)) > radius(worker, 0.222) + radius(p, 0.076),
            'boot at ' + s,
          )
      } else {
        const joints = [
          socket(hero, 'head'),
          socket(hero, 'core'),
          ...legs,
          hero.elbow(0),
          hero.elbow(1),
        ]
        for (const x of [21.66, 23.94]) {
          const globe = new Vector3(x, 2.016, 0.14)
          joints.forEach((joint, k) =>
            assert.ok(
              project(joint).distanceTo(project(globe)) >
                radius(globe, 0.2) + radius(joint, k === 0 ? 0.224 : k === 1 ? 0.136 : 0.082),
              'lamp at ' + s,
            ),
          )
        }
      }
    }
  }
})
