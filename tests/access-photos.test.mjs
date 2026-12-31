import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {maps} from '../public/catalog.js'
import {accessPhotos} from '../ui/accessPhotos.js'
import galleries from '../ui/accessPhotoIndex.json' with {type:'json'}

test('Door and switch galleries match map points, local WebP files and credits',()=>{
  const credits=new Set(readFileSync('docs/access-photos.md','utf8').match(/(?:access|quest)-[\w-]+\.webp/g))
  const used=new Set()
  for(const [map,groups] of Object.entries(galleries)){
    for(const [kind,entries] of Object.entries(groups)){
      for(const [name,entry] of Object.entries(entries)){
        const points=maps[map][kind].filter(p=>p[0]===name)
        assert.ok(points.length,map+' / '+name)
        if(!Array.isArray(entry)){
          for(const pos of Object.keys(entry)){
            assert.ok(points.some(p=>p.slice(1,4).join(',')===pos),name+' / '+pos)
          }
        }
        for(const p of points){
          const frames=accessPhotos(map,kind,...p)
          assert.equal(new Set(frames).size,frames.length)
          for(const file of frames){
            assert.match(file,/^\.\/assets\/(access|quest)-[\w-]+\.webp$/)
            if(used.has(file))continue
            const bytes=readFileSync('public/'+file)
            assert.equal(bytes.toString('ascii',8,12),'WEBP',file)
            assert.ok(credits.has(file.split('/').pop()),file)
            used.add(file)
          }
        }
      }
    }
  }
  for(const file of readdirSync('public/assets').filter(f=>f.startsWith('access-'))){
    assert.ok(used.has('./assets/'+file),'Unused file '+file)
  }
})

test('One Factory emergency key resolves to different photographs at each door',()=>{
  const [first,second]=maps.factory.keys.filter(p=>p[0].includes('Завод'))
  const a=accessPhotos('factory','keys',...first)
  const b=accessPhotos('factory','keys',...second)
  assert.ok(a.length&&b.length)
  assert.notDeepEqual(a,b)
  assert.deepEqual(accessPhotos('factory','keys',first[0],-1,-1,0),[])
  assert.deepEqual(accessPhotos('factory','padlocks',...first),[])
})
