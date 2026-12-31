import {txt} from './i18n.js'
import {dangerModel,decode} from './pve.js'
import {trace,sight,displayLine} from './passages.js'
import {fineSight,linkPortals} from './survey-portals.js'
import {surveys} from './surveys.js'
import {ticketPairs,ticketLeg} from './ticket.js'
import {readCorrections,correctedPassages} from './correction-data.js'
export {correctedPassages as applyCorrections} from './correction-data.js'
export function prepare(m,graph) {
  const result=baseGraph(m,graph)
  correctedPassages(result,readCorrections(m))
  return result
}
function baseGraph(m,graph) {
  if(m.estimated)return {grid:makeGrid(m),estimated:true,nodes:[],width:m.width,height:m.height,units:m.units,floors:m.floors}
  const {nodes,edges,ids,masks}=graph
  // Attach new objectives after the surveyed nodes to preserve old start links.
  const fixed=nodes.length
  for(const p of [...m.quests.flatMap(q=>q.points),...m.exits]){
    if(p.unlocated||ids[p.id]!=null)continue
    let best=Infinity,index
    for(let i=0;i<fixed;i++){
      const [x,y,f]=nodes[i]
      if(f!==p.floor)continue
      const d=Math.hypot(p.x-x,p.y-y)
      if(d<best){best=d;index=i}
    }
    if(index==null)continue
    if(best===0||masks){ids[p.id]=index;continue}
    ids[p.id]=nodes.push([p.x,p.y,p.floor])-1
    edges.push([index,ids[p.id]])
  }
  const adj=nodes.map(()=>[])
  for(const [a,b,stairs] of edges){
    const u=nodes[a], v=nodes[b]
    const len=Math.hypot((u[0]-v[0])/m.units,(u[1]-v[1])/m.units,stairs==null?0:m.id==='lab'?5:8)
    // Equivalent movement cost around the recreation area. Sprinting
    // through the tables and railing gaps or taking two flights is slower
    // than using the aligned cafeteria doors. Keep actual metres separate.
    let travel=len
    if(m.id==='lab'){
      const x=(u[0]+v[0])/2,y=(u[1]+v[1])/2
      if(stairs!=null&&x>230&&x<410&&y>145&&y<245)travel+=4
      else if(stairs==null&&u[2]===2&&x>=395&&x<456&&y>=145&&y<243)travel*=1.5
    }
    adj[a].push([b,len,stairs,travel])
    adj[b].push([a,len,stairs,travel])
  }
  const level=masks?.map(({scale,bits})=>{
    const w=scale*m.width,h=scale*m.height,walk=decode(bits,w*h)
    return {scale,w,h,walk,visible:sight(w,walk)}
  })
  const clear=level&&(([x,y],[u,v],floor)=>{
    if(Math.min(x,y,u,v)<0||Math.max(x,u)>=m.width||Math.max(y,v)>=m.height)return false
    const {scale,visible}=level[floor]
    return visible(Math.round(x*scale),Math.round(y*scale),Math.round(u*scale),Math.round(v*scale))
  })
  const danger=level&&dangerModel(m,f=>level[f])
  return {...graph,adj,levels:level,cache:new Map(),clear,danger,resolution:m.units,travelCosts:m.id==='lab'}
}
// In plan coordinates y grows downwards. Around Water Treatment the
// preferred circuit runs west along the south fence, then 1 → 2 → 3.
// Charge only the counterclockwise part of each step. Radial approaches
// and stairs stay neutral, and the preference fades outside the perimeter.
function treatmentDetour(x,y,u,v){
  const a=(x+u)/2-590,b=(y+v)/2-408
  const radius=Math.max(Math.abs(a)/110,Math.abs(b)/148)
  if(radius<=.55||radius>=1.55)return 0
  const against=b*(u-x)-a*(v-y)
  if(against<=0)return 0
  const weight=Math.min(1,(radius-.55)/.3,(1.55-radius)/.3)
  return 1.25*weight*against/Math.hypot(a,b)
}
// Optimisation cost and physical length are separate. Safety never inflates
// the displayed distance or the stamina-based time estimate.
function weights(g){
  if(g.costs)return g.costs
  const {risk,crossing}=g.danger
  const prices=g.nodes.map(([x,y,f])=>risk(x,y,f))
  const penalty=r=>1+3*r*r+15*r**5
  g.costs=g.adj.map((edges,i)=>{
    const [x,y,f]=g.nodes[i]
    return edges.map(([v,length,stairs,travel=length])=>{
      const [u,w]=g.nodes[v]
      // Short exposed gaps between rooms can be narrower than one metre.
      const n=stairs!=null||g.portal?1:Math.max(1,Math.ceil(length/(g.resolution>1.5?.5:1.5)))
      let cost=(penalty(prices[i])+penalty(prices[v]))/2
      for(let j=1;j<n;j++)cost+=penalty(risk(x+(u-x)*j/n,y+(w-y)*j/n,f))
      if(crossing&&stairs==null&&crossing(x,y,u,w,f))cost=Math.max(cost,penalty(1))
      const detour=f===g.treatmentFloor&&stairs==null?treatmentDetour(x,y,u,w):0
      return travel*cost/n+detour
    })
  })
  return g.costs
}
function dijkstra(graph,src,safe) {
  const {nodes,adj}=graph
  const cache=safe?(graph.safeCache??=new Map()):graph.cache
  const costs=safe?weights(graph):null
  if(cache.has(src))return cache.get(src)
  const dist=new Float64Array(nodes.length).fill(Infinity)
  const prev=new Int32Array(nodes.length).fill(-1)
  dist[src]=0
  const heap=[[0,src]]
  while(heap.length){
    const [cost,u]=heap[0],tail=heap.pop()
    if(heap.length){
      let p=0
      while(p*2+1<heap.length){
        let c=p*2+1
        if(heap[c+1] && heap[c+1][0]<heap[c][0])c++
        if(heap[c][0]>=tail[0])break
        heap[p]=heap[c];p=c
      }
      heap[p]=tail
    }
    if(dist[u]<cost)continue
    for(let i=0;i<adj[u].length;i++){
      const [v,len,,travel=len]=adj[u][i]
      const next=cost+(costs?costs[u][i]:travel)
      if(next>=dist[v])continue
      dist[v]=next;prev[v]=u
      let p=heap.length
      while(p>0){
        const parent=(p-1)>>1
        if(heap[parent][0]<=next)break
        heap[p]=heap[parent];p=parent
      }
      heap[p]=[next,v]
    }
  }
  // Keep the search cache bounded even on the large outdoor plans.
  const limit=Math.min(64,Math.max(4,Math.floor(32*1024*1024/(nodes.length*12))))
  if(cache.size>=limit)cache.delete(cache.keys().next().value)
  const result={dist,prev}
  cache.set(src,result)
  return result
}

