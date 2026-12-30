// Sample RaidPath's own vector plans so the route and visible obstacles use
// exactly the same projection. An estimate, not the game's collision mesh.
import fs from 'node:fs'
import {Resvg} from '@resvg/resvg-js'
import {maps} from '../public/catalog.js'
import {surveys} from '../public/surveys.js'
const subset=process.argv.slice(2)
const data=subset.length?{...surveys}:{}
const white=new Set(['ground','deck','gbuilding','bridge','roadramp','fslab','door'])
const black=new Set(['g-water','gclosed','iwall','bwall','fwall','gwall','gfence','rock','hazard','veh','railcar','wagon','barrier','cont'])
function sample(m,f,w,h){
  const n=5,W=w*n,H=h*n
  let src=fs.readFileSync(`public/assets/plan-${m.id}-${f}.svg`,'utf8')
  src=src.replace(/width="[^"]+" height="[^"]+"/,`width="${W}" height="${H}" preserveAspectRatio="none"`)
  src=src.replace(/<path class="([^"]+)"[^>]+>/g,(path,c)=>{
    const fill=c==='stair'||c==='stairstep'?'red':white.has(c)?'white':black.has(c)?'black':''
    if(!fill)return ''
    if(c==='gbuilding'&&['streets-of-tarkov','terminal','customs','reserve','ground-zero'].includes(m.id)){
      return path.replace(/fill="[^"]+"/,'fill="white"').replace(/stroke="[^"]+"/,'stroke="black"')
    }
    return path.replace(/fill="[^"]+"/,'fill="'+fill+'"').replace(/stroke="[^"]+"/,'stroke="'+fill+'"')
  })
  // The bridge is marked as a danger zone. Keep the actual deck along the
  // causeway available for quests that require access to the island.
  if(m.id==='lighthouse'&&!f)src=src.replace('</svg>','<path d="M197 1507L260 1519L340 1516L400 1515" stroke="white" fill="none" stroke-width="6"/></svg>')
  // Ticket opens the checkpoint and drains the long pump station corridor.
  if(m.id==='terminal')src=src.replace('</svg>','<path d="M667 894L679 891L692 887M235 802L238 808L246 810H284V812" stroke="white" fill="none" stroke-width="4"/></svg>')
  // The small watchtower has a narrower landing than one sample cell.
  if(m.id==='customs'&&f===2)src=src.replace('</svg>','<circle cx="124" cy="577" r="2.8" fill="red"/></svg>')
  const pixels=new Resvg(src,{background:'black'}).render().pixels
  const cells=new Uint8Array(w*h),access=new Set()
  for(let j=0;j<w*h;j++){
    const origin=(j%w+Math.floor(j/w)*W)*n
    let amount=0
    for(let i=0;i<n;i++)for(let k=0;k<n;k++){
      const p=4*(origin+i+k*W)
      amount+=pixels[p]/255
      if(pixels[p]>140&&pixels[p+1]<110)access.add(j)
    }
    cells[j]=+(amount>=n*n*(m.id==='lighthouse'&&f!==0?.33:.58))
  }
  // A thin wall can fall between two traversable cells. Check their shared
  // edge independently, including the two parts of every diagonal step.
  const barriers=new Set()
  for(let i=0;i<cells.length;i++)if(cells[i]){
    const center=(i%w+Math.floor(i/w)*W)*n+(W+1)*Math.floor(n/2)
    for(const [d,offset,axis] of [[1,1,0],[w,W,1]]){
      if(!cells[i+d]||!axis&&i%w===w-1)continue
      for(let j=1;j<n;j++){
        if(pixels[(center+offset*j)*4]<(f===m.main?105:65)){
          barriers.add(i*2+axis)
          break
        }
      }
    }
  }
  return {cells,access,barriers}
}
for(const m of Object.values(maps)){
  if(!m.estimated||subset.length&&!subset.includes(m.id))continue
  const step=m.id==='icebreaker'?1.5:Math.max(m.units*.55,Math.max(m.width,m.height)/({lighthouse:870,customs:515,'streets-of-tarkov':505,terminal:525}[m.id]||370))
  const w=Math.ceil(m.width/step),h=Math.ceil(m.height/step),dx=m.width/w,dy=m.height/h
  const pos=i=>[(i%w+.5)*dx,(Math.floor(i/w)+.5)*dy].map(v=>Math.round(v*100)/100)
  const dist=(i,j)=>Math.hypot((i%w-j%w)*dx,(Math.floor(i/w)-Math.floor(j/w))*dy)
  const stairs=[],masks=[],bounds=[],walls=[]
  const levels=m.floors.map((_,f)=>{
    const {cells,access,barriers}=sample(m,f,w,h)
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
    const landings=[]
    for(const start of access){
      const queue=[start];access.delete(start)
      for(const i of queue)for(const d of [1,-1,w,-w])if(access.delete(i+d))queue.push(i+d)
      landings.push(queue[Math.floor(queue.length/2)])
    }
    let l=w,r=0,t=h,b=0
    for(const list of components)if(list.length>=3)for(const i of list){
      l=Math.min(l,i%w);r=Math.max(r,i%w);t=Math.min(t,Math.floor(i/w));b=Math.max(b,Math.floor(i/w))
    }
    bounds.push(m.id==='end-of-the-line'?m.bounds[f]:f===m.main||l>r?[...m.center,...m.fit]:[(l+r+1)*dx/2,(t+b+1)*dy/2,Math.max(36,(r-l+6)*dx),Math.max(38,(b-t+6)*dy)])
    return {components,ids,landings,barriers,walk:new Uint8Array(cells.length)}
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
      if(!used.length&&(relevant||m.id==='lighthouse'||upper.components.every(a=>a.length<18))){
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
  for(const dir of [-1,1])for(let f=m.main+dir;levels[f];f+=dir)linkFloor(f,f-dir)
  if(m.id==='lighthouse')for(let f=2;f<levels.length;f++){
    for(let other=f-1;other>=0;other--)linkFloor(f,other)
  }
  for(const [f,{walk,barriers}] of levels.entries()){
    if(!walk.some(Boolean))throw Error('Missing floor access for '+m.id+' '+f)
    walls.push([...barriers].filter(k=>walk[k>>1]&&walk[(k>>1)+(k%2?w:1)]))
    const bits=Buffer.alloc(Math.ceil(w*h/8))
    for(let i=0;i<walk.length;i++)if(walk[i])bits[i>>3]|=1<<(i&7)
    masks.push(bits.toString('base64'))
  }
  console.log(m.id,w,h,stairs.length,levels.map(a=>a.walk.reduce((x,y)=>x+y,0)).join(','))
  data[m.base]={w,h,masks,stairs,bounds,walls}
}
fs.writeFileSync('public/surveys.js','// Generated by tools/survey.mjs\nexport const surveys='+JSON.stringify(data)+'\n')
