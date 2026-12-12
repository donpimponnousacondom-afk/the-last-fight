import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3, type Mesh, type ShaderMaterial, type WebGLRenderer } from 'three'
import type { CameraPose } from '../src/studio/tracks'
import { beats } from '../src/action/review'
import { apertureAt, breakAge, exposureAngle } from '../src/action/frame'
import { answerMark } from '../src/action/sky'
import { events, filmHit, makeShock } from '../src/action/aftershock'
import { focusTravel, lensWeights, optics } from '../src/battle/lens'
import { readProject } from '../src/studio/project'
import { cameraTransform } from '../src/studio/rig'
import { streetCamera } from '../src/action/street-camera'
import { railCamera } from '../src/action/rail-camera'
import { orbitCamera, release, stopZ, turnEnd, turnStart } from '../src/action/orbit'
import { echoCamera } from '../src/action/last-echo'
import { rivalCamera } from '../src/action/rival-motion'
import { skyCamera, burstAt } from '../src/action/sky-motion'
import { homeCamera, homePaw, homePose, homeLead, lastHits, lastTap } from '../src/action/home'
import { fps, length, titleStart } from '../src/battle/story'
import { crossPose } from '../src/action/crossing'
import { performer } from '../src/battle/company'
import { dress } from '../src/silk/surface'
import { makeTake } from '../src/silk/solve'
import { makeWindowCat } from '../src/battle/miniatures'
import { home, peak, road } from '../src/action/stage'
import { drawing } from '../src/action/motion'

const project = readProject(JSON.parse(readFileSync('public/shots/arrival.json', 'utf8')))
const rail = railCamera(project),
  street = streetCamera(project)
const burst = turnStart + release
function shot(s: number): CameraPose {
  if (s < 30) return rail(s)
  if (s < turnStart) return street(s)
  if (s < turnEnd) return orbitCamera(s - turnStart)
  if (s < 76) return echoCamera(s - turnEnd)
  if (s < 88) return rivalCamera(s)
  if (s < 107) return skyCamera(s)
  return homeCamera(s - 107)
}
function lens(s: number) {
  const c = new PerspectiveCamera()
  cameraTransform(c, shot(s), 16 / 9)
  return c
}

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b)
const depth = (camera: PerspectiveCamera, p: Vector3) =>
  camera.getWorldDirection(new Vector3()).dot(p.clone().sub(camera.position))

test('each flash belongs to a staged contact and projects into its first exposure', () => {
  const answers = Array.from({ length: 4 }, (_, i) => answerMark(i))
  const marks = new Set([...beats.map((b) => b.time), ...answers.map((b) => b.at)])
  for (const { at, point } of answers) assert.deepEqual(filmHit(at)?.event.at, point.toArray())
  let prev = -1
  for (const e of events) {
    const frame = Math.ceil(fps * e.time)
    assert.ok(
      e.time > prev && frame >= 0 && frame < length && marks.has(e.time),
      'unregistered contact ' + e.time,
    )
    assert.ok(e.strength > 0 && e.strength <= 1)
    assert.ok([0, 1, 2, 3].includes(e.kind))
    assert.equal(e.at.length, 3)
    const p = new Vector3(...e.at).project(lens(frame / fps))
    assert.ok(
      Math.abs(p.x) < 1 && Math.abs(p.z) < 1 && Math.abs(p.y) < 1 - 2 * apertureAt(frame),
      'offscreen event at ' + e.time,
    )
    assert.equal(filmHit(frame / fps)?.event, e)
    prev = e.time
  }
  assert.deepEqual(
    events.filter((e) => e.kind === 2).map((e) => e.time),
    [burst],
  )
})

test('the shutter does not ghost a contact or mix the title with the tabletop', () => {
  assert.equal(titleStart, 7008)
  for (const requested of [0, 45, 180, 360]) {
    assert.equal(exposureAngle(titleStart, requested), 0)
    assert.equal(exposureAngle(titleStart, requested, false), requested)
    for (const f of [0, 3130, 3888, titleStart - 1, titleStart + 1, length - 1])
      assert.equal(exposureAngle(f, requested), requested)
    for (const e of events) {
      const f = Math.ceil(e.time * fps - 1e-7)
      assert.ok(f - 1 + exposureAngle(f - 1, requested) / 720 < e.time * fps)
      assert.equal(exposureAngle(f, requested), 0)
      for (let j = 1; j <= 11; j++) {
        const angle = exposureAngle(f + j, requested)
        assert.ok(angle <= requested && angle >= exposureAngle(f + j - 1, requested))
      }
      assert.equal(exposureAngle(f + 11, requested), requested)
    }
  }
})

