import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Euler, Group, Line3, Mesh, PerspectiveCamera, PlaneGeometry, Vector3 } from 'three'
import { cameraTransform } from '../src/studio/rig'
import type { Vec3 } from '../src/studio/tracks'
import { proportions, type Role } from '../src/battle/cast-motion'
import { performer, type Performer } from '../src/battle/company'
import type { Board } from '../src/battle/panel-renderer'
import { readMotor } from '../src/battle/motor'
import { cues } from '../src/battle/story'
import { apertureAt } from '../src/action/frame'
import { crossPose } from '../src/action/crossing'
import { echoCamera, echoLead } from '../src/action/last-echo'
import { drawing } from '../src/action/motion'
import { turnEnd, turnStart } from '../src/action/orbit'
import { duelHits, rivalShots } from '../src/action/rival'
import { contacts, release, touchdown, type Rival } from '../src/action/rival-duel'
import { crownAt, rivalCamera, rivalLead, rivalPose } from '../src/action/rival-motion'
import { platform, road, stage } from '../src/action/stage'

const close = (a: number, b: number, limit = 1e-8) => assert.ok(Math.abs(a - b) < limit, a + ' vs ' + b)
function sample(t: number, role: Rival) {
  const p = rivalPose(t, role),
    pose = drawing(p.key, role)
  const scale = p.scale * proportions[role].scale
  const root = new Vector3(...p.position),
    spin = new Euler(0, p.turn, p.roll, 'YXZ')
  const world = (v: Vector3) =>
    v
      .clone()
      .multiply(new Vector3(p.face * scale, scale, scale))
      .applyEuler(spin)
      .add(root)
  const feet = pose.legs.map((l) => world(l.ankle))
  const hands = pose.arms.map((a) => world(a.wrist))
  const head = world(pose.head)
  return { p, pose, scale, feet, hands, world, head }
}

test('Blue hands off the same hero, lens and cloth clock. Red stays on the right, facing left into the orbit', () => {
  const entry = rivalPose(76, 'hero'),
    echo = echoLead(6)
  assert.deepEqual(entry.position, [echo.x, road, echo.z])
  assert.equal(entry.turn, echo.turn)
  assert.deepEqual(entry.key, echo.key)
  for (const [j, n] of rivalCamera(76).position.entries()) close(n, echoCamera(6).position[j])
  for (const [j, n] of rivalCamera(76).target.entries()) close(n, echoCamera(6).target[j])
  for (const name of ['fov', 'roll', 'blur'] as const) close(rivalCamera(76)[name], echoCamera(6)[name])
  for (const role of ['hero', 'red'] as const) {
    const hero = role === 'hero',
      out = rivalPose(88, role)
    const position = hero ? [-2.36, 7.676, 27.19] : [2.38, 7.93, 27.04]
    for (const [j, n] of out.position.entries()) close(n, position[j])
    close(out.roll, hero ? 0.213 : -0.216)
    close(out.scale, hero ? 1.248 : 1.252)
    assert.equal(out.face, hero ? 1 : -1)
    assert.deepEqual(out.key.drawing, drawing({ action: 'leap', phase: hero ? 0.469 : 0.578 }, role))
  }
})

test('one continuous scarf take keeps the original pulses in the orbit, Blue exit and duel', () => {
  const exit = turnEnd - turnStart
  const pivot = 76 - turnStart
  for (const t of [0, 7.5, 11, exit]) assert.deepEqual(rivalLead(t), crossPose(t))
  for (const t of [exit + 1.15, exit + 2, pivot, pivot + 1 / 120, pivot + 7.5, pivot + 12]) {
    const echo = t <= pivot
    const offset = echo ? exit : pivot
    const local = echo ? echoLead(t - exit).key : rivalPose(t + turnStart, 'hero').key
    const shared = rivalLead(t)
    assert.deepEqual({ ...shared, gusts: undefined }, { ...local, gusts: undefined })
    assert.equal(shared.gusts!.length, local.gusts!.length)
    shared.gusts!.forEach((pulse, i) => {
      const source = local.gusts![i]
      close(pulse.start, offset + source.start)
      assert.equal(pulse.strength, source.strength)
      assert.deepEqual(pulse.centre, source.centre)
    })
  }
})

