import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Box3,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Vector3,
} from 'three'
import { cameraTransform } from '../src/studio/rig'
import type { Vec3 } from '../src/studio/tracks'
import { performer, type Performer } from '../src/battle/company'
import { proportions, samplePose, type Role } from '../src/battle/cast-motion'
import type { Board } from '../src/battle/panel-renderer'
import { makeWindowCat } from '../src/battle/miniatures'
import { makeDebris } from '../src/battle/scenery'
import { makeRelic, relics } from '../src/battle/relics'
import { cues } from '../src/battle/story'
import { apertureAt } from '../src/action/frame'
import { homeCamera, homeLead, homePose, rivalPosition, rivalTrack } from '../src/action/home'
import { drawing } from '../src/action/motion'
import { turnStart } from '../src/action/orbit'
import { rivalCamera, rivalLead, rivalPose } from '../src/action/rival-motion'
import { skyChorus, skyShots } from '../src/action/sky'
import { skyCity, skyCityAt } from '../src/action/sky-city'
import {
  catchAt,
  firstPulse,
  orbitAngle,
  skyBeat,
  skyCamera,
  skyPane,
  skyPose,
} from '../src/action/sky-motion'
import { stage } from '../src/action/stage'
import { makeTake } from '../src/silk/solve'
import { dress } from '../src/silk/surface'

const close = (a: number, b: number, limit = 1e-8) => assert.ok(Math.abs(a - b) < limit, a + ' vs ' + b)
const roles = ['hero', 'red'] as const
const sample = (s: number, role: (typeof roles)[number]) => {
  const pose = skyPose(s, role)
  const p = drawing(pose.key, role)
  const scale = pose.scale * proportions[role].scale
  const root = new Vector3(...pose.position)
  const e = new Euler(0, pose.turn, pose.roll, 'YXZ')
  const world = (v: Vector3) =>
    v
      .clone()
      .multiply(new Vector3(pose.face * scale, scale, scale))
      .applyEuler(e)
      .add(root)
  return { pose, p, scale, world }
}

test('the 240-frame orbit inherits the actual launch and joins the exact tabletop opening', () => {
  assert.deepEqual(skyCamera(88), rivalCamera(88))
  assert.deepEqual(skyCamera(92), rivalCamera(88))
  close(orbitAngle(92) - orbitAngle(88), 2 * Math.PI)
  for (const role of roles) {
    assert.deepEqual(skyPose(88, role), rivalPose(88, role))
    assert.deepEqual(skyPose(107, role), homePose(0, role))
    const a = sample(88, role)
    for (let f = 5280; f <= 5520; f++) {
      const { pose, p } = sample(f / 60, role)
      assert.deepEqual(pose.position, a.pose.position)
      assert.equal(pose.scale, a.pose.scale)
      assert.equal(pose.roll, a.pose.roll)
      assert.deepEqual(p.head, a.p.head)
      assert.deepEqual(p.arms, a.p.arms)
      assert.deepEqual(skyCityAt(f / 60), skyCityAt(88))
    }
  }
  assert.deepEqual(skyPane(88).position, [0, 8.022, 11.971])
  const hero = skyPose(107, 'hero'),
    red = skyPose(107, 'red'),
    r = rivalPosition(0)
  assert.deepEqual(hero.position, [9.619, 0.018, 2.631])
  assert.deepEqual(hero.key, homeLead(0))
  assert.deepEqual(red.key, rivalTrack(0))
  assert.deepEqual(red.position, [r.fx, 0.018 + r.fy, 2.631 - 0.286])
  assert.equal(red.roll, r.roll)
  assert.equal(red.face, -1)
  assert.equal(hero.face, 1)
  assert.equal(hero.scale, 1)
  assert.equal(red.scale, 1)
  assert.deepEqual(skyCamera(107), homeCamera(0))
  assert.deepEqual(skyCamera(107), {
    position: [10.573, 0.738, 8.492],
    target: [8.873, 1.135, 2.317],
    fov: 29.444,
    roll: -2.14,
    blur: 53,
  })
  assert.deepEqual(skyPane(107).position, [8.032, 0.027, 1.378])
  assert.equal(skyPane(107).free, 0)
  assert.equal(skyCityAt(107).table, 1)
})

