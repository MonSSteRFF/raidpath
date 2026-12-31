import {useEffect,useRef} from 'react'
import {Button,NativeSelect,UnstyledButton as Plain} from '@mantine/core'
import {english,txt} from './i18n.js'
import {exitGroup,visibleExit} from './layers.js'
import {exitLabel} from './extraction.js'
import {duration} from './pace.js'
import {Icon,Small} from './quests.jsx'

const t=(ru,en)=>english?en:ru

export function ExitPicker({map,exits,on,action,graphReady}){
  if(!map.exits.length)return null
  return <>
    {exits.map((exit,i)=><div className="selectedExit" key={exit.id}>
      <Plain data-action="transit" data-id={exit.id}>{i+1}. {exitLabel(map,exit)}</Plain>
      <Small action="removeExit" id={exit.id} label={t('Убрать выход','Remove exit')+' · '+exit.name} icon="x"/>
    </div>)}
    <NativeSelect id="exit" aria-label={t('Добавить выход','Add exit')} disabled={!graphReady}
      value="" onChange={e=>action('exit',e.currentTarget.value)}>
      <option value="" disabled>{t('+ Добавить выход','+ Add exit')}</option>
      {Object.entries(exitGroup).map(([side,label])=>{
        const options=map.exits.filter(e=>e.side===side&&visibleExit(e,on)&&!exits.includes(e))
        return options.length?<optgroup key={side} label={label}>{options.map(e=>
          <option key={e.id} value={e.id}>{exitLabel(map,e)}</option>)}</optgroup>:null
      })}
    </NativeSelect>
  </>
}

export function StopRow({p,checked,action,children}){
  const movable=p.q||p.custom
  const drag=useRef(null)
  const suppress=useRef(false)
  function begin(e){
    suppress.current=false
    if(!movable||e.button!==0||!e.target.closest('[data-action="step"],.moveHandle'))return
    const handle=e.target.closest('.moveHandle')
    if(!handle&&e.pointerType==='touch')return
    drag.current={y:e.clientY}
    e.target.closest('button').setPointerCapture(e.pointerId)
  }
  function move(e){
    const state=drag.current
    if(!state||!(e.buttons&1)||Math.abs(state.y-e.clientY)<4&&!state.active)return
    const row=e.currentTarget,list=row.closest('.stepList')
    if(!state.active){
      state.active=true
      row.classList.add('moving')
    }
    const {clientX,clientY}=e
    function track(){
      if(!row.isConnected||drag.current!==state)return
      const rect=list.getBoundingClientRect(),before=list.scrollTop
      if(clientY<rect.top+26)list.scrollTop-=9
      if(clientY>rect.bottom-26)list.scrollTop+=9
      const target=document.elementFromPoint(clientX,clientY)?.closest('[data-move]')
      state.target?.classList.remove('insertAbove','insertBelow')
      state.target=target!==row&&list.contains(target)?target:null
      if(state.target)target.classList.add(target.offsetTop>row.offsetTop?'insertBelow':'insertAbove')
      if(before!==list.scrollTop)state.frame=requestAnimationFrame(track)
    }
    cancelAnimationFrame(state.frame)
    track()
  }
  function end(e){
    const state=drag.current
    drag.current=null
    if(!state?.active)return
    cancelAnimationFrame(state.frame)
    suppress.current=true
    e.currentTarget.classList.remove('moving')
    state.target?.classList.remove('insertAbove','insertBelow')
    if(state.target&&e.type==='pointerup')action('reorder',p.id,state.target.dataset.move)
  }
  function key(e){
    if(!['ArrowUp','ArrowDown'].includes(e.key))return
    e.preventDefault()
    const rows=[...e.target.closest('.stepList').querySelectorAll('[data-move]')]
    const dest=rows[rows.indexOf(e.target.closest('[data-move]'))+(e.key==='ArrowDown'?1:-1)]
    if(dest)action('reorder',p.id,dest.dataset.move)
  }
  return <div data-move={movable?p.id:undefined} className={'routeStep'+(p.custom?' own':'')+(checked?' completed':'')}
    onPointerDown={begin} onPointerMove={move} onPointerCancel={end} onPointerUp={end}
    onClickCapture={e=>{if(suppress.current){suppress.current=false;e.preventDefault();e.stopPropagation()}}}>
    {children}
    {movable&&<Plain className="moveHandle" onKeyDown={key}
      title={t('Перетащи или нажми ↑ ↓','Drag or press ↑ ↓')} aria-label={t('Переместить','Move')+' · '+p.name}>
      <svg width="12" height="18" aria-hidden="true">{[4,9,14].flatMap(y=>[3,8].map(x=><circle key={x+'-'+y} cx={x} cy={y} r={1.35} fill="currentColor"/>))}</svg>
    </Plain>}
  </div>
}

