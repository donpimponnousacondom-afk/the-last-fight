import {
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
} from 'three'
import { perform } from './performance'
import { sampleCloth } from './scarf'
import { collarFold, fabricMaterial, Tail } from './fabric'

const up = new Vector3(0, 1, 0)
const unitBall = new SphereGeometry(1, 48, 32)
const largeBall = new SphereGeometry(1, 96, 64)
const shadeGeometry = new PlaneGeometry(1, 1)
let shading: CanvasTexture | undefined
function softShade() {
  if (shading) return shading
  const map = document.createElement('canvas')
  map.width = map.height = 128
  const ctx = map.getContext('2d')!
  const shade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [u, a] of [
    [0, 1],
    [0.18, 0.92],
    [0.42, 0.51],
    [0.72, 0.11],
    [1, 0],
  ])
    shade.addColorStop(u, 'rgba(0,0,0,' + a + ')')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 128, 128)
  return (shading = new CanvasTexture(map))
}
function ink() {
  // Faint cool edge light in otherwise near-black ink. No internal outlines.
  return new ShaderMaterial({
    toneMapped: false,
    uniforms: { handoff: { value: 0 } },
    vertexShader: `
      varying vec3 vNormal,eye;
      void main(){
        vNormal=normalMatrix*normal;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        eye=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal,eye;
      uniform float handoff;
      void main(){
        vec3 n=normalize(vNormal);
        float key=clamp(dot(n,normalize(vec3(-.6,.88,.33))),0.,1.);
        float edge=pow(1.-clamp(dot(n,normalize(eye)),0.,1.),2.3);
        vec3 graphite=mix(vec3(.015,.016,.026),vec3(.043,.047,.069),key*key);
        vec3 rim=mix(vec3(.048,.038,.064),vec3(.12,.115,.118),key);
        gl_FragColor=vec4(mix(graphite+edge*rim,vec3(6.,6.,11.)/255.,handoff),1.);
      }
    `,
  })
}
type Sample = { x: number; y: number; z: number; yaw: number; time: number; visible: boolean }

