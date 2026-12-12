import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  PerspectiveCamera,
  Box3,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Triangle,
  Vector3,
} from 'three'
import { frontage } from './frontage'
import type { StairField } from '../src/battle/ironwork'
import { highBlue, clasp, poseForContact } from '../src/action/intercepts'
import { home, peak, type Stage } from '../src/action/stage'
import { streetCamera } from '../src/action/street-camera'
import { stageLights } from '../src/action/street-gear'
import { streetPosition } from '../src/action/street-motion'
import { windowAngles } from '../src/action/window-duet'
import { performer, type Performer } from '../src/battle/company'
import { makeLandings, echoCounter, deckFlex, decks } from '../src/battle/landings'
import { makeWindowCat } from '../src/battle/miniatures'
import { readProject } from '../src/studio/project'
import { cameraTransform } from '../src/studio/rig'

// The real animated welds, including the sliding rails nested under the
// service step. Work in each beam's rigid local axes with metre distances.
const unit = new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5))
function members() {
  const rig = makeLandings()
  const bits: {
    mesh: InstancedMesh
    index: number
    bounds: Box3
    box: Box3
    inverse: Matrix4
    tag: string
  }[] = []
  rig.root.traverse((node) => {
    if (node instanceof InstancedMesh)
      for (let i = 0; i < node.count; i++)
        bits.push({
          mesh: node,
          index: i,
          bounds: new Box3(),
          box: new Box3(),
          inverse: new Matrix4(),
          tag: node.name + ' ' + i,
        })
  })
  const part = new Matrix4(),
    half = new Vector3()
  function at(sec: number) {
    rig.pose(sec)
    rig.root.updateMatrixWorld(true)
    for (const { mesh, index, bounds, box, inverse } of bits) {
      if (!mesh.visible) {
        bounds.makeEmpty()
        continue
      }
      mesh.getMatrixAt(index, part)
      part.premultiply(mesh.matrixWorld)
      bounds.copy(unit).applyMatrix4(part)
      half.setFromMatrixScale(part).multiplyScalar(0.5)
      box.max.copy(half)
      box.min.copy(half).negate()
      inverse.extractRotation(part).copyPosition(part).invert()
    }
    return bits
  }
  return { at, dispose: rig.dispose }
}
type Members = ReturnType<ReturnType<typeof members>['at']>

function rehearsal() {
  const hero = performer('hero'),
    blue = performer('blue')
  const leads = new Group()
  const cleanup: (() => void)[] = []
  leads.add(hero.body, blue.body)
  blue.wardrobe(['blue-hour', 'afterimage'])
  const props = stageLights(
    {
      b: { leads },
      m: { roof: () => 1.493 },
      temp: new Group(),
      ends: (fn: () => void) => cleanup.push(fn),
      spark: () => () => {},
    } as unknown as Stage,
    hero,
    hero,
    hero,
  )
  function seek(sec: number) {
    const shot = streetPosition(sec),
      t = shot.t,
      b = highBlue(t)
    poseForContact(hero, t, shot)
    blue.body.visible = !!b.visible
    if (b.visible) {
      poseForContact(blue, t, b)
      const [, front, back] = windowAngles(t)
      blue.present('right', front, 0.467, -0.119)
      blue.present('left', back, 0.583, 0.117)
      if (Math.abs(t - echoCounter) < 0.235) clasp(hero, blue, 7, t)
    }
    props(t)
    leads.updateMatrixWorld(true)
  }
  function dispose() {
    for (const f of cleanup) f()
    hero.dispose()
    blue.dispose()
  }
  return { hero, blue, leads, seek, dispose }
}
type Report = (tag: string, member: string, distance: number) => void