test('all seven meetings hold both ink caps at the light, then visibly separate', () => {
  assert.deepEqual(duelHits, [82.287091, 82.908544, 83.49078, 84.059314, 84.591264, 85.076301])
  const camera = new PerspectiveCamera()
  for (const { at, hand, point, left, foot } of contacts) {
    const cap = (p: ReturnType<typeof sample>, r: Rival) =>
      r === foot ? p.world(p.pose.legs[0].toe) : p.hands[hand]
    const gap = (s: number) => cap(sample(s, 'hero'), 'hero').distanceTo(cap(sample(s, 'red'), 'red'))
    assert.ok(gap(at - 0.135) > 0.804)
    assert.ok(gap(at + 0.141) > 0.338)
    for (const delta of [0, 0.009, 1 / 60, 2 / 60]) {
      const lead = sample(at + delta, 'hero'),
        rival = sample(at + delta, 'red')
      const a = cap(lead, 'hero'),
        b = cap(rival, 'red')
      close(a.distanceTo(b), 0.113)
      close(a.x + 0.048, point[0])
      close(b.x - 0.065, point[0])
      close(a.y, point[1])
      close(b.z, point[2])
      // Contact should survive the actual camera projection before
      // outlines, motion blur or the flash can bridge a visible gap.
      cameraTransform(camera, rivalCamera(at + delta), 16 / 9)
      const radius = (v: Vector3, role: Rival, scale: number) =>
        (540 *
          camera.projectionMatrix.elements[5] *
          scale *
          (role === foot ? 0.055 : 0.058 * proportions[role].girth)) /
        -v.clone().applyMatrix4(camera.matrixWorldInverse).z
      const extent = radius(a, 'hero', lead.scale) + radius(b, 'red', rival.scale)
      const offset = a.clone().project(camera).sub(b.clone().project(camera))
      assert.ok(Math.hypot(960 * offset.x, 540 * offset.y) < extent, 'air between ink caps at ' + at)
      assert.equal((left ? lead : rival).p.flash, 0)
      if (delta > 0.008) assert.ok((left ? rival : lead).p.flash > 0.285)
    }
  }
})

test('alternating feet support the turn, pursuit and six exchanges without skating or stretching', () => {
  for (const role of ['hero', 'red'] as const) {
    let stride = 0
    for (let f = 4560; f <= 5280; f++) {
      const t = f / 60,
        a = sample(t, role)
      for (const leg of a.pose.legs) {
        close(leg.socket.distanceTo(leg.knee), 0.45)
        close(leg.ankle.distanceTo(leg.knee), 0.45)
      }
      for (const arm of a.pose.arms) {
        close(arm.start.distanceTo(arm.elbow), 0.331)
        close(arm.wrist.distanceTo(arm.elbow), 0.331)
      }
      const street = t >= (role === 'hero' ? 76 : 77.166) && t < 78.8
      const station = t >= touchdown && t < 85.45
      if (!street && !station) continue
      const b = sample(t + 1 / 60, role)
      const movement = a.feet.map((p, i) => p.distanceTo(b.feet[i]))
      if (station) stride += Math.max(...movement)
      assert.ok(Math.min(...movement) < 0.001, role + ' sliding at ' + f)
      close(Math.min(...a.feet.map((p) => p.y)) - 0.064 * a.scale, street ? road : platform)
    }
    assert.ok(stride > 4)
  }
})

