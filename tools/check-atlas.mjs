import {watchCanvas,painted} from './canvas-check.mjs'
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
  await watchCanvas(page)
  page.setDefaultTimeout(6000)
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,200))})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await page.goto(url)
  const click=async(a,id='')=>{
    if(a==='floor'&&id!=='split'&&await page.locator('#floorChoice').isVisible())return page.selectOption('#floorChoice',id)
    return page.locator('[data-action="'+a+'"]'+(id?'[data-id="'+id+'"]':'')).first().click()
  }
  const shot=async n=>{await page.waitForTimeout(280);await page.screenshot({path:'tmp/atlas-'+n+'.png'})}
  assert.equal(await page.locator('.location').count(),14)
  for(const m of Object.values(maps)){
    await click('location',m.id)
    const preview=await page.locator('.locationImage').evaluate(async el=>{
      const url=getComputedStyle(el,'::before').backgroundImage.match(/url\("([^"]+)"\)/)[1]
      const image=new Image()
      image.src=url
      await image.decode()
      return image.naturalWidth
    })
    assert.ok(preview>=1200,m.id+' preview')
    if(m.id==='icebreaker')await shot('boreas-planner')
    assert.equal(await page.locator('.quest').count(),m.quests.length)
    assert.equal(await page.locator('.quest .badge').count(),0)
    if(!m.defaults.length)for(const q of m.quests.filter(q=>q.points.some(p=>!p.unlocated)).slice(0,2))await click('select',q.id)
    await click('map')
    await page.waitForSelector('#base .planDrawing')
    await page.waitForTimeout(100)
    assert.ok(await painted(page,'#base canvas.planDrawing'),m.id)
    assert.equal(await page.locator('.mapTabs [aria-selected=true]').getAttribute('data-id'),'filters')
    assert.equal(await page.locator('.filterTitle[aria-expanded=false]').count(),4)
    assert.equal(await page.locator('.layerRow:visible').count(),0)
    if(m.id==='lab'){
      await click('floor','1')
      await page.waitForSelector('.pin[aria-label*=тест-зоны]')
      assert.equal(await page.locator('.pin[aria-label*=тест-зоны]').count(),2)
      await click('routeTab','filters')
      await click('section','access')
      await page.locator('.doorList summary').click()
      await click('door','2')
      assert.match(await page.locator('.goalDialog').innerText(),/Ключ от оружейной/)
      await page.locator('.goalDialog [aria-label="Закрыть цель"]').click()
      await click('fit')
    }
    if(m.id==='end-of-the-line'){
      assert.ok(await page.locator('#path').evaluate(c=>c.sample.labels>=6))
    }
    await shot(m.id)
    if(m.floors.length>1){
      await click('floor','split')
      await page.waitForSelector('.sheet')
      assert.equal(await page.locator('.sheet').count(),m.floors.length)
      assert.ok(await painted(page,'.sheet canvas.planDrawing'),m.id+' floors')
      await shot(m.id+'-split')
      await click('floor','1')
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
      await click('section','loot')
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
