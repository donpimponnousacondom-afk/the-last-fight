import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  Euler,
  Group,
  InstancedMesh,
  Line3,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Vector3,
} from 'three'
import { cameraTransform } from '../src/studio/rig'
import { proportions } from '../src/battle/cast-motion'
import { homeCamera, homePose, homeShots, homeTouches } from '../src/action/home'
import { stage } from '../src/action/stage'
import type { Board } from '../src/battle/panel-renderer'
import { cues } from '../src/battle/story'
import { drawing } from '../src/action/motion'
import { contacts, type Rival } from '../src/action/rival-duel'
import { rivalCamera, rivalPose } from '../src/action/rival-motion'
import { catchAt, firstPulse, skyPose } from '../src/action/sky-motion'

const roles = ['hero', 'red'] as const
function sample(s: number, role: Rival) {
  const shot = s < 88 ? rivalPose(s, role) : s < 107 ? skyPose(s, role) : homePose(s - 107, role)
  const p = drawing(shot.key, role)
  const scale = shot.scale * proportions[role].scale
  const root = new Vector3(...shot.position)
  const e = new Euler(0, shot.turn, shot.roll, 'YXZ')
  const world = (v: Vector3) =>
    v
      .clone()
      .multiply(new Vector3(shot.face * scale, scale, scale))
      .applyEuler(e)
      .add(root)
  return { p, world, flash: shot.flash }
}

// The mark itself, light placement and rig lengths are checked in the
// stage tests. These check the actual arrival and departure, including
// the last interval of motion which used to ease almost to a stop.
test('all eleven exchanges accelerate into the stop, then carry the other body away', () => {
  const beats = [
    ...contacts.map((c) => ({
      at: c.at,
      role: c.left ? ('hero' as const) : ('red' as const),
      hand: c.hand,
      kick: !!c.foot,
    })),
    ...homeTouches.map((h) => ({ at: 107 + h.at, role: h.role, hand: h.arm, kick: false })),
  ]
  for (const { at, role, hand, kick } of beats) {
    const sign = role === 'hero' ? 1 : -1
    const cap = (dt: number) => {
      const { world, p } = sample(at + dt, role)
      return world(kick ? p.legs[0].toe : p.arms[hand].wrist)
    }
    const other = (dt: number) => sample(at + dt, role === 'hero' ? 'red' : 'hero')
    const contact = cap(0)
    const advance = sign * (contact.x - cap(-1 / 60).x)
    assert.ok(advance > 0.098 && advance < 0.145, `last exposure at ${at} advanced ${advance}`)
    assert.equal(other(-0.001).flash, 0)
    assert.ok(other(0.012).flash > 0.275)
    const mark = other(0),
      hip = mark.world(mark.p.hip)
    for (let f = 1; f <= 20; f++) {
      const dt = f / 480,
        held = other(dt)
      assert.ok(cap(dt).distanceTo(contact) < 1e-8, `drifting contact at ${at}`)
      assert.ok(held.world(held.p.hip).distanceTo(hip) < 1e-8, `early knockback at ${at}`)
    }
    const release = other(0.151)
    assert.ok(sign * (release.world(release.p.hip).x - hip.x) > 0.068, `no transfer at ${at}`)
  }
})

test('the tabletop punches follow through once instead of returning to the wind-up after impact', () => {
  for (const { at, role, arm } of homeTouches) {
    for (let i = 0; i < 14; i++) {
      const { p } = sample(107 + at + i / 60, role)
      const reach = p.arms[arm]
      assert.ok(reach.wrist.x - reach.start.x > 0.495, `premature second swing at ${at} + ${i}f`)
    }
  }
})

test('opposing feet clear each other and shoulder, elbow and knee paths stay continuous at 480 Hz', () => {
  const joints = ({ p }: ReturnType<typeof sample>) => [
    p.head,
    p.hip,
    p.shoulder,
    ...p.arms.flatMap((a) => [a.wrist, a.elbow]),
    ...p.legs.flatMap((l) => [l.knee, l.ankle, l.toe]),
  ]
  for (const [first, last] of [
    [76, 88],
    [92, 107],
    [107, 115.75],
  ]) {
    let previous = roles.map((r) => joints(sample(first, r)))
    for (let f = first * 480 + 1; f <= last * 480; f++) {
      const s = f / 480
      const pair = roles.map((r) => sample(s, r))
      const next = pair.map(joints)
      for (let r = 0; r < 2; r++) {
        for (const [i, p] of next[r].entries()) {
          const delta = p.distanceTo(previous[r][i])
          if (delta > 0.034) assert.fail(`${roles[r]} joint ${i} jumped ${delta} at ${s}`)
        }
      }
      previous = next
      if (s >= 81.244 && s < 85.46) {
        const [h, r] = pair
        for (const a of h.p.legs)
          for (const b of r.p.legs) {
            assert.ok(h.world(a.toe).distanceTo(r.world(b.toe)) > 0.19)
            assert.ok(h.world(a.knee).distanceTo(r.world(b.knee)) > 0.245)
          }
      }
    }
  }
})

