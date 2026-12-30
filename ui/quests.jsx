import {Fragment,useState} from 'react'
import {ActionIcon,UnstyledButton as Plain,TextInput,Checkbox,Anchor} from '@mantine/core'
import {normalize} from './catalog.js'
import {floorLabel,questProgress,goals} from './shared.js'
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
    title={(q.wiki?'Открыть на Fandom · ':'Найти на Fandom · ')+q.name} aria-label={'Fandom · '+q.name}>
    {q.wiki?'Wiki':'Поиск Wiki'}<Icon name="arrow-up-right" size={13}/>
  </Anchor>
}
export function Search({value,change,placeholder}){
  return <TextInput id="query" type="search" value={value} onChange={e=>change(e.currentTarget.value)}
    leftSection={<Icon name="search"/>} rightSection={value?null:<kbd>/</kbd>} autoComplete="off"
    placeholder={placeholder} aria-label={placeholder} size="md"/>
}
export function filterQuests(quests,text){
  const search=normalize(text)
  return quests.filter(q=>normalize([q.name,q.trader,q.season&&'Сезон 2 '+q.season,...q.points.map(p=>p.name)].join(' ')).includes(search)||
    q.season&&q.aliases.some(alias=>normalize(alias).includes(search))||
    q.aliases.some(alias=>normalize(alias)===search||(!/[а-я]/i.test(alias)&&normalize(alias).includes(search))))
}
export function QuestChoice({q,selected,done,counts,compact=false}){
  const [complete,total]=questProgress(q,done,counts)
  return <div className="choice">
    <Plain className="quest" data-action="select" data-id={q.id} role="checkbox" aria-checked={selected}>
      <span className="qname">{q.name}<small>{q.season&&q.season+' · '}{q.unconfirmed?'Условия уточняются':q.trader}{q.points.every(p=>p.unlocated)&&' · Без точки на карте'}</small></span>
      {!compact&&<span className={'qty '+(complete===total?'finished':'')}>{q.points[0]?.limit||complete?complete+' / '+total:goals(total)}</span>}
      {compact?<Icon name="plus" size={16}/>:<Checkbox.Indicator checked={selected} size="sm" color="var(--accent)" iconColor="#172019"/>}
    </Plain>
    <Wiki q={q}/>
  </div>
}
export function Choices({quests,filter,selected,done,counts,compact=false}){
  const render=q=><QuestChoice key={q.id} selected={!!selected?.has(q.id)} {...{q,done,counts,compact}}/>
  const pending=quests.filter(q=>q.unconfirmed)
  return <>
    {quests.filter(q=>!q.unconfirmed).map(render)}
    {!!pending.length&&<details className="unconfirmed" open={!!filter}>
      <summary>Сезон 2 · без подтверждённых условий ({pending.length})</summary>
      {pending.map(render)}
    </details>}
  </>
}
export function RouteToggle({p,skipped}){
  if(!skipped||p.unlocated)return null
  const excluded=skipped.has(p.id)
  return <Small action="skip" id={p.id} icon={excluded?'plus':'minus'}
    label={(excluded?'Вернуть в маршрут · ':'Убрать из маршрута · ')+p.name}/>
}
export function Counter({p,counts}){
  if(!p.limit)return null
  const n=counts[p.id]||0
  return <div className="combat"><div className="flex">
    <Small action="minusKill" id={p.id} label="Уменьшить счётчик" icon="minus" disabled={!n}/>
    <output>{n} / {p.limit}</output>
    <Small action="plusKill" id={p.id} label="Увеличить счётчик" icon="plus" disabled={n>=p.limit}/>
    {p.oneRaid&&<Small action="resetKill" id={p.id} label="Сбросить счётчик рейда" icon="rotate-ccw" disabled={!n}/>}
  </div></div>
}
export function Objective({p,map,done,counts,skipped,children}){
  const checked=p.custom?p.finished:done.has(p.id)
  return <>
    <div className={'objective '+(checked?'complete ':'')+(p.custom?'own ':'')+(skipped?.has(p.id)?'excluded':'')}>
      <Plain role="checkbox" aria-checked={checked} aria-label={p.name} data-action={p.custom?'togglePoint':'done'} data-id={p.id}>
        <Checkbox.Indicator size="xs" color="var(--completed)" iconColor="#151a19" checked={checked}/>
      </Plain>
      <Plain className="target" data-action={(p.custom||skipped)&&!p.unlocated?'focus':p.limit?'plusKill':'done'} data-id={p.id}>
        <span>{p.name}</span><small>{floorLabel(map,p)}</small>
      </Plain>
      <RouteToggle {...{p,skipped}}/>
      {children}
    </div>
    <Counter p={p} counts={counts}/>
  </>
}
export function Selected({q,map,done,counts,skipped,hidden,expanded}){
  const [open,setOpen]=useState(false)
  const show=expanded?expanded.has(q.id):open
  const invisible=hidden?.has(q.id)
  return <div className={expanded?'mapQuest '+(invisible?'hiddenQ':''):'selectedRow'}>
    <div className="summaryRow">
      <Plain className="flex" aria-expanded={show} data-action={expanded?'details':'expand'} data-id={q.id} onClick={expanded?undefined:()=>setOpen(!open)}>
        <b>{q.name}</b><small>{questProgress(q,done,counts).join('/')}</small><Icon name="chevron-down" size={15}/>
      </Plain>
      <Wiki q={q}/>
      {hidden&&<Small action="hide" id={q.id} icon={invisible?'eye-off':'eye'} label={(invisible?'Показать ':'Скрыть ')+q.name}/>}
      <Small action="select" id={q.id} icon="x" label={'Убрать '+q.name}/>
    </div>
    {show&&<div className="objectives">{q.points.map(p=><Fragment key={p.id}>
      {p.chapter&&p.stage===0&&<h4>{p.chapter}. {q.chapters[p.chapter-1]}</h4>}
      <Objective {...{p,map,done,counts,skipped}}/>
    </Fragment>)}</div>}
  </div>
}

