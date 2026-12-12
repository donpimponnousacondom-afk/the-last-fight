import { Group } from 'three'
import { Enamel, type Drawing } from './arcade-enamel'
import { doubleTake, thirdRail, transfer } from './arcade-ivory'
import { daybreak, express, rushHour } from './arcade-amber'
import { afterimage, blueHour, stillwater } from './arcade-azure'
import { eclipse, redline } from './arcade-crimson'
import { Ink, TAU } from './relic-ink'
import { relics, type Relic } from './relic-catalog'
import { blackCrown, type CrownWear } from './relic-red'

const handheld: Record<Exclude<Relic['id'], 'black-crown'>, Drawing> = {
  'double-take': doubleTake,
  'third-rail': thirdRail,
  transfer,
  'rush-hour': rushHour,
  express,
  daybreak,
  'blue-hour': blueHour,
  afterimage,
  stillwater,
  eclipse,
  redline,
}

// The hand and all its painted facets project through the same actual plane.
// Offset only depth, never the projected XY. This keeps the enamel from
// sliding off the edges or flipping through the palm on a camera reversal.
const celVertex = `
  attribute vec2 printLayer;
  varying vec3 pigment;
  void main(){
    pigment = color;
    vec4 point = modelViewMatrix * vec4(position.xy, 0., 1.);
    vec4 clip = projectionMatrix * point;
    point.z += printLayer.x * length(modelViewMatrix[1].xyz);
    vec4 layer = projectionMatrix * point;
    clip.z = layer.z * clip.w / layer.w;
    gl_Position = clip;
  }
`

const signed = (value: number) => Math.max(-1, Math.min(1, value))

/**
 * The caller owns the hand transform. The first ink stroke covers the origin
 * and the design extends along local +X. Supply the two signed lags, then
 * sample a frame. Only pigment moves with the clock. All articulation is
 * explicitly directed, without a previous-frame dependency.
 */
export function makeArcade(id: string) {
  const definition = relics.find((item) => item.id === id)
  if (!definition) throw new RangeError('Unknown arcade prop ' + id)
  const motion = { bend: 0, follow: 0 }
  function setMotion(bend = 0, follow = bend) {
    if (!Number.isFinite(bend) || !Number.isFinite(follow)) throw new RangeError('Invalid arcade motion')
    motion.bend = signed(bend)
    motion.follow = signed(follow)
  }
  const { name, socket, period } = definition
  const draw = definition.id === 'black-crown' ? undefined : handheld[definition.id]
  let crownWear: CrownWear | undefined
  const ink = new Ink(
    draw
      ? (pen, phase, power) => draw(new Enamel(pen, phase, power, motion))
      : (pen, phase, power) => blackCrown(pen, phase, power, crownWear),
  )
  if (draw) ink.mesh.material.vertexShader = celVertex
  else {
    ink.mesh.material.defines = { FOREHEAD: 1 }
    ink.mesh.frustumCulled = false
  }
  const body = new Group()
  body.name = name
  body.userData.relic = id
  body.userData.socket = socket
  ink.mesh.name = name + ' · arcade ink'
  body.add(ink.mesh)
  function animate(seconds: number, power = 0, wear?: CrownWear) {
    if (!Number.isFinite(seconds) || !Number.isFinite(power))
      throw new RangeError('Invalid arcade time or power')
    const turns = seconds / period
    const phase = (Math.round((turns - Math.floor(turns)) * 1e10) % 1e10) / 1e10
    const charge = Math.max(0, Math.min(1, power))
    crownWear = wear
    ink.update(TAU * phase, charge)
    if (!draw)
      ink.mesh.material.uniforms.band.value = 0.645 + 0.059 * Math.sin(TAU * phase) + 0.111 * charge
  }
  function mount(worn = true) {
    ink.mesh.material.uniforms.worn.value = worn ? 1 : 0
  }
  let released = false
  function dispose() {
    if (released) return
    released = true
    body.removeFromParent()
    body.remove(ink.mesh)
    ink.dispose()
  }
  animate(0)
  // Support point of the live ink in its own drawing plane. The tips
  // breathe with the animation even when the crown is loose in the air.
  function lowestTip(angle: number, scale: number) {
    const p = ink.mesh.geometry.attributes.position
    const c = Math.cos(angle) * scale,
      s = Math.sin(angle) * scale
    const band = ink.mesh.material.uniforms.band.value
    let x = 0,
      y = Infinity
    for (let i = 0; i < p.count; i++) {
      const dx = p.getX(i) - 0.073,
        dy = p.getY(i) - band + 0.155
      const h = dx * s + dy * c
      if (h < y) {
        y = h
        x = dx * c - dy * s
      }
    }
    return { x, y }
  }
  return { body, animate, mount, setMotion, dispose, lowestTip }
}
