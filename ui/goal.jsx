import {txt} from './i18n.js'
import {clockwise} from './projection.js'
import {useLayoutEffect,useRef,useState} from 'react'
import {Button,Checkbox} from '@mantine/core'
import {floorLabel} from './shared.js'
import {Counter,Small,Wiki} from './quests.jsx'
import {questGallery} from './photos.js'
import {accessPhotos} from './accessPhotos.js'
import {exitPhotos} from './exitPhotos.js'

const pageSize=6
const url=file=>file.includes('/')?file:'./assets/quest-'+file+'.webp'
export function Gallery({frames,name,onMissing}){
  const [index,select]=useState(0)
  const [grid,overview]=useState(frames.length>1)
  const [failed,fail]=useState(false)
  const box=useRef(null)
  const [file,caption,objective]=frames[index]
  const current=grid?Math.floor(index/pageSize):index
  const total=grid?Math.ceil(frames.length/pageSize):frames.length
  const start=current*pageSize
  function move(delta){
    fail(false)
    select(((current+delta+total)%total)*(grid?pageSize:1))
  }
  function change(i,showGrid){
    fail(false)
    select(i)
    overview(showGrid)
    box.current.focus({preventScroll:true})
  }
  return <figure className="goalPhoto" ref={box} tabIndex={-1} onKeyDown={e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      move(e.key==='ArrowLeft'?-1:1)
    }
  }}>
    {grid?<div className={'goalGrid'+(frames.length<=4?' pair':'')}>
      {frames.slice(start,start+pageSize).map(([id,text,source],i)=>
        <button key={id} type="button" className="goalThumb" title={source&&source!==text?source+' · '+text:text}
          onClick={()=>change(start+i,false)}>
          <img src={url(id)} alt={text} onError={onMissing?()=>onMissing(id):undefined}/>
          <span>{text}</span>
        </button>)}
    </div>:failed?<p role="status">{txt("Не удалось загрузить снимок. Открой страницу задания в вики.")}</p>:
      <img key={file} src={url(file)} alt={(objective||name)+' · '+caption} onError={()=>onMissing?onMissing(file):fail(true)}/>}
    <figcaption>
      {!grid&&<div aria-live="polite">{objective&&objective!==name&&objective!==caption?objective+' · ':''}{caption}</div>}
      {frames.length>1&&<div className="between">
        {grid?<span>{txt("Галерея ·")} {frames.length}</span>:
          <Button size="compact-sm" variant="subtle" onClick={()=>change(index,true)}>{txt("К галерее")}</Button>}
        {total>1&&<div className="flex">
          <Small label={grid?txt("Предыдущая страница"):txt("Предыдущий снимок")} icon="chevron-left" onClick={()=>move(-1)}/>
          <span aria-live="polite">{current+1} / {total}</span>
          <Small label={grid?txt("Следующая страница"):txt("Следующий снимок")} icon="chevron-right" onClick={()=>move(1)}/>
        </div>}
      </div>}
    </figcaption>
  </figure>
}

