import test from 'node:test'
import assert from 'node:assert/strict'
import {tasks} from '../public/taskModel.js'
import {layout,relationships,cardW,cardH} from '../ui/QuestLayout.js'

test('Highlight only paths through the focused task, including nonadjacent steps',()=>{
  const graph=relationships(tasks)
  const paths=graph.trace('chemical-part-3')
  assert.equal(paths.edge('chemical-part-1','chemical-part-2'),'before')
  assert.equal(paths.edge('chemical-part-2','chemical-part-3'),'before')
  assert.equal(paths.edge('chemical-part-3','chemical-part-4'),'after')
  assert.equal(paths.edge('chemical-part-4','out-of-curiosity'),'after')
  assert.equal(paths.edge('chemical-part-4','big-customer'),'after')
  assert.equal(paths.edge('chemical-part-4','loyalty-buyout'),'after')
  assert.equal(paths.node('minibus'),'')
  assert.equal(graph.trace('big-customer').node('out-of-curiosity'),'')
})

test('Quest map packs all traders into disjoint cards and keeps directed links outside cards',()=>{
  const g=layout(tasks),cards=[...g.nodes.values()]
  assert.equal(cards.length,tasks.length)
  for(const [i,n] of cards.entries()){
    const b=g.bands[n.level]
    assert.ok(n.x>=b.x&&n.x+cardW<=b.x+b.w&&n.level>=Math.max(n.q.ll||0,n.q.groupLevel||0),n.q.id)
    assert.ok(n.y>=n.row.y&&n.y+cardH<=n.row.y+n.row.h,n.q.id)
    for(const other of cards.slice(i+1)){
      if(Math.abs(n.x-other.x)<cardW&&Math.abs(n.y-other.y)<cardH)assert.fail(n.q.id+' overlaps '+other.q.id)
    }
  }
  for(const {from,to,d} of g.edges){
    assert.ok(from.x<to.x,from.q.id+' must precede '+to.q.id)
    let x=from.x+cardW,y=from.y+cardH/2
    for(const [,op,s] of d.matchAll(/([HV])(-?[.\d]+)/g)){
      const u=op==='H'?Number(s):x,v=op==='V'?Number(s):y
      for(const n of cards){
        if(Math.max(x,u)>n.x&&Math.min(x,u)<n.x+cardW&&Math.max(y,v)>n.y&&Math.min(y,v)<n.y+cardH)
          assert.fail(from.q.id+' → '+to.q.id+' crosses '+n.q.id)
      }
      x=u;y=v
    }
    assert.deepEqual([x,y],[to.x,to.y+cardH/2])
  }
})

test('Filtered map keeps missing prerequisites addressable without dangling edges',()=>{
  const graph=relationships(tasks)
  assert.ok(graph.relatives('loyalty-buyout').has('chemical-part-4'))
  assert.ok(graph.relatives('chemical-part-4',true).has('big-customer'))
  const filtered=layout([graph.byId.get('loyalty-buyout')])
  assert.equal(filtered.edges.length,0)
  assert.deepEqual(filtered.nodes.get('loyalty-buyout').q.requires[0].status,['failed'])
})

test('Incomplete and circular quest data stays inspectable',()=>{
  const jobs=['a','b'].map((id,i)=>({id,traderId:'unknown',requires:[{id:i?'a':'b'},{id:'missing'}]}))
  const graph=relationships(jobs)
  assert.deepEqual([...graph.relatives('a')],['a','b'])
  const g=layout(jobs)
  assert.equal(g.nodes.size,2)
  assert.equal(g.edges.length,2)
})
