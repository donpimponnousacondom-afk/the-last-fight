import {
  createIcons, Clapperboard, Eye, EyeOff, Undo2, Redo2, CircleHelp, X, Video, PersonStanding, Blend,
  Copy, Crosshair, Grid2X2, Focus, Route, RotateCcw, Pause, TimerReset, DiamondPlus, FolderOpen,
  Camera, SkipBack, StepBack, Play, StepForward, SkipForward, Repeat, Settings2, Download, History, Film,
  createElement, Trash2,
} from 'lucide'
import {cars,people,train,lead,type Actor} from './cast'

export const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
export const all=(selector:string)=>Array.from(document.querySelectorAll<HTMLElement>(selector))
export const field=(id:string)=>$<HTMLInputElement>(id)
export const button=(id:string)=>$<HTMLButtonElement>(id)
export const dialog=(id:string)=>$<HTMLDialogElement>(id)
export const pressed=(el:HTMLElement,value:boolean)=>el.setAttribute('aria-pressed',String(value))
export const label=(el:HTMLElement,action:string,key?:string)=>{
  el.title=key?action+' ('+key+')':action
  el.setAttribute('aria-label',action)
}
export const write=(id:string,value:number|string)=>{
  const el=field(id)
  if(!(document.activeElement===el&&el.type==='number')&&el.value!==String(value))el.value=String(value)
}
export const rounded=(n:number,digits=4)=>Number(n.toFixed(digits))
export const trashIcon=()=>createElement(Trash2)
export const groupNames=['position','target','actor-position']
export const axes=['x','y','z'] as const
export function prepareUI(){
  createIcons({icons:{Clapperboard,Eye,EyeOff,Undo2,Redo2,CircleHelp,X,Video,PersonStanding,Blend,
    Copy,Crosshair,Grid2X2,Focus,Route,RotateCcw,Pause,TimerReset,DiamondPlus,FolderOpen,
    Camera,SkipBack,StepBack,Play,StepForward,SkipForward,Repeat,Settings2,Download,History,Film}})
  groupNames.forEach((name,index)=>{
    const title=['Camera position','Look at','Subject position'][index]
    for(const axis of axes){
      const shell=document.createElement('label')
      const input=document.createElement('input')
      const drag=document.createElement('b')
      drag.textContent=axis.toUpperCase()
      drag.title='Drag to adjust · Hold Shift for fine steps'
      input.id=name+'-'+axis
      input.type='number'
      input.step='.001'
      input.autocomplete='off'
      input.setAttribute('aria-label',title+' '+axis.toUpperCase())
      shell.append(drag,input)
      $(name).append(shell)
    }
  })
  function addGroup(label:string,entries:Actor[]){
    const group=document.createElement('optgroup')
    group.label=label
    for(const actor of entries)group.append(new Option(actor.name,actor.id))
    $('subject').append(group)
  }
  addGroup('Principal',[lead])
  addGroup('Spring St · Sidewalk',people.slice(0,11))
  addGroup('Lafayette St · Sidewalk',people.slice(11,17))
  addGroup('Subway · Platform',people.slice(17))
  addGroup('Traffic',cars)
  addGroup('Subway · Train',[train])
  for(const el of all('[data-close]'))el.onclick=()=>el.closest('dialog')?.close()
  document.querySelectorAll('dialog').forEach(el=>{
    el.addEventListener('click',e=>{
      if(e.target!==el)return
      const rect=el.getBoundingClientRect()
      if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)el.close()
    })
  })
}

// Drag the axis letter to nudge a value. Direct number entry always uses the
// unrounded text the artist supplied, independent of the displayed precision.
export function numeric(id:string,begin:()=>void,set:(n:number)=>void,refresh:()=>void,withSlider=false) {
  const input=field(id)
  const normalize=(value:number)=>{
    const min=input.min===''?-1e6:Number(input.min)
    const max=input.max===''?1e6:Number(input.max)
    return Math.max(min,Math.min(max,value))
  }
  let edited=false, oldValue=''
  input.onfocus=()=>{edited=false;oldValue=input.value;input.select()}
  input.oninput=()=>{if(!edited)begin();edited=true}
  input.onchange=()=>{
    if(!Number.isFinite(input.valueAsNumber))return
    if(!edited)begin()
    set(normalize(input.valueAsNumber))
    edited=false
  }
  input.onblur=refresh
  input.onkeydown=e=>{
    if(e.key==='Enter'||e.key==='Escape'){
      e.preventDefault()
      if(e.key==='Escape')input.value=oldValue
      input.blur()
    }
  }
  if(withSlider){
    const range=field(id+'-slide')
    let active=false
    range.oninput=()=>{
      if(!active)begin()
      active=true
      set(normalize(range.valueAsNumber))
    }
    range.onchange=()=>{active=false;refresh()}
    range.onblur=refresh
  }
  const b=input.previousElementSibling
  if(!(b instanceof HTMLElement)||b.tagName!=='B')return
  b.onpointerdown=e=>{
    if(e.button!==0)return
    e.preventDefault()
    const value=input.valueAsNumber
    const x=e.clientX
    let moved=false
    b.setPointerCapture(e.pointerId)
    b.onpointermove=event=>{
      const dx=event.clientX-x
      if(!moved&&Math.abs(dx)<2)return
      if(!moved)begin()
      moved=true
      set(normalize(value+dx*(event.shiftKey?.001:.01)))
    }
    b.onlostpointercapture=()=>{b.onpointermove=null}
  }
}

export function download(blob:Blob,name:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
