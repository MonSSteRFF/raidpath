// Personal edits stay in the coordinate system of the original floor plan.
// View rotation, pan and screen scale are deliberately absent from the data.
const storageKey='raidpath:corrections-v1:'
const kinds=['blocked','danger','floor','wall','door','oneway']
export const isArea=type=>type==='blocked'||type==='danger'||type==='floor'

export function validCorrection(map,record){
  if(!record||!kinds.includes(record.type)||!Number.isInteger(record.floor)||!map.floors[record.floor])return false
  const {type,points}=record
  if(!Array.isArray(points)||!(isArea(type)?points.length>=3:points.length===2))return false
  if(!points.every(p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&
    p[0]>=0&&p[0]<=map.width&&p[1]>=0&&p[1]<=map.height))return false
  if(!isArea(type))return Math.hypot(points[0][0]-points[1][0],points[0][1]-points[1][1])>=.1
  let area=0
  for(let i=0;i<points.length;i++){
    const [x,y]=points[i],[u,v]=points[(i+1)%points.length]
    area+=x*v-y*u
  }
  return Math.abs(area)>.01
}

export function readCorrections(map){
  if(typeof window==='undefined')return []
  try{
    const list=JSON.parse(window.localStorage.getItem(storageKey+map.id))
    if(Array.isArray(list))return list.filter(r=>validCorrection(map,r))
  }catch{}
  return []
}
export function saveCorrections(map,records){
  if(!records.every(r=>validCorrection(map,r)))throw Error('Invalid map correction')
  if(records.length)window.localStorage.setItem(storageKey+map.id,JSON.stringify(records))
  else window.localStorage.removeItem(storageKey+map.id)
}

// Draw an arrow through a gate, from the allowed approach to its far side.
// The visible dashed bar has the length of the arrow and bisects it.
export function gate([[x,y],[u,v]]){
  const cx=(x+u)/2,cy=(y+v)/2,dx=(u-x)/2,dy=(v-y)/2
  return [[cx-dy,cy+dx],[cx+dy,cy-dx]]
}

function orient(x,y,u,v,a,b){
  return (u-x)*(b-y)-(v-y)*(a-x)
}
function intersects(x,y,u,v,[a,b],[c,d]){
  if(Math.max(x,u)<Math.min(a,c)||Math.min(x,u)>Math.max(a,c)||
     Math.max(y,v)<Math.min(b,d)||Math.min(y,v)>Math.max(b,d))return false
  return orient(x,y,u,v,a,b)*orient(x,y,u,v,c,d)<=0&&orient(a,b,c,d,x,y)*orient(a,b,c,d,u,v)<=0
}
function contains(points,x,y){
  let inside=false
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[j],[c,d]=points[i]
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside
  }
  return inside
}

export function rectangle([x,y],[u,v]){
  return [[x,y],[u,y],[u,v],[x,v]]
}
export function isRectangle(points){
  return points.length===4&&points.every(([x,y],i)=>{
    const [u,v]=points[(i+1)%4]
    return (x===u)!==(y===v)
  })
}
// The handle radius comes from the screen, expressed in unrotated map
// coordinates. Keep the centre available even on a small rectangle.
export function areaHandle(points,[x,y],radius){
  const box=isRectangle(points)
  let edge,nearest=Infinity
  for(let i=0;i<points.length;i++){
    const [a,b]=points[i],[c,d]=points[(i+1)%points.length]
    if(box)radius=Math.min(radius,Math.hypot(c-a,d-b)*.28)
    const t=Math.max(0,Math.min(1,((x-a)*(c-a)+(y-b)*(d-b))/((c-a)**2+(d-b)**2||1)))
    const distance=Math.hypot(x-a-t*(c-a),y-b-t*(d-b))
    if(distance<nearest){nearest=distance;edge=i}
  }
  const vertex=points.findIndex(([a,b])=>Math.hypot(x-a,y-b)<=radius*1.25)
  if(vertex!==-1)return {kind:'vertex',i:vertex}
  if(nearest<=radius)return {kind:'edge',i:edge}
  if(contains(points,x,y))return {kind:'move'}
}

