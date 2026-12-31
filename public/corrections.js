import {english} from './i18n.js'
import {maps} from './catalog.js'
import {notify} from './shared.js'
import {project,clockwise} from './projection.js'
import {gate,isArea,readCorrections,saveCorrections,validCorrection,rectangle,isRectangle,areaHandle,adjustArea} from './correction-data.js'

const t=(ru,en)=>english?en:ru
const labels={
  blocked:t('Непроходимая область','Blocked area'),
  wall:t('Стена','Wall'),
  door:t('Закрытая дверь','Locked door'),
  oneway:t('Односторонний проход','One-way passage'),
  floor:t('Нет перехода между этажами','No floor connection'),
  danger:t('Опасная зона','Danger zone')
}

export function correctionCount(){
  return Object.values(maps).reduce((sum,m)=>sum+readCorrections(m).length,0)
}

export function correctionReport(){
  const locations=[]
  for(const map of Object.values(maps)){
    const records=readCorrections(map)
    if(!records.length)continue
    locations.push({
      mapId:map.id,name:map.name,width:map.width,height:map.height,unitsPerMeter:map.units,
      clockwiseDisplayDegrees:clockwise(map)?90:0,
      corrections:records.map(({floor,type,points})=>({
        floor,floorName:map.floors[floor],type,
        geometry:isArea(type)?'polygon':'segment',
        points:type==='oneway'?gate(points):points,
        ...(type==='oneway'?{allowedDirection:{from:points[0],to:points[1]}}:{})
      }))
    })
  }
  return {
    format:'raidpath-corrections',version:1,
    coordinates:'Original unrotated plan [x, y], origin top left, x right, y down. Floor indices start at zero.',
    rules:{
      blocked:'No passage inside or across the polygon.',
      floor:'Disable floor connections with a landing inside the polygon on this floor.',
      danger:'Increase PvE risk inside the polygon. Walkable.',
      wall:'No crossing in either direction.',
      door:'No crossing in either direction.',
      oneway:'Cross the segment only in the direction of the arrow given by allowedDirection.'
    },
    locations
  }
}

export function downloadCorrections(){
  const payload=correctionReport()
  if(!payload.locations.length){notify(t('На картах ещё нет исправлений','No map corrections yet'));return}
  const data=new Blob([JSON.stringify(payload,null,2)+'\n'],{type:'application/json'})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(data)
  link.download='raidpath-corrections.json'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

function draw(ctx,map,view,{floor,type,points},draft){
  if(!view.enabled({floor})||!points.length)return
  const projectPoint=([x,y])=>{
    const [u,v]=project(map,x,y)
    return [view.tx+u*view.zoom,view.ty+v*view.zoom]
  }
  const color=type==='oneway'?'#75ceff':type==='danger'?'#ffb964':type==='floor'?'#c5adff':'#ff8480'
  const screen=points.map(projectPoint)
  ctx.save()
  ctx.lineWidth=2
  ctx.strokeStyle=color
  ctx.fillStyle=color+'30'
  ctx.beginPath()
  for(const p of screen)ctx.lineTo(...p)
  if(isArea(type)){
    ctx.closePath();ctx.fill('evenodd');ctx.setLineDash([6,3])
  }
  ctx.stroke()
  if(type==='oneway'&&screen.length===2){
    const [[x,y],[u,v]]=screen
    const [a,b]=gate(screen)
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b)
    ctx.setLineDash([4,3]);ctx.stroke()
    ctx.save()
    ctx.translate(u,v);ctx.rotate(Math.atan2(v-y,u-x))
    ctx.beginPath();ctx.moveTo(-10,-6);ctx.lineTo(0,0);ctx.lineTo(-10,6)
    ctx.setLineDash([]);ctx.lineWidth=3;ctx.stroke()
    ctx.restore()
  }
  if(draft||type==='door'||type==='wall'){
    ctx.setLineDash([])
    ctx.fillStyle=draft?'#fff':color
    ctx.strokeStyle='#151c21'
    for(const [i,p] of screen.entries()){
      ctx.beginPath();ctx.arc(...p,draft?4:2.5,0,Math.PI*2);ctx.stroke();ctx.fill()
      if(draft&&isArea(type)&&screen.length>=3){
        const [u,v]=screen[(i+1)%screen.length]
        if(Math.hypot(u-p[0],v-p[1])<28)continue
        ctx.beginPath();ctx.rect((p[0]+u)/2-3,(p[1]+v)/2-3,6,6);ctx.stroke();ctx.fill()
      }
    }
  }
  ctx.restore()
}