test('the 1080p aperture clears both silhouettes, the crown and tunnel at all 720 frames', () => {
  const camera = new PerspectiveCamera()
  const prior = new Map<string, Vector3>()
  for (let frame = 4560; frame <= 5280; frame++) {
    const t = frame / 60,
      cam = rivalCamera(t),
      view = 1 - 2 * apertureAt(frame)
    cameraTransform(camera, cam, 16 / 9)
    const heads: Vector3[] = []
    for (const role of ['hero', 'red'] as const) {
      // Red is still rising out of the street reflection before this.
      if (role === 'red' && t < 77.164) continue
      const a = sample(t, role)
      const project = (v: Vector3, r: number, name: string) => {
        const p = v.clone().project(camera)
        const radius =
          (r * a.scale * camera.projectionMatrix.elements[5]) /
          -v.clone().applyMatrix4(camera.matrixWorldInverse).z
        assert.ok(
          Math.abs(p.y) + radius < view && Math.abs(p.x) + (radius * 9) / 16 < 1,
          role + ' ' + name + ' clipped at ' + frame,
        )
        if (t > 79.4 && v.y > -1.32 - r && v.y < 0.03 + r)
          assert.ok(v.z > 13.96 + r, role + ' crossed fascia at ' + frame)
        const k = role + name,
          last = prior.get(k)
        if (last) {
          const pixels = Math.hypot((last.x - p.x) * 960, (last.y - p.y) * 540)
          assert.ok(pixels < (name === 'head' ? 32 : 93), role + ' ' + name + ' jump at ' + frame)
        }
        prior.set(k, p)
        return p
      }
      heads.push(project(a.head, 0.224, 'head'))
      project(a.world(a.pose.hip), 0.1, 'hip')
      if (role === 'red' && t > 85.253) {
        const high = a.head.clone()
        high.y += 0.937 * a.p.scale * crownAt(t)
        project(high, 0.015, 'crown')
      }
      for (const i of [0, 1]) {
        project(a.feet[i], 0.064, 'heel' + i)
        project(a.world(a.pose.legs[i].toe), 0.055, 'toe' + i)
        project(a.world(a.pose.legs[i].knee), 0.071, 'knee' + i)
        project(a.hands[i], 0.067, 'hand' + i)
        project(a.world(a.pose.arms[i].elbow), 0.064, 'elbow' + i)
      }
    }
    if (heads.length === 2)
      assert.ok((heads[1].x - heads[0].x) * 960 > 100, 'silhouettes crossed at ' + frame)
  }
})

// A continuous world-space bend can still disappear end-on, then reverse by
// half a quadrant in a single frame. Measure the drawing the lens actually sees.
test('free elbows carry through the seven exchanges and launch without folding into a face', () => {
  const camera = new PerspectiveCamera()
  const pixels = new Vector3(960, 540, 0)
  const prior = new Map<string, Vector3>()
  for (let tick = 76 * 480; tick <= 88 * 480; tick++) {
    const t = tick / 480
    cameraTransform(camera, rivalCamera(t), 16 / 9)
    for (const role of ['hero', 'red'] as const) {
      if (role === 'red' && t < 77.164) continue // Still rising through the puddle.
      const { world, pose, scale } = sample(t, role)
      const project = (v: Vector3) => world(v).project(camera).multiply(pixels)
      const unit = (v: Vector3) =>
        (540 * camera.projectionMatrix.elements[5] * scale) /
        -world(v).applyMatrix4(camera.matrixWorldInverse).z
      const head = project(pose.head)
      const diameter = 0.448 * unit(pose.head)
      const nib = proportions[role].girth
      const axis = (a: Vector3, b: Vector3, radius: number) => ({
        line: new Line3(project(a), project(b)),
        radius: (radius + 0.023) * nib * unit(pose.head),
      })
      const silhouette = [
        axis(pose.hip, pose.shoulder, 0.102),
        ...pose.legs.flatMap(({ knee, ankle }) => [
          axis(pose.hip, knee, 0.071),
          axis(knee, ankle, 0.069),
        ]),
      ]
      const exposed = (v: Vector3) =>
        silhouette.every(
          ({ line, radius }) => line.closestPointToPoint(v, true, new Vector3()).distanceTo(v) > radius,
        )
      // Let one arm pass behind a raised knee. The other still needs a
      // visible bend or hand beyond the torso and legs during the transfer.
      let clear = t <= 77.35
      for (const [i, arm] of pose.arms.entries()) {
        const elbow = project(arm.elbow)
        const wrist = project(arm.wrist)
        const upper = elbow.clone().sub(project(arm.start))
        const lower = wrist.clone().sub(elbow)
        const key = role + i
        clear ||= exposed(wrist) || exposed(elbow)
        if (
          elbow.distanceTo(head) <= diameter / 2 + 0.061 * nib * unit(arm.elbow) ||
          wrist.distanceTo(head) <= diameter / 2 + 0.058 * nib * unit(arm.wrist)
        )
          assert.fail(`${key} crossed its own head at ${t}`)
        // Allow the hero to turn edge-on during the street pivot.
        if (t > 77.35 && upper.length() < diameter * 0.23) assert.fail(`${key} lost elbow at ${t}`)
        const striking = contacts.some(
          (c) => c.hand === i && c.foot !== role && Math.abs(t - c.at) < 0.101,
        )
        for (const [part, v] of [upper, lower].entries()) {
          const last = prior.get(key + part)
          if (last && last.angleTo(v) > (striking ? 0.1 : 0.062)) assert.fail(`${key} flipped at ${t}`)
          prior.set(key + part, v)
        }
      }
      if (!clear) assert.fail(`${role} buried both arms at ${t}`)
    }
  }
})

