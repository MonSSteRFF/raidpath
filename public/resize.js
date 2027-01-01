import {txt} from './i18n.js'
import {get,set} from './shared.js'
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))

// Drag handles also work with the keyboard. Double-click or Home restores the split.
function listen(parent,begin){
  const events=new AbortController(),options={signal:events.signal}
  function start(e){
    const target=e.target.closest('.grip')
    if(!target||!parent.contains(target))return
    const resize=begin(target)
    if(!resize)return
    e.stopPropagation()
    if(e.type==='dblclick'||e.key==='Home'){e.preventDefault();resize(null);return}
    const vertical=target.getAttribute('aria-orientation')==='vertical'
    if(e.type==='keydown'){
      const d=(vertical?{ArrowRight:1,ArrowLeft:-1}:{ArrowDown:1,ArrowUp:-1})[e.key]
      if(d){e.preventDefault();resize(d*(e.shiftKey?40:10))}
      return
    }
    if(e.button!==0)return
    e.preventDefault()
    target.focus({preventScroll:true})
    target.setPointerCapture(e.pointerId)
    target.onpointermove=event=>resize(vertical?event.clientX-e.clientX:event.clientY-e.clientY)
    target.onlostpointercapture=()=>{target.onpointermove=null}
  }
  for(const name of ['pointerdown','keydown','dblclick'])parent.addEventListener(name,start,{...options,capture:true})
  return ()=>events.abort()
}
function grip(axis,label){
  const el=document.createElement('div')
  el.className='grip '+axis
  el.tabIndex=0
  el.title=label+` ${txt("· Двойной щелчок — сброс")}`
  el.setAttribute('role','separator')
  el.setAttribute('aria-label',label)
  el.setAttribute('aria-orientation',axis==='x'?'vertical':'horizontal')
  return el
}
export function initItemResize(panel){
  const handle=grip('x',txt("Ширина панели"))
  handle.classList.add('panelWidth')
  panel.append(handle)
  const key=()=>window.innerWidth<=760?'itemWidthMobile':'itemWidth'
  function apply(width){
    if(width)panel.style.setProperty('--item-width',width+'px')
    else panel.style.removeProperty('--item-width')
  }
  const media=matchMedia('(max-width:760px)')
  const restore=()=>apply(get(key(),null))
  restore()
  media.addEventListener('change',restore)
  const stop=listen(panel,target=>{
    if(target!==handle)return
    const start=panel.offsetWidth
    return delta=>{
      apply(delta==null?null:start+delta)
      set(key(),delta==null?null:panel.offsetWidth)
    }
  })
  return ()=>{stop();handle.remove();media.removeEventListener('change',restore)}
}
export function initPanelResize(root){
  const panel=root.querySelector('#side')
  const width=grip('x',txt("Ширина панели")),height=grip('y',txt("Высота панели"))
  width.classList.add('panelWidth')
  height.classList.add('panelHeight')
  panel.append(width,height)
  const sizes=get('panelSizes',{})
  function apply(){
    for(const key of ['width','height','quests','route']){
      if(sizes[key])panel.style.setProperty('--rp-'+key,sizes[key]+(key==='width'?'px':'%'))
      else panel.style.removeProperty('--rp-'+key)
    }
  }
  apply()
  return listen(panel,target=>{
    const key=target===width?'width':target===height?'height':target.classList.contains('questDivider')?'quests':'route'
    const content=key==='quests'?panel.querySelector('.questBrowse'):key==='route'?panel.querySelector('.routeBody'):panel
    const parent=content.parentElement
    const total=parent.clientHeight
    const initial=key==='width'?panel.offsetWidth:content.offsetHeight
    return delta=>{
      if(delta===null)delete sizes[key]
      else if(key==='width')sizes[key]=clamp(initial+delta,300,Math.max(300,root.clientWidth-320))
      else if(key==='height')sizes[key]=clamp((initial+delta)*100/total,Math.min(100,42000/total),100)
      else sizes[key]=clamp((initial+delta)*100/total,12,key==='route'?78:65)
      apply();set('panelSizes',sizes)
    }
  })
}

