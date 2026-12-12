import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'
import { blocking, doorX, ease } from './performance'
import { sampleTwist } from './scarf'

const tau = Math.PI * 2
// Output is in display colours. This material is drawn into the same mask as
// the ink so the contour wraps the knot and the tattered ends only once.
export function fabricMaterial(bias = 0, collar = false) {
  return new ShaderMaterial({
    side: DoubleSide,
    toneMapped: false,
    uniforms: { bias: { value: bias }, wrap: { value: collar ? 1 : 0 }, handoff: { value: 0 } },
    vertexShader: `
      varying vec3 vNormal, vView;
      varying vec2 coord;
      void main(){
        coord=uv;
        vNormal=normalMatrix*normal;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        vView=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal,vView;
      varying vec2 coord;
      uniform float bias,wrap,handoff;
      void main(){
        vec3 n=vNormal/max(.00001,length(vNormal));
        vec3 eye=normalize(vView);
        if(dot(n,eye)<0.)n=-n;
        vec3 key=normalize(vec3(-.44,.81,.56));
        float light=dot(n,key)*.53+.47;
        float grazing=pow(max(0.,1.-abs(dot(n,eye))),2.7);
        float roll=9.*coord.x+13.*coord.y+.6*sin(8.*coord.x);
        float fold=sin(roll)+.32*sin(roll*1.94-.7);
        float u=light+bias+fold*.061+.05*grazing;
        vec3 primary=mix(vec3(.259,.002,.036),vec3(.735,.003,.052),smoothstep(.12,.76,u));
        vec3 red=mix(primary,vec3(.992,.043,.095),smoothstep(.68,1.05,u));
        // A broad glint travels with the turning face of the ribbon.
        // Fade fine threads with their projected footprint on both axes.
        float silk=pow(max(.0,dot(n,normalize(key+eye))),14.);
        red+=vec3(.093,.054,.041)*silk;
        float edge=min(coord.y,1.-coord.y);
        float aa=fwidth(coord.y);
        float hem=(1.-smoothstep(.009,.021+aa,edge))*(1.-wrap);
        float ridge=1.-smoothstep(.001,.007+aa,abs(edge-.044));
        float stitch=ridge*(1.-wrap)*(1.-smoothstep(.015,.048,aa));
        float freq=coord.y*298.+.52*cos(coord.x*151.);
        float weave=sin(freq)*.018*(1.-smoothstep(.63,2.71,max(aa*298.,fwidth(coord.x)*151.)));
        red+=vec3(.067,.029,.017)*hem+weave+vec3(.095,.027,.024)*grazing;
        red-=vec3(.063,.006,.003)*stitch;
        // The combat dye lifts the darkest crimson, especially on the
        // close-wrapped knot. Bring the train highlights into that range
        // over the last walking stride while keeping the rolling folds.
        red=clamp(red,0.,1.);
        float crimson=mix(.778*red.r+.224,.745+.204*smoothstep(.47,.80,red.r),wrap);
        vec3 printDye=vec3(crimson,.91*red.g+.037,red.b+.066);
        gl_FragColor=vec4(mix(red,min(printDye,vec3(1.)),handoff),1.);
      }
    `,
  })
}

function sheet(rows: number, columns: number, dynamic = false) {
  const count = (rows + 1) * (columns + 1)
  const geometry = new BufferGeometry()
  const position = new BufferAttribute(new Float32Array(count * 3), 3)
  if (dynamic) {
    position.setUsage(DynamicDrawUsage)
    geometry.setAttribute(
      'normal',
      new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage),
    )
  }
  geometry.setAttribute('position', position)
  const uv = new BufferAttribute(new Float32Array(count * 2), 2)
  geometry.setAttribute('uv', uv)
  const indices = []
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= columns; j++) {
      const a = i * (columns + 1) + j,
        b = a + columns + 1
      uv.setXY(a, i / rows, j / columns)
      if (i < rows && j < columns) indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  geometry.setIndex(indices)
  return { geometry, position }
}