export function correctionEditor({map,viewport,worldPoint,refresh,dismiss,apply}){
  let records=readCorrections(map),draft,down,preview
  const controller=new AbortController()
  const options={signal:controller.signal,capture:true}
  const panel=document.createElement('form')
  panel.className='correctionEditor'
  panel.hidden=true
  viewport.parentElement.append(panel)
  const menu=document.createElement('button')
  menu.type='button'
  menu.className='correctionHistory'
  viewport.parentElement.append(menu)
  function updateMenu(){
    menu.hidden=!records.length||!panel.hidden
    menu.textContent=t('Исправления','Corrections')+' · '+records.length
  }
  updateMenu()

  function close(){
    draft=down=null
    panel.onsubmit=null
    viewport.style.removeProperty('--correction-cursor')
    preview?.remove()
    preview=null
    panel.classList.remove('above')
    panel.hidden=true
    viewport.classList.remove('correcting')
    updateMenu()
    refresh()
  }
  function save(list){
    try{saveCorrections(map,list)}
    catch{
      notify(t('Не удалось сохранить исправление','Could not save this correction'))
      return
    }
    records=list
    close()
    apply(records)
  }
  function button(label,action,style='secondary'){
    const b=document.createElement('button')
    b.type='button';b.textContent=label;b.className=style;b.onclick=action
    return b
  }
  function open(){
    dismiss()
    panel.hidden=false
    panel.replaceChildren()
    updateMenu()
  }
  // The list remains accessible even if a blocked passage has isolated the
  // current destination and there is no route line to right-click anymore.
  menu.onclick=()=>{
    open()
    const title=document.createElement('strong')
    title.textContent=t('Мои исправления','My corrections')
    const header=document.createElement('div')
    header.className='between'
    header.append(title,button(t('Закрыть','Close'),close,'minimal'))
    panel.append(header)
    for(let i=records.length-1;i>=0;i--){
      const {type,floor,points}=records[i]
      const item=document.createElement('div'),name=document.createElement('span')
      item.className='between correctionRow'
      name.textContent=labels[type]+' · '+map.floors[floor]+' ('+points[0].map(Math.round).join(', ')+')'
      item.append(name,button(t('Отменить','Undo'),()=>save(records.filter((_,k)=>k!==i)),'minimal'))
      panel.append(item)
    }
  }
  function start(x,y,floor,index=-1,clientY){
    const original=records[index]
    const anchor=clientY??viewport.parentElement.querySelector('#draftPin')?.getBoundingClientRect().top
    panel.classList.toggle('above',anchor>viewport.getBoundingClientRect().bottom-240)
    open()
    viewport.classList.add('correcting')
    // A context click only opens the area tool. Its location is the starting
    // point for line tools (wall, door and one-way passage) exclusively.
    draft={floor,index,type:original?.type??'blocked',points:original?.points??[]}
    preview=document.createElement('canvas')
    preview.className='correctionPreview'
    preview.setAttribute('aria-hidden','true')
    viewport.parentElement.insertBefore(preview,panel)
    const type=document.createElement('select')
    type.setAttribute('aria-label',t('Вид исправления','Correction type'))
    for(const [id,title] of Object.entries(labels)){
      if(!original||isArea(id))type.add(new Option(title,id))
    }
    type.value=draft.type
    const title=document.createElement('strong')
    title.textContent=map.floors[floor]
    const row=document.createElement('div')
    row.className='flex';row.append(type,title)
    const shapes=document.createElement('div')
    shapes.className='correctionShapes'
    const box=button(t('Прямоугольник','Rectangle'),()=>selectShape(true))
    const polygon=button(t('Многоугольник','Polygon'),()=>selectShape(false))
    shapes.append(box,polygon)
    const hint=document.createElement('p')
    hint.setAttribute('role','status')
    const saveButton=button(t('Применить','Apply'),null,'primary')
    saveButton.type='submit'
    const history=[]
    const undo=button(t('Шаг назад','Step back'),()=>{
      if(history.length)draft.points=history.pop()
      update()
    })
    const flip=button(t('Развернуть','Reverse'),()=>draft.change([...draft.points].reverse()))
    const buttons=document.createElement('div')
    buttons.className='flex'
    buttons.append(button(t('Отмена','Cancel'),close,'minimal'),undo,flip,saveButton)
    panel.append(row,shapes,hint,buttons)
    type.onchange=()=>{
      if(isArea(draft.type)!==isArea(type.value)){
        draft.points=isArea(type.value)?[]:[[x,y]]
        history.length=0
      }
      draft.type=type.value
      update()
    }
    function selectShape(rect){
      if(draft.rect===rect)return
      history.length=0
      draft.rect=rect
      draft.points=[]
      update()
    }
    function update(){
      preview.hidden=true
      const area=isArea(draft.type)
      shapes.hidden=!area||!!original
      box.setAttribute('aria-pressed',String(draft.rect))
      polygon.setAttribute('aria-pressed',String(!draft.rect))
      saveButton.disabled=!validCorrection(map,draft)
      undo.disabled=!history.length
      flip.hidden=draft.type!=='oneway'||draft.points.length<2
      const help=draft.type==='danger'?t('Зона останется проходимой. ','This area remains walkable. '):
        draft.type==='floor'?t('Обведи неверные лестницы. ','Mark incorrect stairs. '):''
      let guide
      if(!area)guide=draft.type==='oneway'?t('Укажи конец стрелки по ходу движения. Пунктир показывает ширину прохода.','Click the arrow tip in the allowed direction. The dashed line marks the crossing.'):
        t('Укажи второй конец преграды.','Click the other end of the barrier.')
      else if(original||draft.rect&&draft.points.length===4)guide=t('Тяни за край или угол, чтобы изменить границы. За середину — чтобы переместить зону.','Drag an edge or corner to resize. Drag inside to move the area.')
      else if(!draft.rect)guide=t('Отметь три или больше вершин по контуру.','Click at least three points around the outline.')
      else if(draft.points.length)guide=t('Укажи противоположный угол.','Click the opposite corner.')
      else guide=t('Протяни прямоугольник на карте или отметь два угла по диагонали.','Drag to draw a rectangle or click two opposite corners.')
      hint.textContent=help+guide
      refresh()
    }
    draft.rect=!original||isRectangle(original.points)
    draft.change=points=>{
      history.push(draft.points)
      draft.points=points
      update()
    }
    panel.onsubmit=e=>{
      e.preventDefault()
      if(!draft||saveButton.disabled)return
      const {floor,type,points}=draft
      const next=records.slice()
      next[original?index:next.length]={floor,type,points}
      save(next)
    }
    update()
  }
  function attach(editor,x,y){
    if(!panel.hidden)close()
    if(x<0||x>map.width||y<0||y>map.height)return
    editor.append(button(t('Здесь не пройти','Report a blocked path'),()=>{
      start(x,y,Number(editor.querySelector('#pointLevel').value))
    },'correctionStart'))
  }
  function pointer(e){
    const rect=viewport.getBoundingClientRect(),px=e.clientX-rect.left,py=e.clientY-rect.top
    const [x,y,f]=worldPoint(px,py)
    if(f==null||x<0||x>map.width||y<0||y>map.height)return
    const base=viewport.classList.contains('split')?
      viewport.querySelector('.sheet[data-level="'+f+'"] .art'):viewport.querySelector('#base')
    if(!base)return
    const all=base.dataset.floor==='all'
    if(draft&&!all&&f!==draft.floor)return
    const point=[x,y].map(n=>Math.round(n*100)/100)
    return {x,y,f,all,point,px,py,base,rect,zoom:Number(base.dataset.zoom)}
  }
  // Pointer motion updates a transparent overlay only. The route and the
  // floor canvases stay cached until the user applies the edit.
  function showPreview(hit,points){
    const {x,y,px,py,base,rect,zoom}=hit,[u,v]=project(map,x,y)
    const bounds=base.parentElement.getBoundingClientRect()
    if(preview.width!==viewport.clientWidth)preview.width=viewport.clientWidth
    if(preview.height!==viewport.clientHeight)preview.height=viewport.clientHeight
    const ctx=preview.getContext('2d')
    ctx.clearRect(0,0,preview.width,preview.height)
    ctx.save()
    ctx.beginPath()
    ctx.rect(bounds.left-rect.left,bounds.top-rect.top,bounds.width,bounds.height)
    ctx.clip()
    draw(ctx,map,{tx:px-u*zoom,ty:py-v*zoom,zoom,enabled:()=>true},{...draft,points},true)
    ctx.restore()
    preview.hidden=false
  }
  function hidePreview(){if(preview)preview.hidden=true}
  function editable(){
    return draft.index>=0||isArea(draft.type)&&draft.rect&&draft.points.length===4
  }
  function pick(points,hit,e){
    return areaHandle(points,hit.point,(e.pointerType==='touch'?13:7)/hit.zoom)
  }
  function shapeCursor(handle){
    if(!handle)return 'grab'
    if(handle.kind==='move')return 'move'
    const {points}=draft,i=handle.i
    if(handle.kind==='vertex'&&!draft.rect)return 'crosshair'
    const [x,y]=project(map,...points[i]),[u,v]=project(map,...points[(i+(handle.kind==='edge'?1:2))%points.length])
    if(handle.kind==='vertex')return (x-u)*(y-v)>0?'nwse-resize':'nesw-resize'
    return Math.abs(x-u)>Math.abs(y-v)?'ns-resize':'ew-resize'
  }
  function nextPoints(hit){
    const {points,type,rect}=draft
    if(down?.handle)return adjustArea(map,points,down.handle,hit.x-down.hit.x,hit.y-down.hit.y)
    if(!isArea(type))return [points[0],hit.point]
    if(!rect)return [...points,hit.point]
    if(!points.length&&!down?.drag)return [hit.point]
    return rectangle(points[0]??down.hit.point,hit.point)
  }
  viewport.addEventListener('pointermove',e=>{
    if(!draft)return
    hidePreview()
    if(e.target.closest('.sheetBar,.grip')||down&&down.id!==e.pointerId)return
    const hit=pointer(e)
    if(!hit)return
    if(down){
      e.stopImmediatePropagation()
      if(Math.hypot(e.clientX-down.x,e.clientY-down.y)<4&&!down.drag)return
      if(!down.handle&&(!isArea(draft.type)||!draft.rect))return
      if(!down.drag){
        down.drag=true
        refresh()
      }
      showPreview(hit,nextPoints(hit))
    }else if(editable()){
      viewport.style.setProperty('--correction-cursor',shapeCursor(pick(draft.points,hit,e)))
    }else if(!e.buttons&&e.pointerType!=='touch'&&draft.points.length&&(isArea(draft.type)||draft.points.length===1)){
      showPreview(hit,nextPoints(hit))
    }
  },options)
  viewport.addEventListener('pointerleave',hidePreview,options)
  viewport.addEventListener('wheel',hidePreview,options)
  viewport.addEventListener('pointerdown',e=>{
    if(!panel.hidden&&!draft)close()
    if(e.button!==0||e.target.closest('.sheetBar,.grip,.pin')||viewport.classList.contains('picking'))return
    if(!draft&&!records.length)return
    if(down){e.stopImmediatePropagation();return}
    const hit=pointer(e)
    if(!hit)return
    let handle
    if(!draft){
      // Last drawn area is on top in all-floor mode.
      for(let i=records.length-1;i>=0;i--){
        const r=records[i]
        if(!isArea(r.type)||!hit.all&&r.floor!==hit.f)continue
        handle=pick(r.points,hit,e)
        if(handle){start(hit.x,hit.y,r.floor,i,e.clientY);break}
      }
      if(!handle)return
    }else if(editable()){
      handle=pick(draft.points,hit,e)
      if(!handle)return
    }
    e.stopImmediatePropagation()
    viewport.setPointerCapture(e.pointerId)
    down={x:e.clientX,y:e.clientY,id:e.pointerId,hit,handle}
  },options)
  viewport.addEventListener('pointercancel',e=>{
    if(e.pointerId!==down?.id)return
    down=null
    hidePreview()
    refresh()
  },options)
  viewport.addEventListener('pointerup',e=>{
    if(!draft||down?.id!==e.pointerId)return
    e.stopImmediatePropagation()
    hidePreview()
    const hit=pointer(e)
    const drag=Math.hypot(e.clientX-down.x,e.clientY-down.y)>=4
    down.drag||=drag
    const moved=down.handle?down.drag:!drag||isArea(draft.type)&&draft.rect
    const points=hit&&moved?nextPoints(hit):null
    down=null
    refresh()
    if(!hit){notify(t('Продолжи на этаже ','Continue on ')+map.floors[draft.floor]);return}
    if(!points)return
    if((editable()||draft.rect&&isArea(draft.type)&&points.length===4)&&!validCorrection(map,{...draft,points})){
      notify(t('Область слишком мала','Area is too small'))
      return
    }
    draft.change(points)
  },options)
  viewport.addEventListener('contextmenu',e=>{
    if(!draft)return
    e.preventDefault();e.stopImmediatePropagation();close()
  },options)
  document.addEventListener('keydown',e=>{
    if(panel.hidden||e.key!=='Escape'||document.querySelector('dialog[open],[aria-modal=true]'))return
    e.preventDefault();e.stopPropagation();close()
  },options)
  return {
    attach,
    paint(ctx,view){
      records.forEach((r,i)=>{if(i!==draft?.index)draw(ctx,map,view,r,false)})
      if(draft&&!down?.drag)draw(ctx,map,view,draft,true)
    },
    destroy(){
      controller.abort()
      viewport.classList.remove('correcting')
      preview?.remove()
      panel.remove()
      menu.remove()
    }
  }
}