const routeName=safe=>safe?txt("Самый сейвовый"):txt("Самый короткий")
const lootName=loot=>loot?t('С лутом','With loot'):t('Без лута','Without loot')
export const modeLabel=({mode,loot})=>routeName(mode==='safe')+' · '+lootName(loot)

export function ModeButton({mode,loot,route,comparison,action}){
  const safe=mode==='safe'
  const press=useRef({}),timer=useRef()
  useEffect(()=>()=>clearTimeout(timer.current),[])
  const show=()=>{clearTimeout(timer.current);if(route)action('compare',true)}
  const hide=()=>{clearTimeout(timer.current);if(comparison)action('compare',false)}
  const delta=(key,unit)=>{
    const value=comparison.other[key]-comparison.current[key]
    return (value>0?'+':'')+value+' '+unit
  }
  return <div className="routeStyle" role="group" aria-label={txt("Тип маршрута")}>
    <Button id="routeStyle" size="compact-sm" variant="default" data-id={safe?'short':'safe'}
      aria-pressed={safe} aria-label={routeName(safe)} title={t('Удерживай для сравнения','Hold to compare')}
      onPointerEnter={e=>{if(e.pointerType==='mouse')timer.current=setTimeout(show,240)}}
      onPointerLeave={hide} onBlur={hide} onPointerCancel={hide}
      onPointerDown={e=>{
        press.current.long=false
        if(e.pointerType==='touch'){
          clearTimeout(timer.current)
          timer.current=setTimeout(()=>{press.current.long=true;show()},420)
        }
      }}
      onFocus={e=>{if(e.target.matches(':focus-visible'))show()}}
      onContextMenu={e=>e.preventDefault()}
      onClick={()=>{clearTimeout(timer.current);if(press.current.long){press.current.long=false;hide()}else action('mode',safe?'short':'safe')}}
      rightSection={<Icon name="arrow-down-up" size={14}/>}>
      {routeName(safe)}
    </Button>
    <Button size="compact-sm" variant="default" data-action="loot" aria-pressed={loot}>
      {lootName(loot)}
    </Button>
    {comparison&&<div className="comparePaths" role="status">
      <strong>{routeName(!safe)}</strong>
      <div>{delta('distance',txt("м"))} · {delta('seconds',t('с','s'))}</div>
      {comparison.other.exposure!=null&&<div>{t('В зоне высокого риска','High-risk exposure')} {delta('exposure',t('с','s'))}</div>}
      <small>{t('Разница с текущим путём. Цветом выделены отличия.','Compared with your path. Differences are highlighted.')}</small>
    </div>}
  </div>
}

export function RaidSummary(props){
  const {budget,time,tab,loot,route,finished}=props
  if(!budget)return null
  const {search,inspection,moving}=time
  const count=route.stops.filter(p=>p.loot&&!finished(p)).length
  return <>
    {tab==='steps'&&(loot||search>0)&&<div className="lootBudget">
      <div className="between">
        <span>{t('Путь','Travel')} {duration(moving)}</span>
        <span>{t('Обыск','Search')} {duration(search)}</span>
      </div>
      <div className="between">
        <span>{t('Осмотр','Sweep')} {inspection.area} {t('м²','m²')} · {duration(inspection.seconds)}</span>
        {loot&&<span>{t('Лут','Loot')} · {count}</span>}
      </div>
    </div>}
    {budget.shortfall>0&&<div className="timeWarning" role="alert">
      <b>{t('Не хватает времени','Not enough time')} · {duration(budget.shortfall)}</b>
      {tab!=='steps'&&<div>{modeLabel(props)}</div>}
      <p>{t('С заданным минимумом','With your minimum time left')} (<Plain className="link" onClick={props.editReserve}>{txt("Настройки")}</Plain>)</p>
    </div>}
  </>
}