// Each move starts from the same immutable points to avoid drift and to
// support cancellation without touching the stored correction or route.
export function adjustArea(map,points,{kind,i},dx,dy){
  const box=isRectangle(points)
  const next=(i+1)%points.length
  const shift=[dx,dy].map((delta,axis)=>{
    const affected=points.map((p,j)=>{
      if(kind==='move')return true
      if(box){
        if(kind==='edge'&&points[i][axis]!==points[next][axis])return false
        return p[axis]===points[i][axis]
      }
      return j===i||kind==='edge'&&j===next
    })
    const values=points.filter((_,j)=>affected[j]).map(p=>p[axis])
    const limit=axis?map.height:map.width
    const amount=Math.max(-Math.min(...values),Math.min(delta,limit-Math.max(...values)))
    return affected.map(hit=>hit?amount:0)
  })
  return points.map((p,j)=>p.map((v,k)=>Math.round((v+shift[k][j])*100)/100))
}
function region(record){
  const {type,points}=record
  const shape=type==='oneway'?gate(points):points
  const xs=shape.map(p=>p[0]),ys=shape.map(p=>p[1])
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys)
  function crosses(x,y,u,v){
    if((x<left&&u<left)||(x>right&&u>right)||(y<top&&v<top)||(y>bottom&&v>bottom))return false
    if(type==='oneway'){
      const [[a,b],[c,d]]=points
      if((u-x)*(c-a)+(v-y)*(d-b)>=0)return false
    }
    if(!isArea(type))return intersects(x,y,u,v,shape[0],shape[1])
    if(contains(points,x,y))return true
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      if(intersects(x,y,u,v,points[j],points[i]))return true
    }
    return false
  }
  return {type,left,right,top,bottom,crosses}
}

// Always evaluate against the unedited graph. Filtering a second time on
// top of an edited adjacency list would make undo lose doors and stairs.
export function correctedPassages(graph,records){
  // Undo can be requested while the remote floor graph is loading.
  // prepare() will read the latest saved data when it arrives.
  if(!graph)return
  const g=graph.grid||graph
  if(!g.adj||!g.unmodified&&!records.length)return
  const {adj,clear,danger}=g.unmodified??={adj:g.adj,clear:g.clear,danger:g.danger}
  g.cache.clear()
  g.safeCache?.clear()
  g.costs=null
  Object.assign(g,{adj,clear,danger,corrections:null})
  if(!records.length)return
  const floors=new Map()
  for(const record of records){
    if(!floors.has(record.floor))floors.set(record.floor,{gates:[],landings:[],risks:[]})
    const f=floors.get(record.floor)
    if(record.type==='danger')f.risks.push(region(record))
    else if(record.type==='floor')f.landings.push(region(record))
    else{
      const r=region(record)
      f.gates.push(r)
      if(r.type==='blocked')f.landings.push(r)
    }
  }
  function hit(items,x,y,u,v){
    if(items)for(const item of items)if(item.crosses(x,y,u,v))return true
    return false
  }
  function closed([x,y,f],[u,v,to]){
    const level=floors.get(f)
    if(f===to)return hit(level?.gates,x,y,u,v)
    return hit(level?.landings,x,y,x,y)||hit(floors.get(to)?.landings,u,v,u,v)
  }
  if(records.some(r=>r.type!=='danger')){
    g.adj=adj.map((row,i)=>{
      const from=g.nodes[i]
      if(!floors.has(from[2])&&!row.some(e=>e[2]!=null))return row
      let next
      for(let j=0;j<row.length;j++){
        if(closed(from,g.nodes[row[j][0]]))next??=row.slice(0,j)
        else next?.push(row[j])
      }
      return next??row
    })
  }
  function conflict([x,y],[u,v],floor,safe){
    const level=floors.get(floor)
    return hit(level?.gates,x,y,u,v)||safe&&hit(level?.risks,x,y,u,v)
  }
  // Real graph edges, drawing shortcuts and the Terminal walkthrough all
  // have to respect the same boundaries, including sub-cell segments.
  if(clear)g.clear=(a,b,floor,safe)=>!conflict(a,b,floor,safe)&&clear(a,b,floor)
  g.corrections={
    conflicts:(path,floor,safe)=>path.some((p,i)=>i>0&&conflict(path[i-1],p,floor,safe))
  }
  if(!danger||!records.some(r=>r.type==='danger'))return
  const cache=new Map()
  function field(f){
    const risks=floors.get(f)?.risks
    if(!risks?.length)return danger.field(f)
    if(cache.has(f))return cache.get(f)
    const {w,h,dx,dy,values:base}=danger.field(f)
    const values=base.slice()
    for(const risk of risks){
      for(let j=Math.max(0,Math.floor(risk.top/dy));j<h&&j<=risk.bottom/dy;j++){
        for(let i=Math.max(0,Math.floor(risk.left/dx));i<w&&i<=risk.right/dx;i++){
          const x=(i+.5)*dx,y=(j+.5)*dy,k=j*w+i
          if(values[k]&&risk.crosses(x,y,x,y))values[k]=Math.max(values[k],1)
        }
      }
    }
    const data={w,h,dx,dy,values}
    cache.set(f,data)
    return data
  }
  function risk(x,y,f){
    const base=danger.risk(x,y,f)
    return hit(floors.get(f)?.risks,x,y,x,y)?Math.max(1,base):base
  }
  // Even the narrowest drawing can sit entirely between sampled nodes.
  g.danger={risk,field,crossing:(x,y,u,v,f)=>hit(floors.get(f)?.risks,x,y,u,v)}
}
