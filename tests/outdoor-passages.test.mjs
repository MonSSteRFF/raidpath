import test from 'node:test'
import assert from 'node:assert/strict'
import {maps} from '../public/catalog.js'
import {prepare,plan} from '../public/routing.js'

for(const [id,exitId,x,y,inside] of [
  ['customs','exit-1dd5cede4f',491,340,(_,y)=>y<280],
  ['streets-of-tarkov','exit-d93214582e',495,330,(x,y)=>x>548&&y>326],
  ['ground-zero','exit-22f281b913',106,190,(x,y)=>x<110&&y<120]
])test(id+' · подход к сигнальному выходу',()=>{
  const m=maps[id],g=prepare(m),end=m.exits.find(e=>e.id===exitId)
  assert.match(end.tip,/зелёную ракету/)
  for(const mode of ['short','safe']){
    const r=plan(g,[],{x,y,floor:m.main},end,mode)
    assert.ok(!r.direct&&!r.approach)
    const pts=r.segments.at(-1).pts
    const [u,v]=pts.at(-1)
    assert.ok(Math.hypot(u-end.x,v-end.y)<2)
    assert.ok(pts.slice(pts.findIndex(p=>inside(...p))).every(p=>inside(...p)))
  }
})

// Neither the flare checkpoint nor the floating pier can be a through route.
for(const [id,exitId,x,y,inside] of [
  ['woods','exit-d71465c843',210,865,x=>x<120],
  ['lighthouse','exit-147a3f816c',850,412,(_,y)=>y<403]
])test(id+' · выход достижим и имеет единственный подход',()=>{
  const m=maps[id],g=prepare(m),grid=g.grid
  const end=m.exits.find(e=>e.id===exitId),start={x,y,floor:m.main}
  const target=grid.snap(end),[u,v]=grid.nodes[target]
  assert.ok(Math.hypot(u-end.x,v-end.y)<3)
  const branch=new Set([target]),links=[]
  for(const a of branch)for(const [b] of grid.adj[a]){
    if(inside(...grid.nodes[b]))branch.add(b)
    else links.push([a,b])
  }
  assert.equal(links.length,1)
  assert.equal(branch.has(grid.snap(start)),false)
  for(const p of [...m.exits,...m.quests.flatMap(q=>q.points)]){
    if(p===end||p.floor!==m.main||p.unlocated)continue
    assert.ok(!branch.has(grid.snap(p)),p.name)
  }
  for(const mode of ['short','safe']){
    const r=plan(g,[],start,end,mode)
    assert.ok(!r.direct&&Number.isFinite(r.distance))
    assert.equal(r.segments.length,1)
    assert.deepEqual(r.segments[0].pts.at(-1),[u,v])
  }
})
