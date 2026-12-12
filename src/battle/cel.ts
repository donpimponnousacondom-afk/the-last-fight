import {
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three'
import { clamp, proportions, type Role, type RigPose } from './cast-motion'
import type { InkPool } from './cast-ink'

// Flat sRGB inks, authored after the lighting pass. The body is a family
// of stroked paths in the image plane. Only the centreline runs through
// space. At a new camera angle the paths are drawn again, with round caps
// and continuous joins at the actual depth of each articulated point.
export const pigment: Record<Role, number> = {
  hero: 0x06060b,
  white: 0xf8faff,
  yellow: 0xffd21a,
  blue: 0x1964ff,
  red: 0xf51232,
}
const up = new Vector3(0, 1, 0)

function pathShape() {
  // Two semicircles joined by one straight span. Coordinates in the
  // transverse plane specify pen offset, y selects the anchor of the nib.
  const geo = new BufferGeometry()
  const points: number[] = [],
    triangles: number[] = []
  const steps = 24
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= steps; i++) {
      const a = (Math.PI * i) / steps
      points.push(sign * Math.cos(a), 0.5 * sign, sign * Math.sin(a))
    }
  }
  for (let i = 1; i < points.length / 3 - 1; i++) triangles.push(0, i, i + 1)
  geo.setAttribute('position', new Float32BufferAttribute(points, 3))
  geo.setIndex(triangles)
  return geo
}

function material(role: Role) {
  const base = new Color(pigment[role]).convertLinearToSRGB()
  const grime = new Color(
    role === 'hero'
      ? 0x756351
      : role === 'white'
        ? 0x514b54
        : role === 'yellow'
          ? 0x892e04
          : role === 'blue'
            ? 0x080c45
            : 0x520827,
  ).convertLinearToSRGB()
  return new ShaderMaterial({
    name: role + ' • cel',
    toneMapped: false,
    side: DoubleSide,
    uniforms: {
      base: { value: base },
      grime: { value: grime },
      wear: { value: 0 },
      flash: { value: 0 },
    },
    vertexShader: `
    varying vec2 nib;
    varying float layer;
    void main(){
      #ifdef USE_INSTANCING
        mat4 pose=modelViewMatrix*instanceMatrix;
        vec3 axis=pose[1].xyz;
        vec3 centre=pose[3].xyz;
        vec3 point=centre+position.y*axis;
        vec2 along=-centre.z*axis.xy+axis.z*centre.xy;
        float len=length(along);
        along=len>.000001?along/len:vec2(0.,1.);
        vec2 crossway=vec2(along.y,-along.x);
        float scale=length(pose[0].xyz);
        float fraction=position.y+.5;
        scale*=mix(instanceColor.r,instanceColor.b,fraction);
        point.xy+=scale*(crossway*position.x+along*position.z);
        nib=vec2(position.x,position.y*2.+position.z*.33);
        layer=instanceColor.g;
      #else
        vec3 point=modelViewMatrix[3].xyz;
        point.xy+=position.xy*length(modelViewMatrix[0].xyz);
        nib=position.xy; layer=-1.;
      #endif
      gl_Position=projectionMatrix*vec4(point,1.);
    }`,
    fragmentShader: `
    uniform vec3 base,grime;
    uniform float wear,flash;
    varying vec2 nib;
    varying float layer;
    // A few hand-cut, angular dust marks carried by each drawing. The
    // marks stay attached to that part when the performer spins.
    float brush(vec2 p,float span,float r,float angle){
       p.y-=angle*p.x;
       float w=r*max(0.,1.-abs(p.x)/span);
       float d=max(abs(p.y)-w,abs(p.x)-span);
       float aa=max(.002,.68*fwidth(d));
       return 1.-smoothstep(-aa,aa,d);
    }
    void main(){
      vec3 ink=base;
      if(wear>.001){
        float s=0.;
        if(layer<-.5){
          vec2 uv=nib-vec2(-.503,-.392);
          s=max(s,brush(uv,.292,.049,-.34));
          s=max(s,brush(uv-vec2(-.041,-.095),.18,.023,-.28));
          s=max(s,brush(uv-vec2(.079,.091),.127,.021,-.45)*.7);
          s=max(s,brush(nib-vec2(.511,.549),.219,.042,-.49)*smoothstep(.42,.91,wear));
          s=max(s,brush(nib-vec2(.591,.445),.116,.02,-.48)*smoothstep(.53,1.,wear));
        }else if(layer<.5||layer>2.5){
          vec2 uv=nib-vec2(.248,.273*sin(layer*21.127));
          s=max(brush(uv,.736,.106,.37),brush(uv-vec2(.195,.205),.475,.081,.423));
          s*=layer<.5?1.:smoothstep(.22,.82,wear);
        }
        ink=mix(ink,grime,clamp(wear*1.35,0.,.952)*s);
      }
      // The flash exposes the miniature. Only catch the edge of the
      // drawing so the ink and flat spot colours hold their density.
      float edge=layer<-.5?smoothstep(.907,.997,length(nib)):smoothstep(.885,.999,abs(nib.x));
      gl_FragColor=vec4(mix(ink,vec3(1.,.992,.916),flash*(.022+.39*edge)),1.);
    }`,
  })
}