// Exercise the real tailored performers and all reversible callbacks in
// isolation. The test only allocates Three objects, never a renderer.
test('cut-independent stage sampling keeps the crown and all eight vehicle paths reversible', () => {
  const bytes = readFileSync(new URL('../public/shots/vehicles.bin', import.meta.url))
  const motor = readMotor(new Uint8Array(bytes).buffer)
  const actors: Performer[] = []
  const group = new Group(),
    plane = new PlaneGeometry()
  const cabs = Array.from({ length: 5 }, () => ({ cab: new Group() }))
  const free = Array.from({ length: 3 }, (_, i) => {
    const o = new Group()
    o.name = 'Loose wheel ' + i
    return o
  })
  const bus = { body: new Group() },
    pane = { body: new Group() }
  const board = {
    scene: new Group(),
    marks: {
      group,
      shade: () => new Group(),
      ring: () => new Group(),
      bead: () => {
        const v = new Group()
        group.add(v)
        return v
      },
      stroke: () => new Mesh(plane),
      flare() {},
    },
    model: {
      stage: { block: new Group() },
      traffic: { cabs, free },
      bus,
      pane,
      cab(i: number, x: number, y: number, z: number, r: number, a: number) {
        const { cab } = cabs[i]
        cab.position.set(x, y, z)
        cab.rotation.set(0, a, r, 'YXZ')
      },
      buildings: { pose() {} },
      debris: { pose() {}, group: new Group() },
      coach(_t: number, _amount: number, p: Vec3, turn = 0) {
        bus.body.position.set(...p)
        bus.body.rotation.set(0, turn, 0, 'YXZ')
      },
      windowAt(_t: number, _amount: number, p: Vec3) {
        pane.body.position.set(...p)
      },
    },
    place(role: Role) {
      const f = performer(role)
      actors.push(f)
      return f
    },
    aim() {},
  } as unknown as Board
  const d = stage(board, cues[24])
  try {
    const play = rivalShots(d, motor)
    const hubs = free.map((v) => d.temp.getObjectByName(v.name)!)
    function pose(s: number) {
      play(0, 0, s)
      const [hero, red] = actors
      const crown = red.held.get('head')!.body
      assert.equal(crown.visible, crownAt(s) > 0.0001)
      for (const actor of [hero, red]) {
        const v = actor.sockets.head.getWorldPosition(new Vector3())
        const a = sample(s, actor.role as Rival)
        close(v.distanceTo(a.head), 0)
      }
      return [...cabs.map((v) => v.cab), ...hubs, bus.body, pane.body].map((v) => {
        v.updateMatrix()
        return v.matrix.toArray()
      })
    }
    const warning = group.getObjectByName('Red · warning')!
    pose(76)
    assert.equal(warning.visible, false)
    pose(76.217)
    assert.ok(warning.visible && warning.position.x < -1 && warning.position.y > 0.1)
    close(actors[0].body.rotation.y, -Math.PI)
    // The tiny emerging crown must bud on the forehead. Scaling the
    // drawing at the head centre made a second mouth at frame 4914.
    const crown = actors[1].held.get('head')!.body
    for (const frame of [4913, 4918, 4914]) {
      pose(frame / 60)
      assert.ok(crown.visible && crown.position.y > 0.15 && crown.position.y < 0.265)
    }
    pose(82.287)
    close(crown.position.y, 0)
    const early = pose(release)
    for (const [i, node] of [...cabs.map((v) => v.cab), ...hubs].entries()) {
      const at = new Group()
      motor.place(i, release, at)
      at.updateMatrix()
      at.matrix.toArray().forEach((value, k) => close(value, early[i][k]))
      assert.ok(node.visible)
    }
    const moving = pose(86.641)
    pose(88)
    close(cabs[3].cab.position.distanceTo(new Vector3(10.36, 5.481, 40.93)), 0)
    close(bus.body.position.distanceTo(new Vector3(-6.34, 0.11, 8.068)), 0)
    pose(76.033)
    pose(83.177)
    assert.deepEqual(pose(86.641), moving)
    assert.deepEqual(pose(release), early)
  } finally {
    d.dispose()
    for (const a of actors) a.dispose()
    plane.dispose()
  }
})
