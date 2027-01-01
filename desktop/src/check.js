// Executed only by the standalone offline smoke test, in an isolated WebView profile.
window.addEventListener('load',async()=>{
  if(location.protocol==='about:')return
  try{
    if(location.origin!=='http://127.0.0.1:4173')throw Error()
    const embedded=async path=>{
      const response=await fetch(path,{cache:'no-store'})
      if(response.headers.get('X-RaidPath-Source')!=='embedded')throw Error()
      return response
    }
    if((await embedded('/health')).status!==404)throw Error()
    if((await embedded('/?map=lab')).status!==200)throw Error()
    if(!location.search){
      if(!document.querySelector('.planner') || document.querySelectorAll('.location').length!==14)throw Error()
      const completed='#quests [data-action=questDone][data-id=sale]'
      document.querySelector(completed).click()
      if(document.querySelector(completed)?.getAttribute('aria-checked')!=='true')throw Error()
      document.querySelector('.completionFilter').click()
      await new Promise(resolve=>requestAnimationFrame(resolve))
      if(document.querySelector(completed))throw Error()
      localStorage.setItem('raidpath:lab-done',JSON.stringify(['test']))
      const navigate=async (action,selector)=>{
        document.querySelector('#header nav [data-action="'+action+'"]').click()
        for(let i=0;i<60&&!document.querySelector(selector);i++){
          await new Promise(resolve=>setTimeout(resolve,30))
        }
        if(!document.querySelector(selector))throw Error()
      }
      await navigate('quests','.qm [data-task]')
      await navigate('items','.storeCard')
      document.querySelector('[data-action=settings]').click()
      for(let i=0;i<60&&!document.querySelector('.buildVersion');i++){
        await new Promise(resolve=>setTimeout(resolve,30))
      }
      const version=document.querySelector('meta[name=raidpath-version]')?.content
      if(!version||!document.querySelector('.buildVersion')?.textContent.endsWith(version))throw Error()
      location.replace('/?map=lab&q=crumbs')
      return
    }
    if(!document.querySelector('#mapView'))throw Error()

    const {maps}=await import('/catalog.js')
    if(maps.woods.floors.length!==1||maps.icebreaker.width<=maps.icebreaker.height)throw Error()
    for(const m of Object.values(maps))if(m.estimated){
      const img=new Image()
      img.src='/assets/preview-'+m.id+'.webp'
      await img.decode()
    }
    for(const m of Object.values(maps))for(const f of m.floors.keys()){
      const img=new Image()
      img.src='/assets/plan-'+m.id+'-'+f+'.svg'
      await img.decode()
    }
    // The map restores progress after loading its graph asynchronously.
    for(let i=0;i<100&&!location.search.includes('done=test');i++){
      await new Promise(resolve=>setTimeout(resolve,30))
    }
    if(!location.search.includes('done=test'))throw Error()
    for(let i=0;i<100&&!document.querySelector('#base canvas[data-ready=true]');i++){
      await new Promise(resolve=>setTimeout(resolve,30))
    }
    if(!document.querySelector('#base canvas[data-ready=true]')?.width||!document.querySelector('canvas#path')?.width)throw Error()
    if(document.querySelector('.mapTabs [aria-selected=true]')?.dataset.id!=='filters')throw Error()
    if(document.querySelector('.jumps')||document.querySelectorAll('.filterTitle[aria-expanded=false]').length!==4)throw Error()
    if(!document.querySelector('#header #floors')||!document.querySelector('#header [data-action=fit]'))throw Error()
    document.querySelector('[data-action=routeTab][data-id=quests]').click()
    document.querySelector('[data-action=focus][data-id=tape]').click()
    const snapshot=document.querySelector('.goalDialog img')
    if(!snapshot.src.includes('/assets/quest-photo-'))throw Error()
    await snapshot.decode()
    document.querySelector('[aria-label="Закрыть цель"]').click()
    if(document.querySelector('.goalDialog'))throw Error()
    const photo=await embedded('/assets/quest-book1.webp')
    if(photo.headers.get('Content-Type')!=='image/webp')throw Error()
    const frame=await createImageBitmap(await photo.blob())
    if(frame.width<800)throw Error()
    frame.close()
    const graph=await (await embedded('/assets/interchange.graph.json')).json()
    const {prepare,plan}=await import('/routing.js')
    const m=maps.interchange
    if(!plan(prepare(m,graph),m.quests.slice(0,3).flatMap(q=>q.points)).distance)throw Error()
    for(const src of ['/assets/exit-802adb4eab478b.webp','/assets/item-5448ba0b4bdc2d02308b456c.webp']){
      const bitmap=await createImageBitmap(await (await embedded(src)).blob())
      if(!bitmap.width)throw Error()
      bitmap.close()
    }
    const {saveCorrections}=await import('/correction-data.js')
    saveCorrections(maps.customs,[{floor:1,type:'oneway',points:[[405,619],[413,619]]}])
    const {downloadCorrections}=await import('/corrections.js')
    downloadCorrections()
  }catch{window.ipc.postMessage('check-failed')}
})