test('no hit on the missed crossovers, finger spark or quiet taps', () => {
  const quiet = [
    50.741,
    56.337,
    64.403,
    71.58,
    91.376,
    91.611,
    104.892,
    107.297,
    107 + lastHits[1],
    107 + lastTap,
  ]
  for (const at of quiet)
    for (let i = -12; i <= 12; i++)
      assert.equal(filmHit(at + i / 240), undefined, 'false hit near ' + at)
  assert.equal(filmHit(length / fps), undefined)
})

test('subframe flash and colour separation decay once and survive a reverse seek', () => {
  for (const event of events) {
    const t = event.time
    assert.equal(filmHit(t - 1e-7), undefined)
    const first = filmHit(t)!
    assert.equal(first.event, event)
    assert.equal(first.gain, event.strength)
    assert.equal(first.flash, 1)
    if (event.strength <= 0.4) assert.equal(first.split, 0)
    if (event.strength >= 0.9) assert.equal(first.split, 1)
    let previous = first
    for (let j = 1; j <= 480; j++) {
      const now = filmHit(t + j / 480)
      if (!now || now.event !== event) break
      for (const field of ['gain', 'split', 'flash'] as const) {
        assert.ok(now[field] >= 0 && now[field] <= previous[field], field + ' rose after ' + t)
      }
      if (j >= 24) close(now.split, 0)
      if (j >= (event.kind === 2 ? 45 : 25)) close(now.flash, 0)
      previous = now
    }
    assert.ok(previous.gain < 0.002, 'abrupt end at ' + t)
    assert.deepEqual(filmHit(t), first)
  }
  for (const t of [41.814, burst, burstAt, 107 + lastHits[7]]) {
    const f = Math.ceil(t * fps)
    const samples = Array.from({ length: 7 }, (_, i) => filmHit((f + i) / fps)!)
    const coloured = samples.filter((h) => h.split > 1e-7)
    assert.ok(coloured.length >= 2 && coloured.length <= 3, 'split window at ' + t)
    assert.equal(samples[5].flash > 0, t === burst)
    assert.equal(samples[6].flash, 0)
    assert.ok(samples[6].gain > 0)
  }
})

// A data sink records the proposed material inputs only. No drawing context,
// renderer, shader compiler or framebuffer is required.
test('under-ink light and the final pass share a projected centre, with only one negative', () => {
  const send = makeShock()
  function inputs(s: number, c: PerspectiveCamera, underInk = false) {
    let reads = 0
    const calls: { underInk: boolean; x: number; y: number; gain: number; flash: number }[] = []
    const sink = {
      domElement: { width: 1920, height: 1080 },
      copyFramebufferToTexture() {
        reads++
      },
      render(plane: Mesh) {
        const u = (plane.material as ShaderMaterial).uniforms
        calls.push({
          underInk: u.stock.value,
          x: u.centre.value.x,
          y: u.centre.value.y,
          gain: u.gain.value,
          flash: u.flash.value,
        })
      },
    } as unknown as WebGLRenderer
    send(sink, c, s * fps, underInk)
    assert.equal(reads, calls.length)
    assert.ok(reads <= 1)
    return calls[0]
  }
  for (const time of [107 + lastHits[7], burst, 41.814]) {
    const s = Math.ceil(time * fps) / fps,
      c = lens(s)
    const mark = filmHit(s)!
    const centre = new Vector3(...mark.event.at).project(c)
    const top = inputs(s, c)
    close(top.x, (1 + centre.x) / 2)
    close(top.y, (1 + centre.y) / 2)
    close(top.gain, mark.gain)
    assert.equal(top.underInk, false)
    const under = inputs(s, c, true)
    assert.deepEqual(under, { ...top, underInk: true, flash: time === burst ? 0 : mark.flash })
    assert.equal(top.flash, time === burst ? mark.flash : 0)
    // The rays still move across the set at 100ms. The brief exposure
    // must be over, including on the separate pass behind the drawings.
    const late = inputs(s + 0.1, c)
    assert.ok(late.gain > 0)
    assert.equal(late.flash, 0)
    assert.deepEqual(inputs(s + 0.1, c, true), { ...late, underInk: true })
    const reverse = c.clone()
    reverse.rotateY(Math.PI)
    reverse.updateMatrixWorld()
    assert.equal(inputs(s, reverse), undefined)
    assert.deepEqual(inputs(s, c), top)
  }
  assert.equal(inputs(56.337, lens(56.337)), undefined)
})

