import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {orderStops,prepare,plan} from '../public/routing.js'
import {buildLink} from '../link.mjs'
import {locations} from '../public/poi.js'
import {decodePoints,encodePoint,nearestPassage} from '../public/waypoints.js'
const graphs={}
for(const m of Object.values(maps).filter(m=>!m.estimated)){
  const graph=graphs[m.id]=prepare(m,JSON.parse(readFileSync('public/assets/'+(m.base==='the-lab'?'lab':m.id)+'.graph.json')))
  const points=m.quests.flatMap(q=>q.points).filter(p=>!p.unlocated)
  test(m.name+' — все цели и выходы достижимы',()=>{
    assert.equal(new Set(points.map(p=>p.id)).size,points.length)
    for(const p of [...points,...m.exits]){
      const [x,y,f]=graph.nodes[graph.ids[p.id]]
      assert.equal(f,p.floor)
      assert.ok(Math.hypot(p.x-x,p.y-y)<4,p.name)
      const r=plan(graph,[points[0],p])
      assert.ok(Number.isFinite(r.distance))
      assert.equal(r.stops.length,2)
    }
    const route=plan(graph,points,null,m.exits[0])
    assert.equal(route.stops.length,points.length+Number(!!m.exits[0]))
    if(m.exits.length)assert.equal(route.stops.at(-1),m.exits[0])
    assert.ok(route.distance>0)
  })
  test(m.name+' — переходы существуют только на лестницах, пандусах и эскалаторах',()=>{
    const seen=new Set()
    for(const [a,b,s] of graph.edges){
      if(graph.nodes[a][2]===graph.nodes[b][2])assert.equal(s,undefined)
      else{
        const stair=m.stairs[s]
        assert.equal(stair[0],graph.nodes[a][2])
        assert.equal(stair[3],graph.nodes[b][2])
        seen.add(s)
      }
    }
    assert.equal(seen.size,m.stairs.length)
    for(const group of Object.values(locations[m.id]))for(const [x,y,f,name] of group){
      assert.ok(Number.isFinite(x+y)&&m.floors[f]&&name)
    }
  })
}
test('Отдельные точки противников, зоны боссов и переходы на обеих локациях',()=>{
  assert.ok(locations.interchange.scavs.length>0)
  assert.ok(locations.lab.raiders.length>0)
  assert.equal(locations.lab.scavs,undefined)
  assert.equal(locations.interchange.raiders,undefined)
  assert.deepEqual(new Set(maps.interchange.bosses.map(z=>z[0])),new Set(['Тагилла','Килла']))
  for(const [, ,level, , ,shape] of maps.interchange.bosses){
    assert.ok(shape.length>=3&&maps.interchange.floors[level])
  }
  for(const m of Object.values(maps).filter(m=>!m.estimated)){
    const graph=graphs[m.id]
    for(const exit of m.exits.filter(e=>e.transit)){
      const hunts=m.quests.flatMap(q=>q.points).filter(p=>p.limit&&!p.unlocated)
      const route=plan(graph,hunts,null,exit)
      assert.equal(route.stops.at(-1),exit)
      assert.ok(hunts.length>0&&hunts.every(p=>route.stops.includes(p)&&p.radius>0))
    }
  }
  const url=buildLink({location:'Развязка',quests:['Миротворческая миссия'],floor:'split',exit:'to-customs',route:true}).url
  assert.match(url,/floor=split/)
  assert.match(url,/exit=to-customs/)
})
test('Точки лута хранят этаж, отметку и название. Привязка учитывает только проход на нужном уровне',()=>{
  const graph=graphs.interchange,m=maps.interchange
  const entries=[{x:477,y:496,floor:2,name:'Книга, шкаф',finished:false},{x:454,y:493,floor:0,name:'Паркинг',finished:true}]
  const saved=entries.map(encodePoint)
  const decoded=decodePoints([...saved,'1,1,7,0,invalid','-1,4,0,1,invalid','99,22,2,1,outside'],m,graph)
  assert.deepEqual(decoded.map(encodePoint),saved)
  assert.equal(nearestPassage(graph,0,0,2),null)
  decoded.forEach(p=>assert.equal(graph.nodes[p.node][2],p.floor))
  const route=plan(graph,decoded)
  assert.ok(route.steps.filter(p=>p.to!=null).length>=2)
})
test('Две книги и три ведомости требуют сменить этаж',()=>{
  const [success,,files]=maps.interchange.quests
  const p=plan(graphs.interchange,[...success.points,...files.points])
  assert.ok(p.steps.some(s=>s.to===1||s.to===2))
})
test('Свободное начало, заданные старт и выход согласуются с перебором всех 40320 порядков',()=>{
  const g=graphs.interchange,m=maps.interchange
  const stops=m.quests.slice(0,3).flatMap(q=>q.points)
  const first=m.exits[0],end=m.exits[1]
  const dist=(a,b)=>plan(g,[a,b]).distance
  const matrix=stops.map(a=>stops.map(b=>dist(a,b)))
  for(const fixed of [false,true]){
    const initial=stops.map(p=>fixed?dist(first,p):0),terminal=stops.map(p=>fixed?dist(p,end):0)
    let best=Infinity
    function visit(mask,v,cost){
      if(!mask)best=Math.min(best,cost+terminal[v])
      for(let j=0;j<8;j++)if(mask&(1<<j))visit(mask^(1<<j),j,cost+(v===null?initial[j]:matrix[v][j]))
    }
    visit(255,null,0)
    const result=plan(g,stops,fixed?first:null,fixed?end:null)
    assert.ok(Math.abs(best-result.distance)<1e-5)
    assert.equal(result.exact,true)
    assert.deepEqual(new Set(result.stops.filter(p=>p.q)),new Set(stops))
  }
  const short=plan(g,stops.filter(p=>p.id!=='idea'))
  assert.equal(short.stops.length,7)
  assert.ok(!short.stops.some(p=>p.id==='idea'))
})
test('Одинаковые места, произвольная точка старта, ноль и одна цель',()=>{
  assert.deepEqual(orderStops([],[],[]),[])
  const g=graphs.interchange
  const same=maps.interchange.quests.find(q=>q.id==='delivery').points.slice(0,2)
  assert.equal(plan(g,same).distance,0)
  assert.equal(plan(g,[same[0]]).steps.length,1)
  assert.equal(plan(g,[same[0]],{node:0}).stops.length,2)
  const fuel=maps.interchange.quests.find(q=>q.id==='fuel').points
  const r=plan(g,fuel)
  assert.equal(r.stops.length,2)
  assert.equal(new Set(r.stops.map(s=>s.id)).size,2)
})
test('Ссылки на русском и английском, отказ при неизвестных названиях',()=>{
  const info=buildLink({location:'Развязка',quests:['Секрет успеха','minibus','Картотека','Database - Part 1'],completed:['Ведомость IDEA'],route:true})
  assert.equal(info.objectives.length,7)
  assert.ok(info.url.endsWith('/?map=interchange&q=success,minibus,files&done=idea&route=1'))
  assert.ok(buildLink({location:'The Lab',quests:['Сотрудник TerraGroup']}).url.includes('map=lab&q=employee'))
  assert.throws(()=>buildLink({location:'Лаборатория',quests:['Картотека']}))
  assert.throws(()=>buildLink({location:'Развязка',quests:['Маршрутка'],completed:['idea']}))
})
