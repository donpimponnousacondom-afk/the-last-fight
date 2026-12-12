import test from 'node:test'
import assert from 'node:assert/strict'
import { batches,planFrames } from '../scripts/plan'
import { readProject } from '../src/studio/project'
import {makeIvf} from '../scripts/modal/video.mjs'

test('a range partitions into individually bounded, gapless GPU jobs without crossing the out point',()=>{
  const p=planFrames({from:'17',to:'702',step:'3',size:'3840'})
  const jobs=batches(p)
  assert.ok(jobs.length>1)
  const numbers=[]
  for(const job of jobs){
    const [start,end,step]=job.args.map(Number)
    const count=Math.floor((end-start)/step)+1
    assert.ok(count*p.width*p.height*4<400*1024*1024)
    for(let n=start;n<=end;n+=step)numbers.push(n)
  }
  assert.deepEqual(numbers,Array.from({length:229},(_,i)=>17+3*i))
})
test('exports fix the aspect, validate subjects and retain only supported shot data',()=>{
  const p=planFrames({ratio:'9:16',follow:'npc-19',from:'24',trace:true})
  assert.equal(p.width,1080)
  assert.equal(p.height,1920)
  assert.equal(p.project.subject,'npc-19')
  assert.ok(p.project.follow)
  assert.equal(p.project.trace.on,true)
  const clean=planFrames({}, {...p.project,customData:'do not send'})
  assert.equal(clean.project.trace.on,false)
  assert.equal('customData' in clean.project,false)
  assert.equal(clean.project.frame,24)
  assert.deepEqual(readProject(clean.project),clean.project)
  for(const f of [{ratio:'bad'},{follow:'missing'},{step:'0'},{size:'5000'},{from:'24',to:'23'},{to:'720'}])assert.throws(()=>planFrames(f))
})
test('IVF packet timestamps match frame indices and invalid payloads fail early',()=>{
  const opts={width:1920,height:1080,fps:24,codec:'vp09.00.40.08',packets:[2,3],payload:'AQIDBAU='}
  const out=makeIvf(opts)
  assert.equal(out.toString('ascii',8,12),'VP90')
  assert.equal(out.readUInt32LE(16),24)
  assert.equal(out.readUInt32LE(24),2)
  assert.equal(out.readBigUInt64LE(36),0n)
  assert.equal(out.readBigUInt64LE(50),1n)
  assert.throws(()=>makeIvf({...opts,packets:[7]}))
  assert.throws(()=>makeIvf({...opts,packets:[1]}))
})