test('the crane clears the entire die-cut crown, including its star points, on both side views', () => {
  const camera = new PerspectiveCamera()
  const crown = makeRelic('black-crown')
  crown.animate(12, 1)
  const ink = (crown.body.children[0] as Mesh).geometry.getAttribute('position')
  // Project a conservative circle about the same attachment as FOREHEAD.
  // Mesh world bounds alone would see a narrow edge in a side view.
  let r = 0
  for (let i = 0; i < ink.count; i++)
    r = Math.max(r, Math.hypot(ink.getX(i) - 0.073, ink.getY(i) - (0.645 + 0.111) + 0.155))
  crown.dispose()
  const red = sample(88, 'red'),
    hero = sample(88, 'hero')
  const tips = hero.p.legs.flatMap((leg) => [leg.ankle, leg.knee, leg.toe])
  const hands = hero.p.arms.flatMap((arm) => [arm.wrist, arm.elbow])
  const circle = (pt: Vector3, radius: number) => {
    pt.applyMatrix4(camera.matrixWorldInverse)
    const extent = (540 * radius * camera.projectionMatrix.elements[5]) / -pt.z
    pt.applyMatrix4(camera.projectionMatrix)
    return { x: 960 * pt.x, y: 540 * pt.y, extent }
  }
  for (let f = 5280; f <= 5520; f++) {
    cameraTransform(camera, skyCamera(f / 60), 16 / 9)
    const a = circle(red.world(red.p.head), red.pose.scale * r)
    for (const pt of [hero.p.head, hero.p.hip, ...tips, ...hands]) {
      const b = circle(hero.world(pt), hero.scale * (pt === hero.p.head ? 0.224 : 0.073))
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.extent + b.extent + 40, 'crown crossing at ' + f)
    }
  }
})

test('the final quarter orbit clears the window before each tap and the pane falls under tension', () => {
  const camera = new PerspectiveCamera()
  for (const s of [91.376, 91.611, 104.892]) {
    cameraTransform(camera, skyCamera(s), 16 / 9)
    const pane = skyPane(s)
    const cat = new Vector3(...pane.position)
      .add(new Vector3(0.135, 1.203 * pane.scale, 0.433 * pane.scale))
      .project(camera)
    assert.ok(pane.tap > 0.99 && Math.abs(cat.x) < 0.28 && Math.abs(cat.y) < 0.45)
    for (const role of roles) {
      const actor = sample(s, role),
        head = actor.world(actor.p.head).project(camera)
      assert.ok(Math.hypot((cat.x - head.x) * 960, (cat.y - head.y) * 540) > 130)
    }
  }
  for (let f = 6270; f <= 6420; f++) {
    const s = f / 60
    cameraTransform(camera, skyCamera(s), 16 / 9)
    const pane = skyPane(s)
    const pip = new Vector3(...pane.position)
      .add(new Vector3(0.135, 1.203 * pane.scale, 0.433 * pane.scale))
      .project(camera)
    const lead = sample(s, 'hero')
    const h = lead.world(lead.p.head).project(camera)
    assert.ok(Math.hypot((pip.x - h.x) * 960, (pip.y - h.y) * 540) > 210, 'window crossed hero at ' + f)
  }
  const height = (s: number) => skyPane(s).position[1]
  assert.ok(height(catchAt - 0.1) - height(catchAt) > height(catchAt - 0.5) - height(catchAt - 0.4))
  assert.ok(height(catchAt + 0.052) < height(catchAt))
  assert.ok(height(catchAt + 0.27) > height(catchAt))
})

