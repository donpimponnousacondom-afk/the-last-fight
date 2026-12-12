import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { Group, PerspectiveCamera, Vector3, type Mesh, type Object3D } from 'three'
import { readProject } from '../src/studio/project'
import { cameraTransform } from '../src/studio/rig'
import { streetCamera } from '../src/action/street-camera'
import { performer } from '../src/battle/company'
import type { Board } from '../src/battle/panel-renderer'
import { atFrame } from '../src/battle/story'
import { attend, clasp, clashTimes, curbGuard, highBlue, roofRunner } from '../src/action/intercepts'
import { stage } from '../src/action/stage'
import { stageLights } from '../src/action/street-gear'
import { streetInk } from '../src/action/street-ink'
import { rushBeat, streetFabric, streetPosition } from '../src/action/street-motion'
import { windowAngles } from '../src/action/window-duet'

function rehearsal() {
  const d = stage(
    {
      scene: new Group(),
      leads: new Group(),
      marks: { group: new Group(), flare() {}, shade: () => new Group() },
      model: { roof: () => 1.493 },
    } as unknown as Board,
    atFrame(1800),
  )
  const hero = performer('hero'),
    yellow = performer('yellow'),
    blue = performer('blue')
  const brushes = clashTimes.map((_, i) => {
    const n = d.temp.children.length
    const draw = streetInk(d, i, 0x61cbff)
    return { draw, ribbons: d.temp.children.slice(n) as Mesh[] }
  })
  const dispose = () => {
    d.dispose()
    hero.dispose()
    yellow.dispose()
    blue.dispose()
  }
  return { d, hero, yellow, blue, brushes, dispose }
}

const vertex = (mesh: Mesh, index = 1) =>
  new Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'), index)

test('each street stroke meets the animated wrist or shoe through the contact hold, including fractional shutter samples', (t) => {
  const { d, hero, yellow, blue, brushes, dispose } = rehearsal()
  t.after(dispose)
  for (const [i, at] of clashTimes.entries()) {
    if (i === 6) continue
    const { draw, ribbons } = brushes[i]
    if (i === 3) {
      assert.equal(ribbons.length, 0, 'the tight roof handoff should stay clear')
      continue
    }
    const [mesh] = ribbons
    const other = i === 7 ? blue : yellow
    let count = 0
    for (let n = -178; n < 93; n++) {
      const s = at + n / (60 * 17)
      draw(s)
      if (!mesh.visible) continue
      count++
      const p = streetPosition(s),
        key = streetFabric(s - 15)
      d.begin(s)
      attend(d, hero, { ...p, key })
      if (i < 3) attend(d, other, curbGuard(s, i))
      if (i === 4) {
        const captain = roofRunner(p.t, 0, d.m.roof(4, p.t))
        if (p.t >= at) captain.key = { action: 'fall', phase: 0 }
        attend(d, other, captain)
      }
      if (i === 7) attend(d, other, highBlue(p.t))
      clasp(hero, other, i, p.t)
      const actual =
        i === 5 ? hero.toe(0) : hero.sockets[i === 1 ? 'left' : 'right'].getWorldPosition(new Vector3())
      const drift = vertex(mesh).distanceTo(actual)
      assert.ok(drift < 0.001, 'contact ' + i + ' drifted ' + drift + ' m at ' + s)
      assert.ok(vertex(mesh, 0).distanceTo(vertex(mesh)) < 0.215)
    }
    assert.ok(count >= 100)
    for (const s of [at - 0.22, at + 0.096]) {
      draw(s)
      assert.equal(mesh.visible, false)
    }
  }
})

// The cel material projects each layer from the XY plane. Use the actual
// animated hierarchy and measure its farthest visible outline point.
function drawnTip(item: Object3D) {
  const xy = (item.children[0] as Mesh).geometry.getAttribute('position')
  let j = 0
  for (let i = 1; i < xy.count; i++) if (xy.getX(i) > xy.getX(j)) j = i
  return item.localToWorld(new Vector3(xy.getX(j), xy.getY(j), 0))
}