test('four aerial exchanges have distinct silhouettes, and the window pulls the lead into a tuck', () => {
  const reach = (s: number, role: Rival) => {
    const { p } = sample(s, role),
      arm = p.arms[1]
    return arm.wrist.clone().sub(arm.start)
  }
  const directions: number[] = []
  for (let i = 0; i < 4; i++) {
    const time = (count: number) => firstPulse + (i * 3 + count) / 3.2
    for (const role of roles) {
      const before = reach(time(0.5), role),
        send = reach(time(1.65), role),
        after = reach(time(2.4), role)
      assert.ok(send.x > before.x + 0.1)
      assert.ok(send.distanceTo(after) > 0.105)
    }
    directions.push(reach(time(1.65), 'hero').y)
    assert.ok(sample(time(1.65), 'red').p.lean - sample(time(2.4), 'red').p.lean > 0.35)
  }
  for (const [i, y] of directions.entries())
    for (const other of directions.slice(i + 1)) assert.ok(Math.abs(y - other) > 0.09)
  const leg = (s: number) => {
    const { p } = sample(s, 'hero')
    return p.hip.y - p.legs[0].ankle.y
  }
  assert.ok(reach(catchAt, 'hero').y - reach(catchAt + 0.18, 'hero').y > 0.32)
  assert.ok(leg(catchAt) - leg(catchAt + 0.18) > 0.29)
  assert.ok(leg(catchAt + 0.551) - leg(catchAt + 0.18) > 0.12)
})

// A real 3D meeting can still vanish in projection if a knee and a
// forearm form the same stroke. Test the final side-on silhouette too.
test('the two kicks keep forearms clear of knees in the full-size image', () => {
  const camera = new PerspectiveCamera()
  for (const mark of contacts.filter((c) => c.foot)) {
    for (let i = 0; i < 4; i++) {
      const t = mark.at + i / 60
      cameraTransform(camera, rivalCamera(t), 16 / 9)
      for (const role of roles) {
        const { p, world } = sample(t, role),
          arm = p.arms[0]
        const project = (v: Vector3) => {
          const a = world(v).project(camera)
          return new Vector3(a.x * 960, a.y * 540, 0)
        }
        const knee = project(p.legs[0].knee)
        const elbow = project(arm.elbow)
        const pxPerMetre =
          (540 * camera.projectionMatrix.elements[5]) /
          -world(p.legs[0].knee).applyMatrix4(camera.matrixWorldInverse).z
        const { scale, girth } = proportions[role]
        const ink = (0.071 + 0.061) * girth * scale * pxPerMetre
        for (const tip of [arm.start, arm.wrist]) {
          const line = new Line3(elbow, project(tip))
          const nearest = line.closestPointToPoint(knee, true, new Vector3())
          assert.ok(nearest.distanceTo(knee) > ink + 9, `${role} arm and knee merge at ${t}`)
        }
      }
    }
  }
})

// A cube flew across the hero's face during the ring-out. It came from
// the last burst, but the one obscuring the planted ankle came from the
// very first landing. Check the envelopes of *all* live scatter groups.
test('no foreground rubble covers the final contact, face or planted feet as Red takes off', () => {
  const plane = new PlaneGeometry()
  const mark = () => new Mesh(plane)
  const d = stage(
    {
      scene: new Group(),
      leads: new Group(),
      marks: { group: new Group(), stroke: mark, bead: mark, shade: mark, flare() {} },
      model: { cab() {}, tower: new Group(), windowAt() {}, pane: { pose() {} } },
      aim() {},
      place: () => ({ sockets: { head: new Group() } }),
    } as unknown as Board,
    cues[33],
  )
  // Sample the measured joints directly. No cloth take or GPU is needed.
  d.tailor = () => () => {}
  const camera = new PerspectiveCamera()
  const matrix = new Matrix4()
  try {
    const play = homeShots(d)
    const groups = d.temp.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh)
    assert.ok(groups.length > 0)
    for (let frame = 6852; frame <= 6930; frame++) {
      const s = frame / 60,
        t = s - 107
      play(t, 0, s)
      cameraTransform(camera, homeCamera(t), 16 / 9)
      const { world, p } = sample(s, 'hero')
      const project = (v: Vector3, r: number) => {
        const { x, y, z } = v.applyMatrix4(camera.matrixWorldInverse)
        const px = (540 * camera.projectionMatrix.elements[5]) / -z
        return { x: x * px, y: y * px, z, r: r * px }
      }
      const node = (v: Vector3, r: number) => project(world(v), r * proportions.hero.scale)
      const anchors = [
        node(p.head, 0.224),
        node(p.arms[1].wrist, 0.058 * proportions.hero.girth),
        ...p.legs.flatMap((l) => [node(l.toe, 0.055), node(l.ankle, 0.064)]),
      ]
      for (const group of groups) {
        if (!group.visible) continue
        for (let i = 0; i < group.count; i++) {
          group.getMatrixAt(i, matrix)
          const r = 0.5 * new Vector3().setFromMatrixScale(matrix).length()
          const chip = project(new Vector3().setFromMatrixPosition(matrix), r)
          for (const a of anchors) {
            if (chip.z + r < a.z) continue
            const gap = Math.hypot(chip.x - a.x, chip.y - a.y) - chip.r - a.r
            if (gap < 0) assert.fail('rubble covers hero at frame ' + frame)
          }
        }
      }
    }
  } finally {
    d.dispose()
    plane.dispose()
  }
})
