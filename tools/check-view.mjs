import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {ensureSite} from '../server.mjs'
import {mkdir} from 'node:fs/promises'
const site=process.argv.includes('--live')?'https://monssterff.github.io/raidpath':await ensureSite()
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1540,height:910}})
  const errors=[]
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message))
  const open=async query=>{
    await page.goto(site+'/?map='+query)
    await page.waitForSelector('#base[data-zoom]')
    await page.waitForTimeout(300)
  }
  const action=(a,id)=>page.locator('[data-action="'+a+'"]'+(id?'[data-id="'+id+'"]':'')+':visible').first().click()
  const shot=async label=>{
    if(!process.argv.includes('--shots'))return
    await mkdir('tmp',{recursive:true})
    await page.waitForTimeout(400)
    await page.screenshot({path:'tmp/view-'+label+'.png'})
  }
  const camera=(selector='#base')=>page.locator(selector).evaluate(el=>{
    const {zoom,tx,ty}=el.dataset,v=el.parentElement
    return [(v.clientWidth/2-tx)/zoom,(v.clientHeight/2-ty)/zoom,Number(zoom)].map(x=>Number(x.toFixed(5)))
  })
  for(const name of ['factory','lab','interchange','icebreaker']){
    await open(name+'&q=&floor=1&layers=')
    const v=await page.locator('#viewport').boundingBox()
    const x=v.x+v.width*.41,y=v.y+v.height*.42
    await page.mouse.move(x,y)
    await page.mouse.wheel(0,-370)
    await page.mouse.down()
    await page.mouse.move(x+72,y-46,{steps:5})
    await page.mouse.up()
    await page.waitForTimeout(220)
    const before=await camera()
    for(const level of ['2','1','split']){
      if(await page.isVisible('#floorChoice'))await page.selectOption('#floorChoice',level)
      else await action('floor',level)
      const selector=level==='split'?'.sheet[data-level="1"] .art':'#base'
      await page.waitForSelector(selector+'[data-floor="'+(level==='split'?'1':level)+'"]')
      assert.deepEqual(await camera(selector),before,name+' '+level)
    }
    await page.locator('.sheet[data-level="2"] [data-action=floor]').click()
    await page.waitForSelector('#base[data-floor="2"]')
    assert.deepEqual(await camera(),before,name+' from split')
  }
  await open('lab&floor=1&route=1&q=&layers=&start=109,520,1&via=30,607,1,0,A&via=66,608,1,0,B')
  await action('routeTab','steps')
  await page.waitForSelector('.stepList')
  await shot('medical')
  await open('interchange&q=')
  await action('routeTab','steps')
  assert.equal(await page.locator('.stepList').count(),0)
  assert.equal(await page.locator('.customHead .count').innerText(),'0')
  await page.waitForSelector('.customHead [data-action=pickPoint]:enabled')
  assert.ok((await page.locator('.customList').boundingBox()).height>=90)
  await open('interchange&route=1&q=success,files,minibus&mode=safe&loot=1')
  await action('routeTab','steps')
  for(const [width,height] of [[1540,900],[1260,660],[390,715],[800,390],[320,490]]){
    await page.setViewportSize({width,height})
    if(!await page.isVisible('#side'))await page.locator('#header [data-action=panel]').click()
    for(const [tab,head,list] of [['steps','.customHead','.customList'],['quests','.selectedTitle','.picked']]){
      await action('routeTab',tab)
      const divider=page.locator(tab==='steps'?'.routeDivider':'.questDivider')
      for(let i=0;i<6;i++)await divider.press('Shift+ArrowDown')
      const box=await page.locator(list).boundingBox(),title=await page.locator(head).boundingBox()
      const footer=await page.locator('.sideBottom').boundingBox()
      assert.ok(box.height>=Math.min(35,height*.075)&&box.y+box.height<=footer.y+1&&title.y<box.y,JSON.stringify({tab,width,height,box,title,footer}))
      if(tab==='steps')await shot('sidebar-'+width)
      await divider.press('Home')
    }
  }
  assert.deepEqual(errors,[])
  console.log('Floor and split cameras, medical wing and minimum panel heights OK')
}finally{await browser.close()}
