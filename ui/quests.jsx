import {txt} from './i18n.js'
import {Fragment,useState} from 'react'
import {ActionIcon,UnstyledButton as Plain,TextInput,Checkbox,Anchor,Tooltip} from '@mantine/core'
import {normalize} from './catalog.js'
import {floorLabel,questProgress,goals,get,set} from './shared.js'
import {wikiLink} from './wiki.js'

export function Icon({name,size=17}){
  return <svg className="icon" width={size} height={size} aria-hidden="true"><use href={'./assets/icons.svg#'+name}/></svg>
}
export function Small({action,id,label,icon,...rest}){
  return <ActionIcon size={28} variant="subtle" color="gray" data-action={action} data-id={id} title={label} aria-label={label} {...rest}>
    <Icon name={icon} size={16}/>
  </ActionIcon>
}
export function Wiki({q}){
  return <Anchor className="wiki" target="_blank" rel="noopener noreferrer" href={wikiLink(q)}
    title={(q.wiki?`${txt("Открыть на Fandom ·")} `:`${txt("Найти на Fandom ·")} `)+q.name} aria-label={'Fandom · '+q.name}>
    {q.wiki?'Wiki':txt("Поиск Wiki")}<Icon name="arrow-up-right" size={13}/>
  </Anchor>
}
export function useQuestSearch(available,completed){
  const [filter,search]=useState('')
  const [showDone,change]=useState(()=>get('showCompletedQuests',true))
  const matches=filterQuests(available,filter)
  const quests=showDone?matches:matches.filter(q=>!completed.has(q.id))
  function show(value){
    set('showCompletedQuests',value)
    change(value)
  }
  return {filter,search,showDone,show,quests,hiddenCount:matches.length-quests.length}
}
export function Search({state,placeholder}){
  const {filter,search,showDone,show,hiddenCount}=state
  const label=showDone?txt("Скрыть выполненные квесты"):txt("Показать выполненные квесты")+(hiddenCount?' ('+hiddenCount+')':'')
  return <TextInput id="query" type="search" value={filter} onChange={e=>search(e.currentTarget.value)}
    leftSection={<Icon name="search"/>} autoComplete="off" placeholder={placeholder}
    aria-label={placeholder} aria-keyshortcuts="/" size="md" rightSectionPointerEvents="auto"
    rightSection={<Tooltip label={label} withArrow openDelay={200} events={{hover:true,focus:true,touch:false}}>
      <ActionIcon className="completionFilter" size={32} color="gray" variant="subtle"
        role="switch" aria-label={txt("Показывать выполненные")} aria-checked={showDone}
        onMouseDown={e=>e.preventDefault()} onClick={()=>show(!showDone)}>
        <Icon name={showDone?'eye':'eye-off'} size={18}/>
      </ActionIcon>
    </Tooltip>}/>
}
export function filterQuests(quests,text){
  const search=normalize(text)
  return quests.filter(q=>normalize([q.name,q.trader,q.season&&`${txt("Сезон 2")} `+q.season,...q.points.map(p=>p.name)].join(' ')).includes(search)||
    q.season&&q.aliases.some(alias=>normalize(alias).includes(search))||
    q.aliases.some(alias=>normalize(alias)===search||(!/[а-я]/i.test(alias)||alias===q.originalName)&&normalize(alias).includes(search)))
}
function QuestDone({q,checked,compact=false,whole=false}){
  const label=checked?txt("Снять отметку о выполнении"):txt("Отметить весь квест выполненным")
  return <Plain className="questDone" data-action="questDone" data-id={q.id}
    role="checkbox" aria-checked={checked} aria-label={label+' · '+q.name} title={label+` ${txt("на всех локациях")}`}>
    <Checkbox.Indicator size="xs" checked={checked} color="var(--completed)" iconColor="#151a19"/>
    {!compact&&<span className="questDoneLabel">{whole?txt("Весь квест выполнен"):txt("Выполнено")}</span>}
  </Plain>
}
export function QuestChoice({q,selected,done,counts,completed,compact=false}){
  const [complete,total]=questProgress(q,done,counts)
  const finished=completed.has(q.id)
  return <div className={'choice'+(finished?' questFinished':'')}>
    <Plain className="quest" data-action="select" data-id={q.id} role="checkbox" aria-checked={selected}
      title={selected?txt("Убрать из рейда"):txt("Добавить в рейд")}>
      <span className="qname">{q.name}<small>{q.season&&q.season+' · '}{q.unconfirmed?txt("Условия уточняются"):q.trader}
        {q.points.every(p=>p.unlocated)&&` ${txt("· Без точки на карте")}`}
        {finished&&<span className="finished"> {txt("· Выполнено")}</span>}
        <span className="progressSummary"> · {q.points[0]?.limit||complete?complete+' / '+total:goals(total)}</span>
      </small></span>
      {selected?<span className="inRaid">{txt("В рейде")}</span>:<Icon name="plus" size={16}/>}
    </Plain>
    <QuestDone q={q} checked={finished} compact={compact}/>
    <Wiki q={q}/>
  </div>
}
export function Choices({quests,filter,selected,done,counts,completed,compact=false}){
  const render=q=><QuestChoice key={q.id} selected={!!selected?.has(q.id)} {...{q,done,counts,completed,compact}}/>
  const pending=quests.filter(q=>q.unconfirmed)
  return <>
    {quests.filter(q=>!q.unconfirmed).map(render)}
    {!!pending.length&&<details className="unconfirmed" open={!!filter}>
      <summary>{txt("Сезон 2 · без подтверждённых условий (")}{pending.length})</summary>
      {pending.map(render)}
    </details>}
  </>
}
export function RouteToggle({p,skipped}){
  if(!skipped||p.unlocated)return null
  const excluded=skipped.has(p.id)
  return <Small action="skip" id={p.id} icon={excluded?'plus':'minus'}
    label={(excluded?`${txt("Вернуть в маршрут ·")} `:`${txt("Убрать из маршрута ·")} `)+p.name}/>
}
export function Counter({p,counts}){
  if(!p.limit)return null
  const n=counts[p.id]||0
  return <div className="combat"><div className="flex">
    <Small action="minusKill" id={p.id} label={txt("Уменьшить счётчик")} icon="minus" disabled={!n}/>
    <output>{n} / {p.limit}</output>
    <Small action="plusKill" id={p.id} label={txt("Увеличить счётчик")} icon="plus" disabled={n>=p.limit}/>
    {p.oneRaid&&<Small action="resetKill" id={p.id} label={txt("Сбросить счётчик рейда")} icon="rotate-ccw" disabled={!n}/>}
  </div></div>
}
export function Objective({p,map,done,counts,skipped,children}){
  const checked=p.custom?p.finished:done.has(p.id)
  return <>
    <div className={'objective '+(checked?'complete ':'')+(p.custom?'own ':'')+(skipped?.has(p.id)?'excluded':'')}>
      <Plain role="checkbox" aria-checked={checked} aria-label={p.name} data-action={p.custom?'togglePoint':'done'} data-id={p.id}>
        <Checkbox.Indicator size="xs" color="var(--completed)" iconColor="#151a19" checked={checked}/>
      </Plain>
      <Plain className="target" data-action={p.custom||skipped?'focus':p.limit?'plusKill':'done'} data-id={p.id}>
        <span>{p.name}</span><small>{floorLabel(map,p)}</small>
      </Plain>
      <RouteToggle {...{p,skipped}}/>
      {children}
    </div>
    <Counter p={p} counts={counts}/>
  </>
}
export function Selected({q,map,done,counts,completed,skipped,hidden,expanded}){
  const [open,setOpen]=useState(false)
  const show=expanded?expanded.has(q.id):open
  const invisible=hidden?.has(q.id)
  return <div className={expanded?'mapQuest '+(invisible?'hiddenQ':''):'selectedRow'}>
    <div className="summaryRow">
      <Plain className="flex" aria-expanded={show} data-action={expanded?'details':'expand'} data-id={q.id} onClick={expanded?undefined:()=>setOpen(!open)}>
        <b>{q.name}</b><small className={completed.has(q.id)?'finished':''}>{questProgress(q,done,counts).join('/')}</small><Icon name="chevron-down" size={15}/>
      </Plain>
      <Wiki q={q}/>
      {hidden&&<Small action="hide" id={q.id} icon={invisible?'eye-off':'eye'} label={(invisible?`${txt("Показать")} `:`${txt("Скрыть")} `)+q.name}/>}
      <Small action="select" id={q.id} icon="x" label={`${txt("Убрать")} `+q.name}/>
    </div>
    {show&&<div className="objectives">
      <Plain className="chainLink" data-action="chain" data-id={q.id}>{txt("Карта квестов")}</Plain>
      <QuestDone q={q} checked={completed.has(q.id)} whole/>
      {q.points.map(p=><Fragment key={p.id}>
      {p.chapter&&p.stage===0&&<h4>{p.chapter}. {q.chapters[p.chapter-1]}</h4>}
      <Objective {...{p,map,done,counts,skipped}}/>
    </Fragment>)}</div>}
  </div>
}

