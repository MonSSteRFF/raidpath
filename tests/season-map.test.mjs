import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {findExit} from '../public/season-map.js'
import {enemyLayers,dangerModel} from '../public/pve.js'
import {translate} from '../public/i18n.js'
import {prepare} from '../public/routing.js'
import {blocked} from '../public/blocked.js'
import {locations} from '../public/poi.js'
import {bossZones} from '../ui/zones.js'

test('Старые ссылки на автомобильные выходы открывают единственный сезонный выход',()=>{
  for(const [id,legacy] of Object.entries({
    woods:'exit-010b98a982',customs:'exit-fed921b462','ground-zero':'exit-e858220a78',
    'streets-of-tarkov':'exit-e565f6d911',shoreline:'exit-1dc6fca97a'
  })){
    const map=maps[id],active=findExit(map,legacy)
    assert.match(active.name,/А-выход ООН/)
    assert.equal(map.exits.filter(p=>/^А-выход/i.test(p.name)).length,1)
  }
  assert.equal(findExit(maps.interchange,'emer').name,'Блокпост ООН')
  assert.equal(findExit(maps.interchange,'car').name,'А-выход ООН у ТЭЦ')
  for(const m of Object.values(maps)){
    assert.equal(blocked[m.id].floors.length,m.floors.length)
    for(const exit of m.exits)assert.doesNotMatch(exit.tip,/и Диких и Диких/)
  }
})

test('Снайперы и Black Division имеют собственные группы и исключены из общих слоёв',()=>{
  for(const m of Object.values(maps)){
    const {guards,division,snipers,scavs=[]}=enemyLayers(m)
    const key=p=>p.slice(0,3).join()
    const special=new Set([...snipers,...division].map(key))
    assert.ok(!scavs.some(p=>special.has(key(p))))
    assert.ok(!guards.some(p=>p[3]==='Black Division'))
    if(m.id==='icebreaker'||m.id==='terminal')assert.ok(division.length)
    if(m.id==='woods'||m.id==='customs')assert.ok(snipers.length)
    if(m.id==='icebreaker'||m.id==='the-labyrinth')assert.ok(bossZones(m).some(b=>b.color==='violet'))
  }
})

test('Риск убывает за контуром босса, секторы направлены по мосту и вверх от Тарбанка',()=>{
  const model=(m,width=m.width,height=m.height)=>dangerModel(m,()=>({
    w:width,h:height,walk:new Uint8Array(width*height).fill(1)
  })).risk
  const square=['Boss','',1,70,70,[[40,40],[100,40],[100,100],[40,100]]]
  const risk=model({...maps.customs,width:220,height:180,bosses:[square]})
  const row=Array.from({length:42},(_,i)=>risk(96+i,70,1))
  assert.ok(row[0]>.9&&row.at(-1)<.65)
  assert.ok(row.slice(1).every((v,i)=>Math.abs(v-row[i])<.08))
  const customs=model(maps.customs)
  assert.ok(customs(744,580,1)>customs(551,577,1)+.15)
  const zero=model(maps['ground-zero'])
  assert.ok(zero(262,191,1)>.9)
  const port=model(maps.terminal)
  assert.ok(port(141,296,0)>.95&&port(231,306,0)>.95)
})

test('Лаба · галерея у кафетерия безопаснее западного прохода',()=>{
  const lab=prepare(maps.lab,JSON.parse(readFileSync('public/assets/lab.graph.json')))
  const {risk}=lab.danger
  assert.ok(risk(226,250,2)>.78&&risk(441,208,2)<.3)
  assert.ok(risk(452,242,1)<.25&&risk(320,208,1)>.9)
  assert.ok(risk(317,526,0)>.8)
  // Sample the aisle north of the round table, outside its sealed centre.
  for(const [x,y] of [[323,166],[280,218],[370,219]]){
    const value=risk(x,y,2)
    assert.ok(value>.4&&value<.62,String([x,y,value]))
  }
})

test('Английские названия и подсказки для всех этажей, заданий и объектов',()=>{
  const checked=new Set()
  function check(text){
    if(!text||typeof text!=='string'||checked.has(text))return
    checked.add(text)
    assert.doesNotMatch(translate(text),/[а-яё]/i,text)
  }
  for(const m of Object.values(maps)){
    check(m.name)
    m.floors.forEach(check)
    for(const row of m.stairs)check(row[6])
    for(const [label] of [...m.labels,...m.keys,...m.padlocks,...m.switches,...m.bosses||[]])check(label)
    for(const e of m.exits){check(e.name);check(e.tip)}
    for(const q of m.quests){
      check(q.name);check(q.trader);check(q.season)
      q.chapters?.forEach(check)
      for(const p of q.points){
        check(p.name);check(p.area)
        check(p.tip?.startsWith(p.name)?p.tip.slice(p.name.length).trim():p.tip?.trim())
      }
    }
    for(const rows of Object.values(locations[m.id]))for(const p of rows)check(p[3])
  }
  assert.ok(checked.size>4000)
})
