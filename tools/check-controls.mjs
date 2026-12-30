import {watchCanvas,tracks} from './canvas-check.mjs'
import {chromium} from 'playwright-core'
import {ensureSite} from '../server.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const site=await ensureSite()
await mkdir('tmp',{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1540,height:940}})
  const errors=[]
  await watchCanvas(page)
  page.setDefaultTimeout(7500)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  const open=async query=>{
    await page.goto(site+'/?map='+query)
    await page.waitForSelector('.planDrawing:visible')
    await page.waitForTimeout(300)
  }
  const action=(a,id)=>page.locator(`[data-action="${a}"]${id?'[data-id="'+id+'"]':''}:visible`).first().click()
  const shot=async n=>{await page.waitForTimeout(280);await page.screenshot({path:'tmp/'+n+'.png'})}
  const move=async (target,subject,axis,by)=>{
    const grip=page.locator(target).first(),inner=page.locator(subject).first()
    await grip.scrollIntoViewIfNeeded()
    const {x,y,width,height}=await grip.boundingBox()
    const start=(await inner.boundingBox())[axis]
    const u=x+width*(axis==='height'?.25:.5),v=y+height*(axis==='width'?.25:.5)
    await page.mouse.move(u,v)
    await page.mouse.down()
    await page.mouse.move(u+(axis==='width'?by:0),v+(axis==='height'?by:0),{steps:6})
    await page.mouse.up()
    await page.waitForTimeout(200)
    const end=(await inner.boundingBox())[axis]
    assert.ok((end-start)*Math.sign(by)>15,`${target} ${start} -> ${end}`)
    return end
  }
  await open('interchange&q=files,success,minibus')
  await action('routeTab','quests')
  const width=await move('.panelWidth','#side','width',88)
  await move('.questDivider','.available','height',70)
  await move('.panelHeight','#side','height',-90)
  await action('panel')
  await page.waitForSelector('#side',{state:'hidden'})
  await action('panel')
  await page.reload()
  await page.waitForSelector('#side')
  assert.ok(Math.abs((await page.locator('#side').boundingBox()).width-width)<2)
  await page.locator('.panelHeight').press('Home')
  await page.locator('.panelWidth').press('Home')
  await action('route')
  await page.waitForSelector('.stepList')
  await move('.routeDivider','.stepList','height',-65)
  await action('floor','split')
  await page.selectOption('#sheetColumns','2')
  await page.waitForSelector('#viewport>.grip.y')
  await move('#viewport>.grip.x','.sheet','width',80)
  await move('#viewport>.grip.y','.sheet','height',-45)
  await shot('resized')
  await action('fitSheet','0')
  await page.waitForSelector('.sheet .pin[aria-label^="КПП МЧС"]')
  await action('routeTab','filters')
  await action('layer','pmc')
  await action('layer','scav')
  await page.waitForSelector('.sheet .pin[aria-label^="КПП МЧС"]',{state:'detached'})
  assert.ok(await tracks(page.locator('.sheet')))
  await action('layer','scav')
  await page.waitForSelector('.sheet .pin[aria-label^="КПП МЧС"]')
  await open('the-labyrinth')
  await action('routeTab','filters')
  await page.waitForSelector('.pin.keySpawn')
  assert.equal(await page.locator('.pin.keySpawn').count(),27)
  assert.equal(await page.locator('.spawnList button').count(),6)
  await action('keySpawn','key0')
  await page.waitForSelector('.pin.keySpawn[aria-label*="Ключ 01"]',{state:'detached'})
  assert.ok(await page.locator('.pin.keySpawn').count()<27)
  await shot('keys')
  await open('terminal&q=ticket-route&route=1')
  await action('routeTab','steps')
  await page.waitForSelector('.routeStep')
  assert.equal(await page.locator('.routeStep').count(),22)
  assert.match(await page.locator('.routeStep').last().innerText(),/Зубре/)
  await shot('ticket')
  await action('done','guide-pipes')
  assert.equal(await page.locator('.routeStep').count(),21)
  assert.match(await page.locator('.routeStep').nth(1).innerText(),/Ключ от арсенала/)
  await open('streets-of-tarkov&via=256,201,1,0,A&via=423,531,1,0,B&route=1')
  await page.waitForFunction(()=>document.querySelector('#path').sample.longest>20)
  await shot('streets-route')
  await open('customs&floor=2')
  const door=await page.locator('#base').evaluate(s=>{
    const r=s.getBoundingClientRect(),{tx,ty,zoom}=s.dataset
    return {x:r.x+Number(tx)+zoom*512,y:r.y+Number(ty)+zoom*745}
  })
  await page.mouse.move(door.x,door.y)
  for(let i=0;i<10;i++)await page.mouse.wheel(0,-100)
  await shot('customs-detail')
  assert.ok(await page.locator('#base').evaluate(s=>s.dataset.zoom*1071>5000&&s.querySelector('canvas').width<3000))
  await action('floor','split')
  await page.waitForSelector('#sheetColumns:visible')
  for(const width of [1920,1510,1451,1366,1251,1024,800,780,390,320]){
    await page.setViewportSize({width,height:820})
    const fits=await page.evaluate(()=>{
      const buttons=[...document.querySelectorAll('#header button,#header select,#header .brand')]
        .map(e=>e.getBoundingClientRect()).filter(r=>r.width>0)
      const top=document.querySelector('#root').getBoundingClientRect().top
      return buttons.every(r=>r.x>=0&&r.right<=innerWidth&&r.y>=0&&r.bottom<=top&&
        buttons.every(s=>r===s||r.right<=s.x+1||s.right<=r.x+1||r.bottom<=s.y+1||s.bottom<=r.y+1))
    })
    assert.ok(fits,'map header at '+width+'px')
  }
  await page.selectOption('#floorChoice','all')
  await page.waitForSelector('#base:visible')
  assert.deepEqual(errors,[])
  console.log('Controls, key spawns, Terminal and Streets OK')
}finally{await browser.close()}
