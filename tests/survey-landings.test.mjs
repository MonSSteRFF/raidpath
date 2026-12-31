import test from 'node:test'
import assert from 'node:assert/strict'
import {maps} from '../public/catalog.js'
import {prepare,plan} from '../public/routing.js'

const transitions=route=>route.steps.filter(s=>s.to!=null)
const point=(x,y,floor,stage)=>({x,y,floor,stage})

test('Завод · лестницы в обоих торцах офиса, лаборатория и верхние мостки',()=>{
  const m=maps.factory,g=prepare(m)
  for(const [x,y,a,b] of [[135,197,135,222],[135,309,140,278],[397,218,398,216],[397,128,397,128]]){
    const stair=m.stairs.find(([f,u,v])=>f===2&&Math.hypot(u-x,v-y)<3)
    assert.ok(stair,'Нет перехода '+[x,y])
    assert.equal(stair[3],3)
    assert.ok(Math.hypot(stair[4]-x,stair[5]-y)<3)
    const route=plan(g,[point(a,b,2,0),point(a,b,3,1)])
    assert.equal(route.direct,false)
    assert.equal(route.approach,false)
    assert.deepEqual(transitions(route).map(s=>s.stairs),[m.stairs.indexOf(stair)])
  }
  for(const [y,target] of [[212,220],[304,280]]){
    const route=plan(g,[point(165,y,1,0),point(135,target,3,1)])
    assert.deepEqual(transitions(route).map(s=>s.to),[2,3])
    for(const s of transitions(route))assert.ok(Math.abs(s.x-135)<3&&Math.abs(s.y-y)<17)
  }
  // Neither crossing the sky bridge nor walking along the office corridor
  // should take a detour via the changing rooms.
  const corridor=plan(g,[point(200,204,3,0),point(135,275,3,1)])
  assert.equal(transitions(corridor).length,0)
  assert.equal(corridor.direct,false)
  for(const p of m.quests.flatMap(q=>q.points).filter(p=>!p.unlocated&&p.floor>1)){
    const [x,y]=g.grid.nodes[g.grid.snap(p)]
    assert.ok(Math.hypot(x-p.x,y-p.y)<6,p.name)
  }
})

test('Борей · от панели через двигатели на корму и вокруг площадки к двери',()=>{
  const m=maps.icebreaker,g=prepare(m),guide=m.quests.find(q=>q.id==='boreas-route')
  assert.match(guide.name,/\(маршрут, бета\)/)
  for(const mode of ['short','safe'])for(const chapter of [1,2,3]){
    const route=plan(g,guide.points.filter(p=>p.chapter===chapter),null,null,mode)
    assert.equal(route.direct,false)
    assert.equal(route.approach,false)
    const leg=id=>transitions(route).filter(s=>s.target.id==='boreas-'+chapter+'-'+id)
    const entrance=leg('engine'),exit=leg('roof'),chain=leg(chapter===1?'chain':'charge')
    assert.deepEqual(entrance.map(s=>s.to),[3,2,1,0])
    assert.ok(Math.hypot(entrance[0].x-425,entrance[0].y-61)<2&&entrance.at(-1).x>350)
    assert.deepEqual(exit.map(s=>s.to),[1,2,3,4])
    assert.ok(exit[0].x<310&&exit[0].y<75&&exit.slice(-2).every(s=>Math.abs(s.x-276)<3))
    assert.deepEqual(chain.map(s=>s.to),[3,2,3,4,5])
    assert.ok(chain[0].x<200&&chain[0].y>100&&chain.at(-1).y<60)
    const detour=route.segments.find(s=>s.target===chain[0].target&&s.floor===2)
    assert.ok(detour.pts.some(([x])=>x<100),'Нужен обход кормы')
  }
})

test('Борей · от носа до площадки нет обхода карты инженера и машинного отделения',()=>{
  const graph=prepare(maps.icebreaker),g=graph.grid
  const bow=point(687,89,3,0),heli=point(99,95,4,1)
  // No quest milestones, even the card reader is an implicit route constraint.
  for(const mode of ['short','safe']){
    const route=plan(graph,[bow,heli],null,null,mode)
    assert.equal(route.direct,false)
    assert.deepEqual(transitions(route).map(s=>s.to),[2,3,2,1,0,1,2,3,4])
  }
  // Disconnect each required doorway in turn. No alternative path may use
  // a sealed corridor, a disconnected stair or the edges of the hull.
  for(const [floor,x,y,r] of [[2,465,135,4],[2,438,120,4],[2,425,61,4],[0,330,93,35]]){
    const queue=[g.snap(bow)],seen=new Set(queue)
    for(const n of queue)for(const [b] of g.adj[n]){
      if(seen.has(b))continue
      const [u,v,z]=g.nodes[b]
      if(z===floor&&Math.hypot(x-u,y-v)<r)continue
      queue.push(b)
      seen.add(b)
    }
    assert.ok(!seen.has(g.snap(heli)),[floor,x,y].join(','))
  }
})
