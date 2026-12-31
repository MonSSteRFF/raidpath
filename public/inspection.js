import {doorRuns} from './room-doors.js'

// The route can go through a door. Searching a room stops at the threshold.
// A correction replaces adj, invalidating the corresponding floor cache.
const floors=new WeakMap()
function floorSearch(m,g,f){
  const level=g.levels?.[f]
  if(!level)return
  const key=g.adj||g
  if(!floors.has(key))floors.set(key,new Map())
  const cache=floors.get(key)
  if(cache.has(f))return cache.get(f)
  const {w,h,walk,walls,scale}=level,open=walk.slice()
  const runs=doorRuns[m.id]?.[f]||[]
  for(let i=0;i<runs.length;i+=2)open.fill(0,runs[i],runs[i+1])
  const dx=m.width/w,dy=m.height/h,area=dx*dy/(m.units*m.units)
  const offset=scale?0:.5
  const point=i=>[(i%w+offset)*dx,(Math.floor(i/w)+offset)*dy]
  const conflict=(a,b)=>g.corrections?.conflicts([point(a),point(b)],f,false)
  const hits=new Map()
  // Bound work in open spaces. A hall, a loading yard or an entire forest
  // is never a single room to loot. In those cases include a local sweep.
  function flood(seed,local=false){
    const queue=[seed],seen=new Set(queue)
    const col=seed%w,row=Math.floor(seed/w)
    function add(i,j){
      if(!open[j]||seen.has(j))return
      if(walls?.has(2*Math.min(i,j)+(Math.abs(i-j)===1?0:1))||conflict(i,j))return
      if(local&&((j%w-col)*dx)**2+((Math.floor(j/w)-row)*dy)**2>(5*m.units)**2)return
      queue.push(j);seen.add(j)
    }
    for(let n=0;n<queue.length;n++){
      if(!local&&queue.length*area>320)return flood(seed,true)
      const i=queue[n]
      if(i%w)add(i,i-1)
      if(i%w<w-1)add(i,i+1)
      add(i,i-w);add(i,i+w)
    }
    return {cells:queue,local}
  }
  function locate(p,key){
    const id=[p.x,p.y,key].join()
    if(hits.has(id))return hits.get(id)
    const seeds=[]
    const radius=(key?2.3:3)*m.units
    for(let y=Math.max(0,Math.ceil((p.y-radius)/dy-offset));y<h&&y<=(p.y+radius)/dy-offset;y++){
      for(let x=Math.max(0,Math.ceil((p.x-radius)/dx-offset));x<w&&x<=(p.x+radius)/dx-offset;x++){
        const i=y*w+x
        if(!open[i])continue
        const d=Math.hypot((x+offset)*dx-p.x,(y+offset)*dy-p.y)/m.units
        if(d<=radius/m.units&&!conflict(i,i))seeds.push({i,d})
      }
    }
    seeds.sort((a,b)=>a.d-b.d)
    // Door markers can lie on either side of the frame. Prefer an
    // enclosed space across the threshold to a corridor outside it.
    let best
    const seen=new Set()
    for(const {i,d} of seeds){
      if(d>seeds[0].d+1.4)break
      if(seen.has(i))continue
      const region=flood(i)
      best??=region
      if(!key||!region.local&&region.cells.length*area>=2){best=region;break}
      for(const cell of region.cells)seen.add(cell)
    }
    if(hits.size>=160)hits.clear()
    hits.set(id,best)
    return best
  }
  const result={area,locate}
  cache.set(f,result)
  return result
}

// Search a strip 1.5 m wide at walking pace. In safe mode allow time
// to check blind spots. Overlapping sweeps count only once per floor.
export function inspectRooms(map,graph,stops,mode,pace,loot,finished=()=>false){
  const covered=new Map()
  let area=0
  for(const p of stops){
    const key=p.custom&&p.place?.access==='keys'
    if(!key&&!p.loot&&!(loot&&(p.q||p.custom)&&!p.limit&&!p.place))continue
    const floor=floorSearch(map,graph.grid||graph,p.floor)
    const region=floor?.locate(p,key)
    if(!region)continue
    if(!covered.has(p.floor))covered.set(p.floor,new Set())
    const set=covered.get(p.floor),previous=set.size
    for(const i of region.cells)set.add(i)
    if(!finished(p))area+=(set.size-previous)*floor.area
  }
  const rate=1.5*pace.walkSpeed*(mode==='safe'?.65:1)
  return {area:Math.round(area),seconds:Math.ceil(area/rate-1e-8)||0}
}
