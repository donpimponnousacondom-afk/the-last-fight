import { Group, PerspectiveCamera, Scene, WebGLRenderer, Vector3 } from 'three'
import { buildModel } from './scenery'
import { createGrade } from '../diorama/grade.js'
import { loadArt, lightScene } from '../diorama/environment'
import { cameraTransform } from '../studio/rig'
import { Contour } from '../arrival/contour'
import { makeMarks } from './marks'
import { performer, type Performer, type RelicId } from './company'
import type { Action, Role } from './cast'
import type { Vec3, CameraPose } from '../studio/tracks'
import { cues } from './story'
import { sealDegrees } from './hand'
import { optics } from './lens'
import { performerFrame } from './performer-frame'

type Options = {
  action?: Action
  phase?: number
  timing?: number
  scale?: number
  face?: -1 | 1
  power?: number
  turn?: number
  roll?: number
  pitch?: number
  equips?: RelicId[]
  floor?: number | false
  front?: boolean
  remote?: boolean
}

// The art department uses the same scene, lighting, grading, actor and camera
// conventions as the opening shot. Only this entry loads the dismantlable set.
export async function makePanelRenderer(
  node: HTMLCanvasElement,
  progress: (value: number) => void = () => {},
) {
  const renderer = new WebGLRenderer({
    canvas: node,
    powerPreference: 'high-performance',
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  })
  renderer.setClearColor(0, 0)
  renderer.localClippingEnabled = true
  const scene = new Scene()
  const gesture = { angle: sealDegrees }
  const finish = { storm: 0, crowd: 0, edge: 1, imprint: -1, exposure: true }
  const camera = new PerspectiveCamera()
  const grade = createGrade(renderer)
  const art = await loadArt(progress)
  const key = lightScene(renderer, scene, art)
  key.shadow.mapSize.set(2048, 2048)
  const model = buildModel(art.images)
  const marks = makeMarks()
  const trim = new Contour()
  const actors = new Group()
  const leads = new Group()
  const chorus = new Group()
  const foreground = new Group()
  const lights = new Group()
  const cast: Performer[] = []
  scene.add(model.root, marks.group)
  // Add the sticker geometry to the mirror's virtual scene only. In the
  // principal image it gets its own depth-tested ink outline after the grade.
  const reflector = model.stage.road
  const onReflect = reflector.onBeforeRender
  reflector.onBeforeRender = function (...args: Parameters<typeof onReflect>) {
    scene.add(actors, leads, chorus, foreground)
    try {
      onReflect.apply(this, args)
    } finally {
      scene.remove(actors, leads, chorus, foreground)
    }
  }
  let shot: CameraPose,
    focus = 6,
    blur = 35,
    time = 0
  let width = 0,
    height = 0
  const gl = renderer.getContext()
  const driver = gl.getExtension('WEBGL_debug_renderer_info')
  const software =
    !!driver &&
    /swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(driver.UNMASKED_RENDERER_WEBGL))
  let draft = false
  function preview(on: boolean) {
    draft = on
    const resolution = on ? 768 : 2048
    if (key.shadow.mapSize.x !== resolution) {
      key.shadow.mapSize.set(resolution, resolution)
      key.shadow.map?.dispose()
      key.shadow.map = null
      key.shadow.needsUpdate = true
    }
    renderer.shadowMap.autoUpdate = !on
    renderer.shadowMap.needsUpdate = true
  }
  function size(w: number) {
    width = w
    height = Math.round((w * 9) / 16)
    if (node.width !== width || node.height !== height) renderer.setSize(width, height, false)
    model.stage.road.getRenderTarget().setSize(w > 1024 ? 1100 : 600, w > 1024 ? 760 : 410)
    grade.size(!draft && w >= 960)
  }
  function start(index: number, w: number) {
    finish.storm = finish.crowd = 0
    finish.imprint = -1
    finish.edge = 1
    time = cues[index].start / 60 + 0.73
    size(w)
    if (draft) renderer.shadowMap.needsUpdate = true
    actors.clear()
    leads.clear()
    lights.clear()
    chorus.clear()
    foreground.clear()
    for (const p of cast) p.dispose()
    cast.length = 0
    marks.clear()
    model.base(time, index >= 33)
  }
  function aim(pos: Vec3, target: Vec3, fov: number, roll = 0, blurAmount = 38, focusAt?: number) {
    shot = { position: pos, target, fov, roll }
    cameraTransform(camera, shot, width / height)
    focus = focusAt ?? camera.position.distanceTo(new Vector3(...target))
    blur = blurAmount
  }
  function place(role: Role, x: number, y: number, z: number, o: Options = {}) {
    const actor = performer(role)
    const s = o.scale ?? 1
    actor.body.position.set(x, y, z)
    actor.body.rotation.set(o.pitch ?? 0, o.turn ?? 0, o.roll ?? 0, 'YXZ')
    actor.body.scale.set(s * (o.face ?? 1), s, s)
    if (o.equips) actor.wardrobe(o.equips)
    actor.pose(o.timing ?? time + 0.21 * cast.length, o.action ?? 'idle', o.phase ?? 0.46, o.power ?? 0)
    if (actor.aura) lights.add(actor.aura.mesh)
    if (o.floor !== false) marks.shade(x, o.floor ?? y, z, 1.58 * s, 0.72 * s)
    cast.push(actor)
    const front = o.front ?? (role === 'hero' || role === 'red')
    ;(front ? leads : o.remote ? chorus : actors).add(actor.body)
    return actor
  }
  function groupDepth(group: Group) {
    const visible = group.children
      .filter((obj) => obj.visible)
      .map((obj) => -obj.position.clone().applyMatrix4(camera.matrixWorldInverse).z)
      .filter((d) => d > 0)
    return visible.length ? Math.min(...visible) : focus
  }
  function render(at?: number, overlay?: () => void, pulls = false, underInk?: () => void) {
    if (at !== undefined) time = at
    model.stage.reflect(draft ? -1 : camera.position.y)
    scene.updateMatrixWorld(true)
    for (const actor of cast) actor.light(camera, time)
    grade.storm(finish.storm)
    const lead = cast.find((a) => a.role === 'hero' && a.body.visible)
    const rack =
      pulls && !draft && blur > 0 && lead
        ? optics(
            time,
            camera,
            focus,
            lead.sockets.core.getWorldPosition(new Vector3()),
            lead.sockets.right.getWorldPosition(new Vector3()),
            (model.pane.body.getObjectByName('Ears') ?? model.pane.body).getWorldPosition(new Vector3()),
          )
        : undefined
    grade.render(scene, camera, true, rack?.focus ?? focus, draft ? 0 : blur, rack?.glass)
    overlay?.()
    if (model.stage.character.body.visible)
      trim.render(renderer, camera, model.stage.character.body, grade.depth, width, height)
    const auto = renderer.autoClear
    renderer.autoClear = false
    if (lights.children.length) renderer.render(lights, camera)
    renderer.autoClear = auto
    underInk?.()
    if (chorus.children.length)
      trim.render(
        renderer,
        camera,
        chorus,
        grade.depth,
        width,
        height,
        Math.max(1.7, groupDepth(chorus)),
        0.9,
        true,
        finish.crowd,
        rack?.company,
      )
    const dark = cast.some((a) => a.role === 'white' && a.body.parent === actors)
    if (actors.children.length)
      trim.render(
        renderer,
        camera,
        actors,
        grade.depth,
        width,
        height,
        Math.max(1.7, groupDepth(actors)),
        dark ? 1.26 : 1.04,
        dark,
        finish.crowd,
        rack?.company,
        !dark && cast.some((a) => a.role === 'yellow' && a.body.parent === actors && a.body.visible),
      )
    if (leads.children.length)
      trim.render(
        renderer,
        camera,
        leads,
        grade.depth,
        width,
        height,
        Math.max(1.7, groupDepth(leads)),
        1.12 * finish.edge,
        false,
        0,
        rack?.primary,
      )
    if (finish.imprint > 0 && finish.imprint < 0.826) {
      const root = cast[0].sockets.core.getWorldPosition(new Vector3()).project(camera)
      if (root.z <= 1) trim.imprint(renderer, finish.imprint, root)
    }
    if (foreground.children.length)
      trim.render(
        renderer,
        camera,
        foreground,
        grade.depth,
        width,
        height,
        Math.max(1.7, groupDepth(foreground)),
        0.92,
        false,
        finish.crowd * 0.899,
        rack?.company,
      )
    if (gl.getError() !== 0) throw Error('WebGL error while producing a panel')
    // An offstage body may still hold the last pose it drew. Exclude it
    // from the exposure without renumbering the rest of the cast.
    const players = cast.flatMap((actor, index) =>
      actor.body.visible ? [performerFrame(actor, index)] : [],
    )
    if (!players.length && model.stage.character.body.visible) {
      const { body, sockets } = model.stage.character
      players.push(performerFrame({ role: 'hero', body, sockets }))
    }
    return { shot, focus: rack?.focus ?? focus, blur, actors: players }
  }
  return {
    finish,
    gesture,
    renderer,
    model,
    marks,
    place,
    aim,
    start,
    render,
    camera,
    scene,
    cast,
    actors,
    leads,
    lights,
    chorus,
    foreground,
    preview,
    software,
    size,
    read: () => ({ shot, focus, blur }),
    depth: grade.depth,
  }
}
export type Board = Awaited<ReturnType<typeof makePanelRenderer>>