// This window shares the viewport with the map. Only the title bar captures
// the pointer so the map underneath stays interactive, even on touch screens.
export function GoalWindow({title,close,children,wide,closeLabel=txt("Закрыть цель")}){
  const box=useRef(null),drag=useRef(null),position=useRef(null)
  function place(x,y){
    const el=box.current
    const left=Math.max(0,Math.min(x,innerWidth-el.offsetWidth))
    const top=Math.max(0,Math.min(y,innerHeight-el.offsetHeight))
    el.style.left=left+'px'
    el.style.top=top+'px'
    position.current={left,top}
  }
  useLayoutEffect(()=>{
    const el=box.current
    function fit(){
      const {left,top}=position.current||{left:innerWidth-el.offsetWidth-12,top:document.querySelector('#header').offsetHeight+12}
      place(left,top)
    }
    fit()
    const observer=new ResizeObserver(fit)
    observer.observe(el)
    window.addEventListener('resize',fit)
    return ()=>{observer.disconnect();window.removeEventListener('resize',fit)}
  },[])
  return <section className={'goalDialog'+(wide?' withPhoto':'')} role="dialog" aria-modal="false"
    aria-labelledby="goalTitle" ref={box}>
    <div className="goalHeader">
      <div id="goalTitle" tabIndex={0} title={txt("Перетащи карточку за заголовок или перемещай стрелками")}
        onPointerDown={e=>{
          if(!e.isPrimary||e.button!==0)return
          const {left,top}=box.current.getBoundingClientRect()
          drag.current={id:e.pointerId,x:e.clientX-left,y:e.clientY-top}
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e=>{
          const d=drag.current
          if(d?.id===e.pointerId)place(e.clientX-d.x,e.clientY-d.y)
        }}
        onLostPointerCapture={()=>{drag.current=null}}
        onKeyDown={e=>{
          const step={ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]}[e.key]
          if(!step)return
          e.preventDefault()
          const {left,top}=position.current
          place(left+step[0],top+step[1])
        }}>
        {title}
      </div>
      <Small icon="x" label={closeLabel} onClick={close}/>
    </div>
    <div className="goalBody">{children}</div>
  </section>
}

function AccessPlan({map,point:p}){
  const ref=useRef(null)
  useLayoutEffect(()=>{
    const canvas=ref.current,ctx=canvas.getContext('2d')
    const img=new Image()
    img.onload=()=>{
      const zoom=Math.max(2.2,12/map.units)
      ctx.translate(canvas.width/2,canvas.height/2)
      if(clockwise(map))ctx.rotate(Math.PI/2)
      ctx.drawImage(img,-p.x*zoom,-p.y*zoom,map.width*zoom,map.height*zoom)
      ctx.strokeStyle='#11191c'
      ctx.lineWidth=9
      ctx.beginPath();ctx.arc(0,0,20,0,2*Math.PI);ctx.stroke()
      ctx.strokeStyle='#ffd185';ctx.lineWidth=5;ctx.stroke()
      ctx.beginPath();ctx.arc(0,0,4,0,2*Math.PI);ctx.fillStyle='white';ctx.fill()
    }
    img.src='./assets/plan-'+map.id+'-'+p.floor+'.svg'
    return ()=>{img.onload=null}
  },[map,p.x,p.y,p.floor])
  return <figure className="goalPhoto">
    <canvas ref={ref} width={920} height={440} style={{width:'100%',background:'#182126'}}/>
    <figcaption>{txt("Фрагмент схемы · Снимка этого места пока нет")}</figcaption>
  </figure>
}
// The catalogue stores transit IDs and localized labels. Resolve the map by
// stable ID so changing languages doesn't change where the button leads.
const destinations={
  'to-customs':'customs','to-streets':'streets-of-tarkov',
  'transit-1':'streets-of-tarkov','transit-3':'ground-zero','transit-4':'interchange','transit-5':'lab',
  'transit-9':'reserve','transit-10':'factory','transit-11':'interchange','transit-12':'woods',
  'transit-13':'customs','transit-14':'lab','transit-15':'factory','transit-16':'reserve',
  'transit-17':'lighthouse','transit-18':'customs','transit-19':'woods','transit-20':'lighthouse',
  'transit-21':'shoreline','transit-22':'reserve','transit-23':'woods','transit-24':'lighthouse',
  'transit-25':'terminal','transit-41':'customs','transit-42':'shoreline','transit-43':'the-labyrinth',
  'transit-51':'icebreaker','transit-55':'woods','transit-101':'end-of-the-line','transit-102':'end-of-the-line'
}

function ExitGallery({map,point}){
  const [missing,setMissing]=useState([])
  const approach=point.id==='transit-51'?txt("Ориентир · здание на причале"):
    point.id==='transit-102'?txt("Ориентир · подход к бункеру"):null
  const frames=exitPhotos(map.id,point.id)
    .filter(file=>!missing.includes(file))
    .map((file,i)=>[file,approach||txt("Снимок")+' '+(i+1)])
  if(!frames.length)return <AccessPlan map={map} point={point}/>
  return <Gallery key={frames.length} name={point.name} frames={frames}
    onMissing={file=>setMissing(previous=>[...previous,file])}/>
}