// Held–Karp for an open walk with either endpoint optionally fixed.
export function orderStops(matrix, initial, terminal) {
  const n=matrix.length
  if(!n)return []
  if(n>16){
    let best=Infinity,order=[]
    for(let i=0;i<(n>45?1:n>25?4:n);i++){
      const left=new Set(matrix.map((_,j)=>j))
      const seq=[i];left.delete(i)
      while(left.size){
        const row=matrix[seq.at(-1)]
        const next=Array.from(left).reduce((a,b)=>row[a]<row[b]?a:b)
        left.delete(next);seq.push(next)
      }
      const score=a=>initial[a[0]]+terminal[a.at(-1)]+a.slice(1).reduce((v,b,j)=>v+matrix[a[j]][b],0)
      let cost=score(seq)
      let changed=n<=45
      while(changed){
        changed=false
        for(let l=0;l<n;l++)for(let r=l+1;r<n;r++){
          const trial=[...seq.slice(0,l),...seq.slice(l,r+1).reverse(),...seq.slice(r+1)]
          const s=score(trial)
          if(s<cost-1e-6){seq.splice(0,n,...trial);cost=s;changed=true}
        }
      }
      if(!order.length||cost<best){best=cost;order=seq}
    }
    return order
  }
  const end=(1<<n)-1, size=(end+1)*n
  const dp=new Float64Array(size).fill(Infinity),prev=new Int8Array(size).fill(-1)
  for(let i=0;i<n;i++)dp[(1<<i)*n+i]=initial[i]
  for(let mask=1;mask<end;mask++){
    for(let i=0;i<n;i++){
      const cost=dp[mask*n+i]
      if(cost===Infinity)continue
      for(let bits=end^mask;bits;bits&=bits-1){
        const j=31-Math.clz32(bits&-bits),index=(mask|(1<<j))*n+j
        if(cost+matrix[i][j]<dp[index]){
          dp[index]=cost+matrix[i][j];prev[index]=i
        }
      }
    }
  }
  let mask=end,last=0
  for(let i=1;i<n;i++)if(dp[end*n+i]+terminal[i]<dp[end*n+last]+terminal[last])last=i
  // On a circuit both directions can be equally good. Keep the user's
  // order if it is optimal, independent of floating point summation order.
  const original=initial[0]+terminal[n-1]+matrix.slice(1).reduce((s,_,i)=>s+matrix[i][i+1],0)
  if(original<=dp[end*n+last]+terminal[last]+1e-8)return matrix.map((_,i)=>i)
  const out=[]
  while(last>=0){
    out.unshift(last)
    const p=prev[mask*n+last];mask^=1<<last;last=p
  }
  return out
}
export function routeGoals(points){
  const shared=ticketPairs.filter(([,guide])=>points.some(p=>p.id===guide))
  return points.filter(p=>!p.unlocated&&!shared.some(([base])=>base===p.id))
}
export function distanceLeft(route,finished){
  return route.steps.reduce((sum,s)=>s.stop&&!finished(s.stop)?sum+s.meters:sum,0)
}
function meters(g,row,a,b,safe){
  if(!safe&&!g.travelCosts)return row.dist[b]
  let length=0
  for(let i=b;i!==a;i=row.prev[i])length+=g.adj[row.prev[i]].find(e=>e[0]===i)[1]
  return length
}
// The optimiser may permute ordinary goals, never the ordered extraction
// chain (including its doors and switches). A manual order pins both.
export function plan(graph, points, start=null, finish=null, mode='short', options={}) {
  const {fixed=false,after=[]}=options
  const safe=mode==='safe'&&!!(graph.grid||graph).danger
  points=routeGoals(points)
  if(graph.estimated)return approximate(graph,points,start,finish,safe,fixed,after)
  const {ids,nodes,adj}=graph
  const choice=points.find(p=>p.alternative)
  if(choice){
    const [x,y]=choice.alternative
    const trials=[{...choice,alternative:null},{...choice,alternative:null,x,y,node:ids[choice.id+'-alt']}]
    let best,error
    for(const option of trials){
      try{
        const path=plan(graph,points.map(p=>p===choice?option:p),start,finish,mode,options)
        if(!best||path.cost<best.cost)best=path
      }catch(e){error=e}
    }
    if(!best)throw error
    return best
  }
  const node=p=>p.node??ids[p.id]
  if([start,...points,finish,...after].some(p=>p && !nodes[node(p)]))throw Error(txt("Для точки не найден проход"))
  if(!fixed&&points.length>1){
    const initial=start?dijkstra(graph,node(start),safe).dist:null
    const rows=points.map(p=>dijkstra(graph,node(p),safe).dist)
    const order=orderStops(rows.map(r=>points.map(p=>r[node(p)])),
      points.map(p=>initial?initial[node(p)]:0), rows.map(r=>finish?r[node(finish)]:0))
    points=order.map(i=>points[i])
  }
  const stops=[start,...points,finish,...after].filter(Boolean)
  const segments=[],steps=[]
  let distance=0,cost=0
  for(let i=0;i<stops.length;i++){
    const stop=stops[i],before=distance
    if(i>0){
      const a=node(stops[i-1]),b=node(stop),row=dijkstra(graph,a,safe),{prev,dist}=row
      if(!Number.isFinite(dist[b]))throw Error(txt("Нет связного прохода до цели «")+stop.name+'»')
      cost+=dist[b]
      distance+=meters(graph,row,a,b,safe)
      const path=[]
      for(let v=b;v!==-1;v=prev[v])path.push(v)
      path.reverse()
      let line
      for(let j=0;j<path.length;j++){
        const v=path[j],[x,y,floor]=nodes[v]
        if(!j || line.floor!==floor){
          if(j){
            const u=path[j-1],s=adj[u].find(e=>e[0]===v)[2]
            steps.push({target:stop,stairs:s,x:nodes[u][0],y:nodes[u][1],floor:nodes[u][2],to:floor,end:[x,y]})
          }
          line={target:stop,floor,pts:[]}
          segments.push(line)
        }
        line.pts.push([x,y])
      }
    }
    steps.push({stop,number:i+1,meters:distance-before})
  }
  for(const s of segments)s.displayPts=displayLine(s.pts,s.floor,graph,safe)
  return {stops,segments,steps,distance,cost,safe,exact:points.length<=16}
}

