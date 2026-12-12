import {
 ACESFilmicToneMapping,DirectionalLight, Group,HemisphereLight,Mesh,OrthographicCamera,PerspectiveCamera,PlaneGeometry,
 Scene,ShaderMaterial,Vector3,WebGLRenderer,Color
} from 'three'
import {makeCabStudy} from './vehicle-take'
import {Contour} from '../arrival/contour'
import {makeMarks} from '../battle/marks'
import {makePressure} from '../battle/pressure'
import {makeBus,makeMailbox,makeWindowCat} from '../battle/miniatures'
import {performer,relay,profiles,type Performer} from '../battle/company'
import {relics,makeRelic} from '../battle/relics'
import {clamp,ease,type Role} from '../battle/cast-motion'
import {makeSign} from '../battle/hand'
import {release} from '../action/orbit'
import {poseCrown,rivalPosition} from '../action/home'
import {blueExitAt,dropAt} from '../silk/direction'
import {holdOn,dressRelief} from '../battle/rescue'
import {Chrono} from '../review/chrono'
import {makeTake} from '../silk/solve'
import {dress} from '../silk/surface'
import {contact,direct,type Wardrobe} from './take'
export type Model='cast'|'bus'|'cat'|'mail'|'taxi'
export type Camera={yaw:number;pitch:number;scale:number}
export type Options={sealAngle?:number;transparent?:boolean;trace?:boolean;profile?:boolean;alone?:boolean}
const {sin,cos,PI}=Math