// Three uneven overlapping folds wrap around the neck. Each has a separate
// angle, thickness and amount of sag under the chin.
export function collarFold(layer: number) {
  const rows = 72,
    cols = 14
  const { geometry, position } = sheet(rows, cols)
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const a = (i / rows) * tau,
        f = (j / cols) * tau
      const front = (1 + Math.cos(a)) * 0.5
      const sway = 0.013 * Math.sin(2 * a + 0.9 * layer)
      const radius = 0.128 - 0.012 * layer + 0.032 * Math.cos(f) + sway
      const height =
        -0.038 +
        layer * 0.046 -
        0.036 * front +
        0.04 * Math.sin(f) +
        (0.026 - 0.026 * layer) * Math.sin(a) -
        0.011 * Math.cos(a * 2 + layer * 0.8)
      position.setXYZ(
        i * (cols + 1) + j,
        Math.cos(a) * (radius + 0.008),
        height,
        Math.sin(a) * (radius + 0.021),
      )
    }
  geometry.computeVertexNormals()
  return new Mesh(geometry, fabricMaterial(-0.033 + layer * 0.077, true))
}

const cut = (u: number, middle: number, width: number, depth: number) =>
  Math.max(0, 1 - Math.abs(u - middle) / width) * depth
const segments = 128,
  columns = 24
const at = () => Array.from({ length: segments + 1 }, () => new Vector3())

// Tailoring stays in material coordinates. Precompute the cuts and phase
// offsets once so the shutter subsamples only sweep the cloth.
function tailor(layer: number, rows: number, columns: number) {
  return Array.from({ length: (columns + 1) * (rows + 1) }, (_, k) => {
    const q = Math.floor(k / (columns + 1)) / rows,
      v = (k % (columns + 1)) / columns
    // Keep the warp straight until the cut begins. Only the free lobes
    // of the split and their fraying edges can fan apart.
    const tip =
      cut(v, 0.39, 0.255, 0.128) +
      cut(v, 0.82, 0.098, 0.061) +
      cut(v, 0.082, 0.095, 0.036) +
      0.039 * v +
      layer * 0.042 * (1 - v)
    const u = q - tip * ease(0.57, 1, q)
    const n = Math.min(segments - 1, Math.floor(u * segments)),
      f = u * segments - n
    const width =
      (layer ? 0.134 : 0.211) *
      (0.44 + 0.61 * ease(0, 0.24, u) - 0.1 * u + 0.06 * Math.sin(15 * u + layer))
    const lower =
      cut(u, 0.347, 0.019, 0.12) +
      cut(u, 0.717, 0.022, 0.18) +
      cut(u, 0.759, 0.01, 0.067) +
      cut(u, 0.893, 0.024, 0.16)
    const upper = cut(u, 0.5, 0.017, 0.089) + cut(u, 0.815, 0.027, 0.194) + cut(u, 0.623, 0.009, 0.071)
    const edge =
      v -
      0.5 +
      (1 - v) * (0.04 * Math.sin(17 * u) + (1 - v) ** 2 * lower) -
      v * (0.022 * Math.sin(13 * u + 0.39) + v * v * upper)
    const curl = (v * 2 - 1) ** 4
    const split = ease(0.77, 1, q)
    return {
      n,
      f,
      width,
      edge,
      split,
      edgeCurl: 0.019 * curl * u,
      billow: curl * (0.021 + 0.042 * u) + 0.056 * split,
      flutter: 14.1 * u + 2.7 * v + layer,
      crest: 3.2 * v + 11 * u + layer * 0.4,
      trough: 11.46 * v - 7.3 * u + 0.8 * layer,
      fringe: 11.84 * v + 15.1 * u + layer,
    }
  })
}

// The train and platform use different mesh densities. Evaluate the same
// folds and cuts in material coordinates on either side of the rig change.
export class ArrivalWeave {
  private pattern: ReturnType<typeof tailor>
  private points = at()
  private axes = at()
  private normals = at()
  private dir = new Vector3()
  private lastDir = new Vector3()
  private axis = new Vector3()
  private p = new Vector3()
  private lateral = new Vector3()
  private normal = new Vector3()