// Measure the entire woodwork at rest, including the projecting sill, and
// project all eight corners through the moving, rolling camera.
function sashProjection(panel: ReturnType<typeof makeWindowCat>) {
  const sash = panel.body.getObjectByName('Floating window')!
  const bounds = new Box3().setFromObject(sash)
  const matrix = new Matrix4()
  return (view: PerspectiveCamera) => {
    sash.updateWorldMatrix(true, false)
    matrix
      .makeScale(960, 540, 1)
      .multiply(view.projectionMatrix)
      .multiply(view.matrixWorldInverse)
      .multiply(sash.matrixWorld)
    return bounds.clone().applyMatrix4(matrix)
  }
}

test('the whole floating window clears the solar field on both passes without jumping', (t) => {
  const panel = makeWindowCat()
  t.after(() => panel.dispose())
  const ears = panel.body.getObjectByName('Ears')!
  const project = sashProjection(panel)
  const view = new PerspectiveCamera()
  const previous = new Vector3()
  for (let tick = 5770 * 4; tick <= 6209 * 4; tick++) {
    const s = tick / 240
    const pane = skyPane(s)
    const p = panel.body.position.set(...pane.position)
    if (tick > 99 * 240 && tick <= 101 * 240) {
      assert.ok(p.y > previous.y && p.distanceTo(previous) < 0.017, 'window drift at ' + s)
    }
    previous.copy(p)
    panel.body.scale.setScalar(pane.scale)
    panel.body.rotation.z = pane.roll
    panel.pose(pane.clock, pane.free, pane.tap)
    cameraTransform(view, skyCamera(s), 16 / 9)
    const h = sample(s, 'hero')
    const a = ears.getWorldPosition(new Vector3()).applyMatrix4(view.matrixWorldInverse)
    const b = h.world(h.p.head).applyMatrix4(view.matrixWorldInverse)
    const radii =
      -540 * view.projectionMatrix.elements[5] * ((0.287 * pane.scale) / a.z + (0.224 * h.scale) / b.z)
    a.applyMatrix4(view.projectionMatrix)
    b.applyMatrix4(view.projectionMatrix)
    assert.ok(Math.hypot((a.x - b.x) * 960, (a.y - b.y) * 540) > radii + 14, 'Pip overlapped at ' + s)

    const box = project(view)
    const limit = 540 * (1 - 2 * apertureAt(s * 60))
    assert.ok(Math.max(box.max.y, -box.min.y) < limit - 24, 'sash clipped vertically at ' + s)
    assert.ok(Math.max(box.max.x, -box.min.x) < 936, 'sash clipped sideways at ' + s)
    // The billboarding flame rises above the actual mesh socket by 0.06.
    // Include its hot outer strands, not just the head or bright inner rim.
    const core = h.world(h.p.hip.clone().lerp(h.p.shoulder, 0.5))
    core.y += 0.06
    core.applyMatrix4(view.matrixWorldInverse)
    const scale = (-540 * view.projectionMatrix.elements[5] * h.scale) / core.z
    core.applyMatrix4(view.projectionMatrix)
    const side = Math.max(box.min.x - core.x * 960, core.x * 960 - box.max.x) - 1.7 * scale
    const above = box.min.y - core.y * 540 - 2.56 * scale
    assert.ok(Math.max(side, above) > 6, 'solar field covered the sill at ' + s)
  }
})