test('rack focus travels in reciprocal depth and leaves the quiet parts of the shot alone', () => {
  close(focusTravel(2, 8, 0), 2)
  close(focusTravel(2, 8, 0.5), 3.2)
  close(focusTravel(8, 2, 0.75), focusTravel(2, 8, 0.25))
  const c = lens(42)
  const target = new Vector3(...shot(42).target)
  for (const s of [0, 24, 44.1, 56.337, 71.58, 88, 103, 114.208]) {
    assert.equal(optics(s, c, 5, target, target, target), undefined)
  }
  for (const [s, key] of [
    [35, 'roofs'],
    [41.814, 'avenue'],
    [94, 'crown'],
  ] as const) {
    const l = lens(s),
      hero = new Vector3(...shot(s).target)
    const rack = optics(s, l, 5, hero, target, target)!
    assert.equal(lensWeights(s)[key], 1)
    close(rack.focus, depth(l, hero))
    assert.ok(rack.glass.aperture > 0 && rack.primary.aperture === 0)
  }
  let prev = lensWeights(0)
  for (let f = 1; f < length * 4; f++) {
    const w = lensWeights(f / (4 * fps))
    for (const key of Object.keys(w) as (keyof typeof w)[]) {
      assert.ok(w[key] >= 0 && w[key] <= 1 && Math.abs(w[key] - prev[key]) < 0.06, key + ' at ' + f / 4)
    }
    prev = w
  }
})

test('the orbit focuses on the leading wrist while the surrounding company falls out of focus', () => {
  const s = 64.403,
    c = lens(s)
  const key = crossPose(s - turnStart),
    pose = drawing(key, 'hero')
  const [x, y] = key.root!
  const origin = new Vector3(x, y + road, stopZ)
  const hero = pose.hip.clone().lerp(pose.shoulder, 0.5).add(origin)
  const wrist = pose.arms[1].wrist.clone().add(origin)
  const rack = optics(s, c, 6, hero, wrist, new Vector3(...home))!
  assert.equal(lensWeights(s).hand, 1)
  close(rack.focus, depth(c, wrist) - 0.013)
  close(rack.primary.focus, rack.focus)
  close(rack.company.focus, rack.focus)
  assert.ok(rack.focus < depth(c, hero))
  assert.ok(rack.company.aperture > rack.primary.aperture && rack.primary.limit < 2)
  assert.equal(lensWeights(burst + 0.2).hand, 0)
})

test('the final pool of warm light follows Pip as the camera moves past the window', (t) => {
  const pane = makeWindowCat()
  t.after(() => pane.dispose())
  const ears = pane.body.getObjectByName('Ears')!
  const end = 107 + lastTap
  const projected: number[] = []
  for (const s of [50.94, end, 117.7]) {
    const late = s >= end
    if (late) pane.body.position.set(8.032, 0.027, 1.378)
    else pane.body.position.set(...home)
    pane.pose(late ? s - 107 : s, 0, late ? Number(s === end) : peak(s, 50.741, 0.267))
    const c = lens(s),
      cat = ears.getWorldPosition(new Vector3())
    const aim = new Vector3(...shot(s).target)
    const rack = optics(s, c, 5, aim, aim, cat)!
    const uv = cat.clone().project(c)
    const [u, v, h, light] = rack.glass.lamp
    assert.equal(late ? lensWeights(s).last : lensWeights(s).cat, 1)
    close(rack.focus, depth(c, cat))
    close(u, 0.5 + 0.5 * uv.x)
    close(v, 0.5 + 0.5 * uv.y + 0.17 * h)
    close(h, 0.5 / (Math.tan((c.fov * Math.PI) / 360) * rack.focus))
    assert.equal(light, late ? 1 : 0)
    assert.ok(u > 0 && u < 1 && v > 0 && v < 1 && rack.primary.aperture > 0)
    if (late) {
      assert.ok(rack.glass.exposure > 1)
      projected.push(u)
    }
  }
  assert.ok(Math.abs(projected[1] - projected[0]) * 1920 > 10)
})

test('the matte never opens between exchanges and breaks only at the six-tail release', () => {
  let prev = 0
  for (let i = 0; i < burstAt * 120; i++) {
    const bars = apertureAt(i / 2)
    assert.ok(bars >= prev - 1e-8 && bars < 0.13)
    assert.ok((bars - prev) * 1080 < 0.89)
    prev = bars
  }
  for (const s of [40, 51.9, 52.26, 53.113, 54.711, 64.7, 65.834, 70.913])
    close(apertureAt(s * 60), apertureAt(38 * 60))
  close(breakAge(burstAt * 60), 0)
  assert.ok(apertureAt(burstAt * 60) > 0.127)
})