  constructor(
    private layer: number,
    rows: number,
    columns: number,
  ) {
    this.pattern = tailor(layer, rows, columns)
  }
  sweep(chain: Float32Array, time: number, vertices: Float32Array) {
    const { layer, points, axes, normals, dir, lastDir, axis, p, lateral, normal, pattern } = this
    const roll = sampleTwist(time, layer)
    const crossing = time > 7 && time < 10 ? blocking(time) : undefined
    const last = chain.length / 3 - 1
    for (let i = 0; i <= segments; i++) {
      const n = (last * i) / segments
      const k = Math.floor(n),
        f = n - k
      const a = 3 * Math.max(0, k - 1),
        b = 3 * k,
        c = 3 * Math.min(last, k + 1),
        d = 3 * Math.min(last, k + 2)
      for (let j = 0; j < 3; j++) {
        const w = chain[b + j],
          x = chain[c + j]
        const m0 = (x - chain[a + j]) * 0.5,
          m1 = (chain[d + j] - w) * 0.5
        points[i].setComponent(
          j,
          w + (x - w) * f * f * (3 - 2 * f) + f * (1 - f) * ((1 - f) * m0 - f * m1),
        )
      }
    }
    // Transport the transverse axis by the shortest rotation between
    // consecutive tangents. Reprojecting it separately at every row
    // introduces unwanted twist when the cloth bends sharply.
    // Measure the tangent across just over one physical link on either
    // side so tight folds turn smoothly at the edges of the fabric.
    axis.set(0, 1, 0)
    for (let i = 0; i <= segments; i++) {
      dir.subVectors(points[Math.min(segments, i + 5)], points[Math.max(0, i - 5)]).normalize()
      if (i === 0) {
        if (Math.abs(dir.y) > 0.999) axis.set(0, 0, 1)
        axis.addScaledVector(dir, -axis.dot(dir)).normalize()
      } else {
        const angle = -axis.dot(dir) / Math.max(0.00001, 1 + dir.dot(lastDir))
        axis.addScaledVector(lastDir, angle).addScaledVector(dir, angle).normalize()
      }
      lastDir.copy(dir)
      const n = ((roll.length - 1) * i) / segments
      const k = Math.min(roll.length - 2, Math.floor(n))
      const twist = roll[k] + (roll[k + 1] - roll[k]) * (n - k) + 0.15 - layer * 0.44
      const w = axes[i].copy(axis).applyAxisAngle(dir, twist)
      normals[i].crossVectors(dir, w).normalize()
    }
    for (let i = 0; i < pattern.length; i++) {
      const piece = pattern[i]
      const { n, f, width } = piece
      const flap = Math.sin(piece.flutter - 6.02 * time)
      const fold =
        width *
        (0.112 * Math.sin(piece.crest - 2.7 * time) +
          0.045 * Math.sin(piece.trough + 3.64 * time) +
          piece.billow * flap +
          piece.split * 0.089 * Math.sin(piece.fringe - 9.17 * time))
      p.lerpVectors(points[n], points[n + 1], f)
      lateral.lerpVectors(axes[n], axes[n + 1], f)
      normal.lerpVectors(normals[n], normals[n + 1], f)
      p.addScaledVector(lateral, (piece.edge + piece.edgeCurl * flap) * width).addScaledVector(
        normal,
        fold,
      )
      // The centre line clears the jamb first. The rolled edge can still
      // brush its corner. Ease that outer hem inwards over the frame's
      // thickness, with a continuous slope as it peels away.
      if (crossing) {
        const x = crossing.x + p.x - doorX
        const reach = Math.abs(x) - 0.59
        if (reach > 0) {
          const near = 1 - ease(0.095, 0.221, Math.abs(crossing.z + p.z - 11.645))
          p.x -= (Math.sign(x) * near * reach * reach) / (0.26 + reach)
        }
      }
      p.toArray(vertices, i * 3)
    }
  }
}

export class Tail {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>
  private position: BufferAttribute
  private weave: ArrivalWeave
  constructor(layer: number) {
    const { geometry, position } = sheet(segments, columns, true)
    this.position = position
    this.weave = new ArrivalWeave(layer, segments, columns)
    this.mesh = new Mesh(geometry, fabricMaterial(layer ? -0.095 : 0.022))
    this.mesh.frustumCulled = false
    this.mesh.name = layer ? 'Narrow tail' : 'Crimson pennant'
  }
  update(chain: Float32Array, time: number) {
    const position = this.position
    this.weave.sweep(chain, time, position.array as Float32Array)
    position.needsUpdate = true
    this.mesh.geometry.computeVertexNormals()
    this.mesh.geometry.computeBoundingSphere()
  }
}
