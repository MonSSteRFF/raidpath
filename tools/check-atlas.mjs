import {chromium} from 'playwright-core'
import {ensureSite} from '../server.mjs'
import {maps} from '../public/catalog.js'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const url=await ensureSite()
await mkdir('tmp',{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1380,height:890}})
  page.setDefaultTimeout(6000)
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,200))})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await page.goto(url)
  const click=(a,id='')=>page.locator('[data-action="'+a+'"]'+(id?'[data-id="'+id+'"]':'')).first().click()
  const shot=async n=>{await page.waitForTimeout(280);await page.screenshot({path:'tmp/atlas-'+n+'.png'})}
  assert.equal(await page.locator('.location').count(),15)
  for(const m of Object.values(maps)){
    await click('location',m.id)
    assert.equal(await page.locator('.quest').count(),m.quests.length)
    assert.equal(await page.locator('.quest .badge').count(),0)
    if(!m.defaults.length)for(const q of m.quests.filter(q=>q.points.some(p=>!p.unlocated)).slice(0,2))await click('select',q.id)
    await click('map')
    await page.waitForSelector('#base .planDrawing')
    await page.waitForTimeout(100)
    if(m.art.length)assert.ok(await page.locator('#base image:visible').count())
    if(m.id==='lab'){
      await click('floor','1')
      await page.waitForSelector('.pin[aria-label*=тест-зоны]')
      assert.equal(await page.locator('.pin[aria-label*=тест-зоны]').count(),2)
      await click('routeTab','filters')
      await page.locator('.doorList summary').click()
      await click('door','2')
      assert.match(await page.locator('#popup').innerText(),/Ключ от оружейной/)
      await click('dismiss')
      await click('fit')
    }
    if(m.id==='end-of-the-line'){
      assert.ok(await page.locator('#base .labels text').count()>=6)
      assert.ok(await page.locator('#base .labels text').first().evaluate(e=>e.getBoundingClientRect().width>10))
    }
    await shot(m.id)
    if(m.floors.length>1){
      await click('floor','split')
      await page.waitForSelector('.sheet')
      assert.equal(await page.locator('.sheet').count(),m.floors.length)
      await shot(m.id+'-split')
      if(m.floors.length>5)await page.selectOption('#floorChoice','1')
      else await click('floor','1')
    }
    if(await page.locator('#side [data-action=route]').isEnabled()){
      await page.locator('#side [data-action=route]').click()
      await page.waitForSelector('.tripStats')
      if(['factory','customs','end-of-the-line'].includes(m.id))await shot(m.id+'-route')
      await click('pace')
      await page.fill('input[name=reserve]','25')
      await page.locator('#paceForm [type=submit]').click()
      assert.match(await page.locator('.tripStats').innerText(),/С запасом/)
      await click('routeTab','filters')
      if(await page.locator('[data-action=layer][data-id=loose]').isEnabled())await click('layer','loose')
      assert.ok(await page.locator('.tripStats').isVisible())
      await click('routeTab','steps')
    }
    await click('home')
    assert.ok(await page.locator('.planner').isVisible())
    console.log(m.name,'OK')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