test('both torn streamers clear Pip through every tabletop exchange and the final tap', (t) => {
  const pane = makeWindowCat(),
    hero = performer('hero')
  const ears = pane.body.getObjectByName('Ears')!
  const cloth = dress(hero, makeTake('hero', homeLead, 9.81))
  t.after(() => {
    cloth.dispose()
    hero.dispose()
    pane.dispose()
  })
  const point = new Vector3()
  pane.body.position.set(8.032, 0.027, 1.378)
  for (let n = 0; n < 9.8 * 120; n++) {
    const at = n / 120,
      cam = lens(107 + at),
      state = homePose(at, 'hero')
    pane.pose(at, 0, homePaw(at))
    pane.body.updateMatrixWorld(true)
    let l = Infinity,
      r = -Infinity,
      h = -Infinity,
      low = Infinity
    ears.traverseVisible((node) => {
      const mesh = node as Mesh
      if (!mesh.geometry) return
      const p = mesh.geometry.attributes.position
      for (let j = 0; j < p.count; j++) {
        point.fromBufferAttribute(p, j).applyMatrix4(mesh.matrixWorld).project(cam)
        l = Math.min(l, 960 * point.x)
        r = Math.max(r, 960 * point.x)
        h = Math.max(h, 540 * point.y)
        low = Math.min(low, 540 * point.y)
      }
    })
    assert.ok(h > low + 14 && l < r - 14)
    hero.body.rotation.set(0, state.turn, state.roll, 'YXZ')
    hero.body.position.set(...state.position)
    cloth.seek(at)
    hero.body.updateMatrixWorld(true)
    for (const node of cloth.group.children) {
      const p = (node as Mesh).geometry.attributes.position
      for (let j = 0; j < p.count; j++) {
        point.fromBufferAttribute(p, j).applyMatrix4(node.matrixWorld).project(cam)
        const x = point.x * 960,
          y = point.y * 540
        if (x > l - 6 && x < r + 6 && y < h + 6 && y > low - 6)
          assert.fail('ear covered by a streamer at F' + (6420 + n / 2))
      }
    }
  }
})

test('the crown lands a clean beat before Pip, with the hero at rest and the paw held until the title', () => {
  close((lastTap - lastHits[10]) * fps, 24)
  const pose = (t: number) => homePose(t, 'hero')
  const stopped = pose(lastHits[10])
  const base = drawing(stopped.key)
  for (let f = Math.ceil((107 + lastHits[10]) * fps); f < length - 72; f++) {
    const t = f / fps - 107,
      p = pose(t),
      a = drawing(p.key)
    assert.deepEqual(p.position, stopped.position)
    for (const i of [0, 1]) close(a.legs[i].ankle.distanceTo(base.legs[i].ankle), 0)
    if (t >= lastTap) {
      assert.ok(a.head.x < a.shoulder.x - 0.1 && a.lean < -0.06)
      assert.ok(homePaw(t) > 0.95)
    }
  }
})

test('the reverse orbit looks over both free hems without losing the lead’s face', (t) => {
  const lead = performer('hero')
  const silk = dress(lead, makeTake('hero', crossPose, 11))
  t.after(() => {
    silk.dispose()
    lead.dispose()
  })
  const cam = new PerspectiveCamera()
  const point = new Vector3(),
    view = new Vector3(),
    head = new Vector3()
  const disk = lead.body.getObjectByName('Head')!
  const from = Math.ceil(5.61 * 120),
    to = Math.floor(8.31 * 120)
  let closest = Infinity
  for (let n = from; n <= to; n++) {
    const time = n / 120
    const key = silk.seek(time)
    const [x, y, z] = key.root!
    lead.body.position.set(x, road + y, stopZ + z)
    lead.body.updateMatrixWorld(true)
    cameraTransform(cam, shot(turnStart + time), 16 / 9)
    const centre = disk.getWorldPosition(head).applyMatrix4(cam.matrixWorldInverse)
    const radius = disk.getWorldScale(view).x
    for (const node of silk.group.children) {
      const attr = (node as Mesh).geometry.attributes
      for (let j = 0; j < attr.position.count; j++) {
        // The knot sits on the neck by design. Check the free fabric
        // against the projected disc, after perspective foreshortening.
        if (attr.uv.getX(j) < 0.142) continue
        point
          .fromBufferAttribute(attr.position, j)
          .applyMatrix4(node.matrixWorld)
          .applyMatrix4(cam.matrixWorldInverse)
        if (point.z < centre.z) continue
        const local = centre.z / point.z
        const offset = Math.hypot(point.x * local - centre.x, point.y * local - centre.y)
        const clearance = offset / radius
        assert.ok(clearance > 1.1, 'scarf crosses head at F' + (turnStart * 60 + n / 2))
        closest = Math.min(closest, clearance)
      }
    }
  }
  assert.ok(Number.isFinite(closest))
})
