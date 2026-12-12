import {
  FramebufferTexture,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  type WebGLRenderer,
  type PerspectiveCamera,
} from 'three'
import { release, turnStart, turnEnd, stopZ } from './orbit'
import { lastHits, homePoints } from './home'
import { smooth } from './stage'
import { platformContacts, platformKick } from './ascent'
import { clashTimes } from './intercepts'
import { checkAt, echoContact, echoMarks } from './last-echo'
import { contacts } from './rival-duel'
import { crownHit } from './rival-motion'
import { burstAt, catchAt, skyPane } from './sky-motion'
import { answerMark } from './sky'
import { hotHems } from './sky-embers'

type Stock = 0 | 1 | 2 | 3
type Flash = { time: number; kind: Stock; strength: number; at: number[] }
function cue(time: number, kind: Stock, strength: number, at: number[]): Flash {
  return { time, kind, strength, at }
}
// A negative is reserved for the orbit. A few of the faster exchanges
// have only a very brief change in light. A miss has no optical event.
// Coordinates on the street are the eight registered socket crossings,
// tested against the live cast, not the location of the travelling camera.
export const streetMarks = [
  [4.68419, 0.98475, 13.16981],
  [-0.27801, 1.25038, 13.29807],
  [-7.51951, 1.046, 13.21879],
  [5.26148, 2.19139, 12.40048],
  [-0.62954, 1.06399, 13.11416],
  [0.07391, 1.06702, 13.145],
  [-6.39009, 11.14523, 4.9361],
  [-5.8351, 10.71698, 4.9938],
]
export const events: Flash[] = [
  cue(platformKick, 0, 0.487, [4.421, -5.763, 10.553]),
  cue(platformContacts[3], 0, 0.621, [4.38, -5.7, 10.493]),
  ...clashTimes.map((time, i) =>
    cue(time, i > 5 ? 0 : 1, [0.39, 0.23, 0.269, 0.576, 0.701, 0.617, 0.426, 0.57][i], streetMarks[i]),
  ),
  cue(turnStart + release, 2, 1, [0.352, 1.433, stopZ + 0.226]),
  cue(turnEnd + checkAt, 0, 0.327, echoMarks.clash.toArray()),
  cue(turnEnd + echoContact, 0, 0.67, echoMarks.hit.toArray()),
  ...contacts.map(({ at, point }, i) =>
    cue(at, i === 0 ? 0 : 3, [0.61, 0.251, 0.212, 0.313, 0.384, 0.32, 0.517][i], point),
  ),
  cue(crownHit, 3, 0.722, [1.31, 7.256, 17.905]),
  cue(burstAt, 1, 0.954, [-1.6, 9.98, 25.25]),
  ...Array.from({ length: 4 }, (_, i) => {
    const { at, point } = answerMark(i)
    return cue(at, i % 2 ? 3 : 1, [0.439, 0.368, 0.437, 0.582][i], point.toArray())
  }),
  cue(catchAt, 1, 0.359, skyPane(catchAt).position),
  ...[0, 2, 4, 5, 7].map((i, n) =>
    cue(
      107 + lastHits[i],
      i === 0 || i === 4 ? 3 : 1,
      [0.469, 0.532, 0.449, 0.56, 0.967][n],
      homePoints[i],
    ),
  ),
]

