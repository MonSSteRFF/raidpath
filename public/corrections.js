import {english} from './i18n.js'
import {maps} from './catalog.js'
import {notify} from './shared.js'
import {project,clockwise} from './projection.js'
import {gate,isArea,readCorrections,saveCorrections,validCorrection} from './correction-data.js'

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

// Two opposite corners for a rectangle, three or more clicks for a polygon.
function boundary(type,points){
  if(isArea(type)&&points.length===2){
    const [[x,y],[u,v]]=points
    return [[x,y],[u,y],[u,v],[x,v]]
  }
  return points
}

function draw(ctx,map,view,{floor,type,points},draft){
  if(!view.enabled({floor})||!points.length)return
  const projectPoint=([x,y])=>{
    const [u,v]=project(map,x,y)
    return [view.tx+u*view.zoom,view.ty+v*view.zoom]
  }
  const color=type==='oneway'?'#75ceff':type==='danger'?'#ffb964':type==='floor'?'#c5adff':'#ff8480'
  const screen=boundary(type,points).map(projectPoint)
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
    for(const p of points){
      ctx.beginPath();ctx.arc(...projectPoint(p),draft?4:2.5,0,Math.PI*2);ctx.stroke();ctx.fill()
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
  function start(x,y,floor){
    // Keep the control strip away from the first point, even when the map
    // is in split view or the click was near the bottom of the window.
    const anchor=viewport.parentElement.querySelector('#draftPin')?.getBoundingClientRect()
    panel.classList.toggle('above',anchor?.top>viewport.getBoundingClientRect().bottom-240)
    open()
    viewport.classList.add('correcting')
    draft={floor,type:'blocked',points:[[x,y]]}
    preview=document.createElement('canvas')
    preview.className='correctionPreview'
    preview.setAttribute('aria-hidden','true')
    viewport.parentElement.insertBefore(preview,panel)
    const type=document.createElement('select')
    type.setAttribute('aria-label',t('Вид исправления','Correction type'))
    for(const [id,title] of Object.entries(labels))type.add(new Option(title,id))
    const title=document.createElement('strong')
    title.textContent=map.floors[floor]
    const row=document.createElement('div')
    row.className='flex';row.append(type,title)
    const hint=document.createElement('p')
    hint.setAttribute('role','status')
    const saveButton=button(t('Применить','Apply'),null,'primary')
    saveButton.type='submit'
    const undo=button(t('Шаг назад','Step back'),()=>{
      if(draft.points.length>1)draft.points.pop()
      update()
    })
    const flip=button(t('Развернуть','Reverse'),()=>{draft.points.reverse();update()})
    const buttons=document.createElement('div')
    buttons.className='flex'
    buttons.append(button(t('Отмена','Cancel'),close,'minimal'),undo,flip,saveButton)
    panel.append(row,hint,buttons)
    type.onchange=()=>{
      draft.type=type.value
      if(!isArea(type.value))draft.points.splice(2)
      update()
    }
    const record=()=>({...draft,points:boundary(draft.type,draft.points)})
    function update(){
      preview.hidden=true
      const area=isArea(draft.type)
      saveButton.disabled=!validCorrection(map,record())
      undo.disabled=draft.points.length===1
      flip.hidden=draft.type!=='oneway'||draft.points.length<2
      const help=draft.type==='danger'?t('Зона останется проходимой. ','This area remains walkable. '):
        draft.type==='floor'?t('Обведи неверные лестницы. ','Mark incorrect stairs. '):''
      hint.textContent=area?help+(draft.points.length===1?
        t('Укажи противоположный угол или расставь вершины по контуру.','Click the opposite corner or mark the outline point by point.'):
        t('Добавь вершины по контуру или примени выделение.','Mark more corners or apply the selection.')):
        draft.type==='oneway'?t('Укажи конец стрелки по ходу движения. Пунктир показывает ширину прохода.','Click the arrow tip in the allowed direction. The dashed line marks the crossing.'):
        t('Укажи второй конец преграды.','Click the other end of the barrier.')
      refresh()
    }
    draft.update=update
    panel.onsubmit=e=>{
      e.preventDefault()
      if(!draft||saveButton.disabled)return
      const {floor,type,points}=record()
      save([...records,{floor,type,points}])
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
    if(!base||base.dataset.floor!=='all'&&f!==draft.floor)return
    return {x,y,px,py,base,rect}
  }
  // Only the small draft changes as the cursor moves. Leave the expensive
  // cached canvases (map, route, labels and all markers) untouched.
  viewport.addEventListener('pointermove',e=>{
    if(!draft)return
    preview.hidden=true
    if(e.buttons||e.pointerType==='touch'||draft.points.length===2||e.target.closest('.sheetBar,.grip'))return
    const hit=pointer(e)
    if(!hit)return
    const {x,y,px,py,base,rect}=hit
    const zoom=Number(base.dataset.zoom),[u,v]=project(map,x,y)
    const bounds=base.parentElement.getBoundingClientRect()
    if(preview.width!==viewport.clientWidth)preview.width=viewport.clientWidth
    if(preview.height!==viewport.clientHeight)preview.height=viewport.clientHeight
    const ctx=preview.getContext('2d')
    ctx.clearRect(0,0,preview.width,preview.height)
    ctx.save()
    ctx.beginPath()
    ctx.rect(bounds.left-rect.left,bounds.top-rect.top,bounds.width,bounds.height)
    ctx.clip()
    ctx.globalAlpha=.7
    draw(ctx,map,{tx:px-u*zoom,ty:py-v*zoom,zoom,enabled:()=>true},
      {...draft,points:[...draft.points,[x,y]]},true)
    ctx.restore()
    preview.hidden=false
  },options)
  function hidePreview(){if(preview)preview.hidden=true}
  viewport.addEventListener('pointerleave',hidePreview,options)
  viewport.addEventListener('wheel',hidePreview,options)
  // Retain the existing pan and zoom handlers. A non-drag click extends the
  // shape instead of opening a map pin, including in the side-by-side view.
  viewport.addEventListener('pointerdown',e=>{
    if(!panel.hidden&&!draft)close()
    if(!draft||e.button!==0||e.target.closest('.sheetBar,.grip'))return
    down={x:e.clientX,y:e.clientY,id:e.pointerId}
  },options)
  viewport.addEventListener('pointercancel',()=>{down=null},options)
  viewport.addEventListener('pointerup',e=>{
    if(!draft||down?.id!==e.pointerId)return
    const drag=Math.hypot(e.clientX-down.x,e.clientY-down.y)
    down=null
    if(drag>=4)return
    const hit=pointer(e)
    if(!hit){notify(t('Продолжи на этаже ','Continue on ')+map.floors[draft.floor]);return}
    const {x,y}=hit
    const point=[x,y].map(n=>Math.round(n*100)/100)
    if(!isArea(draft.type))draft.points.splice(1)
    draft.points.push(point)
    draft.update()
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
      for(const r of records)draw(ctx,map,view,r,false)
      if(draft)draw(ctx,map,view,draft,true)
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