// The train by Customs depot lets you drop across the fence from the
// warehouse side only. Test the actual crossing, including sub-cell links.
function reverseDrop(x,y,u,v){
  if(x<=u||x<237||u>243||Math.min(y,v)>442)return false
  const side=(a,b)=>a-240.5+.14*(b-425)
  const a=side(x,y),b=side(u,v)
  return a>=0&&b<0&&y+(v-y)*a/(a-b)<=442
}

// Survey masks only include passages connected to the primary walk network.
function makeGrid(m){
  const survey=surveys[m.base]
  if(!survey)return null
  const {w,h,masks}=survey,dx=m.width/w,dy=m.height/h
  const nodes=[],adj=[],index=new Int32Array(w*h*masks.length).fill(-1)
  const customs=m.id==='customs'
  const link=(a,b,d,stair)=>{
    if(a<0||b<0)return
    if(customs&&stair==null&&nodes[a][2]===m.main){
      const [x,y]=nodes[a],[u,v]=nodes[b]
      if(reverseDrop(x,y,u,v)){adj[b].push([a,d,stair]);return}
      if(reverseDrop(u,v,x,y)){adj[a].push([b,d,stair]);return}
    }
    adj[a].push([b,d,stair])
    adj[b].push([a,d,stair])
  }
  const levels=[]
  for(const [f,str] of masks.entries()){
    const walls=new Set(survey.walls?.[f])
    const blocked=new Set(survey.diagonals?.[f])
    const walk=decode(str,w*h),edges=walk.slice()
    for(const k of walls)edges[k>>1]=0
    levels.push({w,h,walk,edges,walls})
    const across=i=>!walls.has(i*2),down=i=>!walls.has(i*2+1)
    for(let i=0;i<w*h;i++){
      if(!walk[i])continue
      const x=i%w,y=Math.floor(i/w),k=i+f*w*h
      const a=index[k]=nodes.length
      nodes.push([(x+.5)*dx,(y+.5)*dy,f]);adj.push([])
      if(x&&across(i-1))link(a,index[k-1],dx/m.units)
      if(y&&down(i-w))link(a,index[k-w],dy/m.units)
      if(y&&index[k-w]>=0&&down(i-w)){
        const d=Math.hypot(dx,dy)/m.units
        if(x&&!blocked.has((i-w-1)*2)&&index[k-1]>=0&&across(i-1)&&down(i-w-1)&&across(i-w-1))link(a,index[k-w-1],d)
        if(x<w-1&&!blocked.has((i-w+1)*2+1)&&index[k-w+1]>=0&&across(i)&&down(i-w+1)&&across(i-w)&&walk[i+1])link(a,index[k-w+1],d)
      }
    }
  }
  const detailed=fineSight(survey),baseCount=nodes.length
  linkPortals({survey,index,nodes,adj,link,units:m.units})
  function clear([x,y],[u,v],f){
    if(customs&&f===m.main&&reverseDrop(x,y,u,v))return false
    const l=Math.floor(x/dx),r=Math.floor(u/dx),t=Math.floor(y/dy),b=Math.floor(v/dy)
    if(Math.min(l,r,t,b)<0||Math.max(l,r)>=w||Math.max(t,b)>=h||index[(f*h+t)*w+l]<0)return false
    return trace(l,t,r,b,(a,b,c,d)=>{
      const from=index[(f*h+b)*w+a],to=index[(f*h+d)*w+c]
      return adj[from]?.some(edge=>edge[0]===to&&edge[2]==null)
    })&&detailed([x,y],[u,v],f)
  }
  const snap=({x,y,floor})=>{
    const col=Math.floor(x/dx),row=Math.floor(y/dy)
    let id=-1,d=Math.max(9*m.units,dx*2),seen=-1,sightDistance=d
    const r=Math.ceil(d/Math.min(dx,dy))
    for(let v=Math.max(row-r,0);v<Math.min(h,row+r+1);v++)for(let u=Math.max(col-r,0);u<Math.min(w,col+r+1);u++){
      const n=index[(floor*h+v)*w+u]
      if(n==null||n<0)continue
      const s=Math.hypot(nodes[n][0]-x,nodes[n][1]-y)
      if(s<d){id=n;d=s}
      if(s<sightDistance&&detailed([x,y],nodes[n],floor)){seen=n;sightDistance=s}
    }
    if(seen>=0)return seen
    if(id<0){
      // A quest can refer to an inaccessible object or lie outside the play
      // boundary. Route to the nearest approach on that floor, never across it.
      d=Infinity
      for(let i=0;i<nodes.length;i++){
        const [u,v,f]=nodes[i]
        if(f!==floor)continue
        const squared=(u-x)**2+(v-y)**2
        if(squared<d){d=squared;id=i}
      }
    }
    return id
  }
  m.stairs.forEach(([floor,x,y,f,u,v],s)=>{
    const a=snap({x,y,floor}),b=snap({x:u,y:v,floor:f})
    link(a,b,Math.hypot((u-x)/m.units,(v-y)/m.units,4),s)
  })
  return {nodes,adj,snap,levels,cache:new Map(),baseCount,portal:new WeakSet(),clear,resolution:Math.max(dx,dy),
    treatmentFloor:m.id==='lighthouse'?m.main:null,danger:dangerModel(m,f=>levels[f])}
}
// Preserve guide dependencies. Insert optional stops at the cheapest detour
// between stages, without moving the timed extraction away from the end.
function guideOrder(points,cost){
  const seq=points.map((_,i)=>i).filter(i=>points[i].stage!=null)
    .sort((i,j)=>points[i].stage-points[j].stage)
  if(!seq.length)return null
  for(const [i,p] of points.entries()){
    if(p.stage!=null)continue
    // Keep an explicit user stop at the corresponding stage.
    const same=seq.findIndex(j=>points[j].x===p.x&&points[j].y===p.y&&points[j].floor===p.floor)
    if(same>=0){seq.splice(same,0,i);continue}
    let best=Infinity,index=0
    for(let j=0;j<seq.length;j++){
      const a=points[seq[j-1]],b=points[seq[j]]
      if(a?.timed||!a&&b.stage===0&&seq.length>1)continue
      const extra=(a?cost(a,p)-cost(a,b):0)+cost(p,b)
      if(extra<best){best=extra;index=j}
    }
    seq.splice(index,0,i)
  }
  return seq
}
function approximate(graph,points,start,finish,safe,fixed,after){
  const g=graph.grid
  const all=[...new Set([start,...points,finish,...after].filter(Boolean))]
  const snapped=new Map(all.map(p=>[p,g?g.snap(p):-1]))
  const node=p=>snapped.get(p)
  const dist=(a,b)=>Math.hypot((a.x-b.x)/graph.units,(a.y-b.y)/graph.units,(a.floor-b.floor)*4)
  const offset=p=>node(p)<0?0:Math.hypot(p.x-g.nodes[node(p)][0],p.y-g.nodes[node(p)][1])/graph.units
  const lengths=new Map()
  const scripted=points.length>0&&points.every(p=>p.stage!=null)
  if(!fixed&&!scripted&&points.length>1)for(const a of [start,...points].filter(Boolean)){
    const row=node(a)>=0?dijkstra(g,node(a),safe).dist:null
    lengths.set(a,new Map(all.map(b=>{
      const length=row?.[node(b)]
      if(g?.corrections&&!Number.isFinite(length))return [b,Infinity]
      return [b,node(a)===node(b)||!Number.isFinite(length)?dist(a,b):length+offset(a)+offset(b)]
    })))
  }
  const distanceTo=(a,b)=>lengths.get(a)?.get(b)??dist(a,b)
  const guide=fixed?null:guideOrder(points,distanceTo)
  const order=fixed?points.map((_,i)=>i):guide??orderStops(points.map(a=>points.map(b=>distanceTo(a,b))),
    points.map(a=>start?distanceTo(start,a):0),points.map(a=>finish?distanceTo(a,finish):0))
  const stops=[start,...order.map(i=>points[i]),finish,...after].filter(Boolean)
  const segments=[],steps=[]
  let distance=0,direct=false,approach=false
  function approachLine(p){
    // End the track at the last confirmed walkable cell. A quest item
    // inside a wall or outside the surveyed area remains an independent pin.
    if(offset(p)>3)approach=true
    if(offset(p)>18)direct=true
  }
  for(const [i,p] of stops.entries()){
    const before=distance
    if(i){
      const a=stops[i-1]
      let traced=ticketLeg(a,p)
      if(traced&&g?.corrections?.conflicts(traced,0,safe))traced=null
      const row=!traced&&node(a)>=0?dijkstra(g,node(a),safe):null
      if(traced){
        segments.push({target:p,floor:0,pts:traced,traced:true})
        for(let j=1;j<traced.length;j++){
          const [x,y]=traced[j-1],[u,v]=traced[j]
          distance+=Math.hypot(u-x,v-y)/graph.units
        }
      }else if(!Number.isFinite(row?.dist[node(p)])){
        if(g?.corrections)throw Error(txt("Нет связного прохода до цели «")+p.name+'»')
        distance+=dist(a,p)
        direct=true
      }else{
        distance+=node(a)===node(p)?dist(a,p):meters(g,row,node(a),node(p),safe)+offset(a)+offset(p)
        const path=[]
        for(let v=node(p);v!==-1;v=row.prev[v])path.push(v)
        let line={target:p,floor:a.floor,pts:[]}
        approachLine(a)
        segments.push(line)
        let last
        for(const v of path.reverse()){
          const [x,y,floor]=g.nodes[v]
          if(floor!==line.floor){
            const [u,w]=g.nodes[last]
            const stairs=g.adj[last].find(e=>e[0]===v)[2]
            steps.push({target:p,stairs,x:u,y:w,floor:line.floor,to:floor,end:[x,y]})
            line={target:p,floor,pts:[]}
            segments.push(line)
          }
          const pt=[x,y]
          if(v>=g.baseCount)g.portal.add(pt)
          line.pts.push(pt);last=v
        }
        approachLine(p)
      }
    }
    steps.push({stop:p,number:i+1,meters:distance-before})
  }
  for(const s of segments)if(!s.traced)s.displayPts=displayLine(s.pts,s.floor,g,safe)
  return {stops,segments,steps,distance,safe,exact:!guide&&points.length<=16,estimated:true,direct,approach,guided:!!guide}
}
