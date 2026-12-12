import {
  BufferGeometry,
  Color,
  DoubleSide,
  FrontSide,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import { tau } from './cast-motion'

// These are display-referred inks. Like the arrival character, they are drawn
// into the contour mask, after the station's exposure and depth of field.
const inks = {
  hero: [0x030307, 0x0a0a11, 0x2a2a3a],
  white: [0x9aa9bd, 0xf3f7ff, 0xffffff],
  yellow: [0xe77400, 0xffcd00, 0xfff863],
  blue: [0x0a2395, 0x2068fa, 0x62c8ff],
  red: [0x92061d, 0xf31638, 0xff714c],
  crimson: [0x6e0017, 0xf10520, 0xff493c],
  ink: [0x060811, 0x172137, 0x4b5872],
  pitch: [0x030309, 0x100b1b, 0x48162d],
  honey: [0x943201, 0xffa009, 0xffef6a],
  ocean: [0x051361, 0x083baf, 0x1acbff],
  ice: [0x038cff, 0x32e5fe, 0xeeffff],
  ember: [0xc40022, 0xff1332, 0xffffae],
  ivory: [0xd2d8e8, 0xfffeea, 0xffffff],
} as const
export type Ink = keyof typeof inks

function makeInk(ink: Ink, cloth: boolean) {
  const [base, surface, rim] = inks[ink].map((hex) => new Color(hex).convertLinearToSRGB())
  return new ShaderMaterial({
    name: ink + (cloth ? ' weave' : ' ink'),
    toneMapped: false,
    side: cloth ? DoubleSide : FrontSide,
    defines:
      cloth && ink === 'crimson'
        ? { WEAVE: 1, COMET: 1 }
        : cloth
          ? { WEAVE: 1 }
          : ink === 'red'
            ? { ECLIPSE: 1 }
            : {},
    uniforms: {
      charge: { value: 0 },
      clock: { value: 0 },
      base: { value: base },
      surface: { value: surface },
      rim: { value: rim },
    },
    vertexShader: `
      varying vec3 nView, eye;
      varying vec2 weave;
      varying float shade;
      varying vec3 local;
      void main(){
        vec4 p=vec4(position,1.);
        vec3 n=normal;
        shade=1.;
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
          mat3 basis=mat3(instanceMatrix);
          n=basis*(n/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
        #endif
        #ifdef USE_INSTANCING_COLOR
          shade=instanceColor.r;
        #endif
        local=p.xyz;
        vec4 mv=modelViewMatrix*p;
        nView=normalMatrix*n;
        eye=-mv.xyz;
        weave=uv;
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader: `
      varying vec3 nView,eye;
      varying vec2 weave;
      varying float shade;
      varying vec3 local;
      uniform vec3 base,surface,rim;
      uniform float charge,clock;
      void main(){
        vec3 n=normalize(nView);
        if(!gl_FrontFacing)n=-n;
        float edge=pow(max(0.,1.-abs(dot(n,normalize(eye)))),2.5);
        float diffuse=dot(n,normalize(vec3(-.437,.804,.573)));
        #ifdef WEAVE
          float crease=sin(14.*weave.y+2.55*sin(6.6*weave.x)+1.9*weave.x);
          diffuse+=crease*.095;
          float gather=.48+.52*smoothstep(-.58,.44,diffuse);
          float glint=(1.-smoothstep(.0,.051,min(weave.y,1.-weave.y)))*.38;
          float specular=.179*smoothstep(.73,1.05,diffuse)+.58*edge+glint;
        #else
          float gather=.4+.6*smoothstep(-.81,.61,diffuse);
          float specular=.124*smoothstep(.77,1.04,diffuse)+.72*edge;
        #endif
        vec3 color=mix(mix(base,surface,gather),rim,min(1.,specular));
        #ifdef COMET
          float thread=1.-abs(2.*weave.y-1.);
          float glimmer=.5+.5*sin(weave.x*9.-clock*4.86+weave.y);
          color+=charge*vec3(.107,.023,.016)*(.8+glimmer);
          color+=charge*vec3(.14,.326,.168)*pow(thread,3.)*(glimmer+weave.x*.84);
          color=mix(color,vec3(1.,.876,.62),.44*charge*smoothstep(.826,.986,weave.x));
        #endif
        #ifdef ECLIPSE
          float pulse=.5+.5*sin(clock*5.61+local.y*3.);
          float rimHot=pow(edge,.43);
          vec3 crimson=mix(vec3(.046,.015,.074),vec3(.963,.012,.08),smoothstep(-.16,.63,diffuse));
          vec3 eclipse=mix(crimson,vec3(1.,.092,.097),rimHot);
          eclipse+=vec3(.28,.394,.156)*smoothstep(.248,.83,edge)*(.768+.232*pulse);
          color=mix(color,eclipse,charge);
        #endif
        gl_FragColor=vec4(color*shade,1.);
      }
    `,
  })
}

// Small cohorts share all static topology, GPU programs and palettes. Only
// instance matrices and the animated sheets are private to each performer.
type Pool = {
  users: number
  shapes: Map<string, BufferGeometry>
  colors: Map<string, ShaderMaterial>
}
const pool: Pool = { users: 0, shapes: new Map(), colors: new Map() }
function geometry(key: string, build: () => BufferGeometry) {
  let g = pool.shapes.get(key)
  if (!g) {
    g = build()
    pool.shapes.set(key, g)
  }
  return g
}
export function borrowInk() {
  pool.users++
  let freed = false
  function color(ink: Ink, cloth = false) {
    const id = ink + (cloth ? '-cloth' : '')
    let mat = pool.colors.get(id)
    if (!mat) {
      mat = makeInk(ink, cloth)
      pool.colors.set(id, mat)
    }
    return mat
  }
  function release() {
    if (freed) return
    freed = true
    if (--pool.users === 0) {
      for (const map of [pool.shapes, pool.colors]) {
        for (const entry of map.values()) entry.dispose()
        map.clear()
      }
    }
  }
  return {
    sphere: geometry('ball', () => new SphereGeometry(1, 24, 16)),
    band: geometry('band', () => new SphereGeometry(1, 60, 8, 0, tau, Math.PI * 0.323, Math.PI * 0.153)),
    loop: geometry('fold', () => new TorusGeometry(0.13, 0.036, 10, 40)),
    geometry,
    color,
    release,
  }
}
export type InkPool = ReturnType<typeof borrowInk>