function floorLight(){
 const camera=new OrthographicCamera(-1,1,1,-1,0,1)
 const material=new ShaderMaterial({
   depthTest:false,depthWrite:false,toneMapped:false,
   uniforms:{tint:{value:new Color()},ratio:{value:1},air:{value:0},heat:{value:0},zero:{value:.232}},
   vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`
    varying vec2 v;
    uniform float ratio,air,heat,zero;
    uniform vec3 tint;
    float stripe(float d,float w){return 1.-smoothstep(w,w+.00191,abs(d));}
    void main(){
       vec2 p=(v-.5)*vec2(ratio,1.);
       vec2 s=vec2(p.x,v.y-zero);
       float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
       float light=exp(-3.52*dot(p,p));
       vec3 ink=vec3(.063,.067,.083)+vec3(.074,.074,.086)*light;
       ink+=tint*(.051+.207*heat)*exp(-6.*dot(p,p));
       float h=s.y;
       vec2 ground=s*vec2(1.,6.4);
       float d=length(ground);
       float shade=exp(-4.3*d*d);
       float glow=exp(-12.*abs(h+.093)-4.*s.x*s.x);
       ink+=vec3(.068,.063,.071)*glow;
       ink+=tint*(.019*shade+.31*air*exp(-5.*d));
       ink+=.029*exp(-13.*abs(h-.034))*light;
       vec2 grid=vec2(s.x/(1.27-h*3.47),h);
       vec2 g=abs(fract(grid*vec2(9.,17.)+.5)-.5);
       vec2 a=1.-smoothstep(vec2(0.),fwidth(grid)*vec2(11.,21.),g);
       if(h<.13)ink+=.031*max(a.x,a.y)*smoothstep(-.467,-.129,h)*(1.-smoothstep(-.01,.135,h));
       float ring=stripe(d-.371,.00043)*.047+stripe(d-.392,.00096)*.034;
       ink+=ring;
       ink+=.023*grain;
       gl_FragColor=vec4(ink,1.);
    }`
 })
 const mesh=new Mesh(new PlaneGeometry(2,2),material)
 return {camera,mesh,u:material.uniforms}
}
export function makeBench(canvas:HTMLCanvasElement){
 const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
 renderer.autoClear=false;renderer.setClearColor(0,0)
 const camera=new PerspectiveCamera(25,1,.04,100)
 const scene=new Scene()
 const sun=new DirectionalLight(0xffe6cb,2.088)
 sun.position.set(6,9,7)
 const edge=new DirectionalLight(0x7393ff,1.919)
 edge.position.set(-5,5,-4)
 const k=makeMarks()
 const floor=floorLight()
 scene.add(sun,edge,new HemisphereLight(0xe0edff,0xd7b5a7,1.55),k.group)
 const effects=new Group(),actors=new Group(),helpers=new Group()
 const trim=new Contour(),trails=new Chrono()
 const pressure=makePressure(0xffae32,457)
 scene.add(pressure.body)
 const rig=new Map<Role,Performer>()
 const prop={taxi:makeCabStudy(),bus:makeBus('crush'),cat:makeWindowCat(),mail:makeMailbox()}
 for(const m of Object.values(prop)){scene.add(m.body);m.body.visible=false}
 let model:Model='cast'
 let hero:Performer,wearer:Performer
 let sign:ReturnType<typeof makeSign>|undefined
 let crown:ReturnType<typeof makeRelic>|undefined
 let guard:Performer|undefined
 let shadow:ReturnType<typeof k.shade>|undefined
 let relief:ReturnType<typeof k.shade>|undefined
 let cloth:ReturnType<typeof dress>|undefined
 let transfer:ReturnType<typeof relay>|undefined
 let state:Wardrobe,plan:ReturnType<typeof direct>
 let duration=0
 const centre=new Vector3()
 const feet=new Vector3()
 function actor(role:Role){
   if(!rig.has(role))rig.set(role,performer(role))
   const a=rig.get(role)!
   a.finish(0,0);a.body.visible=true
   a.body.position.set(0,0,0)
   a.body.rotation.set(0,0,0);a.body.scale.setScalar(1)
   actors.add(a.body)
   if(a.aura)effects.add(a.aura.mesh)
   return a
 }
 function reset(input:Wardrobe,next:Model='cast',variant=4){
   floor.u.air.value=0
   floor.u.heat.value=0
   state=structuredClone(input)
   model=next
   transfer?.dispose();transfer=undefined
   sign?.dispose();sign=undefined
   crown?.dispose();crown=undefined
   guard?.dispose();guard=undefined
   shadow=undefined;relief=undefined
   cloth?.dispose();cloth=undefined
   actors.clear();effects.clear();helpers.clear();k.clear()
   for(const a of rig.values())a.wardrobe([])
   for(const m of Object.values(prop))m.body.visible=false
   pressure.sample(-1)
   plan=direct(state)
   const {role,action,energy,mode,focus,items}=state
   const featured=relics.find(i=>i.id===focus)!
   const pass=mode==='pass'
   const holder=pass&&role==='hero'?featured.wave:role
   floor.u.tint.value.set(model==='cast'?profiles[holder].color:'#e4b785').convertLinearToSRGB()
   if(model!=='cast'){
     prop[model].body.visible=true
     if(model==='bus')k.shade(0,0,0,13,3.8)
     if(model==='taxi'){
       prop.taxi.select(variant)
       k.shade(0,0,0,6.11,2.52)
       for(const x of [-1.47,1.42])for(const z of [-.828,.828])k.shade(x,.01,z,1.333,.645)
     }
     if(model==='mail')k.shade(0,0,0,1.73,.929)
     if(model==='cat')k.shade(0,0,0,3.14,.919)
     duration=model==='bus'?6.62:model==='taxi'?5.64:model==='cat'?4.171:3.913
     return Math.round(duration*60)
   }
   wearer=actor(holder)
   const extra=holder==='hero'&&(energy>0||mode==='ascend'||action==='ascend')
   cloth=dress(wearer,makeTake(holder,plan.at,plan.start+plan.duration,extra,plan.repeat))
   if(pass){
      hero=actor('hero')
      wearer.body.position.x=-1.876
      hero.body.position.x=1.876;hero.body.scale.x=-1
      transfer=relay(focus,wearer,hero,actors)
      k.shade(-1.876,0,0);k.shade(1.876,0,0)
   }else{
      shadow=k.shade(0,0,0,1.637,.81)
      if(mode==='cross')sign=makeSign(wearer,release)
      else if(mode==='rescue'){
        guard=performer(role)
        dressRelief(guard)
        helpers.add(guard.body)
        relief=k.shade(0,0,0,1.27,.62)
      }else if(mode==='launch'){
        crown=makeRelic('black-crown')
        crown.mount()
        actors.add(crown.body)
      }else wearer.wardrobe(items)
   }
   duration=plan.duration
   if(mode==='rescue')pressure.body.position.set(2.17,.014,0)
   else if(mode==='cross')pressure.body.position.set(.387,1.456,.227)
   else if(mode==='wave'||mode==='fall')pressure.body.position.set(1.614,.014,0)
   else pressure.body.position.set(.03,.014,0)
   return plan.frames
 }
 function pose(t:number,sealAngle?:number){
   const u=clamp(t/duration)
   if(model!=='cast'){
      if(model==='bus')prop.bus.pose(t,clamp((t-.976)/4.482),ease(.016,.137,u))
      if(model==='taxi')prop.taxi.pose(t)
      if(model==='cat')prop.cat.pose(t,ease(.561,.986,u),Math.sin(PI*ease(.344,.468,u)))
      if(model==='mail')prop.mail.pose(t,ease(.036,.837,u))
      return
   }
   const time=t+plan.start
   const key=cloth!.seek(time)
   wearer.finish(key.action==='fall'?ease(.16,.76,key.phase)*.85:0)
   const {role,mode}=state
   if(sign){
     wearer.body.position.fromArray(key.root!)
     sign.sample(time,sealAngle)
   }else if(guard&&role!=='red'&&role!=='hero'){
     const {carrier:a,dropped,twist,grip,raise}=blueExitAt(time,role)
     wearer.body.position.set(dropped.x,dropped.y,dropped.z)
     wearer.body.rotation.set(0,0,dropped.roll,'YXZ')
     wearer.body.scale.x=dropped.face
     guard.body.position.set(a.x,a.y,a.z)
     guard.body.rotation.set(0,twist,a.roll,'YXZ')
     guard.body.scale.x=a.face
     guard.pose(time,a.action,a.phase,0,a.blend)
     guard.finish(.152+.119*raise,0)
     holdOn(guard,wearer,grip)
     relief!.position.set(a.x,.019,a.z)
   }else if(crown){
     const {fx,fy,roll}=rivalPosition(time)
     wearer.body.position.set(fx-13.041,fy,0)
     wearer.body.scale.x=-1
     wearer.body.rotation.set(0,0,roll,'YXZ')
     wearer.finish(.241+.296*ease(2.687,2.738,time)+.431*ease(5.791,5.883,time))
     poseCrown(crown,wearer.sockets.head,time,roll,0,-13.041)
   }
   if(shadow){
     shadow.position.x=wearer.body.position.x
     const f=1/(1+Math.max(0,wearer.body.position.y)*.71)
     shadow.scale.set(1.637*f,.81*f,1)
   }
   const age=mode==='wave'||mode==='fall'?t-contact:mode==='ascend'?t-.774:mode==='cross'?time-release:mode==='rescue'?time-dropAt:mode==='launch'?time-7.208:-1
   const strength=.616+state.energy/282
   pressure.sample(age,strength)
   if(transfer){
     hero.pose(t,'brace',.357*ease(.41,1.744,t)+.581*ease(2.093,3.1,t),0)
     transfer.sample(ease(.643,1.969,t),t)
     hero.light(camera,t)
   }
   wearer.light(camera,t)
   floor.u.heat.value=key.power??0
   floor.u.air.value=age>0?Math.exp(-4.72*age):0
 }
 function draw(frame:number,w:number,h:number,view:Camera,opts:Options={}){
   const t=Math.max(0,Math.min(frame/60,duration))
   if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
   const aspect=w/h
   camera.aspect=aspect
   camera.updateProjectionMatrix()
   const {yaw,pitch,scale}=view
   const {action,role,mode,energy}=state
   const wings=role==='hero'&&(mode==='ascend'||action==='ascend'||energy>0)
   const large=role==='blue'||role==='red'
   const travel=mode==='fall'||(mode==='cycle'&&['rise','fall'].includes(action))
   const power=mode==='ascend'||action==='ascend'
   const jump=mode==='cycle'&&['spin','leap','rebound','run'].includes(action)
   const extra=mode==='wave'||mode==='fall'
   let height=power?4.612:jump?4.36:extra?4.112:role==='red'?3.548:3.232
   let length=power?6.14:large?5.672:wings?5.663:role==='hero'?4.448:4.108
   let x=wings?0:role==='blue'?-.991:role==='red'?-.649:role==='hero'?-.571:-.131
   let y=height*.386
   if(model==='bus'){height=7.131;length=17.1;x=0;y=1.98}
   else if(model==='taxi'){height=3.63;length=7.21;x=0;y=.822}
   else if(model==='cat'){height=4.49;length=4.14;x=0;y=1.33}
   else if(model==='mail'){height=2.31;length=2.89;x=.327;y=.512}
   else if(transfer){height=4.478;length=10.603;x=0;y=1.091}
   else if(mode==='cross'){
     const close=ease(.414,2.632,t)-ease(4.012,4.658,t)
     x=-.472+.651*close
     y=1.145+.311*close
     height=3.017-1.773*close;length=4.273-2.472*close
   }else if(mode==='rescue'&&role!=='red'&&role!=='hero'){
     const time=t+plan.start
     const {dropped,raise}=blueExitAt(time,role)
     const settle=ease(3.233,4.978,time)-.43*raise
     x=dropped.x-.667-.358*settle+.352*raise
     y=1.044-.388*settle
     height=3.179-.631*settle;length=5.579-.627*settle
   }else if(mode==='launch'){
     const time=t+plan.start
     const {fx,fy}=rivalPosition(time)
     const follow=ease(7.11,7.931,time)
     x=fx-13.041+.684-.422*follow
     y=1.251+.47*Math.max(0,fy)+.622*follow
     height=4.367+1.231*follow;length=6.028+2.641*follow
   }else if(travel){
     const key=plan.at(t)
     const down=key.action==='rise'?1-key.phase:key.phase
     x-=.422*ease(.1,.938,down)
     y-=.609*ease(.233,.946,down)
   }
   if(opts.profile){height=2.489;length=3.223;y=role==='red'?1.285:1.119;x=large?-.41:-.206}
   const half=.5*Math.max(height,length/aspect)/scale
   let radius=half/Math.tan(camera.fov*PI/360)
   centre.set(mode==='launch'||mode==='rescue'?x:x*cos(yaw),y,0)
   const age=model!=='cast'?-1:extra?t-contact:power?t-.774:-1
   const impact=age>=0?Math.exp(-5.4*age):0
   if(!opts.transparent)centre.y+=impact*.037*cos(64*age)
   camera.position.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)).multiplyScalar(radius).add(centre)
   camera.lookAt(centre)
   camera.updateMatrixWorld(true)
   floor.u.ratio.value=aspect
   floor.u.zero.value=.5+.5*feet.set(centre.x,0,0).project(camera).y
   if(opts.trace){
      const times=[-24,24,-16,16,-8,8].map(n=>n+frame).filter(n=>n>=0&&n<60*duration)
      trails.gather(renderer,camera,w,h,times,n=>{pose(n/60,opts.sealAngle);return model!=='cast'?[prop[model].body]:guard?[actors,helpers]:[actors]},frame,model!=='cast')
   }else trails.enabled=false
   pose(t,opts.sealAngle)
   renderer.setRenderTarget(null);renderer.clear()
   if(!opts.transparent){
     renderer.render(floor.mesh,floor.camera)
     renderer.render(scene,camera)
     if(model==='cast')renderer.render(effects,camera)
     trails.overlay(renderer)
   }else if(model!=='cast'){
     k.group.visible=false;renderer.render(scene,camera);k.group.visible=true
   }
   if(model==='cast'){
     const back=guard&&cos(yaw)<0
     const pass=(ink:Group)=>trim.render(renderer,camera,ink,null,w,h,radius,role==='white'?1.244:1.074,role==='white'&&!transfer)
     if(back)pass(helpers)
     pass(actors)
     if(guard&&!back)pass(helpers)
   }
   return canvas
 }
 return {reset,draw,renderer,camera,summary(){return {model,state,duration,supports:!!guard,hand:!!sign?.hand.visible,crown:!!crown?.body.visible,owner:transfer?(hero.held.size?'hero':wearer.held.size?wearer.role:'air'):state?.role,
   cloth:cloth?.group.children.filter(c=>c.visible).length??0}}}
}
