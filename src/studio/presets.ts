import {Vector3} from 'three'
import { type CameraPose, type Vec3 } from './tracks'

export type View = 'block'|'street'|'subway'
const rad=Math.PI/180
const offset=(azimuth:number,elevation:number,radius:number) =>
  new Vector3().setFromSphericalCoords(radius,(90-elevation)*rad,azimuth*rad)

export function preset(view:View,width:number,height:number):CameraPose {
  const aspect=width/height
  const portrait=Math.min(1.64,Math.max(1,1.28/aspect))
  function shot(target:Vec3,azimuth:number,elevation:number,radius:number):CameraPose {
    return {position:offset(azimuth,elevation,radius).add(new Vector3(...target)).toArray(),target,fov:22,roll:0}
  }
  if(view==='street')return shot([3.1,3.38,5.3],24,8.15,40.7*portrait)
  if(view==='subway')return shot([3.2,-5.59,11.37],25,3.65,28.6*portrait)
  // Fit the block, including its cutaway and the tip of the water tank, in camera space.
  const az=32.4,el=21.6
  const target=new Vector3(0,3.85,0)
  const back=offset(az,el,1),right=new Vector3(0,1,0).cross(back).normalize()
  const up=back.clone().cross(right)
  const corners:Vector3[]=[]
  for(const x of [-24,24])for(const y of [-10.05,.15])for(const z of [-15,15])corners.push(new Vector3(x,y,z))
  for(const x of [-22.75,12.2])for(const y of [0,16.55])for(const z of [-12.9,4])corners.push(new Vector3(x,y,z))
  corners.push(new Vector3(-8.3,21.5,-4))
  const half=Math.tan(11*rad)
  const maxY=height<530?.824:.905,maxX=width<680?.926:.903
  let distance=80
  for(let i=0;i<5;i++){
    let left=Infinity,rightmost=-Infinity,bottom=Infinity,top=-Infinity,required=0
    for(const corner of corners) {
      const delta=corner.clone().sub(target)
      const x=delta.dot(right),y=delta.dot(up),z=delta.dot(back)
      required=Math.max(required,Math.abs(x)/(half*aspect*maxX)+z,Math.abs(y)/(half*maxY)+z)
      left=Math.min(left,x/(distance-z))
      rightmost=Math.max(rightmost,x/(distance-z))
      bottom=Math.min(bottom,y/(distance-z))
      top=Math.max(top,y/(distance-z))
    }
    target.addScaledVector(right,(left+rightmost)*distance*.48).addScaledVector(up,(top+bottom)*distance*.48)
    distance=required
  }
  return shot(target.toArray(),az,el,distance)
}
