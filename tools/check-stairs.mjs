import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {ensureSite} from '../server.mjs'
import {mkdir} from 'node:fs/promises'
import {maps} from '../public/catalog.js'
import {project} from '../public/projection.js'
const site=process.argv.includes('--live')?'https://monssterff.github.io/raidpath':await ensureSite()
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1900,height:950}})
  const errors=[]
  page.setDefaultTimeout(22000)
  page.on('pageerror',err=>errors.push(err.message))
  const open=async query=>{
    await page.goto(site+'/?map='+query)
    await page.waitForSelector('canvas.planDrawing[data-ready="true"]:visible')
    await page.waitForTimeout(300)
  }
  const shot=async label=>{
    if(!process.argv.includes('--shots'))return
    await mkdir('tmp',{recursive:true})
    await page.waitForTimeout(300)
    await page.screenshot({path:'tmp/stair-'+label+'.png'})
  }
  const pin=(f,id)=>page.locator(`.sheet[data-level="${f}"] .pin[data-stairs~="${id}"]`)
  for(const m of Object.values(maps)){
    if(!m.stairs.length)continue
    let total=0
    for(let i=0;i<m.floors.length-1;i+=4){
      const floors=m.floors.map((_,j)=>j).slice(i,i+(m.id==='lighthouse'?6:5))
      await open(m.id+'&q=&floor=split&sheets='+floors.join(',')+'&layers=stairs')
      await page.waitForSelector('.sheet .pin[data-stairs]')
      const positions=await page.locator('.sheet .pin[data-stairs]').evaluateAll(pins=>pins.flatMap(p=>{
        const {tx,ty,zoom}=p.closest('.art').dataset
        return p.dataset.stairs.split(' ').map(id=>[Number(id),+p.closest('.sheet').dataset.level,
          (parseFloat(p.style.left)-tx)/zoom,(parseFloat(p.style.top)-ty)/zoom])
      }))
      let checked=0
      for(const [id,[a,,,b]] of m.stairs.entries()){
        if(!floors.includes(a)||!floors.includes(b))continue
        const hits=positions.filter(p=>p[0]===id)
        assert.deepEqual(hits.map(p=>p[1]),[a,b].sort((a,b)=>a-b),m.id+' pair '+id)
        const [u,v]=project(m,...m.stairCenters[id])
        for(const [,,x,y] of hits)assert.ok(Math.hypot(u-x,v-y)<.05,m.id+' projection '+id)
        checked++
      }
      total+=checked
      if(floors.includes(m.floors.length-1))break
    }
    assert.equal(total,m.stairs.length,m.id)
    console.log(m.id,total)
  }
  await open('lab&q=&floor=split&sheets=1,2&layers=stairs')
  await pin(2,6).hover()
  await page.waitForSelector('.sheet[data-level="1"] .inZone[data-stairs~="6"]')
  await page.mouse.move(10,10)
  const p=await pin(1,6).boundingBox(),q=await pin(1,7).boundingBox()
  await page.mouse.move((p.x+q.x)/2+10,p.y+22)
  for(let i=0;i<8;i++)await page.mouse.wheel(0,-120)
  await shot('admin')
  for(const [f,to] of [[1,2],[2,1]]){
    const a=f===1?'497,260,1':'505,260,2',b=to===1?'497,260,1':'505,260,2'
    await open('lab&q=&floor=split&sheets=1,2&layers=&route=1&start='+a+'&via='+b+',0,Test')
    await pin(f,30).waitFor()
    await pin(to,30).waitFor()
    await shot('lecture-'+f)
  }
  await open('lab&q=&floor=split&sheets=1,2&layers=&route=1&mode=safe&loot=1&start=342,484,2&via=312,465,2,0,Green&via=303,487,1,0,Black&via=34,521,1,0,Living&via=133,503,1,0,Blue&via=384,101,2,0,Red&via=401,87,2,0,Violet')
  await page.locator('[data-action="routeTab"][data-id="steps"]').first().click()
  const details=await page.locator('.lootBudget').innerText()
  assert.match(details,/Осмотр [1-9]\d* м²/)
  console.log(details,await page.locator('.tripStats').innerText())
  await shot('time')
  await page.locator('.tripStats').click()
  assert.match(await page.locator('.pacePreview').innerText(),/Осмотр/)
  await shot('pace')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
