import { ink, clearance, legGap, wristInk } from './ink-plane'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { before, after } from 'node:test'
import {
  Euler,
  Group,
  Line3,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Quaternion,
  Vector3,
} from 'three'
import { apertureAt } from '../src/action/frame'
import { streetMarks } from '../src/action/aftershock'
import { exitRoute, yellowContacts } from '../src/action/ascent'
import { returnAt, touchBus, toeOff } from '../src/action/bounds'
import { coffeeEntry } from '../src/action/coffee'
import { crossPose } from '../src/action/crossing'
import {
  attend,
  clashTimes,
  curbGuard,
  highBlue,
  lastRunner,
  roofRunner,
  streetWing,
} from '../src/action/intercepts'
import { expressClash, relayGap } from '../src/action/avenue-duet'
import { crossingPoint } from '../src/action/window-duet'
import { drawing } from '../src/action/motion'
import { orbitAt, stopZ, turnStart } from '../src/action/orbit'
import { railCamera } from '../src/action/rail-camera'
import { rushShots } from '../src/action/rush'
import { stage, road } from '../src/action/stage'
import { streetCamera } from '../src/action/street-camera'
import { catchTimes } from '../src/action/street-gear'
import {
  awning,
  fireEscape,
  rushBeat,
  streetFabric,
  streetPosition,
  windowArrival,
} from '../src/action/street-motion'
import { performer, type Performer } from '../src/battle/company'
import { proportions } from '../src/battle/cast-motion'
import { buildFleet } from '../src/battle/fleet'
import { firstCab, firstKick, footprint, implosion, taxiX, taxiZ } from '../src/battle/motor'
import type { Board } from '../src/battle/panel-renderer'
import { atFrame } from '../src/battle/story'
import { makeCarFactory, makeContactShadow, wheelGeometry } from '../src/diorama/cars.js'
import { batchMeshes, createKit } from '../src/diorama/construction.js'
import { readProject } from '../src/studio/project'
import { cameraTransform } from '../src/studio/rig'

