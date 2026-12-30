import {chromium} from 'playwright-core'
import {ensureSite} from '../server.mjs'
import {maps} from '../public/catalog.js'
import {photosFor} from '../ui/photos.js'
import assert from 'node:assert/strict'

const live=process.argv.includes('--live')
const site=live?'https://monssterff.github.io/raidpath/':await ensureSite()+'/'
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1440,height:940}})
  const errors=[],requested=new Set(),files=new Set()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(r.url().includes('assets/quest-'))requested.add(r.url())})
  page.setDefaultTimeout(live?25000:9000)
  const dialog=page.locator('.goalDialog')
  const photo=dialog.locator('img')
  for(const m of Object.values(maps)){
    const goals=m.quests.flatMap(q=>q.points)
    for(const p of goals)for(const [id] of photosFor(m,p))files.add('assets/quest-'+id+'.webp')
    const p=goals.find(p=>!p.unlocated&&photosFor(m,p).length>1&&!p.limit)
    const q=m.quests.find(q=>q.id===p.q)
    const route=m.id==='streets-of-tarkov'?',pyramid-scheme&route=1':''
    requested.clear()
    await page.goto(site+'?map='+m.id+'&q='+q.id+route)
    await page.locator('[data-action=routeTab][data-id=quests]').click()
    assert.equal(requested.size,0,m.id+' should load photos on demand')
    const open=async point=>{
      await page.locator('.picked [data-action=focus][data-id="'+point.id+'"]').click()
      await photo.evaluate(img=>img.decode())
      assert.equal(await photo.getAttribute('src'),'./assets/quest-'+photosFor(m,point)[0][0]+'.webp')
    }
    await open(p)
    assert.equal(requested.size,1)
    await dialog.locator('[aria-label="Следующий снимок"]').click()
    await photo.evaluate(img=>img.decode())
    assert.equal(requested.size,2)
    if(route){
      const atms=m.quests.find(q=>q.id==='pyramid-scheme')
      for(const p of atms.points.filter(p=>p.floor===0||p.floor===2))await open(p)
      await page.locator('[role=tab][data-action=routeTab][data-id=steps]').click()
      await page.locator('.routeStep').first().waitFor()
      for(const p of atms.points.filter(p=>p.floor===0||p.floor===2)){
        assert.ok(await page.locator('.routeStep [data-id="'+p.id+'"]').count(),p.name)
      }
      assert.ok(await dialog.isVisible())
    }
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    console.log(m.name+' OK')
  }
  if(!live){
    const failures=await page.evaluate(async urls=>{
      const bad=[]
      async function worker(){
        const img=new Image()
        while(urls.length){
          img.src=urls.pop()
          try{await img.decode()}catch{bad.push(img.src)}
        }
      }
      await Promise.all(Array.from({length:4},worker))
      return bad
    },[...files])
    assert.deepEqual(failures,[])
    console.log(files.size+' photos decoded')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