export function sheetResize(viewport,m,refresh){
  const input=document.querySelector('#sheetColumns')
  let n
  const columnKey=()=>'columns-'+m.id+portrait()+(n===m.floors.length?'':'-'+n)
  const portrait=()=>matchMedia('(max-width:690px) and (orientation:portrait)').matches
  let current='',handles=[],size,cols,rows,area,key
  const init=()=>{
    const preferred=m.id==='icebreaker'?
      Math.min(n,7,Math.max(1,Math.floor(viewport.clientWidth/145))):
      portrait()?n>4?2:1:n<=3?n:Math.ceil(Math.sqrt(n))
    cols=clamp(Number(get(columnKey(),preferred)),1,n)
    rows=Math.ceil(n/cols)
    key='split-'+m.id+'-'+cols+(n===m.floors.length?'':'-'+n)
    const saved=get(key,{})
    size={}
    for(const [axis,count] of [['x',cols],['y',rows]]){
      const values=saved[axis]
      size[axis]=Array.isArray(values)&&values.length===count&&values.every(x=>Number.isFinite(x)&&x>0)?values:Array(count).fill(1/count)
    }
    if(input)input.value=String(cols)
    for(const h of handles)h.remove()
    handles=[]
    for(const axis of ['x','y'])for(let i=1;i<size[axis].length;i++){
      const h=grip(axis,axis==='x'?txt("Ширина карт"):txt("Высота карт"))
      h.dataset.index=i
      viewport.append(h);handles.push(h)
    }
  }
  function apply(){
    const css=getComputedStyle(viewport)
    const gap=parseFloat(css.columnGap)||0
    const left=parseFloat(css.paddingLeft),top=parseFloat(css.paddingTop)
    const right=parseFloat(css.paddingRight),bottom=parseFloat(css.paddingBottom)
    area={x:viewport.clientWidth-left-right-gap*(cols-1),y:viewport.clientHeight-top-bottom-gap*(rows-1)}
    viewport.style.gridTemplateColumns=size.x.map(f=>'minmax(0,'+f+'fr)').join(' ')
    viewport.style.gridTemplateRows=size.y.map(f=>'minmax(0,'+f+'fr)').join(' ')
    for(const h of handles){
      const i=+h.dataset.index,x=h.classList.contains('x'),axis=x?'x':'y'
      const fraction=size[axis].slice(0,i).reduce((a,b)=>a+b,0)
      const offset=area[axis]*fraction+(i-.5)*gap-4
      h.style.cssText=x?`left:${left+offset}px;top:${top}px;bottom:${bottom}px`:`top:${top+offset}px;left:${left}px;right:${right}px`
    }
  }
  function layout(count){
    if(n!==count){n=count;current=''}
    const id=[viewport.clientWidth,viewport.clientHeight,portrait()].join()
    if(current===id)return
    if(!current||current.split(',').pop()!==String(portrait()))init()
    current=id
    apply()
  }
  if(input)input.onchange=()=>{
    set(columnKey(),Number(input.value));current='';refresh()
  }
  const destroy=listen(viewport,handle=>{
    const i=Number(handle.dataset.index),axis=handle.classList.contains('x')?'x':'y'
    const start=size[axis].slice(),pair=start[i-1]+start[i]
    const min=Math.min(pair*.45,Math.max(.04,Math.min(1/start.length*.75,90/area[axis])))
    return delta=>{
      if(delta===null)size[axis]=start.map(()=>1/start.length)
      else{
        const first=clamp(start[i-1]+delta/area[axis],min,pair-min)
        size[axis][i-1]=first;size[axis][i]=pair-first
      }
      apply();set(key,size);refresh()
    }
  })
  return {layout,destroy}
}
