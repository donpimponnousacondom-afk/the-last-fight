import { PerspectiveCamera, Spherical, Vector3 } from 'three'
import { add, clamp, subtract, type CameraPose, type Vec3 } from './tracks'
import { toRad } from './cast'

function spherical(p:CameraPose) {
  return new Spherical().setFromVector3(new Vector3(...subtract(p.position,p.target)))
}
function translate(p:CameraPose,delta:Vec3) {
  return {...p,position:add(p.position,delta),target:add(p.target,delta)}
}
function transition(a:CameraPose,b:CameraPose,amount:number):CameraPose {
  const u=clamp(amount,0,1)
  if(u>=1)return b
  const t=u*u*u*(10+u*(-15+6*u))
  const mix=(x:number,y:number)=>x+(y-x)*t
  const start=spherical(a),end=spherical(b),turn=end.theta-start.theta
  const target=new Vector3(...a.target).lerp(new Vector3(...b.target),t)
  const position=new Vector3().setFromSphericalCoords(mix(start.radius,end.radius),mix(start.phi,end.phi),
    start.theta+Math.atan2(Math.sin(turn),Math.cos(turn))*t).add(target)
  return {position:position.toArray(),target:target.toArray(),fov:mix(a.fov,b.fov),roll:mix(a.roll,b.roll)}
}
export function cameraTransform(camera:PerspectiveCamera,p:CameraPose,aspect:number) {
  camera.position.set(...p.position)
  camera.up.set(0,1,0)
  camera.lookAt(...p.target)
  camera.rotateZ(p.roll*toRad)
  camera.aspect=aspect
  camera.fov=p.fov
  const distance=Math.hypot(...subtract(p.position,p.target))
  camera.near=clamp((distance-28)*.05,Math.min(.15,distance*.06),3.5)
  camera.far=Math.max(650,distance+150)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

type Gesture = 'orbit'|'look'|'pan'
type Point = {x:number;y:number}
type InputHandler = {
  begin:()=>void
  move:(pose:CameraPose)=>void
  pick:(point:Point,double:boolean)=>void
  precise:()=>boolean
}

export class Rig {
  readonly camera=new PerspectiveCamera()
  pose:CameraPose
  private motion?:{ from:CameraPose; to:CameraPose; start:number }
  private pointers=new Map<number,Point>()
  private drag?:{kind:Gesture; origin:Point; moved:boolean;pick:boolean}
  private down=new Set<string>()
  private lastWheel=-Infinity
  private velocity={x:0,y:0}
  private lastTap={x:-100,y:-100,time:-Infinity}
  private height=1
  constructor(readonly element:HTMLElement,initial:CameraPose,private input:InputHandler) {
    this.pose=initial
    this.resize(element.clientWidth,element.clientHeight)
    element.addEventListener('contextmenu',event=>event.preventDefault())
    element.addEventListener('pointerdown',this.press)
    element.addEventListener('pointermove',this.dragTo)
    element.addEventListener('pointerup',this.release)
    element.addEventListener('pointercancel',this.cancel)
    element.addEventListener('lostpointercapture',this.cancel)
    element.addEventListener('wheel',this.wheel,{passive:false})
    window.addEventListener('keyup',event=>this.down.delete(event.key.toLowerCase()))
    window.addEventListener('blur',()=>this.stop())
  }
  resize(width:number,height:number,aspect=width/height) {
    this.height=Math.max(1,height)
    cameraTransform(this.camera,this.pose,aspect)
  }
  set(pose:CameraPose) {
    this.pose=pose
    cameraTransform(this.camera,pose,this.camera.aspect)
  }
  stop(){
    this.velocity={x:0,y:0}
    this.motion=undefined
    this.down.clear()
  }
  get moving() {return !!this.motion||this.down.size>0||this.drag?.moved||Math.abs(this.velocity.x)+Math.abs(this.velocity.y)>.05}
  flyTo(to:CameraPose,instant=false){
    this.stop()
    if(instant||matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.change(to)
    }else{
      this.motion={from:this.pose,to,start:performance.now()}
    }
  }
  private begin(){
    this.stop()
    this.input.begin()
  }
  private change(p:CameraPose) {
    this.set(p)
    this.input.move(p)
  }
  private basis(x:number,y:number,z=0):Vector3 {
    return new Vector3(x,y,z).applyQuaternion(this.camera.quaternion)
  }
  private orbit(dx:number,dy:number,look=false) {
    const turn=spherical(this.pose)
    turn.theta+=dx
    turn.phi=clamp(turn.phi+dy,.001,Math.PI-.001)
    const offset=new Vector3().setFromSpherical(turn).toArray()
    if(look)this.change({...this.pose,target:subtract(this.pose.position,offset)})
    else this.change({...this.pose,position:add(this.pose.target,offset)})
  }
  private pan(dx:number,dy:number){
    const units=2*spherical(this.pose).radius*Math.tan(this.pose.fov*toRad/2)/this.height*.81
    this.change(translate(this.pose,this.basis(-dx*units,dy*units).toArray()))
  }
  private adjustDistance(factor:number,pivot?:Point) {
    const p=this.pose,offset=new Vector3(...subtract(p.position,p.target))
    const distance=offset.length(),next=clamp(distance*factor,.04,1500)
    const halfHeight=(distance-next)*Math.tan(p.fov*toRad/2)
    const delta=pivot?this.basis(pivot.x*halfHeight*this.camera.aspect,pivot.y*halfHeight):new Vector3()
    const target=new Vector3(...p.target).add(delta)
    const position=offset.setLength(next).add(target)
    this.change({...p,position:position.toArray(),target:target.toArray()})
  }
  dolly(factor:number){
    this.begin()
    this.adjustDistance(factor)
  }
  private point({x,y}:Point):Point {
    const rect=this.element.getBoundingClientRect()
    return {x:(x-rect.left)/rect.width*2-1,y:1-(y-rect.top)/rect.height*2}
  }
  private wheel=(event:WheelEvent)=>{
    event.preventDefault()
    const now=performance.now()
    if(now-this.lastWheel>250)this.begin()
    this.lastWheel=now
    const scale=event.deltaMode===1?16:event.deltaMode===2?this.height:1
    const delta=event.deltaY*scale*(event.ctrlKey?8:1)
    this.adjustDistance(Math.exp(clamp(delta*.00105,-.65,.65)),this.point(event))
  }
  private press=(e:PointerEvent)=>{
    if(e.button>2||this.pointers.size>=2)return
    this.element.focus({preventScroll:true})
    this.element.setPointerCapture(e.pointerId)
    this.velocity={x:0,y:0}
    const origin={x:e.clientX,y:e.clientY}
    this.pointers.set(e.pointerId,origin)
    if(this.pointers.size===1){
      const pan=e.button!==0||e.ctrlKey||e.shiftKey||e.metaKey
      this.drag={kind:pan?'pan':e.altKey?'look':'orbit',origin,moved:false,pick:!pan}
    }else if(this.drag){
      this.drag.pick=false
    }
  }
  private dragTo=(e:PointerEvent)=>{
    const previous=this.pointers.get(e.pointerId),gesture=this.drag
    if(!previous||!gesture)return
    const current={x:e.clientX,y:e.clientY}
    if(!gesture.moved){
      if(this.pointers.size===1&&Math.hypot(current.x-gesture.origin.x,current.y-gesture.origin.y)<3)return
      this.begin()
      gesture.moved=true
    }
    const dx=current.x-previous.x,dy=current.y-previous.y
    this.pointers.set(e.pointerId,current)
    if(this.pointers.size===2) {
      const other=[...this.pointers.values()].find(x=>x!==current)!
      const a=Math.hypot(previous.x-other.x,previous.y-other.y)
      const b=Math.hypot(current.x-other.x,current.y-other.y)
      const center=this.point({x:(current.x+other.x)/2,y:(current.y+other.y)/2})
      if(a>8&&b>8)this.adjustDistance(Math.pow(a/b,.87),center)
      this.pan(dx/2,dy/2)
      this.velocity={x:0,y:0}
    }else if(gesture.kind==='pan'){
      this.pan(dx,dy)
    }else{
      const look=gesture.kind==='look'
      const scale=(look?this.pose.fov*toRad:2*Math.PI*.61)/this.height
      const x=-dx*scale,y=-dy*scale
      this.orbit(x,y,look)
      if(!look&&!this.input.precise())this.velocity={x:x*14,y:y*14}
    }
  }
  private cancel=(e:PointerEvent)=>{
    this.pointers.delete(e.pointerId)
    if(!this.pointers.size)this.drag=undefined
  }
  private release=(e:PointerEvent)=>{
    if(this.drag?.pick&&!this.drag.moved&&this.pointers.size===1){
      const now=performance.now()
      const double=now-this.lastTap.time<340&&Math.hypot(this.lastTap.x-e.x,this.lastTap.y-e.y)<14
      this.lastTap={x:e.x,y:e.y,time:double?-Infinity:now}
      this.input.pick(this.point(e),double)
    }
    this.cancel(e)
  }
  key(key:string,shift:boolean){
    if(key.startsWith('arrow')){
      this.begin()
      const step=shift?.1:1
      this.orbit(key==='arrowleft'?-.105*step:key==='arrowright'?.105*step:0,
                 key==='arrowup'?-.08*step:key==='arrowdown'?.08*step:0)
      return true
    }
    if(!['w','a','s','d','q','e'].includes(key))return false
    if(!this.down.size)this.begin()
    this.down.add(key)
    if(shift)this.down.add('shift')
    return true
  }
  update(now:number,dt:number){
    if(this.motion) {
      const t=(now-this.motion.start)/1070
      this.change(transition(this.motion.from,this.motion.to,t))
      if(t>=1)this.motion=undefined
    }
    if(!this.drag&&Math.abs(this.velocity.x)+Math.abs(this.velocity.y)>.05) {
      const dtc=Math.min(.05,dt), friction=Math.exp(-10*dtc)
      this.orbit(this.velocity.x*dtc,this.velocity.y*dtc)
      this.velocity.x*=friction
      this.velocity.y*=friction
    }
    const pressed=(k:string)=>Number(this.down.has(k))
    if(this.down.size){
      const direction=this.basis(pressed('d')-pressed('a'),0,pressed('s')-pressed('w'))
      direction.y+=pressed('e')-pressed('q')
      const speed=clamp(spherical(this.pose).radius*.32,1,18)*(this.down.has('shift')?.16:1)
      if(direction.lengthSq()>0)this.change(translate(this.pose,direction.setLength(speed*Math.min(.08,dt)).toArray()))
    }
  }
}
