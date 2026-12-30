import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,findMap} from '../public/catalog.js'
import {visibleExit,spawnGroups,filterGroups,setGroup} from '../public/layers.js'
import {locations} from '../public/poi.js'
import {prepare,plan} from '../public/routing.js'

test('На Эпицентре нет чужих дверей и совместного выхода из Pinewood',()=>{
  const ground=maps['ground-zero']
  assert.ok(!ground.exits.some(e=>/Pinewood/i.test(e.name)))
  assert.ok(!ground.keys.some(([key])=>key.includes('выхода с Завода')))
  assert.ok(ground.keys.some(([key])=>key.includes('TerraGroup')))
  assert.ok(maps['streets-of-tarkov'].exits.some(e=>e.side==='shared'&&/Pinewood/i.test(e.name)))
})

test('Завод объединяет смены и принимает старые ссылки',()=>{
  assert.equal(findMap('night-factory'),maps.factory)
  assert.equal(findMap('Завод · ночь'),maps.factory)
  assert.ok(maps.factory.quests.some(q=>q.id==='night-sweep'))
  assert.ok(!maps['night-factory'])
})
test('Совместные выходы доступны обеим сторонам, переходы фильтруются отдельно',()=>{
  for(const m of Object.values(maps)){
    const ids=m.exits.map(e=>e.id)
    assert.equal(new Set(ids).size,ids.length,m.name)
    for(const e of m.exits){
      assert.ok(['pmc','scav','shared','transit'].includes(e.side))
      for(const side of ['pmc','scav'])assert.equal(visibleExit(e,new Set([side])),e.side==='shared'||e.side===side)
      assert.equal(visibleExit(e,new Set(['transits'])),e.transit)
      assert.equal(visibleExit(e,new Set()),false)
    }
  }
})
test('Лабиринт отдельно показывает все шесть видов ключей',()=>{
  const keys=spawnGroups(maps['the-labyrinth'])
  assert.equal(keys.length,6)
  assert.deepEqual(keys.slice(0,4).map(([name])=>name),['Ключ 01','Ключ 02','Ключ 03','Ключ 04'])
  assert.equal(keys.flatMap(([,points])=>points).length,27)
})
test('Группы фильтров переключают только доступные слои своего раздела',()=>{
  for(const m of Object.values(maps)){
    const groups=filterGroups(m,locations[m.id])
    assert.deepEqual(groups.map(g=>g.id),['map','enemies','loot'])
    const keys=groups.flatMap(g=>g.rows.map(r=>r.key))
    assert.equal(new Set(keys).size,keys.length)
    for(const group of groups){
      const other=new Set(groups.filter(g=>g!==group).map(g=>g.keys[0]))
      const on=new Set(other),muted=new Set(['key0'])
      setGroup(group,true,on,muted)
      assert.deepEqual(on,new Set([...other,...group.keys]),m.id)
      assert.ok(group.rows.filter(r=>!r.available).every(r=>!on.has(r.key)))
      assert.equal(muted.size,group.keys.includes('keySpawns')?0:1)
      setGroup(group,false,on,muted)
      assert.deepEqual(on,other)
    }
  }
})
test('Улицы строят путь по сетке без прямой через квартал',()=>{
  const m=maps['streets-of-tarkov']
  const a={floor:1,x:256,y:201},b={floor:1,x:423,y:531}
  const route=plan(prepare(m),[a,b])
  assert.equal(route.direct,false)
  assert.ok(route.distance>Math.hypot(a.x-b.x,a.y-b.y))
  assert.ok(route.segments.some(s=>s.pts.length>30))
  for(const {pts,bearing} of route.segments)for(let i=1;i<pts.length;i++){
    assert.ok(Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])<=(bearing?18:3.01))
  }
})
test('Терминал сохраняет сценарий и при пропусках, и при добавлении лута',()=>{
  const m=maps.terminal,graph=prepare(m)
  const guide=m.quests.find(q=>q.id==='ticket-route')
  assert.equal(guide.name,'Билет (маршрут)')
  assert.equal(m.quests.find(q=>q.id==='ticket').name,'Билет')
  const complete=plan(graph,guide.points)
  assert.equal(complete.direct,false)
  assert.equal(complete.stops.length,22)
  assert.equal(complete.stops.at(-1).id,'guide-boat')
  assert.ok(complete.segments.at(-1).pts.length>80)
  const left=guide.points.slice(4).filter(p=>p.id!=='guide-tools')
  const extra={floor:0,x:351,y:394,id:'via'}
  const route=plan(graph,[...left.toReversed(),extra])
  assert.deepEqual(route.stops.filter(p=>p.stage!=null),left)
  assert.deepEqual(route.stops.slice(-3),left.slice(-3))
  assert.ok(route.stops.includes(extra))
  const both=plan(graph,m.quests.flatMap(q=>q.points))
  assert.deepEqual(both.stops.slice(-2).map(p=>p.id),['zubr','guide-boat'])
})
