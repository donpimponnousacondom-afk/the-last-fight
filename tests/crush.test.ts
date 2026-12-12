import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { makeCrush, type CrushOptions } from '../src/battle/crush'

const shell={
  min:[-2.39,.06,-.95],max:[2.39,1.49,.95],segments:[16,7,8],seed:43,
} as const
const cases=[
  { contact:[.06,1.46,.4],normal:[0,-1,0],radius:.887,depth:.53 },
  { contact:[2.32,.67,.29],normal:[-1,-.15,0],radius:1.22,depth:.7 },
  { contact:[-.49,1.03,.86],normal:[-.2,-.18,-1],radius:.81,depth:.51 },
] as const satisfies readonly Pick<CrushOptions,'contact'|'normal'|'radius'|'depth'>[]

test('Contact cages yield locally, retain a permanent set and keep their cell orientation during rebound',()=>{
  const [nx,ny,nz]=shell.segments
  const [dx,dy,dz]=shell.segments.map((v,i)=>(shell.max[i]-shell.min[i])/v)
  for(const impact of cases){
    const c=makeCrush({...shell,...impact})
    assert.equal(c.stats.nodes,1224)
    assert.ok(c.stats.bent>620 && c.stats.bent<c.stats.beams*.46)
    const p=new Vector3(...impact.contact)
    const peak=c.sample(p,.76)
    const rest=c.sample(p,1)
    assert.ok(rest.distanceTo(p)>impact.depth*.69)
    assert.ok(peak.distanceTo(p)>rest.distanceTo(p)+.04)
    assert.deepEqual(c.sample(p,0),p)
    assert.deepEqual(c.sample(p,.76),peak)
    assert.deepEqual(c.sample(p,9),rest)
    const away=new Vector3(-2.39,.07,-.95)
    assert.ok(c.sample(away,1).distanceTo(away)<.005)
    for(const t of [.38,.6,.73,.77,.84,.91,1]){
      const points:Array<Vector3>=[]
      for(let k=0;k<=nz;k++)for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
        points.push(c.sample(new Vector3(shell.min[0]+i*dx,shell.min[1]+j*dy,shell.min[2]+k*dz),t))
      }
      const u=new Vector3(),v=new Vector3(),w=new Vector3()
      for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
        const sx=nx+1, sy=sx*(ny+1)
        for(let mask=0;mask<8;mask++){
          const a=mask&1,b=(mask>>1)&1,d=(mask>>2)&1
          const id=i+a+(j+b)*sx+(k+d)*sy
          u.subVectors(points[id+1-a*2],points[id])
          v.subVectors(points[id+(1-b*2)*sx],points[id])
          w.subVectors(points[id+(1-d*2)*sy],points[id])
          const det=u.cross(v).dot(w)*(1-a*2)*(1-b*2)*(1-d*2)/(dx*dy*dz)
          assert.ok(det>0,'A contact cell folded through its opposite face at '+[i,j,k,mask,t,det].join(','))
        }
      }
    }
  }
})

test('Bad input cannot corrupt a later contact solve',()=>{
  assert.throws(()=>makeCrush({...shell,...cases[0],normal:[0,0,0]}),RangeError)
  assert.throws(()=>makeCrush({...shell,...cases[0],segments:[0,2,2]}),RangeError)
  assert.throws(()=>makeCrush({...shell,...cases[0],depth:NaN}),RangeError)
})
