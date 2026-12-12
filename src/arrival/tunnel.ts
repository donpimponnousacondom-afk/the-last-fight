import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, RepeatWrapping, Sprite, type Material } from 'three'
import { createKit, paintMap, seededRandom, batchMeshes } from '../diorama/construction.js'

// The diorama is cut away at the near rail. Only the reverse shot can see the
// service wall. Keep it separate from the street, the lights and the train.
export function makeReverseWall(exitSign:Material){
  const scene=new Group()
  scene.name='Reverse angle · service tunnel'
  const kit=createKit(scene)
  const {box,cyl,rod,lit,glow}=kit
  const rng=seededRandom(211)
  const brick=paintMap(2048,1024,(ctx:CanvasRenderingContext2D,w:number,h:number)=>{
    ctx.fillStyle='#0c1015'
    ctx.fillRect(0,0,w,h)
    for(let i=0;i<32;i++)for(let j=-1;j<32;j++){
      const x=j*64+(i%2)*32,y=i*32
      const stone=(rng()*13)|0
      ctx.fillStyle='rgb('+(15+stone)+','+(22+stone)+','+(28+stone)+')'
      ctx.fillRect(x+1,y+1,62,30)
      ctx.fillStyle='#788d981e'
      ctx.fillRect(x+2,y+2,61,1)
      ctx.fillStyle='#07080936'
      ctx.fillRect(x+2,y+28,61,3)
    }
    const falloff=ctx.createLinearGradient(0,0,0,h)
    for(const [stop,amount] of [[0,1],[.26,.5],[.49,.18],[.70,.47],[1,1]])
      falloff.addColorStop(stop,'rgba(3,6,10,'+amount+')')
    ctx.fillStyle=falloff
    ctx.fillRect(0,0,w,h)
    for(let i=0;i<600;i++){
      ctx.fillStyle=rng()>.5?'#0409070e':'#564d2908'
      ctx.fillRect(rng()*w,rng()*h,2+rng()*43,20+Math.pow(rng(),4)*440)
    }
  })
  brick.wrapS=RepeatWrapping
  brick.repeat.x=9
  const backdrop=new Mesh(new PlaneGeometry(108,9),new MeshBasicMaterial({map:brick}))
  backdrop.rotation.y=Math.PI
  backdrop.position.set(6,-4.41,19.65)
  kit.root.add(backdrop)
  const iron=lit(0x0d1116),edge=lit(0x253137),rust=lit(0x2d2624),black=lit(0x070b0e)
  const bulb=lit(0xffc673,3.8),signal=lit(0xd51b0a,3.15),glass=lit(0x161715)
  box(4,-8.302,17.13,102,.14,5.56,black)
  box(4,-1.068,16.79,102,.19,6.6,black)
  for(const [y,z,r] of [[-2.23,18.75,.235],[-2.8,19.18,.117],[-6.58,18.89,.116],[-6.89,18.82,.08],[-7.12,18.76,.062],[-4.45,19.33,.037]]){
    cyl(4,y,z,r,r,99,iron,14,0,0,Math.PI/2)
    cyl(4,y+r*.79,z-r*.615,r*.078,r*.078,99,edge,8,0,0,Math.PI/2)
  }
  for(let i=-6;i<=9;i++){
    const x=-1.85+6.37*i
    box(x,-4.87,18.57,.18,7.37,.37,iron)
    for(const dz of [-.21,.21])box(x,-4.84,18.57+dz,.47,7.33,.061,black)
    box(x-.226,-4.83,18.33,.022,7.21,.028,edge)
    for(const side of [-1,1]) {
      rod([x,-3.18,18.55],[x+side*1.35,-1.28,18.55],.129,iron,5)
      for(let j=0;j<13;j++)cyl(x+side*.157,-2.61-j*.412,18.304,.026,.026,.039,edge,8,Math.PI/2)
    }
    for(let j=0;j<3;j++){
      const p=new Vector3(x,-3.12-j*.095,18.35)
      for(let k=1;k<=12;k++) {
        const u=k/12
        const q=new Vector3(x+u*6.37,-3.12-j*.095-4*u*(1-u)*(.15+.04*j),18.35)
        rod(p.toArray(),q.toArray(),.025,j===1?rust:black,7)
        p.copy(q)
      }
    }
    const lamp=x+1.79
    box(lamp,-3.955,19.033,.91,.24,.25,iron)
    box(lamp,-4.018,18.885,.73,.106,.10,bulb)
    glow(lamp,-4.037,18.84,0xff9638,2.93,.36)
    glow(lamp,-4.44,18.78,0xffaf55,4.23,.13)
    for(const side of [-1,1])box(lamp+.313*side,-4.018,18.82,.018,.13,.06,iron)
    if(i%2!==0)continue
    box(x-.53,-5.24,18.11,.48,1.31,.24,black)
    for(let j=0;j<3;j++){
      const y=-4.85-.40*j
      cyl(x-.53,y,17.93,.19,.19,.14,edge,16,Math.PI/2)
      cyl(x-.53,y,17.85,.123,.123,.036,j===2?signal:glass,20,Math.PI/2)
      if(j===2)glow(x-.53,y,17.74,0xff270d,1.83,.43)
    }
  }
  // The face of the existing hanging exit sign seen from the reverse side.
  const exit=new Mesh(new PlaneGeometry(3.245,.742),exitSign)
  exit.position.set(19.22,-3.595,9.241)
  exit.rotation.y=Math.PI
  scene.add(exit)
  batchMeshes(kit.root)
  scene.visible=false
  const finishes=new Map<MeshBasicMaterial,number>()
  kit.root.traverse(node=>{
    if(node instanceof Mesh||node instanceof Sprite){
      const m=node.material as MeshBasicMaterial
      if(!finishes.has(m))finishes.set(m,m.opacity)
    }
  })
  const paint=[...finishes].map(([mat,alpha])=>({mat,color:mat.color.clone(),alpha}))
  return {scene,update(amount:number){
    scene.visible=amount>0
    for(const {mat,color,alpha} of paint){
      mat.color.copy(color).multiplyScalar(amount)
      if(mat.transparent)mat.opacity=alpha*amount
    }
  }}
}
