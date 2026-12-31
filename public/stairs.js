import {labStairs} from './lab-stairs.js'
import {mallStairs} from './mall-stairs.js'
import {surveyStairs} from './survey-stairs.js'

// Navigation uses the accessible landing at each end. Both floor plans
// point at one common position on the flight, including switchbacks.
export function stairCenters(map){
  const anchors=map.id==='lab'?labStairs:map.id==='interchange'?mallStairs:surveyStairs[map.id]
  return map.stairs.map(([,x,y,,u,v],i)=>anchors?.[i]??[(x+u)/2,(y+v)/2])
}

export function stairMarkers(m,floor,steps,showAll,finished){
  const active=new Map(),pins=new Map()
  for(const s of steps)if(s.stairs!=null){
    if(!active.has(s.stairs)||!finished(s.target))active.set(s.stairs,s)
  }
  for(const [stair,[a,,,b,,,name]] of m.stairs.entries()){
    const step=active.get(stair)
    if(!showAll&&!step)continue
    const here=floor==='all'?step?.floor??a:Number(floor)
    if(here!==a&&here!==b)continue
    const to=here===b?a:b
    const [x,y]=m.stairCenters[stair]
    const key=x+','+y
    let pin=pins.get(key)
    if(!pin){
      pin={type:'minor',stair,x,y,name,floor:here,to,links:[],color:'blue',icon:to>here?'arrow-up':'arrow-down'}
      pins.set(key,pin)
    }
    pin.links.push({stair,to})
    if(step&&(pin.type==='minor'||!finished(step.target))){
      pin.type='transition'
      pin.color=finished(step.target)?'mint':'blue'
      pin.stair=stair;pin.to=to;pin.name=name
    }
  }
  for(const pin of pins.values()){
    const targets=[...new Set(pin.links.map(link=>link.to))]
    if(targets.some(f=>f>pin.floor)&&targets.some(f=>f<pin.floor))pin.icon='arrow-down-up'
    pin.name+=' → '+targets.map(f=>m.floors[f]).join(' / ')
  }
  return [...pins.values()].sort((a,b)=>Number(a.type==='transition')-Number(b.type==='transition'))
}
