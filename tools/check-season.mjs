import {chromium} from 'playwright-core'
import {ensureSite} from '../server.mjs'
import assert from 'node:assert/strict'
import {watchCanvas,painted} from './canvas-check.mjs'
import {mkdir} from 'node:fs/promises'

const live=process.argv.includes('--live')
const site=live?'https://monssterff.github.io/raidpath/':await ensureSite()+'/'
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1540,height:910}})
  const errors=[]
  page.setDefaultTimeout(live?25000:8500)
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  await watchCanvas(page)
  const open=async query=>{
    await page.goto(site+'?map='+query)
    await painted(page,query.includes('floor=split')?'.sheet canvas.planDrawing':'#base canvas.planDrawing')
  }
  const action=(a,id)=>page.locator('[data-action="'+a+'"]'+(id?'[data-id="'+id+'"]':'')+':visible').first().click()
  const shot=async label=>{
    if(!process.argv.includes('--shots'))return
    await mkdir('tmp',{recursive:true})
    await page.waitForTimeout(300)
    await page.screenshot({path:'tmp/season-'+label+'.png'})
  }
  await open('interchange&q=success,files&route=1&exit=emer')
  await action('routeTab','steps')
  await page.waitForSelector('.routeStep')
  const stops=await page.locator('.routeStep').count()
  await action('language')
  await page.waitForSelector('html[lang=en] .routeStep')
  assert.equal(await page.locator('.routeStep').count(),stops)
  assert.ok((await page.locator('#side').innerText()).includes('UN Checkpoint'))
  await shot('en')
  await action('home')
  await page.locator('#query').fill('секрет усп')
  assert.ok((await page.locator('.quest').first().innerText()).includes('The Key to Success'))
  await page.locator('#query').fill('')
  assert.doesNotMatch(await page.locator('.planner').innerText(),/[а-яё]/i)
  await shot('planner')
  assert.equal(await page.locator('html').getAttribute('lang'),'en')
  await open('lab&floor=1&q=&layers=keys,switches')
  const key=page.locator('.pin[data-access=keys]').first()
  await key.click()
  const firstFrame=page.locator('.goalDialog img').first()
  await firstFrame.evaluate(img=>img.decode())
  await shot('key')
  await page.locator('.goalDialog [class*=Button-root]').filter({hasText:'Add to route'}).click()
  const checkbox=page.locator('.goalDialog input[type=checkbox]')
  await checkbox.check()
  assert.match(new URL(page.url()).searchParams.get('via'),/^\d+,\d+,1,1,/)
  await action('skip')
  assert.equal(new URL(page.url()).searchParams.get('skip'),'via-0')
  await page.reload()
  await page.locator('.pin.own').first().click()
  await firstFrame.evaluate(img=>img.decode())
  assert.ok(await checkbox.isChecked())
  await action('skip')
  assert.ok(!new URL(page.url()).searchParams.has('skip'))
  await action('language')
  await page.waitForSelector('html[lang=ru] .pin.own')
  await open('factory&q=&floor=split&sheets=2,3&layers=stairs')
  const peer=await page.locator('.sheet[data-level="2"] .pin[data-stair]').evaluateAll(pins=>pins.find(el=>document.querySelector('.sheet[data-level="3"] [data-stair="'+el.dataset.stair+'"]'))?.dataset.stair)
  assert.ok(peer)
  for(const [a,b] of [[2,3],[3,2]]){
    const pin=f=>page.locator('.sheet[data-level="'+f+'"] .pin[data-stair="'+peer+'"]').first()
    await pin(a).hover()
    await page.waitForSelector('.sheet[data-level="'+b+'"] .pin.inZone[data-stair="'+peer+'"]')
    await shot('stairs')
    await page.mouse.move(12,15)
    assert.equal(await page.locator('.pin.inZone').count(),0)
  }
  await open('terminal&q=&layers=division&heat=1')
  assert.ok(await page.locator('.pin[aria-label^="Black Division"]').count())
  await shot('terminal')
  await open('customs&q=&floor=all&layers=snipers&heat=1')
  assert.ok(await page.locator('.pin[aria-label^="Снайпер"]').count())
  assert.equal(await page.locator('.pin[aria-label^="Дикие"]').count(),0)
  await shot('customs')
  await open('lab&floor=1&layers=&q=&route=1&via=153,183,1,0,A&via=542,375,1,0,B')
  await shot('lab')
  // Two distant markers capture both pan and scale, independent of route order.
  for(const split of [false,true]){
    if(split)await open('lab&floor=split&sheets=1,2&layers=&q=&route=1&via=153,183,1,0,A&via=542,375,1,0,B')
    await action('routeTab','steps')
    await page.waitForSelector('.routeStep')
    const surface=page.locator(split?'.sheet[data-level="1"]':'#viewport')
    const anchors=()=>surface.locator('.pin.own').evaluateAll(pins=>pins.map(p=>{
      const {x,y}=p.getBoundingClientRect()
      return [x,y]
    }).sort(([x],[y])=>x-y))
    const box=await surface.boundingBox()
    const x=box.x+box.width/2,y=box.y+box.height/2
    if(!split){
      await page.mouse.move(x,y)
      await page.mouse.wheel(0,-100)
      await page.mouse.down()
      await page.mouse.move(x+55,y-30,{steps:5})
      await page.mouse.up()
      await page.waitForTimeout(180)
    }
    const before=await anchors()
    assert.equal(before.length,2)
    await action('start')
    await page.waitForSelector('#viewport.picking')
    assert.deepEqual(await anchors(),before)
    await page.mouse.click(x,y)
    await page.waitForSelector('#viewport:not(.picking)')
    assert.ok(new URL(page.url()).searchParams.has('start'))
    assert.deepEqual(await anchors(),before)
    await action('start')
    await page.waitForSelector('#viewport.picking')
    await action('escape')
    await page.waitForSelector('#viewport:not(.picking)')
    assert.deepEqual(await anchors(),before)
  }
  await open('lab&floor=2&q=&layers=&heat=1')
  await shot('up')
  await open('the-labyrinth&q=&layers=bosses&heat=1')
  await shot('maze')
  await open('icebreaker&q=boreas-route&raid=1&decks=2&floor=6&layers=bosses&heat=1')
  await shot('ship')
  for(const width of [320,375,420,820,1024,1260]){
    await page.setViewportSize({width,height:750})
    const header=await page.locator('#header').evaluate(el=>({w:el.scrollWidth,h:el.scrollHeight,max:el.clientHeight}))
    assert.ok(header.w<=width+2&&header.h<=header.max+3,JSON.stringify({width,header}))
  }
  if(process.argv.includes('--shots')){
    await page.setViewportSize({width:1540,height:910})
    await open('icebreaker&q=boreas-route&raid=1&decks=2&floor=split&sheets=0,1,2,3,4,5&route=1&layers=')
    await action('routeTab','steps')
    await page.waitForSelector('.routeStep')
    await shot('boreas')
    await open('lighthouse&q=seaside-vacation&floor=0&layers=')
    await shot('coast')
    await open('streets-of-tarkov&floor=1&q=&layers=&heat=1')
    await shot('streets')
  }
  assert.deepEqual(errors,[])
  console.log('Language, paired floor pins, access photos, saved stops, enemy layers and mobile header OK')
}finally{await browser.close()}
