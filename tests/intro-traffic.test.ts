import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { introTraffic } from '../src/action/intro-traffic'
import { platformShots } from '../src/action/platform'
import type { Stage } from '../src/action/stage'
import { streetEdges } from '../src/diorama/construction.js'
import { cars, sampleActor, type CastEdits } from '../src/studio/cast'
import { readProject } from '../src/studio/project'
import { newActorTrack } from '../src/studio/tracks'

const p = readProject(JSON.parse(readFileSync('public/shots/arrival.json', 'utf8')))

test('opening orbit keeps intact moving traffic inside the four street clipping planes', () => {
  const start = new Map<string, number>()
  const last = new Map<string, number>()
  let samples = 0
  function tick(frame: number, fps: number, edits: CastEdits) {
    // Conservative extents of the painted shells including bumpers and mirrors.
    // Headlamp pools and soft contact shadows are allowed to end at the kerb.
    const lane: { id: string; x: number; z: number; dx: number; dz: number }[] = []
    for (const actor of cars) {
      const { id, x, z, yaw, visible } = sampleActor(actor, frame, fps, edits)
      if (!visible) continue
      const c = Math.abs(Math.cos(yaw))
      const s = Math.abs(Math.sin(yaw))
      const dx = 2.43 * c + 1.12 * s
      const dz = 2.43 * s + 1.12 * c
      const edges = streetEdges.map(({ normal, constant }) => {
        const range = dx * Math.abs(normal.x) + dz * Math.abs(normal.z)
        const d = x * normal.x + z * normal.z + constant
        return { near: d - range, far: d + range }
      })
      if (edges.some((edge) => edge.far < 0)) continue
      assert.ok(
        edges.every((edge) => edge.near > 0.25),
        `${id} sliced at ${frame / fps}s`,
      )
      for (const other of lane) {
        const gapX = Math.abs(x - other.x) - dx - other.dx
        const gapZ = Math.abs(z - other.z) - dz - other.dz
        assert.ok(Math.max(gapX, gapZ) > 0.25, `${id} overlaps ${other.id} at ${frame / fps}s`)
      }
      lane.push({ id, x, z, dx, dz })
      if (!start.has(id)) start.set(id, x)
      last.set(id, x)
    }
    assert.equal(lane.length, 9)
    samples++
  }
  const play = platformShots(
    {
      n: 1,
      m: { stage: { tick, reverseAngle() {}, character: { matchSwatches() {} } } },
      b: { aim() {} },
    } as unknown as Stage,
    p,
  )
  for (let i = 0; i < 15 * 240; i++) play(0, 0, i / 240)
  assert.equal(samples, 15 * 240)
  assert.ok(last.get('car-01')! - start.get('car-01')! > 5)
  assert.ok(last.get('car-02')! - start.get('car-02')! > 9)
})

test('opening traffic respects explicit direction and leaves studio and train tracks intact', () => {
  const edits: CastEdits = { ...p.edits, 'car-01': { ...newActorTrack(), phase: 0.75 } }
  const original = structuredClone(edits)
  const frame = introTraffic(edits, 4.14)
  for (const id of Object.keys(edits)) assert.equal(frame[id], edits[id])
  introTraffic(edits, 1)
  assert.deepEqual(introTraffic(edits, 4.14), frame)
  assert.deepEqual(edits, original)
})
