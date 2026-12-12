import { makePanelRenderer, type Board } from '../battle/panel-renderer'
import { readProject } from '../studio/project'
import { atFrame, length, cues } from '../battle/story'
import { poolFor } from './review'
import { scatter } from './scatter'
import { readMotor } from '../battle/motor'
import { stage, type Play, type Stage } from './stage'
import { platformShots } from './platform'
import { platformDamage } from './platform-damage'
import { rushShots } from './rush'
import { domain } from './domain'
import { duelHits, rivalShots } from './rival'
import { skyShots } from './sky'
import { homeShots } from './home'
import { Chrono } from '../review/chrono'
import { cameraTransform } from '../studio/rig'
import { aftermath } from './aftermath'
import { makeShock } from './aftershock'
import { makeMatte } from './frame'
import type { CameraPose } from '../studio/tracks'

import { clothReading, type ClothReading } from './cloth-check'
export type RecordFrame = ReturnType<Board['render']> & { cloth?: ClothReading }
export type DrawOptions = {
  matte?: boolean
  manual?: CameraPose
  blur?: number
  draft?: boolean
  trace?: number
  impact?: boolean
}
export async function makeShow(canvas: HTMLCanvasElement, progress: (value: number) => void = () => {}) {
  const [b, data, motor] = await Promise.all([
    makePanelRenderer(canvas, progress),
    fetch('/shots/arrival.json')
      .then((r) => r.json())
      .then(readProject),
    fetch('/shots/vehicles.bin')
      .then((r) => r.arrayBuffer())
      .then(readMotor),
  ])
  const contacts = scatter(motor)
  const { glazed, fittings } = b.model.stage.metro
  const station = platformDamage(glazed, fittings, duelHits)
  b.scene.add(contacts.group)
  const bars = makeMatte()
  const shock = makeShock()
  const trails = new Chrono()
  const vehicleTrails = new Chrono()
  let index = -1,
    w = 0,
    mode = false
  let d: Stage | undefined, play: Play | undefined
  let streetMarks: ReturnType<typeof aftermath> | undefined
  let directed: ReturnType<Board['read']>
  // Share the actual rigs, numerical take and motion curves of the cloth
  // test with the live edit. No image sequences or movie textures.
  function pose(frame: number, pixels: number, draft = false, exposure = true) {
    b.finish.exposure = exposure
    const cue = atFrame(frame)
    const cut = cue.index + 1
    const scene = poolFor(cut)
    if (scene !== index || w !== pixels || mode !== draft) {
      d?.dispose()
      d = undefined
      play = undefined
      index = scene
      w = pixels
      mode = draft
      b.preview(draft)
      const head = cues[scene - 1]
      b.start(head.index, w)
      d = stage(b, head)
      play =
        cut < 12
          ? platformShots(d, data)
          : cut <= 18
            ? rushShots(d, data)
            : cut <= 24
              ? domain(d)
              : cut < 29
                ? rivalShots(d, motor)
                : cut < 34
                  ? skyShots(d)
                  : homeShots(d)
      streetMarks = scene >= 12 && scene <= 25 ? aftermath(d) : undefined
    }
    const t = (frame - cue.start) / 60
    d!.begin(frame / 60)
    play!(t, (frame - cue.start) / (cue.end - cue.start), frame / 60)
    streetMarks?.(frame / 60)
    station.pose(frame / 60)
    b.model.street.pose(frame / 60)
    b.model.damage(frame / 60, motor)
    contacts.pose(frame / 60)
    directed = b.read()
    return directed
  }
  function draw(frame: number, pixels: number, options: DrawOptions = {}) {
    if (!(Number.isFinite(frame) && Number.isFinite(pixels) && pixels >= 128 && pixels <= 4096))
      throw Error('Invalid timeline or resolution')
    const n = Math.max(0, Math.min(length - 1, frame))
    const light = options.impact !== false && !options.trace
    pose(n, pixels, options.draft, light)
    vehicleTrails.enabled = trails.enabled = false
    if (options.trace) {
      const frames = []
      for (let j = 3; j > 0; j--)
        for (const direction of [-1, 1]) {
          const f = n + j * options.trace * direction
          if (f >= 0 && f < length) frames.push(f)
        }
      const still = b.camera.clone()
      if (options.manual) cameraTransform(still, options.manual, 16 / 9)
      if (n >= 2000 && n < 2940)
        vehicleTrails.gather(
          b.renderer,
          still,
          pixels,
          Math.round((pixels * 9) / 16),
          frames,
          (f) => {
            pose(f, pixels, options.draft, false)
            return [b.model.bus.body, b.model.traffic.root]
          },
          n,
          true,
        )
      trails.gather(
        b.renderer,
        still,
        pixels,
        Math.round((pixels * 9) / 16),
        frames,
        (f) => {
          pose(f, pixels, options.draft, false)
          return b.model.stage.character.body.visible
            ? [b.model.stage.character.body]
            : [b.actors, b.chorus, b.leads, b.foreground]
        },
        n,
      )
      pose(n, pixels, options.draft, false)
    }
    if (options.manual) {
      const { position, target, fov, roll } = options.manual
      b.aim(position, target, fov, roll, options.blur ?? directed.blur)
    } else if (options.blur !== undefined) {
      const { position, target, fov, roll } = directed.shot
      b.aim(position, target, fov, roll, options.blur)
    }
    if (!light) {
      b.finish.imprint = -1
      contacts.pose(n / 60, 0)
    }
    const result = b.render(
      n / 60,
      () => {
        vehicleTrails.overlay(b.renderer)
        trails.overlay(b.renderer)
      },
      !options.manual && options.blur === undefined && !options.trace,
      light
        ? () => {
            shock(b.renderer, b.camera, n, true)
            if (options.matte !== false) bars(b.renderer, n, true)
          }
        : undefined,
    )
    if (light) shock(b.renderer, b.camera, n)
    if (options.matte !== false) bars(b.renderer, n)
    const cloth = clothReading(n / 60, b.model.iron, d?.textiles.get('hero'), d?.textiles.get('blue'))
    return cloth ? { ...result, cloth } : result
  }
  return { board: b, draw, pose, read: () => directed, exposures: () => d?.snapshots() ?? [] }
}
export type Show = Awaited<ReturnType<typeof makeShow>>