test('the uninterrupted 1080p track keeps the hero inside the changing matte and both rigs articulated', () => {
  const camera = new PerspectiveCamera()
  const previous = new Map<string, Vector3>()
  const prev = new Vector3()
  for (let f = 5280; f <= 6420; f++) {
    const s = f / 60
    cameraTransform(camera, skyCamera(s), 16 / 9)
    if (f > 5280) assert.ok(camera.position.distanceTo(prev) < 0.51, 'camera cut at ' + f)
    prev.copy(camera.position)
    const view = 1 - 2 * apertureAt(f)
    for (const role of roles) {
      const { pose, p, scale, world } = sample(s, role)
      assert.equal(pose.face, role === 'hero' ? 1 : -1)
      assert.ok(Math.abs(pose.turn) < 0.35)
      const mark = (v: Vector3, r: number, key: string) => {
        const pt = world(v)
        const image = pt.clone().project(camera)
        if (role === 'hero') {
          const margin =
            (scale * r * camera.projectionMatrix.elements[5]) /
            -pt.clone().applyMatrix4(camera.matrixWorldInverse).z
          assert.ok(
            Math.abs(image.y) + margin < view && Math.abs(image.x) + (margin * 9) / 16 < 1,
            key + ' clipped at ' + f,
          )
        }
        const id = role + key
        const last = previous.get(id)
        if (last) {
          assert.ok(last.distanceTo(pt) < 0.39, id + ' jumped at ' + f)
          if (role === 'hero') {
            const before = previous.get('image' + id)!
            const pixels = Math.hypot((image.x - before.x) * 960, (image.y - before.y) * 540)
            assert.ok(pixels < (key === 'head' ? 32 : 36), key + ' moved ' + pixels + ' at ' + f)
          }
        }
        previous.set('image' + id, image)
        previous.set(id, pt)
      }
      mark(p.head, 0.224, 'head')
      mark(p.hip, 0.094, 'hip')
      if (role === 'hero' && s >= 93.2 && s <= 99.5) {
        const [a, b] = p.legs.map((l) => world(l.ankle).project(camera))
        assert.ok(Math.hypot((a.x - b.x) * 960, (a.y - b.y) * 540) > 39, 'feet merged at ' + f)
      }
      for (const i of [0, 1]) {
        const { ankle, toe, knee, socket } = p.legs[i],
          { start, elbow, wrist } = p.arms[i]
        close(socket.distanceTo(knee), 0.45)
        close(ankle.distanceTo(knee), 0.45)
        close(start.distanceTo(elbow), 0.331)
        close(wrist.distanceTo(elbow), 0.331)
        mark(ankle, 0.064, 'heel' + i)
        mark(toe, 0.055, 'toe' + i)
        mark(knee, 0.071, 'knee' + i)
        mark(elbow, 0.064, 'elbow' + i)
        mark(wrist, 0.067, 'wrist' + i)
      }
    }
  }
})

// Use the real mesh and matrix paths with a small board made only of data.
// No renderer, canvas, image load or scene export is needed.
function fixture() {
  const group = new Group(),
    plane = new PlaneGeometry(),
    ink = new MeshBasicMaterial()
  const block = new Group(),
    train = new Group()
  const bus = { body: new Group() },
    pane = makeWindowCat(),
    debris = makeDebris(64)
  const actors: Performer[] = []
  const cabs = Array.from({ length: 5 }, () => ({ cab: new Group() }))
  const free = Array.from({ length: 3 }, (_, i) => {
    const a = new Group()
    a.name = 'Hub ' + i
    return a
  })
  const mark = () => {
    const m = new Mesh(plane, ink)
    group.add(m)
    return m
  }
  const board = {
    scene: new Group(),
    leads: new Group(),
    marks: { group, shade: mark, bead: mark, ring: mark, stroke: mark, flare() {} },
    model: {
      stage: { block, metro: { train } },
      tower: new Group(),
      bus,
      pane,
      debris,
      traffic: { cabs, free },
      buildings: { units: [], pose() {} },
      cab(i: number, x: number, y: number, z: number, r: number, a: number) {
        const { cab } = cabs[i]
        cab.visible = true
        cab.position.set(x, y, z)
        cab.rotation.set(0, a, r, 'YXZ')
      },
      coach(_t: number, _amount: number, p: Vec3, turn = 0) {
        bus.body.visible = true
        bus.body.position.set(...p)
        bus.body.rotation.set(0, turn, 0, 'YXZ')
      },
      windowAt(_t: number, _amount: number, p: Vec3) {
        pane.body.position.set(...p)
      },
      tabletop(amount: number) {
        block.position.set(0, -22 * amount, -34 * amount)
      },
    },
    place(role: Role) {
      const f = performer(role)
      actors.push(f)
      return f
    },
    aim() {},
  } as unknown as Board
  const d = stage(board, cues[28])
  const dispose = () => {
    d.dispose()
    for (const f of actors) f.dispose()
    pane.dispose()
    plane.dispose()
    ink.dispose()
    for (const m of debris.group.children)
      if (m instanceof InstancedMesh) {
        m.dispose()
        m.geometry.dispose()
        m.material.dispose()
      }
  }
  return { d, actors, cabs, pane, dispose, debris, bus }
}