// Check the round head and every tapered stroke from the cel, including
// the four curved segments through each elbow and knee.
function body(actor: Performer, set: Members, report: Report, iron: StairField) {
  const rig = actor.body
  const head = rig.getObjectByName('Head')!,
    limbs = rig.getObjectByName('Limbs') as InstancedMesh
  const bounds = new Box3(),
    v = new Vector3(),
    p = new Vector3(),
    q = new Vector3()
  function stroke(label: string, a: Vector3, b: Vector3, r: number, s: number) {
    // The thin stationary rails belong to the facade, not the moving
    // platforms. Cover the entire bent limb including its caps, at half
    // a field cell or less. A centre-only check misses Blue's outer wrist.
    const steps = Math.max(1, Math.ceil(a.distanceTo(b) * 64))
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      v.lerpVectors(a, b, u)
      const radius = r + u * (s - r)
      const gap = v.z - iron.depth(v.x, v.y) - radius
      if (gap < 0.012) report(actor.role + ' ' + label, 'facade railing', gap)
    }
    bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByScalar(Math.max(r, s))
    for (const m of set) {
      if (!m.bounds.intersectsBox(bounds)) continue
      p.copy(a).applyMatrix4(m.inverse)
      q.copy(b).applyMatrix4(m.inverse)
      // Distance to a convex solid minus a linearly varying radius is
      // convex along each stroke. Include both end caps explicitly.
      const gap = (u: number) => m.box.distanceToPoint(v.lerpVectors(p, q, u)) - (r + (s - r) * u)
      let lo = 0,
        hi = 1
      for (let j = 0; j < 20; j++) {
        const d = (hi - lo) / 3
        if (gap(lo + d) < gap(hi - d)) hi -= d
        else lo += d
      }
      const dist = Math.min(gap(0), gap(1), gap((lo + hi) / 2))
      if (dist < -0.00001) report(actor.role + ' ' + label, m.tag, dist)
    }
  }
  const centre = new Vector3().setFromMatrixPosition(head.matrixWorld),
    radius = head.getWorldScale(new Vector3()).x
  stroke('head', centre, centre, radius, radius)
  const m = new Matrix4(),
    c = new Color(),
    a = new Vector3(),
    b = new Vector3()
  for (let n = 0; n < limbs.count; n++) {
    limbs.getMatrixAt(n, m)
    limbs.getColorAt(n, c)
    m.premultiply(limbs.matrixWorld)
    const scale = v.setFromMatrixColumn(m, 0).length()
    a.set(0, -0.5, 0).applyMatrix4(m)
    b.set(0, 0.5, 0).applyMatrix4(m)
    stroke('stroke ' + n, a, b, scale * c.r, scale * c.b)
  }
}

// The enamel shader flattens each painted triangle onto its local XY
// plane. Mirror that projection before testing the moving steel.
function ink(mesh: Mesh, set: Members, report: Report, iron: StairField) {
  const g = mesh.geometry,
    xy = g.attributes.position
  if (!g.boundingBox) g.computeBoundingBox()
  const bounds = g.boundingBox!.clone()
  bounds.min.z = bounds.max.z = 0
  // Probe the whole print rectangle, so the narrow end of a rail can
  // never sit between the widely spaced vertices of a long straight edge.
  const point = new Vector3()
  const w = Math.ceil((bounds.max.x - bounds.min.x) * 64) || 1
  const h = Math.ceil((bounds.max.y - bounds.min.y) * 64) || 1
  for (let i = 0; i <= w; i++)
    for (let j = 0; j <= h; j++) {
      point
        .set(
          bounds.min.x + ((bounds.max.x - bounds.min.x) * i) / w,
          bounds.min.y + ((bounds.max.y - bounds.min.y) * j) / h,
          0,
        )
        .applyMatrix4(mesh.matrixWorld)
      const gap = point.z - iron.depth(point.x, point.y)
      if (gap < 0.047) report(mesh.name, 'facade railing', gap)
    }
  bounds.applyMatrix4(mesh.matrixWorld)
  const m = new Matrix4(),
    tri = new Triangle()
  const vertex = (k: number, v: Vector3) => v.set(xy.getX(k), xy.getY(k), 0).applyMatrix4(m)
  for (const beam of set) {
    if (!bounds.intersectsBox(beam.bounds)) continue
    m.multiplyMatrices(beam.inverse, mesh.matrixWorld)
    const indices = g.index!.array
    for (let k = 0; k < indices.length; k += 3) {
      vertex(indices[k], tri.a)
      vertex(indices[k + 1], tri.b)
      vertex(indices[k + 2], tri.c)
      if (beam.box.intersectsTriangle(tri)) {
        report(mesh.name, beam.tag, 0)
        break
      }
    }
  }
}
test('every drawn joint and prop clears the static railings and moving platforms at 120 Hz', (t) => {
  const rig = rehearsal(),
    set = members(),
    { iron, facade } = frontage()
  t.after(() => {
    facade.dispose()
    rig.dispose()
    set.dispose()
  })
  const seen = new Set<string>()
  let blueSamples = 0
  for (let frame = 47 * 120; frame <= 53.4 * 120; frame++) {
    const sec = frame / 120
    rig.seek(sec)
    const parts = set.at(sec)
    const report: Report = (tag, beam, distance) => {
      const depth = distance < 0 ? ' by ' + (-distance * 1000).toFixed(3) + ' mm' : ''
      assert.fail(tag + ' crosses ' + beam + depth + ' at F' + frame / 2)
    }
    for (const actor of [rig.hero, rig.blue]) if (actor.body.visible) body(actor, parts, report, iron)
    if (rig.blue.body.visible) blueSamples++
    rig.leads.traverseVisible((node) => {
      if (node instanceof Mesh && node.parent?.userData.relic) {
        seen.add(node.parent.userData.relic)
        ink(node, parts, report, iron)
      }
    })
  }
  assert.ok(blueSamples > 400)
  assert.deepEqual(seen, new Set(['express', 'rush-hour', 'afterimage', 'blue-hour']))
})

