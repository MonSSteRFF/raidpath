import test from 'node:test'
import assert from 'node:assert/strict'
import {maps} from '../public/catalog.js'
import {bossZones} from '../ui/zones.js'
import {botZones} from '../public/pve.js'
import {threats} from '../public/threats.js'

test('Соседние и пересекающиеся зоны одного босса объединяются по контуру, этажу и имени',()=>{
  const area=(name,f,x,y,w,h)=>[name,'Тест',f,x+w/2,y+h/2,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]]
  const map={bosses:[area('A',1,0,0,5,2),area('A',1,0,1,2,4),area('A',2,2,0,3,2),
    area('B',1,0,1,2,2),area('A',1,7,7,2,2)]}
  const zones=bossZones(map)
  assert.equal(zones.length,3)
  const union=zones.find(p=>p.levels.length>1)
  assert.equal(union.boss,'A')
  assert.deepEqual(union.levels,[1,2])
  const ring=union.rings[0]
  assert.equal(Math.abs(ring.slice(1).reduce((area,[x,y],i)=>area+ring[i][0]*y-ring[i][1]*x,0))/2,16)
  assert.equal(bossZones(map,'2').length,1)
  assert.ok(bossZones(map,'1').every(p=>p.floor===1))
  const customs=bossZones(maps.customs)
  assert.equal(customs.filter(p=>p.boss==='Решала'&&Math.hypot(p.x-524,p.y-738)<10).length,1)
  assert.ok(customs.some(p=>p.name==='The Goons · Knight, Big Pipe, Birdeye'))
})

test('У каждого уровня зон PvE есть карта. Сценарные локации не получают случайные старты ЧВК',()=>{
  for(const m of Object.values(maps)){
    const bots=botZones(m)
    assert.equal(bots.length>0,!['icebreaker','terminal'].includes(m.id),m.id)
    assert.ok(threats[m.id])
    for(const p of [...bots,...bossZones(m)]){
      assert.ok(m.floors[p.floor]&&p.x>=0&&p.x<=m.width&&p.y>=0&&p.y<=m.height,m.id)
    }
  }
  assert.equal(threats['streets-of-tarkov'].guns.filter(g=>g[3]==='AGS').length,3)
})