test('the street sweep, five cars, window and falling cards retrace their world paths', () => {
  const { d, cabs, pane, dispose, debris, bus } = fixture()
  try {
    const city = skyCity(d)
    const poses = (s: number) => {
      const pins = city(s)
      const nodes = [...cabs.map((c) => c.cab), pane.body, bus.body, debris.group]
      return {
        pins: Object.values(pins).map((p) => p.toArray()),
        nodes: nodes.map((n) => {
          n.updateMatrix()
          return n.matrix.toArray()
        }),
        debris: debris.group.children.map((o) =>
          (o as InstancedMesh).instanceMatrix.array.slice(0, 16 * (o as InstancedMesh).count),
        ),
      }
    }
    const caught = poses(catchAt)
    assert.equal(cabs[3].cab.visible, true)
    const air = poses(101.345)
    poses(88)
    assert.deepEqual(cabs[3].cab.position.toArray(), [10.36, 5.481, 40.93])
    assert.deepEqual(bus.body.position.toArray(), [-6.34, 0.11, 8.068])
    const last = cabs.map((c) => c.cab.clone())
    for (let f = 5520; f <= 6420; f++) {
      const t = f / 60
      city(t)
      for (const [j, { cab }] of cabs.entries()) {
        assert.ok(cab.position.distanceTo(last[j].position) < 1.14, 'cab ' + j + ' jumped at ' + f)
        assert.ok(cab.quaternion.angleTo(last[j].quaternion) < 0.126, 'cab ' + j + ' turned at ' + f)
        last[j].position.copy(cab.position)
        last[j].quaternion.copy(cab.quaternion)
      }
    }
    assert.deepEqual(
      cabs.map((c) => c.cab.visible),
      [false, true, true, false, false],
    )
    close(cabs[1].cab.position.distanceTo(new Vector3(9.061, 0.791, -3.69)), 0)
    close(cabs[2].cab.position.distanceTo(new Vector3(15.411, 0.211, -5.431)), 0)
    assert.equal(bus.body.visible, false)
    assert.deepEqual(pane.body.position.toArray(), [8.032, 0.027, 1.378])
    assert.deepEqual(poses(101.345), air)
    assert.deepEqual(poses(catchAt), caught)
  } finally {
    dispose()
  }
})

// Compare every filament to the projected centre of the face or wrist.
// A strand passing behind the paper cut-out is allowed to cross its outline.
function clothClearance(camera: PerspectiveCamera, actor: Performer, socket: 'head' | 'left' | 'right') {
  const centre = actor.sockets[socket]
    .getWorldPosition(new Vector3())
    .applyMatrix4(camera.matrixWorldInverse)
  const mv = new Matrix4(),
    point = new Vector3()
  let gap = Infinity
  for (const sheet of actor.body.getObjectByName('Wind simulation')!.children as Mesh[]) {
    if (!sheet.visible) continue
    sheet.updateWorldMatrix(true, false)
    mv.multiplyMatrices(camera.matrixWorldInverse, sheet.matrixWorld)
    const grid = sheet.geometry.getAttribute('position')
    for (let i = 0; i < grid.count; i++) {
      point.fromBufferAttribute(grid, i).applyMatrix4(mv)
      if (point.z <= centre.z) continue
      point.multiplyScalar(centre.z / point.z)
      gap = Math.min(gap, point.distanceToSquared(centre))
    }
  }
  return Math.sqrt(gap) / (actor.body.scale.y * proportions[actor.role].scale)
}