export function makeCel(pool: InkPool, role: Role, root: Group) {
  const art = material(role)
  const limbs = new InstancedMesh(pool.geometry('stroked line', pathShape), art, 32)
  const head = new Mesh(
    pool.geometry('die-cut circle', () => new CircleGeometry(1, 112)),
    art,
  )
  head.name = 'Head'
  limbs.name = 'Limbs'
  head.scale.setScalar(0.224)
  limbs.instanceMatrix.setUsage(DynamicDrawUsage)
  limbs.frustumCulled = head.frustumCulled = false
  const { girth } = proportions[role]
  const axis = new Vector3(),
    centre = new Vector3(),
    radii = new Vector3()
  const matrix = new Matrix4(),
    rotation = new Quaternion()
  const tag = new Color()
  const left = new Vector3(),
    right = new Vector3(),
    bend = new Vector3(),
    p = new Vector3()
  // Height is authored in the stage's metres. Transform its support
  // plane into the rotating, possibly mirrored local drawing once per
  // pose. A carried wrist can be below the local origin and a full metre
  // above the actual road.
  const floorAxis = new Vector3()
  let supportY: number | undefined
  let height = 0
  function floorAt(y?: number) {
    supportY = y
  }
  function clearance(point: Vector3) {
    return Math.max(0.001, height + floorAxis.dot(point) - 1e-6)
  }
  function stroke(start: Vector3, end: Vector3, r: number, endR = r, id = 2) {
    const i = limbs.count++
    axis.subVectors(end, start)
    const length = axis.length()
    rotation.setFromUnitVectors(up, axis.normalize())
    centre.lerpVectors(start, end, 0.5)
    // Leave the taper in the nib factors, while the instance itself is the
    // shared inner stroke. A planted toe ends exactly at the floor.
    r = Math.min(r, clearance(start))
    endR = Math.min(endR, clearance(end))
    const inner = Math.min(r, endR)
    radii.set(inner, length, inner)
    limbs.setMatrixAt(i, matrix.compose(centre, rotation, radii))
    limbs.setColorAt(i, tag.setRGB(r / inner, id, endR / inner))
  }
  // A short quadratic at the bend avoids both the hard inside miter of
  // rods and a visible ball at a joint. The stroke tapers by a few percent.
  function curve(a: Vector3, b: Vector3, c: Vector3, r: number, s: number, layer: number) {
    const radius = (r + s) * 0.5
    left.lerpVectors(b, a, 0.151)
    right.lerpVectors(b, c, 0.151)
    stroke(a, left, r, radius, layer)
    p.copy(left)
    for (let j = 1; j <= 4; j++) {
      const t = j / 4,
        f = 1 - t
      bend
        .copy(left)
        .multiplyScalar(f * f)
        .addScaledVector(b, 2 * f * t)
        .addScaledVector(right, t * t)
      stroke(p, bend, radius)
      p.copy(bend)
    }
    stroke(right, c, radius, s, layer + 1)
  }
  function trace(pose: RigPose) {
    if (supportY !== undefined) {
      root.updateMatrix()
      const m = root.matrix.elements
      const scale = Math.max(1e-6, Math.abs(root.scale.y))
      floorAxis.set(m[1], m[5], m[9]).multiplyScalar(1 / scale)
      height = (root.position.y - supportY) / (scale * proportions[role].scale)
    } else {
      floorAxis.set(0, 1, 0)
      // Catalog poses stand at the origin. A step, turn or airborne
      // drawing has no common horizontal plane at that local height.
      const lifted = pose.legs.some((l) => l.ankle.y < 0.05 || l.toe.y < 0.05)
      height = lifted || root.rotation.z || root.rotation.x ? Infinity : 0
    }
    limbs.count = 0
    head.position.copy(pose.head)
    stroke(pose.hip, pose.shoulder, 0.094 * girth, 0.102 * girth, 0)
    stroke(pose.shoulder, pose.head, 0.068 * girth)
    for (let i = 0; i < 2; i++) {
      const { start, elbow, wrist } = pose.arms[i]
      curve(start, elbow, wrist, 0.061 * girth, 0.058 * girth, i ? 3 : 1)
      const { socket, knee, ankle, toe } = pose.legs[i]
      curve(socket, knee, ankle, 0.071 * girth, Math.min(0.064, 0.066 * girth), i ? 5 : 1)
      stroke(ankle, toe, Math.min(0.064, 0.066 * girth), 0.055)
    }
    limbs.instanceMatrix.needsUpdate = true
    limbs.instanceColor!.needsUpdate = true
    limbs.boundingBox = limbs.boundingSphere = null
  }
  function finish(dust: number, flash = 0) {
    art.uniforms.wear.value = clamp(dust)
    art.uniforms.flash.value = clamp(flash)
  }
  function mount(figure: Group) {
    figure.add(limbs, head)
  }
  return {
    mount,
    floorAt,
    trace,
    finish,
    dispose() {
      limbs.dispose()
      art.dispose()
    },
  }
}
