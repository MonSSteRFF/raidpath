import test from 'node:test'
import assert from 'node:assert/strict'
import {maps} from '../public/catalog.js'
import {prepare,plan} from '../public/routing.js'

test('Завод · выход во двор и проход на Лес через окно первого этажа',()=>{
  const m=maps.factory,g=prepare(m)
  for(const id of ['exit-b1e817c368','transit-12']){
    const end=m.exits.find(e=>e.id===id)
    for(const mode of ['short','safe']){
      const r=plan(g,[],{x:130,y:271,floor:1},end,mode)
      assert.ok(!r.direct&&!r.approach)
      assert.deepEqual(r.segments.map(s=>s.floor),[1])
      assert.ok(r.segments[0].pts.some(([x,y])=>Math.abs(x-116)<2&&Math.abs(y-284)<2))
    }
  }
})

test('Конкордия · подход к квартирам на втором этаже и пустоты между ними',()=>{
  const g=prepare(maps['streets-of-tarkov'])
  const distance=(x,y)=>{
    const [u,v]=g.grid.nodes[g.grid.snap({x,y,floor:2})]
    return Math.hypot(u-x,v-y)
  }
  for(const [x,y] of [[95,701],[99,696],[104,692],[105,696]]){
    assert.ok(distance(x,y)<2)
  }
  assert.ok(distance(77,693)>3)
  assert.ok(distance(90,706)>2)
  const route=plan(g,[{x:104,y:692,floor:2}],{x:76,y:724,floor:1},null,'short')
  assert.ok(!route.direct&&!route.approach)
  assert.deepEqual(route.segments.map(s=>s.floor),[1,2])
})
