import {chromium} from 'playwright-core'
import {ensureSite} from '../server.mjs'
import assert from 'node:assert/strict'
const base=await ensureSite()
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1600,height:940}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const many='&layers=labels,pc,meds,drawers,loose,bags,weapons,caches,supplies,keys,pmc,scav'
  for(const [name,query] of [
    ['Customs','customs'],
    ['Streets + loot','streets-of-tarkov&via=256,201,1,0,A&via=423,531,1,0,B&route=1'+many],
    ['Reserve split','reserve&floor=split'+many]
  ]){
    await page.goto(base+'/?map='+query,{waitUntil:'networkidle'})
    const target=page.locator(query.includes('split')?'.sheet[data-level="1"]':'#viewport')
    await target.locator('canvas.planDrawing[data-ready="true"]').waitFor()
    const box=await target.boundingBox()
    const x=box.x+box.width*.52,y=box.y+box.height*.52
    await page.mouse.move(x,y)
    for(let i=0;i<4;i++)await page.mouse.wheel(0,-100)
    await page.waitForTimeout(800)
    // Send one input sample per animation frame in a 240px sweep. Use a
    // real pointer for capture, start and release. Count DOM churn as well.
    const empty=await target.evaluate(el=>{
      const r=el.getBoundingClientRect()
      for(let j=0;j<90;j++){
        const x=r.left+r.width*.5+Math.cos(j*2.4)*j*1.6,y=r.top+r.height*.5+Math.sin(j*2.4)*j*1.6
        if(!document.elementFromPoint(x,y)?.closest('button,.grip'))return {x,y}
      }
    })
    await page.mouse.move(empty.x,empty.y)
    const art=target.locator('.art').first()
    const before=Number(await art.getAttribute('data-tx'))
    await page.mouse.down()
    const sweep=distance=>page.evaluate(async({x,y,distance})=>{
      const view=document.querySelector('#viewport')
      const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      let added=0
      const observer=new MutationObserver(records=>{for(const r of records)added+=r.addedNodes.length})
      observer.observe(view,{childList:true,subtree:true})
      const start=await next(),times=[]
      let t=start
      for(let i=1;i<=60;i++){
        view.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,pointerType:'mouse',buttons:1,clientX:x+(distance<0?240:0)+i*distance/60,clientY:y+Math.sin(i/15)*44,bubbles:true}))
        const now=await next()
        times.push(now-t);t=now
      }
      observer.disconnect()
      times.sort((a,b)=>a-b)
      return {ms:Math.round(t-start),fps:+(60000/(t-start)).toFixed(1),p95:Math.round(times[56]),max:Math.round(times[59]),added,buttons:view.querySelectorAll('.pin').length,canvas:view.querySelectorAll('canvas').length}
    },{...empty,distance})
    const result=await sweep(240)
    console.log(name,'240px',JSON.stringify(result))
    const after=Number(await art.getAttribute('data-tx'))
    assert.ok(after-before>100,'camera moved during sweep')
    assert.ok(result.canvas>=2)
    assert.equal(result.added,0,'pan inside the cached area should reuse marker controls')
    const long=await sweep(-1200)
    await page.mouse.up()
    console.log(name,'1200px back',JSON.stringify(long))
    assert.ok(after-Number(await art.getAttribute('data-tx'))>400,'camera crossed the cached edge')
    assert.ok(long.added<result.buttons*10,'only redraw on crossing cache boundaries')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