test('the same two actors wear every pulse, keep the full crown and deliver the exact home cloth', () => {
  const { d, actors, pane, dispose } = fixture()
  try {
    const project = sashProjection(pane)
    const play = skyShots(d)
    const [hero, red] = actors
    const gear = red.held.get('head')!
    const sample = (s: number) => {
      d.animate(s)
      play(0, 0, s)
      assert.equal(red.held.get('head'), gear)
      assert.equal(gear.body.parent, red.sockets.head)
      assert.equal(gear.body.scale.x, 1)
      const cloth = hero.body.getObjectByName('Wind simulation')!
      return cloth.children
        .filter((c) => c.visible)
        .map((c) => (c as Mesh).geometry.getAttribute('position').array.slice())
    }
    const hold = sample(88)
    for (const role of roles) {
      const owner = role === 'hero' ? hero : red
      const f = performer(role)
      const span = role === 'hero' ? 88 - turnStart : 12
      const track = role === 'hero' ? rivalLead : (t: number) => rivalPose(76 + t, 'red').key
      const wardrobe = dress(f, makeTake(role, track, span))
      wardrobe.seek(span)
      const actual = owner.body.getObjectByName('Wind simulation')!.children
      for (const [j, target] of wardrobe.group.children.entries())
        assert.deepEqual(
          (actual[j] as Mesh).geometry.getAttribute('position').array,
          (target as Mesh).geometry.getAttribute('position').array,
        )
      wardrobe.dispose()
      f.dispose()
    }
    const crownInk = () => (gear.body.children[0] as Mesh).geometry.getAttribute('position').array
    const frozen = crownInk().slice()
    assert.equal(hold.length, 2)
    assert.notDeepEqual(hold, sample(90))
    assert.deepEqual(crownInk(), frozen)
    assert.equal(sample(94).length, 6)
    for (const [j, item] of relics.entries()) {
      const s = firstPulse + (j + 0.5) / 3.2
      assert.equal(skyBeat(s).item, item)
      sample(s)
      const prop = hero.held.get(item.socket)!
      assert.equal(prop.body.userData.relic, item.id)
      assert.equal(prop.body.parent, hero.sockets[item.socket])
      assert.equal(prop.body.scale.x, 1)
      close(skyBeat(firstPulse + j / 3.2).amount, 0)
    }
    const saved = sample(102.417)
    sample(catchAt)
    assert.equal(d.b.leads.getObjectByName('Pip · left corner')!.visible, true)
    assert.equal(d.b.leads.getObjectByName('Pip · right corner')!.visible, true)
    const camera = new PerspectiveCamera(),
      vertex = new Vector3()
    const silk = hero.body.getObjectByName('Wind simulation')!.children as Mesh[]
    const hook = d.b.leads.getObjectByName('Street · leading corner') as Mesh
    for (const frame of [5947, 5975, 5986, 6004, 6047, 6072, 6080, 6110, 6167, 6173, 6198]) {
      sample(frame / 60)
      cameraTransform(camera, skyCamera(frame / 60), 16 / 9)
      const box = project(camera)
      for (const strip of [...silk, hook]) {
        if (!strip.visible) continue
        strip.updateWorldMatrix(true, false)
        const grid = strip.geometry.getAttribute('position')
        let gap = Infinity
        for (let i = 0; i < grid.count; i++) {
          vertex.fromBufferAttribute(grid, i).applyMatrix4(strip.matrixWorld).project(camera)
          const x = 960 * vertex.x,
            y = 540 * vertex.y
          gap = Math.min(gap, Math.max(box.min.x - x, x - box.max.x, box.min.y - y, y - box.max.y))
        }
        assert.ok(gap > 8, strip.name + ' covered the pane at ' + frame)
      }
    }
    for (let frame = 6268; frame < 6399; frame += 6) {
      const s = frame / 60
      sample(s)
      cameraTransform(camera, skyCamera(s), 16 / 9)
      const head = hero.sockets.head
        .getWorldPosition(new Vector3())
        .applyMatrix4(camera.matrixWorldInverse)
      for (const label of ['Pip · left corner', 'Pip · right corner']) {
        const mesh = d.b.leads.getObjectByName(label) as Mesh
        if (!mesh.visible) continue
        const ribbon = mesh.geometry.getAttribute('position')
        for (let j = 0; j < ribbon.count; j++) {
          vertex.fromBufferAttribute(ribbon, j).applyMatrix4(camera.matrixWorldInverse)
          if (vertex.z <= head.z) continue
          vertex.multiplyScalar(head.z / vertex.z)
          const dx = vertex.x - head.x,
            dy = vertex.y - head.y
          assert.ok(
            Math.hypot(dx, dy) > 0.14 * hero.body.scale.y,
            label + ' obscured the face at ' + frame,
          )
        }
      }
    }
    // Check both the initial bloom and the turn as the window falls.
    for (const f of [
      5575, 5578, 5579, 5626, 6049, 6050, 6056, 6106, 6111, 6213, 6231, 6266, 6325, 6326, 6338, 6342,
    ]) {
      sample(f / 60)
      cameraTransform(camera, skyCamera(f / 60), 16 / 9)
      for (const actor of [hero, red]) {
        const face = actor.sockets.head.getWorldPosition(new Vector3()).project(camera)
        if (Math.abs(face.x) > 1.05 || Math.abs(face.y) > 1.05) continue
        const gap = clothClearance(camera, actor, 'head')
        assert.ok(gap > 0.155, actor.role + ' face at frame ' + f + ' · ' + gap)
      }
    }
    for (const [j, item] of relics.entries()) {
      if (item.socket === 'head') continue
      for (const count of [0.251, 0.5, 0.715]) {
        const s = firstPulse + (j + count) / 3.2
        sample(s)
        cameraTransform(camera, skyCamera(s), 16 / 9)
        const gap = clothClearance(camera, hero, item.socket)
        assert.ok(gap > 0.045, item.id + ' hidden by cloth at ' + s + ' · ' + gap)

        // The face and prop art are both flat. Check the actual drawn points
        // in screen space, independent of which one is nearer the camera.
        const ink = hero.held.get(item.socket)!.body.children[0] as Mesh
        ink.updateWorldMatrix(true, false)
        const points = ink.geometry.getAttribute('position')
        const mv = new Matrix4().multiplyMatrices(camera.matrixWorldInverse, ink.matrixWorld)
        for (const actor of [hero, red]) {
          const head = actor.sockets.head
            .getWorldPosition(new Vector3())
            .applyMatrix4(camera.matrixWorldInverse)
          const radius =
            (-540 *
              camera.projectionMatrix.elements[5] *
              0.224 *
              actor.body.scale.y *
              proportions[actor.role].scale) /
            head.z
          head.applyMatrix4(camera.projectionMatrix)
          let distance = Infinity
          for (let i = 0; i < points.count; i++) {
            vertex
              .fromBufferAttribute(points, i)
              .setZ(0)
              .applyMatrix4(mv)
              .applyMatrix4(camera.projectionMatrix)
            distance = Math.min(
              distance,
              Math.hypot((vertex.x - head.x) * 960, (vertex.y - head.y) * 540),
            )
          }
          assert.ok(distance > radius + 8, item.id + ' touched ' + actor.role + ' face at ' + s)
        }
      }
    }
    // A pin briefly aligns with the knot in projection on each pass.
    // The entire ribbon must keep its cross-section through this turn.
    for (const [label, frame] of [
      ['Pip · left corner', 6339],
      ['Pip · right corner', 6371],
    ] as const) {
      const mesh = d.b.leads.getObjectByName(label) as Mesh
      const grid = mesh.geometry.getAttribute('position')
      const before = new Vector3(),
        previous = new Float32Array(3 * grid.count)
      for (let tick = -8; tick <= 8; tick++) {
        sample((frame + tick / 4) / 60)
        assert.ok(mesh.visible)
        let step = 0
        for (let i = 0; i < grid.count; i++) {
          vertex.fromBufferAttribute(grid, i)
          step = Math.max(step, vertex.distanceToSquared(before.fromArray(previous, i * 3)))
          vertex.toArray(previous, i * 3)
        }
        if (tick !== -8)
          assert.ok(
            step < 0.115 ** 2,
            label + ' flipped at ' + (frame + tick / 4) + ' · ' + Math.sqrt(step),
          )
      }
    }
    const landed = sample(107)
    assert.equal(landed.length, 2)
    assert.equal(hero.held.size, 0)
    const target = makeRelic('black-crown')
    target.animate(0, 0.279)
    assert.deepEqual(
      crownInk(),
      (target.body.children[0] as Mesh).geometry.getAttribute('position').array,
    )
    target.dispose()
    for (const role of roles) {
      const owner = role === 'hero' ? hero : red
      const f = performer(role)
      const wardrobe = dress(f, makeTake(role, role === 'hero' ? homeLead : rivalTrack, 0.017))
      wardrobe.seek(0)
      const actual = owner.body.getObjectByName('Wind simulation')!.children
      for (const [j, target] of wardrobe.group.children.entries())
        assert.deepEqual(
          (actual[j] as Mesh).geometry.getAttribute('position').array,
          (target as Mesh).geometry.getAttribute('position').array,
        )
      wardrobe.dispose()
      f.dispose()
    }
    assert.deepEqual(sample(102.417), saved)
    assert.deepEqual(sample(88), hold)
  } finally {
    dispose()
  }
})