const project = readProject(
  JSON.parse(readFileSync(new URL('../public/shots/arrival.json', import.meta.url), 'utf8')),
)
const lens = streetCamera(project)
const near = (a: number, b: number, e = 1e-7) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`)
const at = (actor: Performer, key: keyof Performer['sockets']) =>
  actor.sockets[key].getWorldPosition(new Vector3())
const direction = (actor: Performer) =>
  actor.body
    .localToWorld(new Vector3(1, 0, 0))
    .sub(actor.body.position)
    .normalize()
const joints = (a: Performer) => [
  a.body.position.clone(),
  at(a, 'core'),
  at(a, 'head'),
  at(a, 'left'),
  at(a, 'right'),
  direction(a),
]
const close = (a: Vector3[], b: Vector3[], s: number, epsilon = 1e-6) => {
  for (const [i, p] of a.entries()) {
    const gap = p.distanceTo(b[i])
    assert.ok(gap < epsilon, `joint ${i} moved ${gap} m at ${s}s`)
  }
}

test('the first two curb flights stay below the upper matte through the next contact', () => {
  const camera = new PerspectiveCamera()
  const scale = proportions.yellow.scale
  // Track each body through the part of its turn that used to leave
  // just the feet hanging over the next exchange. The actual side exit
  // comes later, once the new pair owns the middle of the frame.
  for (const i of [0, 1]) {
    const first = yellowContacts[i],
      next = yellowContacts[i + 1]
    for (let frame = Math.ceil(first * 120); frame <= (next + 0.08) * 120; frame++) {
      const s = frame / 120
      cameraTransform(camera, lens(s), 16 / 9)
      const a = curbGuard(s, i)
      const p = drawing(a.key, 'yellow')
      const limit = 540 * (1 - 2 * apertureAt(s * 60))
      function margin(v: Vector3, r: number) {
        const world = v
          .clone()
          .multiplyScalar(scale)
          .applyEuler(new Euler(0, 0, a.roll ?? 0))
          .add(new Vector3(a.x, a.y, a.z))
        const distance = -world.clone().applyMatrix4(camera.matrixWorldInverse).z
        const reach = (540 * camera.projectionMatrix.elements[5] * scale * (r + 0.018)) / distance
        const gap = limit - 540 * world.project(camera).y - reach
        assert.ok(gap > 12, 'upper matte to figure ' + (i + 1) + ' at ' + s + 's is ' + gap + 'px')
      }
      margin(p.head, 0.224)
      margin(p.shoulder, 0.117)
      margin(p.hip, 0.102)
      for (const { wrist, elbow } of p.arms) {
        margin(wrist, 0.068)
        margin(elbow, 0.07)
      }
      for (const { knee, ankle, toe } of p.legs) {
        margin(knee, 0.077)
        margin(ankle, 0.064)
        margin(toe, 0.055)
      }
    }
  }
})

// Use the original batched traffic sedan, five independently simulated roof
// surfaces, and their suspension. Skip the canvas paint used only by decals.
function sedan() {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const gradient = () => ({ addColorStop() {} })
  const context = {
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    fillRect() {},
    fillText() {},
    arc() {},
    beginPath() {},
    fill() {},
  }
  const value = { createElement: () => ({ getContext: () => context }) }
  Object.defineProperty(globalThis, 'document', { configurable: true, value })
  try {
    const kit = createKit(new Group())
    const { root } = makeCarFactory(kit, makeContactShadow())(0xffad03)
    batchMeshes(kit.root)
    return root as Group
  } finally {
    if (saved) Object.defineProperty(globalThis, 'document', saved)
    else Reflect.deleteProperty(globalThis, 'document')
  }
}
let fleet: ReturnType<typeof buildFleet>
before(() => {
  fleet = buildFleet(
    sedan(),
    new Mesh(wheelGeometry(), new MeshStandardMaterial({ vertexColors: true })),
  )
})
after(() => fleet.cabs.forEach((c) => c.dispose()))
const roof = (index: number, t: number) => fleet.cabs[index].roof(t)

// Exercise the actual shot, gear, IK, rescues and lens shake. Only scenery,
// effects drawing and the independent cloth integration are stubbed.
function rehearsal() {
  const actors: Performer[] = []
  const leads = new Group(),
    camera = new PerspectiveCamera()
  const place: Board['place'] = (role, _x, _y, _z, o = {}) => {
    const a = performer(role)
    leads.add(a.body)
    if (o.equips) a.wardrobe(o.equips)
    actors.push(a)
    return a
  }
  const aim: Board['aim'] = (position, target, fov, roll = 0) =>
    cameraTransform(camera, { position, target, fov, roll }, 16 / 9)
  const d = stage(
    {
      scene: new Group(),
      leads,
      actors: new Group(),
      foreground: new Group(),
      chorus: new Group(),
      model: {
        roof,
        evacuate() {},
        windowAt() {},
        pane: { pose() {} },
        buildings: { pose() {} },
        fleet() {},
        coach() {},
        mailbox() {},
      },
      marks: {
        group: new Group(),
        shade: () => new Group(),
        flare() {},
        stroke: () => new Group(),
        ring: () => new Group(),
      },
      place,
      aim,
    } as unknown as Board,
    atFrame(1800),
  )
  d.tailor =
    (actor, track) =>
    (t, x, y, z, options = {}) => {
      d.locate(actor, x, y, z, options)
      const k = track(t)
      actor.pose(k.clock ?? t, k.action, k.phase, k.power, k.blend, k.drawing)
    }
  d.effect = () => () => new Group()
  const scene = rushShots(d, project)
  function seek(t: number) {
    d.begin(t)
    scene(0, 0, t)
  }
  function dispose() {
    d.dispose()
    actors.forEach((a) => a.dispose())
  }
  return { d, actors, hero: actors[0], camera, seek, dispose }
}

test('all eight street encounters meet on the correct side, hold through the camera accent and release cleanly', (t) => {
  const { actors, hero, camera, seek, dispose } = rehearsal()
  t.after(dispose)
  const cues = [
    ['right', 'core', 0.046],
    ['left', 'right', 0.046],
    ['right', 'core', 0.046],
    ['left', 'right', 0.055],
    ['right', 'core', 0.067],
    ['toe', 'core', 0.07],
    ['right', 'right', 0.063],
    ['right', 'core', 0.068],
  ] as const
  assert.equal(clashTimes.length, cues.length)
  let captain: Performer | undefined, blue: Performer | undefined
  for (const [i, s] of clashTimes.entries()) {
    seek(s)
    const [hand, target, hold] = cues[i]
    const p =
      i < 3
        ? curbGuard(s, i)
        : i < 5
          ? roofRunner(s, 0, roof(4, s))
          : i === 5
            ? lastRunner(s, 0)
            : highBlue(s)
    const other = actors.find(
      (a) =>
        a.body.visible &&
        a.role === (i < 6 ? 'yellow' : 'blue') &&
        a.body.position.distanceTo(new Vector3(p.x, p.y, p.z)) < 1e-5,
    )
    assert.ok(hero.body.visible && other, `missing encounter at ${s}`)
    if (i === 3) captain = other
    if (i === 4) assert.equal(other, captain)
    if (i === 6) blue = other
    if (i === 7) assert.equal(other, blue)
    const dir = i < 6 ? -1 : 1
    const touch = () => (hand === 'toe' ? hero.toe(0) : at(hero, hand))
    const here = touch(),
      there = at(other, target)
    const frozen = [...joints(hero), ...joints(other)]
    const spark = i === 6 ? crossingPoint(hero, other, s) : here
    // The full-frame pressure wave must share the actual contact point.
    assert.ok(
      spark.distanceTo(new Vector3(...streetMarks[i])) < 0.001,
      'light drifted off encounter ' + i,
    )
    const gap = here.distanceTo(there)
    if (target === 'core') {
      assert.ok(gap > 0.045 && gap < 0.09, `torso surface gap ${gap} at ${s}`)
      assert.ok(dir * (there.x - here.x) > 0.035)
    } else if (i === 6) {
      // The centre-lines of two rigid drawings intersect above the hands.
      // Moving the wrists together once let the art pass through both faces.
      assert.ok(gap > 0.64)
      const point = crossingPoint(hero, other, s)
      for (const [actor, id] of [
        [hero, 'rush-hour'],
        [other, 'blue-hour'],
      ] as const) {
        const prop = actor.sockets.right.children.find((c) => c.userData.relic === id)
        assert.ok(prop)
        const local = prop.worldToLocal(point.clone())
        assert.ok(local.x > 0.4 && local.x < 0.9, 'ink intersection must lie inside both lengths')
        assert.ok(Math.hypot(local.y, local.z) < 0.002, 'contact misses ' + id)
        assert.ok(point.distanceTo(at(actor, 'head')) > 0.385, 'clutter at contact')
      }
    } else near(gap, 0)
    for (const dt of [0, hold / 2, hold - 1e-6]) {
      seek(s + dt)
      close(frozen, [...joints(hero), ...joints(other)], s + dt)
      const screen = (i === 6 ? crossingPoint(hero, other, s) : touch()).project(camera)
      assert.ok(
        Math.abs(screen.x) < 0.24 && Math.abs(screen.y) < 0.2 && Math.abs(screen.z) < 1,
        `framing at ${s + dt}`,
      )
    }
    // Sample on both sides of hit stop, including the third guard's
    // near pass underneath the taxi launch.
    for (let n = -2; n <= 12; n++) {
      const time = s + n / 60
      seek(time)
      const headGap = at(hero, 'head').distanceTo(at(other, 'head'))
      assert.ok(headGap > 0.46, `heads ${headGap} m apart at ${time}`)
      if (n <= 7) {
        assert.ok(direction(hero).x * dir > 0.9 && direction(other).x * dir < -0.9, `facing at ${time}`)
        assert.ok((at(other, target).x - touch().x) * dir > -0.001, `overshoot at ${time}`)
      }
    }
    assert.ok(touch().distanceTo(at(other, target)) > 0.6, `no release at ${s}`)
    seek(s)
    close(frozen, [...joints(hero), ...joints(other)], s)
  }
  // Two members of this line pass directly to the rescue director. Resolve
  // the second handover on the recovered clock, after the first hit stop.
  for (const i of [0, 2]) {
    const when = implosion + 0.106 * i
    let lo = implosion - 0.001
    let hi = implosion + 0.4
    for (let n = 0; n < 32; n++) {
      const mid = (lo + hi) / 2
      if (rushBeat(mid) < when) lo = mid
      else hi = mid
    }
    seek(lo - 1e-6)
    const mark = roofRunner(when, i, roof(4, when))
    const runner = actors.find(
      (a) =>
        a.role === 'yellow' &&
        a.body.visible &&
        a.body.position.distanceTo(new Vector3(mark.x, mark.y, mark.z)) < 0.001,
    )
    assert.ok(runner)
    const incoming = joints(runner)
    seek(hi + 1e-6)
    close(incoming, joints(runner), when, 0.0003)
  }
})

test('soles meet each live roof, follow the fifth spring and touch down on the coach, kerb and facade', () => {
  const sole = (s: number) => {
    const p = streetPosition(s, roof)
    const { legs } = drawing(p.key)
    const height = ({ x, y }: Vector3) => p.y + x * Math.sin(p.roll) + y * Math.cos(p.roll)
    return Math.min(...legs.flatMap((l) => [height(l.ankle) - 0.064, height(l.toe) - 0.055]))
  }
  for (let i = 0; i < 5; i++) {
    const s = footprint(i)
    const p = streetPosition(s, roof)
    near(p.x, taxiX(i))
    near(p.z, taxiZ + 0.43)
    near(sole(s), roof(i, s) + 0.019)
    assert.ok(sole(s - 1 / 60) > sole(s) + 0.04)
    if (i < 4) assert.ok(sole(s + 1 / 60) > roof(i, s + 1 / 60) + 0.05)
  }
  const landing = footprint(4)
  const low = sole(landing + 0.106)
  assert.ok(sole(landing) - low > 0.45 && sole(firstKick) - low > 0.05)
  for (let s = landing; s < firstKick; s += 1 / 120) near(sole(s), roof(4, rushBeat(s)) + 0.019)
  near(sole(firstKick), roof(4, firstKick) + 0.019)
  for (const [s, y] of [
    [firstCab, road],
    [touchBus, 3.176],
    [(touchBus + toeOff) / 2, 3.13],
    [toeOff, 3.176],
    [returnAt, road],
    [awning, 4.139],
    [fireEscape, 8.52],
    [windowArrival, 9.676],
  ])
    near(sole(s), y, 0.006)
})

test('the first three pursuers launch from the curb and Coffee canopy before joining the road', () => {
  for (const [i, mark] of coffeeEntry.entries()) {
    for (const time of [mark.start, mark.land]) {
      const p = roofRunner(time, i, 1.52)
      const g = drawing(p.key, 'yellow')
      const sole = Math.min(...g.legs.map((l) => l.toe.y - 0.055))
      near(sole, 0)
      near(p.y, time === mark.start ? mark.y : road)
      const lower = roofRunner(time + 0.049, i, 1.52)
      const dy = drawing(lower.key, 'yellow').hip.y - g.hip.y
      assert.ok(time === mark.start ? dy > 0.053 : dy < -0.13)
    }
    for (let n = 0; n <= 120; n++) {
      const u = n / 120
      const time = mark.start + (mark.land - mark.start) * u
      const p = roofRunner(time, i, 1.52)
      assert.ok(p.x >= -23.4 && p.x <= -18.6 && p.z >= 4 && p.z < 12.5)
      assert.ok(p.y >= road - 1e-6)
      const tree = Math.hypot(p.x + 21.39, p.z - 6.16)
      const light = Math.hypot(p.x + 18.8, p.z - 6.58)
      assert.ok(Math.min(tree, light) > 0.48, 'street furniture at ' + time)
    }
  }
})

test('the M6 rescues keep the drawn wrists together and below the lifted heads', (t) => {
  const { actors, camera, seek, dispose } = rehearsal()
  t.after(dispose)
  const pixels = new Vector3(960, 540, 0)
  const image = (v: Vector3) => v.clone().project(camera).multiply(pixels)
  for (let tick = 2573 * 4; tick < 2665 * 4; tick++) {
    const s = tick / 240
    seek(s)
    for (const i of [0, 1]) {
      const lead = actors[17 + i],
        partner = actors[4 + 2 * i]
      const dt = s - (42.984 + 0.173 * i)
      const clasp = at(lead, 'right'),
        support = at(lead, 'left'),
        held = at(partner, 'left')
      const head = at(partner, 'head')
      const centre = image(head)
      const cap = centre.distanceTo(image(head.clone().add(new Vector3(0, 0.244, 0)))) * 1.29
      if (dt > -0.105)
        for (const p of [clasp, support])
          assert.ok(image(p).distanceTo(centre) > cap, 'hand covered face at F' + tick / 4)
      if (dt < 0.171) continue
      const line = new Line3(held, partner.elbow(0))
      near(held.distanceTo(clasp), 0)
      near(line.closestPointToPoint(support, true, new Vector3()).distanceTo(support), 0)
      for (const [a, hand] of [
        [lead, clasp],
        [lead, support],
        [partner, held],
      ] as const)
        assert.ok(wristInk(a.body, hand) > 0.053, 'invisible connection at F' + tick / 4)
    }
  }
})

test('all eight rooftop runners blend into each vault and finish bouncing before rising', () => {
  const camera = new PerspectiveCamera()
  const previous = new Map<number, Vector3[]>()
  const rate = 480
  for (let n = 0; n <= (implosion - firstCab + 1) * rate; n++) {
    const s = firstCab - 1 + n / rate
    const time = rushBeat(s)
    cameraTransform(camera, lens(s), 16 / 9)
    const heads: Vector3[] = []
    const surface = roof(4, time)
    for (let i = 0; i < 8; i++) {
      const p = roofRunner(time, i, surface)
      if (p.visible === false) continue
      const a = drawing(p.key, 'yellow')
      const base = new Vector3(p.x, p.y, p.z)
      const rot = new Euler(0, p.turn ?? 0, p.roll ?? 0, 'YXZ')
      const world = (v: Vector3) =>
        v
          .clone()
          .multiplyScalar(proportions.yellow.scale * (p.scale ?? 1))
          .applyEuler(rot)
          .add(base)
      const head = world(a.head)
      // Wrist paths alone cannot detect an elbow taking the opposite
      // bend as a running arm opens into the vault (near F2023).
      const pose = [
        base,
        head,
        world(a.hip),
        ...a.arms.flatMap((arm) => [world(arm.elbow), world(arm.wrist)]),
        ...a.legs.flatMap((leg) => [world(leg.knee), world(leg.toe)]),
      ]
      const last = previous.get(i)
      if (last) close(last, pose, s, 41 / rate)
      previous.set(i, pose)
      const screen = head.clone().project(camera)
      if (Math.abs(screen.x) > 1.05 || Math.abs(screen.y) > 1.05) continue
      for (const h of heads)
        assert.ok(head.distanceTo(h) > 0.45, `rooftop head overlap at ${s} s, runner ${i}`)
      heads.push(head)
    }
  }
})

test('Yellow’s curb props leave the solved grips without a jump, including the two-body correction', (t) => {
  const { actors, camera, seek, dispose } = rehearsal()
  t.after(dispose)
  for (const [i, mark] of yellowContacts.entries()) {
    const guard = actors[1 + i],
      slot = i === 2 ? 'left' : 'right'
    const pin = guard.sockets[slot]
    const prop = guard.held.get(slot)!.body
    for (let n = -18; n <= 0; n++) {
      seek(mark + n / 240)
      assert.equal(prop.parent, pin)
      const head = at(guard, 'head')
      const scale =
        (540 * camera.projectionMatrix.elements[5]) /
        -head.clone().applyMatrix4(camera.matrixWorldInverse).z
      const gap = at(guard, slot)
        .project(camera)
        .sub(head.project(camera))
        .multiply(new Vector3(960, 540, 0))
      assert.ok(gap.length() > 0.37 * scale, 'grip lost behind its own head at the curb')
    }
    const before = at(guard, slot),
      rotation = prop.getWorldQuaternion(new Quaternion())
    seek(mark + 0.046 + 1e-6)
    assert.notEqual(prop.parent, pin)
    const after = prop.getWorldPosition(new Vector3())
    assert.ok(after.distanceTo(before) < 0.00003, 'first loose position must be within 30 microns')
    assert.ok(rotation.angleTo(prop.getWorldQuaternion(new Quaternion())) < 0.00003)
    seek(mark + 0.4)
    assert.ok(prop.getWorldPosition(new Vector3()).distanceTo(before) > 1)
    seek(mark)
    assert.equal(prop.parent, pin)
    assert.ok(prop.getWorldPosition(new Vector3()).distanceTo(before) < 1e-6)
  }
})

test('the same three lights fly between wrists and all five drops preserve the socket transform', (t) => {
  const { actors, hero, seek, dispose } = rehearsal()
  t.after(dispose)
  // Follow each object by identity. The crowd carries duplicate designs.
  const transitions = [
    ['third-rail', 'left', null, 2],
    ['double-take', 'right', null, 3],
    ['daybreak', 'right', 3, 4],
    ['express', 'left', 4, 7],
    ['rush-hour', 'right', 5, 6],
  ] as const
  for (const [id, hand, give, drop] of transitions) {
    const start = give === null ? 30 : clashTimes[give]
    seek(start)
    const owner =
      give === null
        ? hero
        : actors.find(
            (a) =>
              a.sockets[hand].children.some((c) => c.userData.relic === id) &&
              a.body.visible &&
              Math.abs(a.body.position.x - (give === 5 ? -0.062 : give === 3 ? 4.518 : -0.743)) < 0.001,
          )
    const light = owner?.sockets[hand].children.find((c) => c.userData.relic === id)
    assert.ok(owner && light, `missing ${id} at ${start}`)
    const transition = (s: number, hold: number) => {
      seek(s - 1e-6)
      const pos = light.getWorldPosition(new Vector3())
      const rot = light.getWorldQuaternion(new Quaternion())
      const scale = light.getWorldScale(new Vector3())
      seek(s + hold + 1e-6)
      assert.ok(light.visible)
      const gap = pos.distanceTo(light.getWorldPosition(new Vector3()))
      const angle = rot.angleTo(light.getWorldQuaternion(new Quaternion()))
      assert.ok(gap < 0.001, `${id} moved ${gap} m at ${s}`)
      assert.ok(angle < 0.001, `${id} rotated ${angle} rad at ${s}`)
      near(scale.distanceTo(light.getWorldScale(new Vector3())), 0, 0.0001)
    }
    if (give !== null) {
      transition(start, [0.055, 0.067, 0.07][give - 3])
      assert.notEqual(light.parent, owner.sockets[hand])
      transition(catchTimes[give - 3], 0)
    }
    assert.equal(light.parent, hero.sockets[hand])
    transition(clashTimes[drop], [0.046, 0.055, 0.067, 0.07, 0.063, 0.068][drop - 2])
    assert.notEqual(light.parent, hero.sockets[hand])
    seek(start)
    assert.equal(light.parent, owner.sockets[hand])
  }
})

test('the exit, street and orbit directors use continuous hero joints, heading and lens', (t) => {
  const { d, hero, dispose } = rehearsal()
  t.after(dispose)
  const sample = (s: number) => {
    if (s < 30) attend(d, hero, exitRoute(s))
    else if (s > turnStart) {
      const key = crossPose(s - turnStart)
      const [x, y] = key.root!
      attend(d, hero, { x, y: road + y, z: stopZ, key })
    } else {
      const p = streetPosition(s, roof)
      attend(d, hero, { ...p, key: streetFabric(s - 15) })
    }
    return joints(hero)
  }
  const cuts = [
    30,
    ...clashTimes,
    firstCab,
    firstKick,
    ...Array.from({ length: 5 }, (_, i) => footprint(i)),
    touchBus,
    toeOff,
    returnAt,
    40.719,
    42.736,
    44.128,
    45.704,
    46.854,
    awning,
    fireEscape,
    windowArrival,
    51.771,
    54.16,
    turnStart,
  ]
  for (const s of cuts) close(sample(s - 1e-6), sample(s + 1e-6), s, 0.0003)
  const orbit = orbitAt(0)
  const values = (p: ReturnType<typeof lens>) => [...p.position, ...p.target, p.fov, p.roll]
  const end = [
    Math.sin(orbit.angle) * orbit.distance,
    orbit.height,
    stopZ + Math.cos(orbit.angle) * orbit.distance,
    orbit.aimX,
    orbit.aimY,
    stopZ,
    orbit.fov,
    orbit.roll,
  ]
  for (const [s, b] of [
    [30, values(railCamera(project)(30))],
    [firstCab, values(lens(firstCab - 1e-6))],
    [turnStart, end],
  ] as const) {
    values(lens(s)).forEach((a, i) => near(a, b[i], 0.0001))
  }
})

test('both tracking runs and the facade climb frame the hero at every 60 Hz exposure', () => {
  const camera = new PerspectiveCamera()
  for (let n = 1800; n <= turnStart * 60; n++) {
    const s = n / 60
    const p = streetPosition(s, roof)
    const pose = drawing(p.key)
    const rot = new Euler(0, p.turn, p.roll, 'YXZ')
    cameraTransform(camera, lens(s), 16 / 9)
    for (const point of [pose.hip, pose.head]) {
      const projected = point
        .clone()
        .applyEuler(rot)
        .add(new Vector3(p.x, p.y, p.z))
        .project(camera)
      assert.ok(
        Math.abs(projected.x) < 0.82 && Math.abs(projected.y) < 0.82 && Math.abs(projected.z) < 1,
        `cropped at ${s}`,
      )
    }
  }
})

test('the linked shapes pass above the running legs and the wrists cross at different heights', (t) => {
  const { hero, camera, seek, dispose } = rehearsal()
  t.after(dispose)
  const pixel = new Vector3(960, 540, 0)
  // Include the in-betweens where both hands pass through depth.
  for (let n = 1920 * 4; n <= 1968 * 4; n++) {
    const s = n / 240
    seek(s)
    const p = drawing(streetPosition(s).key)
    const hands = (['left', 'right'] as const).map((slot) => {
      const prop = hero.sockets[slot].children.find((node) => node.visible && node.userData.relic)
      assert.ok(prop)
      const xy = ink(prop)
      for (const point of xy) point.project(camera).multiply(pixel)
      const gap = legGap(prop.children[0] as Mesh, xy, p, hero.body, camera)
      assert.ok(gap > 6, slot + ' at F' + n / 4 + ' only ' + gap + 'px from the leg')
      return at(hero, slot).project(camera).multiply(pixel)
    })
    assert.ok(hands[0].distanceTo(hands[1]) > 25, 'wrists merged at F' + n / 4)
  }
})

test('held and loose ink clears the lead runners’ faces by a visible margin at 480 Hz', (t) => {
  const { d, actors, camera, seek, dispose } = rehearsal()
  t.after(dispose)
  const buffer: Vector3[] = []
  const pixel = new Vector3(960, 540, 0)
  let edges = 0
  // The roof turn and the M6 handoff both used to clear every integer
  // frame while crossing the outer contour at a fractional shutter time.
  for (let tick = 1800 * 8; tick < 3270 * 8; tick++) {
    const n = tick / 8
    const s = tick / 480
    seek(s)
    // Account for the full chase, including the independent taxi
    // landings and all four bodies passing through the same relay.
    const active =
      s < 33.7
        ? [0, 1, 2, 3, 4, 5, 6]
        : s < 43
          ? [0, 4, 5, 6, 7, 8, 9, 10, 11]
          : s < 47.34
            ? [0, 12, 13, 14, 15]
            : [0, 16]
    const focus = active.filter((i) => actors[i].body.visible)
    const faces = focus.flatMap((i) => {
      const actor = actors[i]
      const centre = at(actor, 'head')
      const depth = -centre.clone().applyMatrix4(camera.matrixWorldInverse).z
      const zoom = (540 * camera.projectionMatrix.elements[5]) / depth
      centre.project(camera)
      if (Math.abs(centre.x) > 1.17 || Math.abs(centre.y) > 1.17 || depth <= 0) return []
      const scale = proportions[actor.role].scale * Math.abs(actor.body.scale.y)
      return [{ i, centre: centre.multiply(pixel), zoom, radius: 0.241 * scale * zoom }]
    })
    // The impact lifts adjacent rows into different depth planes. A safe
    // world-space gap alone can still project two heads into one circle.
    for (let i = 0; i < faces.length; i++)
      for (let j = 0; j < i; j++) {
        const a = faces[i],
          b = faces[j]
        const gap = a.centre.distanceTo(b.centre) - a.radius - b.radius
        assert.ok(gap > 4, `faces ${a.i}/${b.i} separated by only ${gap}px at F${n}`)
      }
    for (const i of focus)
      for (const slot of ['left', 'right'] as const) {
        const p = at(actors[i], slot).project(camera).multiply(pixel)
        for (const f of faces)
          if (i !== f.i)
            assert.ok(p.distanceTo(f.centre) > f.radius + 0.06 * f.zoom, 'wrist over face at F' + n)
      }
    d.b.leads.updateMatrixWorld(true)
    d.b.leads.traverseVisible((node) => {
      const id = node.userData.relic
      if (!id || id === 'black-crown') return
      const owner = actors.findIndex(
        (a) => node.parent === a.sockets.right || node.parent === a.sockets.left,
      )
      if (owner >= 0 && !focus.includes(owner)) return
      const mesh = node.children[0] as Mesh
      const xy = ink(node, buffer)
      for (let j = 0; j < mesh.geometry.attributes.position.count; j++)
        xy[j].project(camera).multiply(pixel)
      for (const f of faces) {
        const gap = clearance(mesh, xy, f.centre) - f.radius
        edges += mesh.geometry.index!.count
        assert.ok(gap > 5, `${id} clears face ${f.i} by only ${gap}px at F${n}`)
      }
    })
  }
  assert.ok(edges > 1e6)
})

function yellowChassis(p: ReturnType<typeof lastRunner>) {
  const shape = drawing(p.key, 'yellow')
  const rot = new Euler(0, p.turn ?? 0, p.roll ?? 0, 'YXZ')
  const origin = new Vector3(p.x, p.y, p.z)
  const world = (v: Vector3) =>
    v
      .clone()
      .multiplyScalar(proportions.yellow.scale * (p.scale ?? 1))
      .applyEuler(rot)
      .add(origin)
  return { head: world(shape.head), hip: world(shape.hip), shoulder: world(shape.shoulder) }
}

test('each runner in the four-person relay makes contact before the next takes off', () => {
  const { scale, girth } = proportions.yellow
  const touch = scale * (0.224 + 0.094 * girth)
  for (let i = 0; i < 3; i++) {
    const at = expressClash + (i + 1) * relayGap
    const pair = (dt: number) => [i, i + 1].map((n) => yellowChassis(lastRunner(at + dt, n)))
    const [a, b] = pair(0)
    const gap = a.hip.distanceTo(b.head)
    assert.ok(gap <= touch && gap > touch - 0.021)
    for (const dt of [-0.045, -0.012, 0.012, 0.045]) {
      const [leading, following] = pair(dt)
      assert.ok(leading.hip.distanceTo(following.head) > touch + 0.06)
    }
    const before = pair(-0.012)[1],
      after = pair(0.012)[1]
    assert.ok(before.hip.x < b.hip.x && after.hip.x < b.hip.x - 0.1)
    for (let n = -24; n <= 112; n++) {
      const [leading, following] = pair(n / 480)
      assert.ok(leading.head.distanceTo(following.head) > 0.67)
    }
  }
})

test('the eight chasers keep distinct heads and torsos in flight through the M6 recoil', () => {
  for (let n = 0; n <= (43.925 - 33.1) * 240; n++) {
    const s = 33.1 + n / 240,
      t = rushBeat(s)
    const seen: ReturnType<typeof yellowChassis>[] = []
    for (let i = 0; i < 8; i++) {
      const at = implosion + 0.106 * i
      // The two rescues take these figures out of the ricochet.
      if (t >= at && (i === 0 || i === 2)) continue
      const p = t < at ? roofRunner(t, i, roof(4, t)) : streetWing(t, i)
      if (p.visible === false || p.x < -16.3) continue
      const a = yellowChassis(p)
      for (const b of seen) {
        assert.ok(a.head.distanceTo(b.head) > 0.514, 'heads at ' + s)
        for (const node of ['shoulder', 'hip'] as const) {
          assert.ok(a[node].distanceTo(b[node]) > 0.294, node + ' at ' + s)
          assert.ok(
            a.head.distanceTo(b[node]) > 0.355 && a[node].distanceTo(b.head) > 0.355,
            'head vs ' + node + ' at ' + s,
          )
        }
      }
      seen.push(a)
    }
  }
})