export function GoalDialog({map,goal:p,chosen,counts,skipped,action,finished,toggleDone,graphReady,exits,changeMap}){
  if(p.exit){
    const destination=p.transit&&destinations[p.id]
    return <GoalWindow title={p.name} close={()=>action('closeGoal')} closeLabel={txt("Закрыть")} wide>
      <div className="between goalMeta">
        <span>{p.transit?txt("Переход"):txt("Выход")} · {floorLabel(map,p)}</span>
      </div>
      <ExitGallery key={p.id} map={map} point={p}/>
      {p.tip&&p.tip!==p.name&&<p>{p.tip}</p>}
      <div className="between goalFooter">
        {exits.some(e=>e.id===p.id)?
          <Button variant="subtle" color="gray" data-action="removeExit" data-id={p.id}>{txt("Убрать из маршрута")}</Button>:
          <Button disabled={!graphReady} data-action="finish" data-id={p.id}>{exits.length?txt("Добавить выход"):txt("Завершить здесь")}</Button>}
        <Button variant="default" onClick={()=>action('locateGoal')}>{txt("На карте")}</Button>
        {destination&&<Button variant="default" onClick={()=>changeMap(destination)}>{txt("Открыть карту")}</Button>}
      </div>
    </GoalWindow>
  }
  const quest=chosen.find(q=>q.id===p.q)
  const record=p.access&&map[p.access][p.index]
  const frames=p.access?accessPhotos(map.id,p.access,record.sourceName||record[0],p.x,p.y,p.floor)
    .map((file,i)=>[file,record[0]===txt('Выключатель бункера герметичных дверей')&&file.includes('access-')?
      txt('Гермодверь до и после включения питания'):txt('Снимок')+' '+(i+1)])
    :questGallery(map,quest,p).map(([file,text,source])=>[file,txt(text),txt(source)])
  const type={keys:txt("Запертая дверь"),padlocks:txt("Навесной замок"),switches:txt("Кнопки и питание")}[p.access]
  const toggle=()=>p.exitAction?action('visit',p.id):p.custom?action('togglePoint',p.id):toggleDone(p.id)
  return <GoalWindow title={p.name} close={()=>action('closeGoal')} wide={!!frames.length||!!p.access}>
    <div className="between goalMeta">
      <span>{quest?.name||type||txt("Моя точка")} · {floorLabel(map,p)}</span>
      {quest&&<><button className="chainLink" data-action="chain" data-id={quest.id}>{txt("Карта квестов")}</button><Wiki q={quest}/></>}
    </div>
    {!!frames.length&&<Gallery key={p.id+frames[0][0]} frames={frames} name={p.name}/>}
    {p.access&&!frames.length&&<AccessPlan key={p.access+p.index} map={map} point={p}/>}
    {p.access&&p.accessName!==p.name&&<p>{p.accessName}</p>}
    {p.tip&&p.tip!==p.name&&<p>{p.tip}</p>}
    <Counter {...{p,counts}}/>
    <div className="between goalFooter">
      {p.access&&!p.exitAction&&!p.custom?<Button disabled={!graphReady} onClick={()=>action('addAccess')}>{txt("Добавить в маршрут")}</Button>:
        <Checkbox label={txt("Выполнено")} checked={finished(p)} onChange={toggle} color="var(--completed)" iconColor="#101619"/>}
      {!p.unlocated&&(!p.access||p.custom)&&<Button variant="subtle" color="gray" data-action="skip" data-id={p.id}>
        {skipped.has(p.id)?txt("Вернуть в маршрут"):txt("Убрать из маршрута")}
      </Button>}
      {p.custom&&<Button variant="default" data-action="editPoint" data-id={p.id}>{txt("Изменить")}</Button>}
      {!p.unlocated&&<Button variant="default" onClick={()=>action('locateGoal')}>{txt("На карте")}</Button>}
    </div>
  </GoalWindow>
}
