// Blocking coordinates in metres and seconds. Regenerate the editable shot with npm run shot.
import { writeFileSync } from 'node:fs'
import { duration as seconds,frameRate as fps,service } from '../src/arrival/performance'
import { blankProject } from '../src/studio/project'
import { newActorTrack, type Vec3, type Curve, type CameraPose, type Key } from '../src/studio/tracks'


const keys:Key<CameraPose>[]=[]
function mark(time:number,position:Vec3,target:Vec3,fov:number,roll=0,curve:Curve='spline'){
  const frame=Math.min(Math.round(time*fps),seconds*fps-1)
  keys.push({frame,curve,value:{position,target,fov,roll}})
}

// Start with the entire block. Drop below the street and sweep around the head of the 6.
mark(0,[-53,48.5,107],[0,1.75,1.2],22)
mark(1.5,[-16,40,107],[0,1.67,2.1],22)
mark(2.6,[16.5,30.5,91],[-.2,-.25,4.7],22.2,-.55)
mark(3.55,[32,12.4,57.4],[2.5,-2.86,8.4],23.5,-1.7)
mark(4.32,[26.15,-1.35,27.8],[7.24,-5.00,11.8],26.5,-2.15)
mark(4.92,[20.55,-4.95,18.19],[10.23,-5.37,12.99],30,-1.65)
mark(5.43,[16.61,-5.45,13.43],[11.68,-5.42,13],45.6,-.45)
mark(5.91,[14.12,-5.62,10.04],[11.28,-5.53,12.43],50.8,.6)
mark(6.52,[12.98,-5.48,7.53],[10.57,-5.58,11.85],36.8,.4)
// Track the first door. Follow the step across the threshold into a portrait.
mark(7.23,[12.2,-5.59,6.95],[10.39,-5.73,11.82],29.4)
mark(8.06,[10.92,-5.84,7.16],[10.41,-5.79,11.17],34.1,-.4)
mark(8.78,[10.05,-5.8,7.63],[10.49,-5.765,10.43],45.5,-.35)
mark(9.5,[9.84,-5.67,8.38],[10.92,-5.445,10.01],49.1)
mark(10.47,[10.23,-5.46,8.52],[11.08,-5.398,9.96],48.8)
mark(11.25,[10.64,-5.42,8.46],[11.14,-5.43,9.95],51.7)
// Pull back as the train moves again. Let the turn happen in a clear, wide profile.
mark(12.32,[10.53,-5.43,6.95],[11.13,-5.80,10],44.5,-.5)
mark(13.13,[10.23,-5.77,5.77],[10.88,-5.75,10.11],38)
mark(14.03,[10.32,-5.91,5.64],[11.12,-5.78,9.91],37.2)
mark(15.05,[11.43,-5.85,5.69],[12.33,-5.84,9.65],38.3)
mark(16.05,[12.28,-5.93,5.53],[13.62,-5.78,9.24],39.7,.6)
mark(17.06,[12.63,-5.86,5.53],[14.79,-5.68,8.76],42.1,.9)
mark(18,[12.88,-5.55,5.61],[16.96,-5.47,8.64],40.2,.15)
const shot=blankProject(keys[0].value)
Object.assign(shot,{keys,fps,length:seconds*fps,end:seconds*fps-1,ratio:'16:9',blur:79,path:true,loop:false,subject:'hero-01'})
shot.edits['train-01']={...newActorTrack(),...service}
shot.edits['hero-01']=newActorTrack()
shot.trace.interval=14
writeFileSync('public/shots/arrival.json',JSON.stringify(shot,null,2)+'\n')
