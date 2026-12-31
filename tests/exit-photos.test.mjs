import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import index from '../ui/exitPhotoIndex.json' with {type:'json'}
import {exitPhotos} from '../ui/exitPhotos.js'

test('exit galleries reference local, attributed WebP files and valid markers',()=>{
  const docs=['exit','quest','access','interchange'].map(name=>readFileSync('docs/'+name+'-photos.md','utf8')).join('\n')
  const used=new Set()
  for(const [map,entries] of Object.entries(index)){
    for(const [id,files] of Object.entries(entries)){
      assert.ok(maps[map].exits.some(p=>p.id===id),map+' '+id)
      assert.ok(files.length&&files.length===new Set(files).size)
      for(const file of files){
        assert.match(file,/^\.\/assets\/(?:quest|exit|access)-[a-z0-9-]+\.webp$/)
        const name=file.split('/').pop()
        if(used.has(name))continue
        used.add(name)
        assert.ok(docs.includes(name),name)
        const bytes=readFileSync('public/assets/'+name)
        assert.equal(bytes.toString('ascii',8,12),'WEBP',name)
      }
    }
  }
  for(const name of readdirSync('public/assets').filter(s=>/^exit-.*\.webp$/.test(s)))assert.ok(used.has(name),name)
})

test('transits and photographed extractions are resolved by map and marker id',()=>{
  const missing=new Set(['interchange/rail-south','interchange/exit-1dd7bc9a2b','factory/exit-f3494ee4a9'])
  for(const map of Object.values(maps))for(const point of map.exits){
    const key=map.id+'/'+point.id
    if(point.transit||!missing.has(key))assert.ok(exitPhotos(map.id,point.id).length,key)
  }
  assert.ok(exitPhotos('interchange','rail').length>=2)
  assert.deepEqual(exitPhotos('lab','rail'),[])
  assert.deepEqual(exitPhotos('unknown','unknown'),[])
})