test('Blue passes overhead while the warm trace follows the separate release through the grating', (t) => {
  const { d, hero, yellow, blue, brushes, dispose } = rehearsal()
  t.after(dispose)
  const {
    draw,
    ribbons: [upper, lower],
  } = brushes[6]
  const project = readProject(
    JSON.parse(readFileSync(new URL('../public/shots/arrival.json', import.meta.url), 'utf8')),
  )
  const camera = new PerspectiveCamera()
  const lens = streetCamera(project)
  const pixels = (v: Vector3) => v.project(camera).multiply(new Vector3(960, 540, 0))
  const prop = blue.equip('blue-hour')
  const gear = stageLights(d, hero, yellow, yellow)
  const from = (sec: number) => {
    const now = rushBeat(sec)
    d.begin(sec)
    attend(d, blue, highBlue(now))
    blue.present('right', windowAngles(now)[1], 0.467, -0.119)
    gear(now)
  }
  let cold = 0,
    hot = 0
  for (let n = 3125 * 8; n <= 3164 * 8; n++) {
    const s = n / 480
    draw(s)
    from(s)
    cameraTransform(camera, lens(s), 16 / 9)
    attend(d, hero, streetPosition(s))
    const face = hero.sockets.head
    const centre = pixels(face.getWorldPosition(new Vector3()))
    const rim = pixels(face.localToWorld(new Vector3(0, 0.224, 0))).distanceTo(centre)
    if (upper.visible) {
      cold++
      const delta = vertex(upper).distanceTo(drawnTip(prop.body))
      assert.ok(delta < 0.001, 'silver tip drift ' + delta + ' at ' + s)
      const xy = upper.geometry.getAttribute('position')
      const screen = Array.from({ length: xy.count }, (_, i) => pixels(vertex(upper, i)))
      for (const point of screen) {
        const gap = point.y - centre.y - rim
        assert.ok(gap > 24, 'silver streak crowds the duck at ' + s)
      }
      // A folded ribbon doubled back on itself and produced dark dots at
      // frames 3156 and 3160. Allow only sub-pixel rounding at hitstop.
      const ix = upper.geometry.getIndex()!
      for (let i = 0; i < ix.count; i += 3) {
        const a = screen[ix.getX(i)],
          b = screen[ix.getX(i + 1)],
          c = screen[ix.getX(i + 2)]
        const signed = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
        assert.ok(signed < 0.1, 'silver triangle reversed at ' + s)
      }
    }
    if (lower.visible) {
      hot++
      assert.ok(n / 8 >= 3145 && n / 8 < 3158)
      const released = d.b.leads.children.find((c) => c.userData.relic === 'rush-hour')
      assert.ok(released)
      assert.ok(vertex(lower).distanceTo(drawnTip(released)) < 0.001)
      const xy = lower.geometry.getAttribute('position')
      for (let i = 0; i < xy.count; i++) {
        const gap = pixels(vertex(lower, i)).distanceTo(centre) - rim
        assert.ok(gap > 8, 'falling print overlaps the head at ' + s)
      }
      const travel = pixels(vertex(lower)).sub(pixels(vertex(lower, xy.count - 1)))
      assert.ok(-travel.y > Math.abs(travel.x), 'the falling trace must read vertically')
    }
  }
  assert.ok(cold > 210 && hot > 72)
})

test('the paths rewind exactly, clear after the exchanges and release geometry and materials with the shot', (t) => {
  const { d, brushes, dispose } = rehearsal()
  t.after(() => {
    if (d.temp.parent) dispose()
  })
  const all = brushes.flatMap((b) => b.ribbons)
  const scene = (f: number) => {
    for (const b of brushes) b.draw(f / 60)
    return all.filter((m) => m.visible).map((m) => Array.from(m.geometry.getAttribute('position').array))
  }
  const times = [1917, 1942, 1969, 2507, 2780.25, 3135, 3150, 3184.75]
  const first = times.map(scene)
  assert.ok(first.every((sample) => sample.length))
  assert.equal(first[6].length, 2)
  assert.deepEqual(scene(3230), [])
  for (let i = times.length - 1; i >= 0; i--) assert.deepEqual(scene(times[i]), first[i])
  let released = 0
  for (const mesh of all)
    for (const asset of [mesh.material, mesh.geometry].flat()) {
      asset.addEventListener('dispose', () => released++)
    }
  dispose()
  assert.equal(released, 2 * all.length)
  assert.equal(d.temp.parent, null)
})
