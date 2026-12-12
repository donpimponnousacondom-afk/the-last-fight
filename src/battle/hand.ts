import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three'
import type { Performer } from './company'
import { ease } from './cast-motion'

const peak = (x: number, mid: number, r: number) => Math.exp(-((x - mid) ** 2) / (r * r))
const restTilt = 0.042
const frontLock = -0.008
export const sealDegrees = 22.5
export const sealRange = { min: 15, max: 30, step: 0.5 }
export function readSeal(value: string | number | null) {
  if (value === null || (typeof value === 'string' && !value.trim())) return sealDegrees
  const n = Number(value)
  if (!Number.isFinite(n)) return sealDegrees
  const { min, max, step } = sealRange
  return Math.max(min, Math.min(max, Math.round(n / step) * step))
}

// Adjust the lower joint around the same point of contact. The spark,
// fingertip overlap and the thin red thread stay registered at every angle.
const angleToSlope = (degrees: number) => Math.tan(restTilt - (degrees * Math.PI) / 180)
const crossHeight = (0.018 - frontLock) / (Math.tan(restTilt) - angleToSlope(sealDegrees))

// The drawing faces the lens, so these angles hold throughout the dolly.
// Both axes are straight where they cross. The rear finger bends only
// outside the overlap. Its shorter tip peeks out just left of the index.
export function fingerAxes(open: number, lock: number, angle = sealDegrees) {
  const degrees = readSeal(angle)
  const rearLock = frontLock + crossHeight * (Math.tan(restTilt) - angleToSlope(degrees))
  const base = 0.096
  const raised = 0.139 * open
  const tilt = restTilt * lock - 0.029 * (1 - lock)
  const reach = raised * (0.817 + 0.075 * lock)
  const frontX = -0.018 * (1 - lock) + frontLock * lock
  const rearX = 0.026 * (1 - lock) + rearLock * lock
  const frontSlope = Math.tan(tilt)
  const rearSlope = Math.tan(tilt + 0.154 * (1 - lock) - (lock * degrees * Math.PI) / 180)
  return {
    front: new Vector4(frontX, base, frontX + frontSlope * raised, base + raised),
    rear: new Vector4(rearX, base, rearX + rearSlope * reach, base + reach),
    meet: new Vector2(frontLock + Math.tan(restTilt) * crossHeight, base + crossHeight),
  }
}