// The orbit starts before the lens has finished pulling out. Project the heads
// through the moving camera, including the roll and the active letterbox.
test('all 36 running echoes enter once and clear Pip through the bank', (t) => {
  const panel = makeWindowCat()
  t.after(() => panel.dispose())
  const ears = panel.body.getObjectByName('Ears')!
  const view = new PerspectiveCamera()
  const axis = new Vector3(0, 0, 1)
  const count = skyChorus(firstPulse).count
  assert.equal(count, 36)
  const last = Array.from({ length: count }, () => new Vector3())
  const starts = Array(count).fill(0)
  const active = Array(count).fill(false)
  const hz = 240
  for (let tick = firstPulse * hz; tick <= (firstPulse + 12 / 3.2) * hz; tick++) {
    const s = tick / hz
    cameraTransform(view, skyCamera(s), 16 / 9)
    const bar = 540 * (1 - 2 * apertureAt(s * 60))
    const { runner } = skyChorus(s)
    const pane = skyPane(s)
    panel.body.position.set(...pane.position)
    panel.body.scale.setScalar(pane.scale)
    panel.body.rotation.z = pane.roll
    panel.pose(pane.clock, pane.free, pane.tap)
    const pip = ears
      .getWorldPosition(new Vector3())
      .project(view)
      .multiply(new Vector3(960, 540, 0))
    for (let i = 0; i < count; i++) {
      const { x, y, z, scale, phase, roll } = runner(i)
      const visible = scale > 0.0009
      if (visible && !active[i]) starts[i]++
      active[i] = visible
      const head = samplePose('hero', 'run', phase)
        .head.multiplyScalar(scale)
        .applyAxisAngle(axis, roll)
        .add(new Vector3(x, y, z))
        .applyMatrix4(view.matrixWorldInverse)
      const radius = (-0.224 * scale * 540 * view.projectionMatrix.elements[5]) / head.z
      head.applyMatrix4(view.projectionMatrix)
      head.set(head.x * 960, head.y * 540, 0)
      if (visible) {
        assert.ok(
          Math.abs(head.x) + radius < 936 && Math.abs(head.y) + radius < bar - 24,
          'echo ' + i + ' clipped at frame ' + tick / 4,
        )
        assert.ok(head.distanceTo(last[i]) < 11, 'echo ' + i + ' jumped at frame ' + tick / 4)
        assert.ok(head.distanceTo(pip) > radius + 80, 'echo ' + i + ' crossed Pip at ' + tick / 4)
      }
      last[i].copy(head)
    }
  }
  assert.ok(starts.every((n) => n === 1))
  assert.ok(!active.some(Boolean))
})
