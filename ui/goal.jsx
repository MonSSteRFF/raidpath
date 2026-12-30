import {useLayoutEffect,useRef,useState} from 'react'
import {Button,Checkbox} from '@mantine/core'
import {floorLabel} from './shared.js'
import {Counter,Small,Wiki} from './quests.jsx'
import {questGallery} from './photos.js'

const pageSize=6
const url=file=>'./assets/quest-'+file+'.webp'
function Gallery({frames,name}){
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
          <img src={url(id)} alt={text}/>
          <span>{text}</span>
        </button>)}
    </div>:failed?<p role="status">Не удалось загрузить снимок. Открой страницу задания в вики.</p>:
      <img key={file} src={url(file)} alt={(objective||name)+' · '+caption} onError={()=>fail(true)}/>}
    <figcaption>
      {!grid&&<div aria-live="polite">{objective&&objective!==name&&objective!==caption?objective+' · ':''}{caption}</div>}
      {frames.length>1&&<div className="between">
        {grid?<span>Галерея · {frames.length}</span>:
          <Button size="compact-sm" variant="subtle" onClick={()=>change(index,true)}>К галерее</Button>}
        {total>1&&<div className="flex">
          <Small label={grid?'Предыдущая страница':'Предыдущий снимок'} icon="chevron-left" onClick={()=>move(-1)}/>
          <span aria-live="polite">{current+1} / {total}</span>
          <Small label={grid?'Следующая страница':'Следующий снимок'} icon="chevron-right" onClick={()=>move(1)}/>
        </div>}
      </div>}
    </figcaption>
  </figure>
}

// This window shares the viewport with the map. Only the title bar captures
// the pointer so the map underneath stays interactive, even on touch screens.
function GoalWindow({title,close,children,wide}){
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
      <div id="goalTitle" tabIndex={0} title="Перетащи карточку за заголовок или перемещай стрелками"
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
      <Small icon="x" label="Закрыть цель" onClick={close}/>
    </div>
    <div className="goalBody">{children}</div>
  </section>
}

export function GoalDialog({map,goal:p,chosen,counts,skipped,action,finished,toggleDone}){
  const quest=chosen.find(q=>q.id===p.q)
  const frames=questGallery(map,quest,p)
  const toggle=()=>p.custom?action('togglePoint',p.id):toggleDone(p.id)
  return <GoalWindow title={p.name} close={()=>action('closeGoal')} wide={!!frames.length}>
    <div className="between goalMeta">
      <span>{quest?.name||'Моя точка'} · {floorLabel(map,p)}</span>
      {quest&&<Wiki q={quest}/>}
    </div>
    {!!frames.length&&<Gallery key={p.id+frames[0][0]} frames={frames} name={p.name}/>}
    {p.tip&&p.tip!==p.name&&<p>{p.tip}</p>}
    <Counter {...{p,counts}}/>
    <div className="between goalFooter">
      <Checkbox label="Выполнено" checked={finished(p)} onChange={toggle} color="var(--completed)" iconColor="#101619"/>
      {!p.unlocated&&<Button variant="subtle" color="gray" data-action="skip" data-id={p.id}>
        {skipped.has(p.id)?'Вернуть в маршрут':'Убрать из маршрута'}
      </Button>}
      {p.custom&&<Button variant="default" data-action="editPoint" data-id={p.id}>Изменить</Button>}
      {!p.unlocated&&<Button variant="default" onClick={()=>action('locateGoal')}>На карте</Button>}
    </div>
  </GoalWindow>
}
