import {inspectRooms} from './inspection.js'
import {plan,distanceLeft} from './routing.js'
import {nearestPassage} from './waypoints.js'
import {travelTime} from './pace.js'
import {locations} from './poi.js'
import {txt} from './i18n.js'

export const highRisk=.72
export function moveStop(ids,from,to){
  const next=ids.slice(),src=next.indexOf(from),dst=next.indexOf(to)
  if(src>=0&&dst>=0)next.splice(dst,0,next.splice(src,1)[0])
  return next
}

export function orderedGoals(points,ids){
  const priority=new Map(ids.map((id,i)=>[id,i]))
  return points.slice().sort((a,b)=>(priority.get(a.id)??Infinity)-(priority.get(b.id)??Infinity))
}

export function itinerary(graph,points,start,tail,mode,order){
  const fixed=order.length>0
  return plan(graph,fixed?orderedGoals(points,order):points,start,tail[0],mode,{fixed,after:tail.slice(1)})
}

// Count time using actual movement speed, including the slower walking phase.
// Sample at most a metre apart and use the same risk function as pathfinding.
export function exposedSeconds(map,graph,route,finished,pace){
  const risk=(graph.grid||graph).danger?.risk
  if(!risk)return null
  let seconds=0,distance=0
  const run=pace.runSpeed*pace.runTime,cycle=run+pace.walkSpeed*pace.walkTime
  const clock=m=>Math.floor(m/cycle)*(pace.runTime+pace.walkTime)+
    Math.min(run,m%cycle)/pace.runSpeed+Math.max(0,m%cycle-run)/pace.walkSpeed
  for(const {target,pts,floor} of route.segments){
    if(finished(target))continue
    for(let i=1;i<pts.length;i++){
      const [x,y]=pts[i-1],[u,v]=pts[i]
      const len=Math.hypot(u-x,v-y)/map.units,n=Math.ceil(len)
      for(let j=0;j<n;j++){
        const t=(j+.5)/n,next=distance+len/n
        if(risk(x+t*(u-x),y+t*(v-y),floor)>=highRisk)seconds+=clock(next)-clock(distance)
        distance=next
      }
    }
  }
  return Math.round(seconds)
}

// Compare unsimplified graph edges so different display smoothing cannot
// mark a shared hallway as a detour. Reverse traversal has different arrows.
function edgeKey(f,a,b){return f+'|'+a+'|'+b}
function edges(route){
  const set=new Set()
  for(const {floor,pts} of route.segments)for(let i=1;i<pts.length;i++)set.add(edgeKey(floor,pts[i-1],pts[i]))
  return set
}
function uniqueLines(route,shared){
  const lines=[]
  for(const {floor,pts,target} of route.segments){
    let line
    for(let i=1;i<pts.length;i++){
      if(shared.has(edgeKey(floor,pts[i-1],pts[i]))){line=null;continue}
      if(!line){line={floor,pts:[pts[i-1]],target};lines.push(line)}
      line.pts.push(pts[i])
    }
  }
  return lines
}
export function comparePaths(map,graph,a,b,finished,pace,loot=false){
  const stats=r=>{
    const distance=distanceLeft(r,finished)
    return {safe:r.safe,distance:Math.round(distance),seconds:routeTime(map,graph,r,pace,loot,finished).seconds,
      exposure:exposedSeconds(map,graph,r,finished,pace)}
  }
  return {current:stats(a),other:stats(b),lines:uniqueLines(b,edges(a)),active:uniqueLines(a,edges(b))}
}

// A chosen key marks a room to search. An extraction gate or button merely
// opens the way. Two keys at the same door don't mean two searches.
export function roomTime(stops){
  const rooms=new Set()
  for(const p of stops)if(p.custom&&p.place?.access==='keys')rooms.add([p.floor,p.x,p.y].join())
  return rooms.size*120
}
export function routeTime(map,graph,route,pace,loot,finished){
  const walk=travelTime(distanceLeft(route,finished),pace)
  const pending=(route.stops??[]).filter(p=>!finished(p))
  const search=roomTime(pending)+pending.reduce((s,p)=>s+(p.loot?p.search:0),0)
  const inspection=inspectRooms(map,graph,route.stops??[],route.safe?'safe':'short',pace,loot,finished)
  const seconds=walk.seconds+search+inspection.seconds
  return {...walk,moving:walk.seconds,search,inspection,seconds,budget:Math.ceil(seconds*(100+pace.reserve)/100)}
}
// The plan starts at raid start. Browsing the map never consumes raid time.
export function raidBudget(minutes,reserve,walk,search){
  const left=minutes*60-walk-search
  const margin=left-reserve*60
  return {left,free:Math.max(0,margin),shortfall:Math.max(0,-margin)}
}

