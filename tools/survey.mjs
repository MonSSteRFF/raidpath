// Sample RaidPath's own vector plans so the route and visible obstacles use
// exactly the same projection. An estimate, not the game's collision mesh.
import fs from 'node:fs'
import {sample,resolution} from './survey-geometry.mjs'
import {detailCells,passages} from './survey-doors.mjs'
import {connectLandings} from './survey-landings.mjs'
import {maps} from '../public/catalog.js'
import {surveys} from '../public/surveys.js'
const subset=process.argv.slice(2)
const data=subset.length?{...surveys}:{}
for(const m of Object.values(maps)){
  if(!m.estimated||subset.length&&!subset.includes(m.id))continue
  const step=m.id==='icebreaker'?1.5:Math.max(m.units*.55,Math.max(m.width,m.height)/({lighthouse:870,woods:465,shoreline:550,customs:515,'streets-of-tarkov':505,terminal:525}[m.id]||370))
  const w=Math.ceil(m.width/step),h=Math.ceil(m.height/step),dx=m.width/w,dy=m.height/h
  const pos=i=>[(i%w+.5)*dx,(Math.floor(i/w)+.5)*dy].map(v=>Math.round(v*100)/100)
  const dist=(i,j)=>Math.hypot((i%w-j%w)*dx,(Math.floor(i/w)-Math.floor(j/w))*dy)
  const stairs=[],masks=[],bounds=[],walls=[],diagonals=[],portals=[]
  const detail={n:resolution(m),width:m.width,height:m.height,floors:[]}
  const levels=m.floors.map((_,f)=>{
    const {cells,access,barriers,corners,pixels,n}=sample(m,f,w,h)
    const encode=detailCells(pixels,n,w,cells)
    const components=[],ids=new Int32Array(w*h).fill(-1)
    // Keep individual buildings separate. Never join arbitrary islands across
    // water or link opposite ends of a road across a building footprint.
    for(let start=0;start<w*h;start++)if(cells[start]&&ids[start]<0){
      const list=[start],id=components.length
      ids[start]=id
      for(const i of list)for(const d of [1,-1,w,-w]){
        if(!cells[i+d]||ids[i+d]>=0||Math.abs(i%w-(i+d)%w)>1)continue
        if(barriers.has(Math.min(i,i+d)*2+Number(Math.abs(d)===w)))continue
        list.push(i+d);ids[i+d]=id
      }
      components.push(list)
    }
    const {clusters,portals}=passages({pixels,n,w,h,dx,dy,components,ids,barriers})
    const landings=[]
    for(const start of access){
      const queue=[start];access.delete(start)
      for(const i of queue)for(const d of [1,-1,w,-w])if(access.delete(i+d))queue.push(i+d)
      landings.push(queue[Math.floor(queue.length/2)])
    }
    let l=w,r=0,t=h,b=0
    for(const list of clusters)if(list.length>=3)for(const i of list){
      l=Math.min(l,i%w);r=Math.max(r,i%w);t=Math.min(t,Math.floor(i/w));b=Math.max(b,Math.floor(i/w))
    }
    bounds.push(m.id==='end-of-the-line'?m.bounds[f]:f===m.main||l>r?[...m.center,...m.fit]:[(l+r+1)*dx/2,(t+b+1)*dy/2,Math.max(36,(r-l+6)*dx),Math.max(38,(b-t+6)*dy)])
    return {components:clusters,encode,ids,landings,barriers,corners,portals,walk:new Uint8Array(cells.length)}
  })
  const main=levels[m.main]
  for(const i of main.components.reduce((a,b)=>a.length>b.length?a:b))main.walk[i]=1
  const nearby=(i,r,ok)=>{
    if(ok(i))return i
    let best=-1,min=r
    const radius=Math.ceil(r/Math.min(dx,dy))
    for(let y=Math.max(0,Math.floor(i/w)-radius);y<=Math.min(h-1,Math.floor(i/w)+radius);y++){
      for(let x=Math.max(0,i%w-radius);x<=Math.min(w-1,i%w+radius);x++){
        const j=x+y*w
        if(!ok(j))continue
        const d=dist(i,j)
        if(d<=min){best=j;min=d}
      }
    }
    return best
  }
  const linkFloor=(f,other)=>{
    const upper=levels[f],lower=levels[other]
    const landings=upper.landings.length?upper.landings:lower.landings
    const minStep=Math.max(2*step,3*m.units)
    for(const [id,part] of upper.components.entries()){
      if(part.length<(m.id==='lighthouse'?2:3))continue
      if(upper.walk[part[0]])continue
      const used=[]
      const connect=(i,j,label)=>{
        if(used.some(k=>dist(k,i)<5*m.units))return
        used.push(i)
        stairs.push(f>other?[other,...pos(j),f,...pos(i),label]:[f,...pos(i),other,...pos(j),label])
      }
      for(const p of landings){
        const i=nearby(p,minStep,j=>upper.ids[j]===id)
        if(i<0)continue
        const j=nearby(p,minStep,k=>lower.walk[k])
        if(j>=0)connect(i,j,Math.abs(f-other)>1?'Примерный переход':'Лестница')
      }
      // Some floors only have a footprint. Report the nearest common
      // approach explicitly as an estimate rather than naming a staircase.
      const relevant=part.length>=18||[...m.exits,...m.quests.flatMap(q=>q.points)].some(p=>
        p.floor===f&&upper.ids[Math.floor(p.y/dy)*w+Math.floor(p.x/dx)]===id)
      if(!used.length&&(relevant||upper.components.every(a=>a.length<18))){
        let near=-1,below=-1,score=Infinity
        for(const i of part){
          const j=nearby(i,minStep*2,k=>lower.walk[k])
          if(j<0)continue
          const d=dist(i,j)+Math.min(12*m.units,...landings.map(k=>dist(i,k)))
          if(d<score){near=i;below=j;score=d}
        }
        if(near>=0)connect(near,below,'Примерный переход')
      }
      if(used.length)for(const i of part)upper.walk[i]=1
    }
  }
  for(const dir of [-1,1]){
    if(m.id==='icebreaker'||m.id==='factory'&&dir===1)continue
    for(let f=m.main+dir;levels[f];f+=dir)linkFloor(f,f-dir)
  }
  connectLandings(m,levels,stairs,{w,dx,dy,pos})
  if(m.id==='lighthouse')for(let f=2;f<levels.length;f++){
    for(let other=f-1;other>=0;other--)linkFloor(f,other)
  }
  for(const [f,{walk,barriers,corners}] of levels.entries()){
    if(!walk.some(Boolean))throw Error('Missing floor access for '+m.id+' '+f)
    walls.push([...barriers].filter(k=>walk[k>>1]&&walk[(k>>1)+(k%2?w:1)]))
    detail.floors.push(levels[f].encode(walk))
    portals.push(levels[f].portals.filter(([a,b])=>walk[a]&&walk[b]))
    diagonals.push([...corners].filter(k=>{
      const i=k>>1,j=i+(k%2?-1:1),l=Math.min(i,j)
      return walk[i]&&walk[j]&&walk[i+w]&&walk[j+w]&&
        !barriers.has(2*l)&&!barriers.has(2*(l+w))&&!barriers.has(2*i+1)&&!barriers.has(2*j+1)
    }))
    const bits=Buffer.alloc(Math.ceil(w*h/8))
    for(let i=0;i<walk.length;i++)if(walk[i])bits[i>>3]|=1<<(i&7)
    masks.push(bits.toString('base64'))
  }
  console.log(m.id,w,h,stairs.length,levels.map(a=>a.walk.reduce((x,y)=>x+y,0)).join(','))
  data[m.base]={w,h,masks,stairs,bounds,walls,diagonals,portals,detail}
}
fs.writeFileSync('public/surveys.js','// Generated by tools/survey.mjs\nexport const surveys='+JSON.stringify(data)+'\n')
