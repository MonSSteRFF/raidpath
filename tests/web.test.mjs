import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,canonicalMapId,findMap} from '../public/catalog.js'
import {locations} from '../public/poi.js'
import {wikiLink} from '../public/wiki.js'

test('Эпицентр объединяет оба пула заданий и их объекты',()=>{
  const ground=maps['ground-zero']
  assert.equal(ground.name,'Эпицентр')
  assert.equal(findMap('Эпицентр 21+'),ground)
  assert.ok(ground.quests.some(q=>q.id==='night-sweep'))
  assert.ok(ground.quests.some(q=>q.id==='information-source'))
  assert.ok(ground.bosses.length)
  assert.equal(ground.keys.length,6)
  for(const id of ['ground-zero-21','ground-zero-tutorial','the-lab-dark']){
    assert.ok(!maps[id]&&!locations[id])
    assert.ok(maps[canonicalMapId(id)])
  }
})

test('У каждого задания есть ссылка на Fandom или подписанный поиск',()=>{
  for(const m of Object.values(maps))for(const q of m.quests){
    const link=new URL(wikiLink(q))
    assert.equal(link.origin,'https://escapefromtarkov.fandom.com')
    assert.match(link.pathname,/^\/wiki\/.+/)
    if(!q.wiki)assert.ok(link.searchParams.get('query'))
  }
  assert.deepEqual(maps.interchange.quests.slice(0,3).map(q=>new URL(wikiLink(q)).pathname),
    ['/wiki/The_Key_to_Success','/wiki/Minibus','/wiki/Inventory_Files'])
})

