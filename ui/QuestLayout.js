// Coordinates are in graph units. Each trader row and LL band uses the
// same grid so links can follow the clear lanes between cards.
export const cellW=320,cellH=182,cardW=246,cardH=144
export const traderId=q=>q.traderId||'story'
export function relationships(tasks){
  const byId=new Map(tasks.map(q=>[q.id,q]))
  const next=new Map(tasks.map(q=>[q.id,[]]))
  for(const q of tasks)for(const r of q.requires)next.get(r.id)?.push({q,r})
  function relatives(root,descendants=false){
    const chain=new Set([root])
    for(const id of chain){
      if(descendants)for(const {q} of next.get(id)||[])chain.add(q.id)
      else for(const {id:p} of byId.get(id)?.requires||[])if(byId.has(p))chain.add(p)
    }
    return chain
  }
  function trace(id){
    const previous=relatives(id),following=relatives(id,true)
    return {
      node:k=>k===id?'origin':previous.has(k)?'before':following.has(k)?'after':'',
      edge:(from,to)=>previous.has(from)&&previous.has(to)?'before':
        following.has(from)&&following.has(to)?'after':''
    }
  }
  return {byId,next,relatives,trace}
}
export function layout(tasks){
  const groups=new Map(),nodes=new Map(),edges=[]
  const bands=[0,1,2,3,4].map(level=>({level,cols:1}))
  for(const q of tasks){
    const id=traderId(q)
    if(!groups.has(id))groups.set(id,{id,name:q.trader,rows:1,tasks:[]})
    const row=groups.get(id)
    const n={q,row,level:Math.min(4,Math.max(0,q.ll||0,q.groupLevel||0)),col:0,depth:0,out:[]}
    nodes.set(q.id,n)
    row.tasks.push(n)
  }
  // LL is a minimum, while the actual requirement remains on the card.
  // Never recurse indefinitely on circular or unfinished data.
  function visit(n){
    if(n.visited)return
    n.visited=true
    for(const r of n.q.requires){
      const p=nodes.get(r.id)
      if(!p)continue
      visit(p)
      p.out.push(n)
      edges.push({from:p,to:n,r})
      n.level=Math.max(n.level,p.level)
    }
  }
  for(const n of nodes.values())visit(n)
  const rows=[...groups.values()]
  const order=['54cb50','54cb57','583305','5935c2','5a7c2e','5ac3b9','5c0647','579dc5']
  const rank=id=>order.findIndex(k=>id.startsWith(k))+1||100
  rows.sort((a,b)=>rank(a.id)-rank(b.id))
  // Pack unrelated jobs into spare columns. Reserve the upper lanes for
  // connected chains, so they are visible without hunting through roots.
  for(const row of rows)for(const b of bands){
    const list=row.tasks.filter(n=>n.level===b.level)
    b.cols=Math.max(b.cols,Math.ceil(list.length/5))
  }
  const done=new Set(),pending=new Set()
  function place(n){
    if(done.has(n)||pending.has(n))return
    pending.add(n)
    const parents=n.q.requires.map(r=>nodes.get(r.id)).filter(Boolean)
    for(const p of parents)place(p)
    const same=parents.filter(p=>p.level===n.level)
    const minCol=Math.max(0,...same.map(p=>p.col+1))
    const b=bands[n.level],row=n.row
    b.cols=Math.max(b.cols,minCol+1)
    const occupied=row.tasks.filter(p=>p.level===n.level&&done.has(p))
    const preferred=parents.find(p=>p.row===row)?.depth??0
    let best=Infinity
    for(let i=minCol;i<b.cols;i++){
      let d=preferred
      const used=new Set(occupied.filter(p=>p.col===i).map(p=>p.depth))
      while(used.has(d))d++
      const cost=d+(i-minCol)*(same.length?.65:.05)
      if(cost<best){best=cost;n.col=i;n.depth=d}
    }
    row.rows=Math.max(row.rows,n.depth+1)
    done.add(n)
    pending.delete(n)
  }
  const priority=n=>n.out.length||n.q.requires.length?1:0
  for(const n of [...nodes.values()].sort((a,b)=>priority(b)-priority(a)))place(n)
  let width=0,height=0
  for(const b of bands){b.x=width;b.w=b.cols*cellW;width+=b.w}
  for(const row of rows){
    row.y=height;row.h=row.rows*cellH;height+=row.h
    for(const n of row.tasks){
      n.x=bands[n.level].x+n.col*cellW+(cellW-cardW)/2
      n.y=row.y+n.depth*cellH+(cellH-cardH)/2
    }
  }
  for(const [i,e] of edges.entries()){
    const {from:a,to:b}=e,x=a.x+cardW,y=a.y+cardH/2,u=b.x,v=b.y+cardH/2
    const off=(i%5-2)*3,l=x+22+off,r=u-22+off
    const gutter=y+(v>=y?1:-1)*cellH/2+off
    const direct=u-x===cellW-cardW
    e.d='M'+x+' '+y+'H'+l+(direct?'V'+v:'V'+gutter+'H'+r+'V'+v)+'H'+u
    e.left=Math.min(x,u)-35;e.right=Math.max(x,u)+35
    e.top=Math.min(y,v,gutter);e.bottom=Math.max(y,v,gutter)
  }
  return {nodes,edges,bands,rows,width,height}
}
