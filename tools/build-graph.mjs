import fs from 'node:fs'
import {maps} from '../public/catalog.js'
import {sight} from '../public/passages.js'
import {planMask} from './plan-mask.mjs'

function build(m){
  const nodes=[],edges=[],masks=[],ids={},anchors=[]
  const parents=[],keep=new Set()
  const find=i=>parents[i]===i?i:parents[i]=find(parents[i])
  for(let f=0;f<3;f++){
    const begin=edges.length
    const {w,h,walk,scale}=planMask(m,f)
    const clear=sight(w,walk)
    const step=scale*(m.id==='lab'?6:f?4:12)
    const used=new Map(),buckets=new Map(),width=Math.ceil(w/step)+10
    function add(x,y){
      if(used.has(x+y*w))return used.get(x+y*w)
      const id=nodes.length
      used.set(x+y*w,id)
      nodes.push([x/scale,y/scale,f]);parents[id]=id
      const tile=Math.floor(x/step)+width*Math.floor(y/step)
      for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
        const neighbours=buckets.get(tile+i+width*j)
        if(!neighbours)continue
        for(const other of neighbours){
          const a=nodes[other][0]*scale,b=nodes[other][1]*scale
          if((a-x)**2+(b-y)**2<=(step*3.1)**2&&clear(x,y,a,b))edges.push([other,id])
        }
      }
      if(!buckets.has(tile))buckets.set(tile,[])
      buckets.get(tile).push(id)
      return id
    }
    function snap(x,y,r=step){
      x=Math.round(x*scale);y=Math.round(y*scale)
      let best=-1,score=Infinity
      for(let j=Math.max(0,y-r);j<=Math.min(y+r,h-1);j++)for(let i=Math.max(0,x-r);i<=Math.min(x+r,w-1);i++){
        const d=(i-x)**2+(j-y)**2
        if(walk[j*w+i]&&d<score){score=d;best=j*w+i}
      }
      if(best>=0)return add(best%w,Math.floor(best/w))
    }
    // A regular lattice keeps straight corridors aligned. At obstacles,
    // also sample the centre of each opening along a tile boundary.
    for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
      const k=x+w*y
      if(walk[k])add(x,y)
      for(const dir of [1,w]){
        let start=-1
        for(let i=0;i<=step;i++){
          const open=(dir===1?x+i<w:y+i<h)&&walk[k+i*dir]
          if(open&&start<0)start=i
          if(start>=0&&(!open||i===step)){
            if(start>0||!open){
              const j=Math.floor((start+i-Number(!open))/2)
              add(x+(dir===1?j:0),y+(dir===1?0:j))
            }
            start=-1
          }
        }
      }
    }
    // The lower service passage has a common line of sight between the
    // pillars and the debris. Neither row of the six-unit grid follows it.
    if(m.id==='lab'&&f===0){
      for(let x=102;x<=420;x+=6)snap(x,524)
      snap(104,524)
      snap(317,524)
    }
    // The four cafeteria thresholds overlap in a lane just one plan unit
    // wide. The regular lattice otherwise misses the common sight line.
    if(m.id==='lab'&&f===2){
      for(let y=138;y<=282;y+=6)snap(463,y)
      snap(463,146)
      // Narrow paired entrances beside the Security stair. Sample the two
      // door axes so a straight walk does not zigzag across the vestibule.
      for(const x of [418.5,453])for(let y=96;y<=132;y+=6)snap(x,y)
    }
    for(const [a,x,y,b,u,v] of m.stairs){
      if(a===f)snap(x,y,40*scale)
      if(b===f)snap(u,v,40*scale)
    }
    const addStop=(id,x,y)=>{anchors.push([id,x,y,f,snap(x,y,20*scale)])}
    for(const p of [...m.exits,...m.quests.flatMap(q=>q.points)])if(p.floor===f&&!p.unlocated){
      addStop(p.id,p.x,p.y)
      if(p.alternative)addStop(p.id+'-alt',...p.alternative)
    }
    for(const [,x,y,z] of [...m.keys,...m.switches,...m.padlocks])if(z===f)snap(x,y)
    // Flood from all samples simultaneously to find narrow doorways that
    // fell between lattice lines. Keep only links with a walkable pixel trail.
    for(let i=begin;i<edges.length;i++){
      const [a,b]=edges[i]
      parents[find(b)]=find(a)
    }
    const owner=new Int32Array(w*h).fill(-1),prev=new Int32Array(w*h).fill(-1)
    const queue=new Int32Array(w*h)
    let n=0
    for(const [k,id] of used){owner[k]=id;queue[n++]=k}
    const chain=k=>{
      const path=[]
      for(let j=k;j>=0;j=prev[j])path.push(j)
      return path
    }
    for(let i=0;i<n;i++){
      const a=queue[i]
      for(const b of [a-1,a+1,a-w,a+w]){
        if(!walk[b])continue
        if(owner[b]<0){owner[b]=owner[a];prev[b]=a;queue[n++]=b;continue}
        if(find(owner[b])===find(owner[a]))continue
        const trail=chain(a).reverse().concat(chain(b))
        for(let j=0;j<trail.length-1;){
          let k=trail.length-1
          const p=trail[j]
          while(k>j+1&&!clear(p%w,Math.floor(p/w),trail[k]%w,Math.floor(trail[k]/w)))k--
          const u=add(p%w,Math.floor(p/w)),v=add(trail[k]%w,Math.floor(trail[k]/w))
          edges.push([u,v])
          parents[find(u)]=find(v)
          j=k
        }
      }
    }
    // Keep exactly the same connected floor in the graph, line-of-sight
    // mask and PvE field. An isolated slab is not an accessible room.
    const sizes=new Map()
    for(const id of used.values()){
      const root=find(id)
      sizes.set(root,(sizes.get(root)||0)+1)
    }
    const parts=[...sizes].sort((a,b)=>b[1]-a[1])
    console.log(m.id,f,parts.slice(0,6).map(([id,n])=>n+'@'+nodes[id].slice(0,2)).join(' '))
    keep.add(parts[0][0])
    // The eastern reactor landing is walled off from the main technical
    // corridors. It is still reachable from the work area one floor up.
    // Keep only components that contain an exact, surveyed stair endpoint.
    if(m.id==='lab'&&f===0)for(const [level,x,y] of m.stairs){
      if(level!==f)continue
      const landing=used.get(scale*(x+y*w))
      if(landing!=null)keep.add(find(landing))
    }
    const bits=Buffer.alloc(Math.ceil(w*h/8))
    for(let i=0;i<n;i++){
      const k=queue[i]
      if(keep.has(find(owner[k])))bits[k>>3]|=1<<(k&7)
    }
    masks.push({scale,bits:bits.toString('base64')})
  }
  // Reject isolated patches, even if they are closer to a marker.
  const available=nodes.map((_,i)=>keep.has(find(i)))
  function nearest(x,y,f,id){
    let best=null,dist=Infinity
    for(let i=0;i<nodes.length;i++)if(available[i]&&nodes[i][2]===f){
      const d=(nodes[i][0]-x)**2+(nodes[i][1]-y)**2
      if(d<dist){best=i;dist=d}
    }
    if(id&&dist>=16)console.log(id,[x,y,f].join(','),'->',nodes[best].join(','),Math.sqrt(dist).toFixed(1))
    return best
  }
  for(const [i,[f,x,y,z,u,v]] of m.stairs.entries()){
    const a=nearest(x,y,f,'up'+i),b=nearest(u,v,z,'down'+i)
    edges.push([a,b,i])
  }
  for(const [id,x,y,f,n] of anchors)ids[id]=available[n]?n:nearest(x,y,f,id)
  const map=new Map(nodes.map((_,i)=>i).filter(i=>available[i]).map((id,i)=>[id,i]))
  // Legacy shared URLs identified their start by index into the 2026 graph.
  const legacy=JSON.parse(fs.readFileSync('tools/starts-'+m.id+'.json'))
    .map(([x,y,f])=>map.get(nearest(x,y,f)))
  console.log(nodes.length,edges.length)
  fs.writeFileSync('public/assets/'+m.id+'.graph.json',JSON.stringify({
    nodes:[...map.keys()].map(id=>nodes[id]),
    edges:edges.filter(([a,b])=>map.has(a)&&map.has(b)).map(([a,b,s])=>s===undefined?[map.get(a),map.get(b)]:[map.get(a),map.get(b),s]),
    ids:Object.fromEntries(Object.entries(ids).map(([k,v])=>[k,map.get(v)])),masks,legacy
  }))
}
const requested=process.argv.slice(2)
for(const m of [maps.lab,maps.interchange])if(!requested.length||requested.includes(m.id))build(m)