const values={pc:4,meds:4,weapons:4,bags:3,supplies:3,caches:5,drawers:2,loose:1}
const rich=/сейф|safe\b|gpu|видеокарт|ledx|bitcoin|биткоин|ключ-карта|keycard|rfid|ценност|valuables/i
const metres=(m,a,b)=>Math.hypot(a.x-b.x,a.y-b.y)/m.units
// Rank a bounded shortlist before doing expensive shortest-path searches.
// No price feed: priority is container type, valuable spawns and density.
function candidates(map,route,finished){
  const pool=locations[map.id]||{},size=9*map.units,tiles=new Map()
  for(const [kind,value] of Object.entries(values)){
    for(const [i,[x,y,floor,name]] of (pool[kind]||[]).entries()){
      const key=[floor,Math.floor(x/size),Math.floor(y/size)].join()
      const score=rich.test(name)?7:value
      const tile=tiles.get(key)
      if(!tile||score>tile.score)tiles.set(key,{x,y,floor,score,count:(tile?.count??0)+1,
        id:'loot-'+kind+'-'+i,name:txt(name),loot:true,search:kind==='loose'?12:25})
      else tile.count++
    }
  }
  const bucket=new Map()
  for(const {target,floor,pts} of route.segments){
    if(finished(target))continue
    const index=route.stops.indexOf(target)
    if(index<1||route.stops[index-1].side)continue
    // Include long edges and a small cross-floor neighbourhood for stairs.
    for(let i=0;i<pts.length;i++){
      const [x,y]=pts[i],[u,v]=pts[i+1]||pts[i]
      const count=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)/size))
      for(let j=0;j<count;j++){
        const a=x+(u-x)*j/count,b=y+(v-y)*j/count
        const key=[floor,Math.floor(a/size),Math.floor(b/size),index].join()
        if(!bucket.has(key))bucket.set(key,{x:a,y:b,floor,index})
      }
    }
  }
  const options=[]
  for(const tile of tiles.values()){
    let near=36
    for(const sample of bucket.values()){
      const dx=Math.abs(tile.x-sample.x)/map.units,dy=Math.abs(tile.y-sample.y)/map.units
      if(dx>near||dy>near)continue
      const dist=Math.hypot(dx,dy)+Math.abs(tile.floor-sample.floor)*16
      if(dist<near){near=dist;tile.index=sample.index}
    }
    if(!tile.index||route.stops.some(p=>tile.floor===p.floor&&metres(map,tile,p)<2))continue
    tile.value=tile.score+Math.min(4,Math.log2(tile.count))
    tile.rank=tile.value/(8+near)
    options.push(tile)
  }
  return options.sort((a,b)=>b.rank-a.rank)
}

// Keep all requested goals and the order chosen by the planner. Evaluate
// real walkable detours on each leg, never a line through a wall.
export function addLoot(map,graph,base,mode,pace,finished,available,excluded=new Set()){
  if(available<12||base.stops.length<2)return base
  const options=candidates(map,base,finished)
  const inspected=[],shortlist=[]
  for(const p of options){
    if(excluded.has(p.id)||shortlist.some(q=>q.floor===p.floor&&metres(map,p,q)<16))continue
    shortlist.push(p)
    if(shortlist.length===8)break
  }
  const total=distanceLeft(base,finished),walking=travelTime(total,pace).seconds
  const sweep=stops=>inspectRooms(map,graph,stops,mode,pace,true,finished).seconds
  const baseline=sweep(base.stops)
  const legs=base.steps.filter(s=>s.stop)
  for(const p of shortlist){
    if(graph.estimated){
      const id=graph.grid?.snap(p)
      if(!(id>=0))continue
      const [x,y]=graph.grid.nodes[id]
      if(metres(map,p,{x,y})>4)continue
    }else{
      const snap=nearestPassage(graph,p.x,p.y,p.floor)
      if(!snap||snap.distance>map.units*4)continue
      p.node=snap.node
    }
    let leg
    try{leg=plan(graph,[p],base.stops[p.index-1],base.stops[p.index],mode,{fixed:true})}catch{continue}
    // A distant approach to an existing objective is unchanged. The new
    // stop itself has already passed the four metre snap check above.
    if(leg.direct&&!base.direct)continue
    const extra=Math.max(0,leg.distance-legs[p.index].meters)
    const motion=travelTime(total+extra,pace).seconds-walking
    const time=motion+p.search+sweep([...base.stops,p])-baseline
    if(time>available)continue
    p.exposed=exposedSeconds(map,graph,leg,()=>false,pace)>0
    const lock=map.keys.find(([,x,y,f])=>f===p.floor&&metres(map,p,{x,y})<5)
    if(lock&&!base.stops.some(q=>q.place?.access==='keys'&&q.x===lock[1]&&q.y===lock[2]&&q.floor===lock[3]))p.lock=lock[0]
    p.motion=motion
    p.rating=p.value/time*(mode==='safe'&&p.exposed ? .24 : 1)*(p.lock ? .4 : 1)
    inspected.push(p)
  }
  let best=base,spent=0,previous=baseline
  for(const p of inspected.sort((a,b)=>b.rating-a.rating)){
    const stops=best.stops.slice()
    stops.splice(stops.indexOf(base.stops[p.index]),0,p)
    let trial
    try{trial=plan(graph,stops,null,null,mode,{fixed:true})}catch{continue}
    const seconds=travelTime(distanceLeft(trial,finished),pace).seconds-walking
    const inspection=sweep(trial.stops)
    if(seconds+spent+p.search+inspection-baseline>available||trial.direct&&!base.direct)continue
    const additional=travelTime(distanceLeft(trial,finished),pace).seconds-travelTime(distanceLeft(best,finished),pace).seconds
    if(additional>p.motion+5)continue
    p.detour=p.search+Math.max(0,additional)+Math.max(0,inspection-previous)
    previous=inspection
    spent+=p.search
    best={...trial,guided:base.guided,exact:base.exact}
  }
  return best
}
