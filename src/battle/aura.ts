import { AdditiveBlending, Mesh, PlaneGeometry, ShaderMaterial, type PerspectiveCamera } from 'three'

// An ink wash behind the character. The two polar fields have opposite
// handedness. Amber climbs like ribbons. Red falls in a circular undertow.
export function makeAura(solar:boolean) {
 const material=new ShaderMaterial({
   transparent:true,blending:AdditiveBlending,depthWrite:false,depthTest:false,
   toneMapped:false,
   uniforms:{clock:{value:0},gain:{value:0},sun:{value:solar?1:0}},
   vertexShader:`
    varying vec2 uv0;
    void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
   `,
   fragmentShader:`
    varying vec2 uv0;
    uniform float clock,gain,sun;
    float hash(vec2 p){return fract(sin(dot(mod(p,127.),vec2(23.451,71.81)))*45937.409);}
    float noise(vec2 p){
       vec2 cell=floor(p),f=fract(p); f=f*f*(3.-2.*f);
       return mix(mix(hash(cell),hash(cell+vec2(1.,0.)),f.x),
         mix(hash(cell+vec2(0.,1.)),hash(cell+vec2(1.)),f.x),f.y);
    }
    float sharp(float x,float w){return 1.-smoothstep(.0,w,abs(x));}
    void main(){
       vec2 p=uv0*2.-1.;
       p.y-=.03;
       float t=clock*(1.+gain*.4);
       float upward=smoothstep(-.4,.74,p.y);
       vec2 q=vec2(p.x*1.16,p.y-.17*sun);
       q.y*=mix(1.,.75,sun);
       float a=atan(q.y,q.x);
       float radius=length(q);
       float rays=sin(a*17.-t*1.9+1.6*sin(a*7.+t*.7));
       float glow=exp(-4.8*radius*radius);
       float rim=sharp(radius-.505-.012*sin(a*11.-t*2.7),.009);
       float arcs=smoothstep(.03,.55,sin(3.*a+t*1.96)+.25*sin(8.*a-t*1.3));
       float corona=glow*.42+arcs*rim*1.5+(.4+.56*rays)*sharp(radius-.48,.16)*.28;
       // Coloured wash and fine, fast-moving dry brush strands.
       vec2 v=vec2(p.x,p.y-.3*t);
       float wobble=noise(v*vec2(7.,4.))-.5;
       float side=abs(p.x+.052*wobble+.04*sin(p.y*9.-t*2.)*upward);
       float width=.23+.18*sin(3.14*upward)+.12*wobble;
       vec2 ink=vec2(27.*(side-width),v.y*4.);
       float fire=noise(ink)*.58+noise(ink*vec2(3.55,1.45))*.31+noise(ink*7.3)*.11;
       float fall=smoothstep(-.51,-.28,p.y)*(1.-smoothstep(.39,.91,p.y));
       float flame=(.17*glow+smoothstep(.31,.82,fire)*sharp(side-width,.19)*2.)*fall;
       float thread=sharp(side-width+.027*sin(p.y*29.+t*5.),.009)*fall;
       float band=sharp(p.y+.32+.096*p.x*p.x,.006)*sharp(p.x,.69);
       vec2 dust=vec2(p.x*21.,p.y*10.-t*4.+noise(vec2(p.x*16.,1.)));
       vec2 grain=fract(dust)-.5;
       float sparks=step(.73,hash(floor(dust)))*sharp(length(grain*vec2(2.6,.68)),.12);
       vec3 gold=mix(vec3(1.,.24,.035),vec3(1.,.89,.44),clamp(flame*.89+.75*thread,0.,1.));
       vec3 color=mix(vec3(1.,.018,.09),gold,sun);
       float field=mix(corona,flame+.32*corona+thread*.75,sun)+sparks+band*.56;
       float fade=1.-smoothstep(.73,1.,length(p));
       gl_FragColor=vec4(color,clamp(gain*field*fade,0.,1.));
    }`,
 })
 const mesh=new Mesh(new PlaneGeometry(solar?5.4:5.15,solar?5.9:4.85),material)
 mesh.frustumCulled=false
 mesh.name=solar?'Six tails · solar field':'Ink undertow'
 function update(camera:PerspectiveCamera,t:number,power:number) {
   mesh.visible=power>.005
   if(!mesh.visible)return
   mesh.quaternion.copy(camera.quaternion)
   material.uniforms.clock.value=t
   material.uniforms.gain.value=power
 }
 return {mesh,update,dispose:()=>{mesh.removeFromParent();mesh.geometry.dispose();material.dispose()}}
}
