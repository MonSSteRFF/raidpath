// Observe real drawing commands on each overlay. Reset on every full repaint.
export function watchCanvas(page){
  return page.addInitScript(()=>{
    const api=CanvasRenderingContext2D.prototype
    const wrap=(key,observe)=>{
      const original=api[key]
      api[key]=function(...args){
        const result=original.apply(this,args)
        if(this.canvas.matches('.paths'))observe(this,...args)
        return result
      }
    }
    wrap('clearRect',ctx=>ctx.canvas.sample={bosses:0,tracks:0,green:0,longest:0,labels:0})
    wrap('beginPath',ctx=>ctx.vertices=0)
    wrap('lineTo',ctx=>ctx.vertices++)
    wrap('stroke',ctx=>{
      const sample=ctx.canvas.sample
      if(ctx.lineWidth===3.5){
        sample.tracks++
        if(ctx.strokeStyle==='#54d9a4')sample.green++
        if(ctx.getLineDash().join()!=='6,6')sample.longest=Math.max(sample.longest,ctx.vertices)
      }
      if(ctx.getLineDash().join()==='6,3')sample.bosses++
    })
    wrap('strokeText',(ctx,label)=>{
      if(ctx.measureText(label).width>10)ctx.canvas.sample.labels++
    })
  })
}
export async function painted(page,selector='canvas.planDrawing'){
  await page.waitForFunction(sel=>{
    const canvases=[...document.querySelectorAll(sel)]
    return canvases.length&&canvases.every(c=>c.dataset.ready==='true'&&c.width)
  },selector)
  return page.locator(selector).evaluateAll(list=>list.every(canvas=>{
    const probe=document.createElement('canvas')
    probe.width=probe.height=48
    const ctx=probe.getContext('2d')
    ctx.drawImage(canvas,0,0,48,48)
    return ctx.getImageData(0,0,48,48).data.some((n,i)=>i%4===3&&n>0)
  }))
}
export const tracks=scope=>scope.locator('canvas.paths').evaluateAll(list=>list.some(c=>c.sample.tracks>0))