test('the palm plants ahead of the tucked foot and follows the grating until takeoff', (t) => {
  const rig = rehearsal()
  t.after(rig.dispose)
  const contact = new Vector3(),
    target = new Vector3()
  const bay = decks[2]
  let on = 0
  for (let n = Math.ceil(52.56 * 480); n <= 52.78 * 480; n++) {
    const sec = n / 480
    rig.seek(sec)
    const p = streetPosition(sec)
    const wrist = rig.hero.sockets.right.getWorldPosition(contact)
    target.set(-7.247 + 0.554, bay.y + deckFlex(p.t, 2) + 0.063, 5.092)
    assert.ok(wrist.distanceTo(target) < 0.00001, 'sliding palm at ' + n / 8)
    assert.ok(wrist.x > rig.hero.toe(0).x + 0.265)
    assert.ok(wrist.z > bay.back && wrist.z < bay.front)
    assert.ok(wrist.x > bay.x - bay.w / 2 && wrist.x < bay.x + bay.w / 2)
    on++
  }
  assert.ok(on >= 104)
})

test('the approach leaves room around Pip’s face before the hero turns', (t) => {
  const rig = rehearsal(),
    cat = makeWindowCat(),
    camera = new PerspectiveCamera()
  t.after(() => {
    rig.dispose()
    cat.dispose()
  })
  const lens = streetCamera(
    readProject(
      JSON.parse(readFileSync(new URL('../public/shots/arrival.json', import.meta.url), 'utf8')),
    ),
  )
  cat.body.position.set(...home)
  const ears = cat.body.getObjectByName('Ears')!
  const area = new Box3(),
    v = new Vector3()
  const px = new Vector3(960, 540, 0)
  const transform = new Matrix4()
  const tri = new Triangle()
  // Project directly from the real drawings. The camera travels around
  // the ironwork and there is a full metre between the two action planes.
  for (let frame = 49.5 * 120; frame <= 51.4 * 120; frame++) {
    const sec = frame / 120
    rig.seek(sec)
    cat.pose(sec, 0, peak(sec, 50.741, 0.267))
    cat.body.updateMatrixWorld(true)
    cameraTransform(camera, lens(sec), 16 / 9)
    transform.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    area.makeEmpty()
    ears.traverseVisible((n) => {
      if (!(n instanceof Mesh)) return
      const points = n.geometry.attributes.position
      for (let i = 0; i < points.count; i++) {
        v.fromBufferAttribute(points, i).applyMatrix4(n.matrixWorld).applyMatrix4(transform).multiply(px)
        area.expandByPoint(v)
      }
    })
    assert.ok(!area.isEmpty())
    area.expandByScalar(22)
    const mesh = rig.hero.sockets.right.children[0].children[0] as Mesh
    assert.equal(mesh.parent!.userData.relic, 'rush-hour')
    const g = mesh.geometry,
      xy = g.attributes.position
    transform.multiply(mesh.matrixWorld)
    const vertex = (k: number, out: Vector3) =>
      out.set(xy.getX(k), xy.getY(k), 0).applyMatrix4(transform).multiply(px)
    const idx = g.index!.array
    for (let j = 0; j < idx.length; j += 3) {
      vertex(idx[j], tri.a)
      vertex(idx[j + 1], tri.b)
      vertex(idx[j + 2], tri.c)
      assert.ok(!area.intersectsTriangle(tri), 'Pip obscured at F' + frame / 2)
    }
  }
})