// The model is articulated geometry, not an image plane. The individual rods
// and joints merge into one drawn silhouette in the contour pass.
export function makeCharacter() {
  const body = new Group()
  const shadow = new Group()
  body.name = 'Red Scarf'
  body.userData.actor = 'hero-01'
  body.visible = shadow.visible = false
  const material = ink()
  const direction = new Vector3()
  const mesh = (geometry: BufferGeometry, mat = material) => {
    const part = new Mesh(geometry, mat)
    body.add(part)
    return part
  }
  function joint(radius: number, label: string, shape = unitBall) {
    const part = mesh(shape)
    part.name = label
    part.scale.setScalar(radius)
    return part
  }
  function link(label: string, r0: number, r1 = r0) {
    const rod = mesh(new CylinderGeometry(r1, r0, 1, 32, 1))
    rod.name = label
    return (a: Vector3, b: Vector3) => {
      direction.subVectors(b, a)
      rod.scale.y = direction.length()
      rod.quaternion.setFromUnitVectors(up, direction.normalize())
      rod.position.lerpVectors(a, b, 0.5)
    }
  }
  function shade(w: number, h: number, alpha: number) {
    const patch = new Mesh(
      shadeGeometry,
      new MeshBasicMaterial({
        map: softShade(),
        depthWrite: false,
        transparent: true,
        opacity: alpha,
        toneMapped: false,
      }),
    )
    patch.rotation.x = -Math.PI * 0.5
    patch.scale.set(w, h, 1)
    shadow.add(patch)
    return patch
  }
  const head = joint(0.224, 'Head', largeBall)
  const spine = link('Spine', 0.092, 0.106)
  const hips = joint(0.092, 'Hips')
  const chest = joint(0.105, 'Shoulders')
  const stem = link('Neck', 0.069)
  const wrap = new Group()
  wrap.name = 'Folded collar'
  const folds = [0, 1, 2].map(collarFold)
  wrap.add(...folds)
  body.add(wrap)
  const knot = mesh(unitBall, fabricMaterial(0.04, true))
  knot.scale.set(0.092, 0.077, 0.081)
  const streamers = [new Tail(0), new Tail(1)]
  streamers.forEach((tail) => body.add(tail.mesh))
  const dyes = [
    material,
    knot.material,
    ...folds.map((f) => f.material),
    ...streamers.map((s) => s.mesh.material),
  ]
  function matchSwatches(amount: number) {
    for (const dye of dyes) dye.uniforms.handoff.value = amount
  }
  const ground = shade(1.62, 0.88, 0.48)
  const bodyShade = shade(1.04, 1.72, 0.35)
  const limbs = [0, 1].map((side) => ({
    upper: link('Upper arm', 0.061, 0.055),
    lower: link('Forearm', 0.055, 0.052),
    shoulder: joint(0.061, 'Shoulder'),
    elbow: joint(0.055, 'Elbow'),
    hand: joint(0.061, 'Hand'),
    thigh: link('Thigh', 0.074, 0.063),
    shin: link('Shin', 0.063, 0.055),
    foot: link('Sole', 0.064, 0.055),
    socket: joint(0.073, 'Hip'),
    knee: joint(0.063, 'Knee'),
    heel: joint(0.064, 'Heel'),
    toe: joint(0.055, 'Toe'),
    contact: shade(0.526, 0.334, 0.92),
    diffuse: shade(0.99, 0.53, 0.44),
    side,
  }))
  const place = (pose: Sample) => {
    matchSwatches(0)
    body.visible = shadow.visible = pose.visible
    if (!pose.visible) return
    const sample = perform(pose.time)
    const cloth = sampleCloth(pose.time)
    body.position.set(pose.x, pose.y, pose.z)
    shadow.position.copy(body.position)
    body.rotation.y = shadow.rotation.y = pose.yaw - sample.angle
    head.position.copy(sample.head)
    chest.position.copy(sample.shoulder)
    hips.position.copy(sample.hip)
    spine(sample.hip, sample.shoulder)
    stem(sample.shoulder, sample.head)
    wrap.position.copy(sample.neck)
    wrap.rotation.set(0.039, sample.torsoYaw, -0.049 - 0.11 * sample.gesture, 'YXZ')
    knot.position.copy(sample.knot)
    knot.rotation.y = sample.torsoYaw
    streamers.forEach((s, i) => s.update(cloth[i], pose.time))
    ground.position.set(sample.hip.x, 0.015, sample.hip.z)
    bodyShade.position.set(sample.hip.x + 0.066, 0.014, sample.hip.z + 0.23)
    limbs.forEach(
      (
        {
          upper,
          lower,
          shoulder,
          elbow,
          hand,
          thigh,
          shin,
          foot,
          socket,
          knee,
          heel,
          toe,
          contact,
          diffuse,
        },
        i,
      ) => {
        const arm = sample.arms[i],
          leg = sample.legs[i]
        shoulder.position.copy(arm.start)
        elbow.position.copy(arm.elbow)
        hand.position.copy(arm.wrist)
        upper(arm.start, arm.elbow)
        lower(arm.elbow, arm.wrist)
        socket.position.copy(leg.socket)
        knee.position.copy(leg.knee)
        heel.position.copy(leg.ankle)
        toe.position.copy(leg.toe)
        thigh(leg.socket, leg.knee)
        shin(leg.knee, leg.ankle)
        foot(leg.ankle, leg.toe)
        const pressure = Math.exp(-Math.max(0, leg.ankle.y - leg.ground - 0.064) * 17)
        contact.position.lerpVectors(leg.ankle, leg.toe, 0.5)
        contact.position.y = leg.ground + 0.008
        contact.material.opacity = 0.95 * pressure
        diffuse.position.copy(contact.position)
        diffuse.material.opacity = 0.39 + 0.23 * pressure
        contact.rotation.z = diffuse.rotation.z = Math.atan2(
          leg.ankle.z - leg.toe.z,
          leg.toe.x - leg.ankle.x,
        )
      },
    )
    body.updateMatrixWorld(true)
  }
  const sockets = { left: limbs[0].hand, right: limbs[1].hand, head, hip: hips, shoulder: chest }
  return { body, shadow, place, sockets, matchSwatches }
}
export type Character = ReturnType<typeof makeCharacter>