export function makeSign(hero: Performer, release = 10.75) {
  const uniforms = {
    frontAxis: { value: new Vector4() },
    rearAxis: { value: new Vector4() },
    contact: { value: new Vector2() },
    open: { value: 0 },
    lock: { value: 0 },
    spark: { value: 0 },
    tilt: { value: 0 },
    charge: { value: 0 },
  }
  const geo = new PlaneGeometry(1, 1)
  const ink = new ShaderMaterial({
    name: 'Transfer · folded hand seal',
    side: DoubleSide,
    // Preserve the wrist already in the mask at partially covered pixels.
    transparent: true,
    premultipliedAlpha: true,
    forceSinglePass: true,
    toneMapped: false,
    uniforms,
    vertexShader: `
    varying vec2 uvHand;
    uniform float tilt;
    void main(){
      vec4 wrist=modelViewMatrix[3];
      float m=length(modelViewMatrix[0].xyz);
      uvHand=position.xy*vec2(.31,.38)+vec2(0.,.106);
      mat2 turn=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt));
      wrist.xy+=turn*uvHand*m;
      wrist.z+=.013*m;
      gl_Position=projectionMatrix*wrist;
    }`,
    fragmentShader: `
    varying vec2 uvHand;
    uniform vec4 frontAxis,rearAxis;
    uniform vec2 contact;
    uniform float open,lock,spark,charge;
    float stroke(vec2 p,vec2 a,vec2 b,float x,float y){
      vec2 v=b-a;
      float u=clamp(dot(p-a,v)/max(dot(v,v),.0000001),0.,1.);
      return length(p-a-v*u)-mix(x,y,u);
    }
    float joinInk(float a,float b,float w){
      float h=max(w-abs(a-b),0.)/w;
      return min(a,b)-.25*h*h*w;
    }
    // Draw the two contours from their centre lines. Narrow at the
    // distal joint, with a round fingertip and a soft hooked back edge.
    float finger(vec2 p,vec4 axis,float rear){
      vec2 v=axis.zw-axis.xy;
      float u=clamp(dot(p-axis.xy,v)/max(dot(v,v),.0000001),0.,1.);
      vec2 spine=axis.xy+u*v;
      spine.x+=rear*open*lock*(.0075*(1.-smoothstep(.05,.46,u))
        -.0125*smoothstep(.57,.875,u)+.0023*smoothstep(.86,1.,u));
      float w=mix(.0196,.0135,u)-.0007*rear;
      w+=.0012*smoothstep(.38,.47,u)*(1.-smoothstep(.47,.59,u));
      w-=.0008*smoothstep(.74,.89,u);
      return length(p-spine)-w;
    }
    // A pressure-tapered brush mark along a cubic arc.
    float crease(vec2 p,vec2 a,vec2 b,vec2 c,vec2 e,float size){
      vec2 last=a;
      float d=1.,prev=0.;
      for(int i=1;i<=18;i++){
        float t=float(i)/18.;
        float q=1.-t;
        vec2 next=a*q*q*q+3.*b*q*q*t+3.*c*q*t*t+e*t*t*t;
        float w=size*4.*t*(1.-t);
        d=min(d,stroke(p,last,next,prev,w));
        last=next;prev=w;
      }
      return d;
    }
    void main(){
      vec2 p=uvHand;
      vec3 black=vec3(.02353,.02353,.04314);
      vec3 white=vec3(1.,.992,.968);
      vec3 red=vec3(1.,.025,.115);
      float aa=max(fwidth(p.x),fwidth(p.y))*.65;
      float back=finger(p,rearAxis,1.);
      float front=finger(p,frontAxis,0.);
      float palm=stroke(p,vec2(.001,.002),vec2(.004,.058),.047,.055);
      float thumb=stroke(p,vec2(-.039,.044),vec2(-.02,.089),.024,.019);
      float bend=stroke(p,vec2(.022,.099),vec2(.049,.084),.021,.016);
      float small=stroke(p,vec2(.033,.07),vec2(.047,.06),.022,.016);
      float fist=joinInk(joinInk(palm,thumb,.013),joinInk(bend,small,.005),.007);
      float shape=joinInk(fist,min(front,back),.006);
      float mask=1.-smoothstep(-aa,aa,shape);
      if(mask<=.001)discard;
      // Let the strokes taper into the ink before the knuckles meet.
      float thumbLine=crease(p,vec2(-.049,.057),vec2(-.008,.117),vec2(.006,.108),vec2(.029,.079),.0025);
      float tuck=crease(p,vec2(-.009,.070),vec2(.028,.086),vec2(.046,.082),vec2(.045,.044),.00195);
      float accent=1.-smoothstep(-aa,aa,min(thumbLine,tuck));
      float under=1.-smoothstep(-.006,.010,back);
      float seam=(1.-smoothstep(.0018-aa,.0018+aa,abs(front-.0008)))*under*
          smoothstep(.108,.131,p.y)*(1.-smoothstep(.208,.226,p.y));
      vec3 color=mix(black,white,max(seam,accent)*open);
      vec2 r=p-contact;
      float thread=abs(r.y+.194*r.x+.0035*sin(r.x*72.));
      float line=(1.-smoothstep(.0012-aa,.0012+aa,thread))*(1.-smoothstep(.014,.025,abs(r.x)));
      float gleam=abs(r.x)+abs(r.y)*.482;
      float glint=1.-smoothstep(.002+.006*spark-aa,.002+.006*spark+aa,gleam);
      float flare=max(0.,1.-length(r)*32.);
      color=mix(color,red,line*smoothstep(.82,1.,lock));
      color+=vec3(.97,.14,.12)*spark*pow(flare,2.);
      color=mix(color,white,glint*spark);
      color+=vec3(.56,.82,.86)*charge*pow(smoothstep(-.011,.001,shape),1.9)*smoothstep(.049,.124,p.y);
      gl_FragColor=vec4(color*mask,mask);
    }`,
  })
  const hand = new Mesh(geo, ink)
  hand.frustumCulled = false
  hand.name = 'The crossing'
  hero.sockets.right.add(hand)
  const tip = new Vector3()
  function dispose() {
    hand.removeFromParent()
    ink.dispose()
    geo.dispose()
  }
  const target = new Vector3()
  function sample(t: number, angle = sealDegrees) {
    const u = ease(7.072, 9.278, t) - ease(release + 0.29, release + 1.231, t)
    const cross = ease(9.397, 9.916, t) - ease(release + 0.23, release + 0.61, t)
    const near = ease(8.118, 9.328, t) - ease(release + 0.323, release + 0.999, t)
    const twist = peak(t, 9.734, 0.157)
    const snap = peak(t, 9.927, 0.033)
    const push = peak(t, release + 0.164, 0.195)
    hero.body.localToWorld(
      target.set(
        0.531 - 0.132 * near + 0.076 * push,
        1.103 + 0.199 * near + 0.084 * push,
        0.206 + 0.124 * near + 0.119 * push,
      ),
    )
    if (u > 0.0001) {
      hero.grip(1, target, u)
      hero.grip(0, hero.body.localToWorld(target.set(-0.381, 0.818, 0.075)), 0.85 * u)
    }
    hand.visible = u > 0.57
    const scale = Math.max(0.00001, ease(0.57, 0.958, u)) * (1 + 0.035 * peak(t, 9.98, 0.098))
    hand.scale.setScalar(scale)
    const tilt = restTilt + 0.058 * twist - 0.366 * (1 - u) - 0.21 * push
    uniforms.tilt.value = tilt
    const open = ease(8.784, 9.479, t) - ease(release + 0.318, release + 0.893, t)
    const { front, rear, meet } = fingerAxes(open, cross, angle)
    uniforms.frontAxis.value.copy(front)
    uniforms.rearAxis.value.copy(rear)
    uniforms.contact.value.copy(meet)
    uniforms.open.value = open
    uniforms.lock.value = cross
    uniforms.spark.value = snap
    uniforms.charge.value = 0.62 * peak(t, release, 0.116)
    const knot = hero.sockets.right.getWorldPosition(tip)
    const size = hand.getWorldScale(target).y
    knot.x += size * (meet.x * Math.cos(tilt) - meet.y * Math.sin(tilt))
    knot.y += size * (meet.x * Math.sin(tilt) + meet.y * Math.cos(tilt))
    knot.z += size * 0.013
    return knot
  }
  return { sample, dispose, hand }
}
