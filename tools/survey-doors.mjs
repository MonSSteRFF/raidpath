import {sight} from '../public/passages.js'

// Store sub-cell obstacles only where the coarse grid has a walkable centre.
// Completely open cells and whole regions outside the playable area cost no bytes.
export function detailCells(pixels,n,w,cells){
  const stride=Math.ceil(n*n/8),bits=Buffer.alloc(stride),mixed=[]
  for(let i=0;i<cells.length;i++)if(cells[i]){
    const origin=(i%w+Math.floor(i/w)*w*n)*n
    bits.fill(0)
    let blocked=false
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(pixels[(origin+x+y*w*n)*4]<128){
      const bit=y*n+x
      bits[bit>>3]|=1<<(bit&7)
      blocked=true
    }
    if(blocked)mixed.push([i,Buffer.from(bits)])
  }
  return walk=>{
    const out=[]
    let previous=0
    for(const [i,mask] of mixed)if(walk[i]){
      let delta=i-previous
      while(delta>=128){out.push(128|(delta&127));delta>>=7}
      out.push(delta,...mask)
      previous=i
    }
    return Buffer.from(out).toString('base64')
  }
}

// The regular grid is deliberately coarser than many doorways. Flood the
// original raster from all cell centres in parallel, carrying the predecessor
// of each reachable sample. Where two regions meet, preserve an actual path
// through the opening, never just a link across the separating wall.
export function passages({pixels,n,w,h,dx,dy,components,ids,barriers=new Set()}){
  const width=w*n,height=h*n,area=width*height
  const walk=new Uint8Array(area)
  for(let i=0;i<area;i++)walk[i]=Number(pixels[4*i]>=128)
  const clear=sight(width,walk)
  const parent=components.map((_,i)=>i),portals=[]
  function root(i){
    while(parent[i]!==i)i=parent[i]=parent[parent[i]]
    return i
  }
  const owner=new Int32Array(area).fill(-1),back=new Int8Array(area)
  const queue=new Int32Array(area)
  let count=0
  for(let i=0;i<ids.length;i++)if(ids[i]>=0){
    const p=(Math.floor(i/w)*width+i%w)*n+((n-1)/2)*(width+1)
    if(!walk[p])continue
    owner[p]=i
    queue[count++]=p
  }
  const offsets=[0,1,-1,width,-width]
  function trail(i){
    const path=[i]
    while(back[i]){i-=offsets[back[i]];path.push(i)}
    return path
  }
  // Two sides of a doorway may already be connected via a different door
  // hundreds of metres away. Preserve the local crossing too. Ignore nearby
  // samples already linked by a short walk on the regular grid.
  const checked=new Set()
  function local(a,b){
    if(b-a===1&&a%w!==w-1&&!barriers.has(a*2))return true
    if(b-a===w&&!barriers.has(a*2+1))return true
    const key=a*w*h+b
    if(checked.has(key))return true
    checked.add(key)
    const distance=i=>Math.abs(i%w-b%w)+Math.abs(Math.floor(i/w)-Math.floor(b/w))
    const limit=distance(a)+2
    if(limit>6)return true
    const seen=new Set([a])
    let active=[a]
    for(let d=1;d<=limit;d++){
      const next=[]
      for(const i of active)for(const step of [1,-1,w,-w]){
        const j=i+step
        if(step===1&&i%w===w-1||step===-1&&i%w===0)continue
        if(ids[j]==null||ids[j]<0||seen.has(j)||d+distance(j)>limit)continue
        if(barriers.has(Math.min(i,j)*2+Number(Math.abs(step)===w)))continue
        if(j===b)return true
        next.push(j)
        seen.add(j)
      }
      active=next
    }
    return false
  }
  function meet(a,b){
    const start=owner[a],end=owner[b],from=root(ids[start]),to=root(ids[end])
    if(from===to&&local(Math.min(start,end),Math.max(start,end)))return
    const path=trail(a).reverse().concat(trail(b))
    const record=[start,end]
    for(let i=0;i<path.length-1;){
      const p=path[i],x=p%width,y=Math.floor(p/width)
      let j=Math.min(i+n,path.length-1)
      while(j>i+1&&!clear(x,y,path[j]%width,Math.floor(path[j]/width)))j--
      if(j<path.length-1){
        const q=path[j]
        record.push(Math.round((q%width+.5)*dx/n*1000)/1000,Math.round((Math.floor(q/width)+.5)*dy/n*1000)/1000)
      }
      i=j
    }
    portals.push(record)
    parent[to]=from
  }
  for(let i=0;i<count;i++){
    const p=queue[i]
    for(let k=1;k<=4;k++){
      const q=p+offsets[k]
      if(!walk[q]||k===1&&q%width===0||k===2&&p%width===0)continue
      if(owner[q]<0){
        owner[q]=owner[p]
        back[q]=k
        queue[count++]=q
      }else if(owner[q]!==owner[p])meet(p,q)
    }
  }
  const merged=new Map()
  for(let i=0;i<components.length;i++){
    const component=root(i)
    if(!merged.has(component))merged.set(component,[])
    for(const cell of components[i])merged.get(component).push(cell)
  }
  const clusters=[...merged.values()]
  for(const [id,cells] of clusters.entries())for(const cell of cells)ids[cell]=id
  return {clusters,portals}
}
