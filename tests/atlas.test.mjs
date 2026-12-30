import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {locations} from '../public/poi.js'
import {prepare,plan} from '../public/routing.js'
import {decodePoints} from '../public/waypoints.js'
import {travelTime,defaultPace} from '../public/pace.js'
test('Один цикл стамины, завершение во время ходьбы, спринт после отдыха и запас',()=>{
  assert.equal(travelTime(0).seconds,0)
  assert.equal(travelTime(140).seconds,28)
  assert.equal(travelTime(152).seconds,38)
  assert.equal(travelTime(171.2).seconds,54)
  assert.equal(travelTime(176.2).seconds,55)
  assert.equal(travelTime(342.4).seconds,108)
  assert.equal(travelTime(342.4).budget,125)
  assert.throws(()=>travelTime(90,{...defaultPace,walkSpeed:5}))
})
test('Обе двери тест-зоны и каталог двух исходных карт',()=>{
  assert.equal(Object.keys(maps).length,14)
  assert.ok(maps.interchange.quests.length>=43&&maps.lab.quests.length>=23)
  assert.deepEqual(maps.lab.keys.filter(k=>k[0].includes('тест-зоны')).map(k=>k.slice(1,4)),[[422,333,1],[398,327,1]])
  assert.equal(maps.interchange.keys.length,15)
  assert.equal(maps.lab.keys.length,17)
})
for(const m of Object.values(maps))test(m.name+' · данные, изображения, уровни и точки',()=>{
  const points=m.quests.flatMap(q=>q.points)
  assert.equal(new Set(points.map(p=>p.id)).size,points.length)
  assert.equal(new Set(m.quests.map(q=>q.id)).size,m.quests.length)
  for(const f of m.floors.keys())assert.ok(existsSync('public/assets/plan-'+m.id+'-'+f+'.svg'))
  const check=(x,y,f)=>assert.ok(Number.isFinite(x+y)&&m.floors[f],JSON.stringify([x,y,f]))
  for(const p of [...points,...m.exits])if(!p.unlocated)check(p.x,p.y,p.floor)
  for(const a of Object.values(locations[m.id]))for(const [x,y,f,t] of a){check(x,y,f);assert.ok(t)}
  for(const [name,x,y,f] of m.keys){check(x,y,f);assert.ok(name)}
  if(m.estimated){
    const g=prepare(m)
    assert.ok(g.grid)
    const covered=new Set(g.grid.nodes.map(p=>p[2]))
    assert.equal(covered.size,m.floors.length)
    for(const p of [...points,...m.exits])if(!p.unlocated)assert.ok(g.grid.snap(p)>=0)
    const custom=decodePoints(['12,14,0,0,Старт','42,43,'+(m.floors.length-1)+',0,Лут'],m,g)
    const r=plan(g,[...points,...custom])
    assert.equal(r.stops.length,points.filter(p=>!p.unlocated).length+2-(m.id==='terminal'?2:0))
    assert.ok(r.distance>0&&Number.isFinite(r.distance))
    assert.ok(r.estimated)
  }
})

test('Завод · для лестницы строится переход с правильного этажа',()=>{
  const m=maps.factory,g=prepare(m)
  assert.ok(m.stairs.length)
  const [a,x,y,b,u,v]=m.stairs[0]
  const r=plan(g,[{floor:a,x,y},{floor:b,x:u,y:v}])
  assert.ok(r.steps.some(s=>s.to!=null))
  assert.equal(r.direct,false)
})
test('Конец пути · связный путь через шесть уровней с отметками лестниц',()=>{
  const m=maps['end-of-the-line']
  assert.equal(m.floors.length,6)
  assert.equal(m.quests.filter(q=>!q.season).length,11)
  assert.ok(locations[m.id].pc.length>0)
  const route=plan(prepare(m),m.exits)
  assert.equal(route.direct,false)
  assert.equal(new Set(route.segments.map(s=>s.floor)).size,6)
  assert.ok(route.steps.filter(s=>s.to!=null).length>=5)
})
test('Ледокол · точка на двенадцатом уровне восстанавливается из ссылки',()=>{
  const m=maps.icebreaker
  const p=decodePoints(['65,150,11,0,Лут','65,150,99,0,Ошибка'],m,prepare(m))
  assert.equal(p.length,1)
  assert.equal(p[0].floor,11)
})
