import {chromium} from 'playwright-core'
import {ensureSite} from '../server.mjs'
import assert from 'node:assert/strict'
const base=await ensureSite()
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1600,height:940}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    const draw=CanvasRenderingContext2D.prototype.drawImage
    window.planDraws=0
    CanvasRenderingContext2D.prototype.drawImage=function(src,...args){
      if(this.canvas.matches('.planDrawing')&&src instanceof Image)window.planDraws++
      return draw.call(this,src,...args)
    }
  })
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
  for(const id of ['factory','lighthouse']){
    await page.setViewportSize({width:1263,height:1065})
    await page.goto(base+'/?map='+id+'&q=',{waitUntil:'networkidle'})
    await page.waitForSelector('.planDrawing[data-ready=true]')
    await page.mouse.move(840,510)
    for(let i=0;i<9;i++)await page.mouse.wheel(0,-120)
    await page.waitForTimeout(360)
    await page.mouse.move(575,520)
    const inspect=()=>page.evaluate(()=>{
      const el=document.querySelector('#base .planDrawing'),v=document.querySelector('#viewport').getBoundingClientRect()
      const rect=el.getBoundingClientRect(),data=el.parentNode.dataset
      return {zoom:Number(data.zoom),x:Number(data.tx),y:Number(data.ty),width:el.width,draws:window.planDraws,
        covered:rect.left<=v.left&&rect.top<=v.top&&rect.right>=v.right&&rect.bottom>=v.bottom}
    })
    const before=await inspect()
    await page.mouse.down()
    for(let i=0;i<2;i++){
      await page.mouse.move(1035,500,{steps:20})
      await page.waitForTimeout(60)
      const edge=await inspect()
      assert.ok(edge.covered&&edge.x-before.x>400)
      await page.mouse.move(575,520,{steps:20})
    }
    await page.mouse.up()
    await page.waitForTimeout(200)
    const after=await inspect()
    assert.ok(after.covered&&before.zoom===after.zoom&&before.width===after.width)
    assert.ok(Math.abs(before.x-after.x)+Math.abs(before.y-after.y)<1)
    assert.ok(after.draws-before.draws<=2,'reuse full-resolution plans on a return drag')
    console.log(id,'2 return drags, new plan renders:',after.draws-before.draws)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