// All envelopes are functions of exposure time. The 180° shutter can
// sample subframes in any order, including across a splice in the cast.
export function filmHit(seconds: number) {
  const event = events.findLast((e) => e.time <= seconds)
  if (!event) return
  const age = seconds - event.time
  const limit = event.kind === 2 ? 0.932 : 0.114 + 0.407 * event.strength
  if (age >= limit) return
  const gain = event.strength * (1 - smooth(age, limit * 0.714, limit))
  const flash = 1 - smooth(age, event.kind === 2 ? 0.046 : 0.014, event.kind === 2 ? 0.091 : 0.051)
  const split = smooth(event.strength, 0.428, 0.897) * (1 - smooth(age, 0.012, 0.05))
  return { event, age, gain, flash, split }
}
export function makeShock() {
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  let plate: FramebufferTexture | undefined
  const point = new Vector3()
  const uniforms = {
    plate: { value: null as FramebufferTexture | null },
    age: { value: 0 },
    stock: { value: false },
    flash: { value: 0 },
    split: { value: 0 },
    heat: { value: 0 },
    plumes: { value: Array.from({ length: 6 }, () => new Vector2(30, 30)) },
    clock: { value: 0 },
    gain: { value: 0 },
    kind: { value: 0 },
    centre: { value: new Vector2() },
    px: { value: new Vector2() },
  }
  const sh = new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
    varying vec2 uv0;
    void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}
   `,
    fragmentShader: `
    uniform sampler2D plate;
    varying vec2 uv0;
    uniform vec2 centre,px;
    uniform bool stock;
    uniform float age,gain,kind,flash,split,heat,clock;
    uniform vec2 plumes[6];
    float hash(float x){return fract(sin(147.797*x+94.42)*14139.79);}
    float luma(vec3 x){return dot(x,vec3(.243,.692,.065));}
    float sampleInk(vec2 q){return luma(texture2D(plate,q).rgb);}
    // Close, out of focus streaks are projected into a fan in front
    // of the camera. Each streak has a fixed bearing, delay and velocity.
    float spray(vec2 polar, float now) {
      float lane=polar.y*9.39;
      float j=floor(lane),u=fract(lane);
      float x=hash(j*1.173+4.),y=hash(j+.89);
      float birth=.014+.137*x;
      float d=(now-birth)*(2.33+4.49*y);
      float length=.027+.143*x*x;
      float lead=polar.x-d-.152-.128*y;
      float line=(u-.158-.684*y)*polar.x*.1065;
      float blur=.0008+.0022*x*x+.0034*max(0.,d);
      float across=exp(-abs(line)/blur);
      float along=smoothstep(-length,-.002,lead)*(1.-smoothstep(-.002,blur*1.73,lead));
      float vapor=exp(-abs(line)/(blur*5.31)-abs(lead)*11.5);
      return (across*along+.102*vapor)*smoothstep(.0,.026,d)*(1.-smoothstep(.489,1.143,d))*(.14+.92*hash(9.*j));
    }
    // A refracted patch rises off each live tip rather than the whole
    // plate wavering. Leave the contour at the centre of the tip sharp.
    vec2 thermal(vec2 uv) {
      if(heat<=.0)return vec2(0.);
      float m=0.;
      for(int i=0;i<6;i++) {
        vec2 d=(uv-plumes[i])*vec2(1.77778,1.);
        float c=length(d*vec2(1.12,.813));
        d.y-=.036;
        m=max(m,exp(-dot(d,d)*242.)*smoothstep(.012,.036,c));
      }
      vec2 q=vec2(uv.x*193.,uv.y*117.-clock*10.);
      vec2 ripple=vec2(sin(1.33*q.y+1.4*sin(q.x))+.33*cos(1.86*q.x+.91*q.y),
        .67*cos(q.x+sin(2.31*q.y))+.23*sin(2.17*q.x));
      return heat*m*ripple*vec2(.00186,.00292);
    }
    void main(){
      bool burst=abs(kind-2.)<.1;
      vec2 p=uv0-centre;
      vec2 aspect=vec2(1.777778,1.);
      float r=length(p*aspect);
      float a=atan(p.y,p.x*aspect.x+1e-8);
      float t=age*(burst?.87:1.55);
      float reach=.011+1.93*t-.74*t*t;
      float delta=r-reach;
      float shock=exp(-abs(delta)*27.);
      float local=exp(-6.43*t);
      float spread=smoothstep(.04,.31,r);
      float scroll=cos(148.*delta)*shock;
      float pull=.0096*spread*local+.0094*scroll;
      vec2 axis=p/max(.025,r);
      vec2 q=stock?uv0:uv0+gain*axis*pull+thermal(uv0);
      vec2 bias=stock?vec2(0.):axis*split*gain*(.0054*spread+.0019*shock);
      vec3 original=texture2D(plate,q).rgb;
      vec3 c=vec3(texture2D(plate,q+bias).r,original.g,texture2D(plate,q-bias).b);
       vec3 tint=kind>2.5?vec3(1.,.232,.196):kind>.5&&kind<1.5?vec3(1.,.773,.369):vec3(.641,.948,1.);
      // Expose the wet miniature and the radial spray underneath the
      // drawings. The single negative exposure also inverts the ink.
      if(flash>0.){
        float v=luma(original);
        vec2 dx=vec2(px.x*1.41,0.),dy=vec2(0.,px.y*1.41);
        float edge=abs(sampleInk(q+dx)-sampleInk(q-dx))+abs(sampleInk(q+dy)-sampleInk(q-dy));
        float ink=smoothstep(.123,.274,v);
        float lightLine=smoothstep(.105,.32,edge);
        float silhouette=1.-ink;
        vec3 print=vec3(.018,.021,.033)+(.812*silhouette+.132*(1.-v))*tint;
        if(!burst)print=mix(.035*tint,mix(tint,vec3(1.),.408),smoothstep(.114,.424,v));
        print=mix(print,vec3(1.),lightLine);
        if(burst&&original.r>.46&&original.r>original.g*1.85)print=original;
        // A whole-frame exposure under the ink. The hottest part of
        // the pulse is on the first two drawings, then the hold clears.
        float field=flash*gain;
        float screen=(.136+.251*gain)*field;
        c=1.-(1.-c)*(1.-screen*mix(tint,vec3(1.),.424));
        c=mix(c,print,field*(burst?1.:.526));
        if(!burst){
          float black=1.-smoothstep(.025,.121,v);
          c=mix(c,original,black*.844*field);
        }
      }
      if(!stock){ gl_FragColor=vec4(c,1.); return; }
      float j=floor(a*69.);
      float tip=hash(j);
      float brush=pow(max(0.,cos((fract(a*69.)-.5)*6.283)),12.+tip*19.);
      brush*=smoothstep(.049+tip*.562,.845,r)*(.241+.71*hash(j*1.913));
      float rip=pow(.5+.5*cos(delta*176.),8.)*shock;
      c+=tint*gain*(brush*exp(-4.3*t)*1.24+.316*(1.-smoothstep(.26,.65,t))*rip);
      if(gain>.39&&age<.446){
        float flecks=spray(vec2(r,a),age)*smoothstep(.223,.45,r)*smoothstep(.39,.793,gain);
        c+=mix(tint,vec3(1.),.352)*flecks;
      }
      gl_FragColor=vec4(c,1.);
    }`,
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), sh)
  quad.frustumCulled = false
  return function shock(r: WebGLRenderer, cam: PerspectiveCamera, frame: number, stock = false) {
    const seconds = frame / 60
    const hit = filmHit(seconds)
    if (stock && !hit) return
    const hems = stock ? [] : hotHems(seconds)
    if (!hit && !hems.length) return
    if (hit) point.fromArray(hit.event.at).project(cam)
    const active =
      !!hit && point.z > -1 && point.z < 1 && Math.abs(point.x) < 1.24 && Math.abs(point.y) < 1.22
    if (!active && !hems.length) return
    if (!active) point.set(0, 0, 0)
    uniforms.stock.value = stock
    uniforms.clock.value = seconds - 92
    uniforms.heat.value = hems.length
      ? smooth(seconds, burstAt - 0.027, burstAt + 0.439) * (1 - smooth(seconds, 95.083, 96))
      : 0
    for (const [i, p] of uniforms.plumes.value.entries()) {
      const hem = hems[i]?.project(cam)
      if (!hem || hem.z <= -1 || hem.z >= 1) p.set(30, 30)
      else p.set(0.5 + 0.5 * hem.x, 0.5 + 0.5 * hem.y)
    }
    const { width: w, height: h } = r.domElement
    if (!plate || plate.image.width !== w || plate.image.height !== h) {
      plate?.dispose()
      plate = new FramebufferTexture(w, h)
      plate.minFilter = plate.magFilter = LinearFilter
      uniforms.plate.value = plate
    }
    uniforms.age.value = hit?.age ?? 1
    uniforms.gain.value = active && hit ? hit.gain : 0
    uniforms.centre.value.set(point.x * 0.5 + 0.5, point.y * 0.5 + 0.5)
    uniforms.kind.value = hit?.event.kind ?? 0
    // A single pass owns the exposure. The other only refracts or scatters.
    uniforms.flash.value = hit && stock !== (hit.event.kind === 2) ? hit.flash : 0
    uniforms.split.value = hit?.split ?? 0
    uniforms.px.value.set(1 / w, 1 / h)
    r.copyFramebufferToTexture(plate)
    r.render(quad, lens)
  }
}
