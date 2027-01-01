import {useState,useLayoutEffect} from 'react'
import {Button,Checkbox,NumberInput} from '@mantine/core'
import {english,txt} from './i18n.js'
import {maps} from './catalog.js'
import {itemCatalog} from './itemData.js'
import {Gallery,GoalWindow} from './goal.jsx'
import {questGallery} from './photos.js'
import {Icon} from './quests.jsx'

export const t=(ru,en)=>english?en:ru
export const states={
  available:t('Доступен','Available'),active:t('Принят','Active'),ready:t('Можно сдать','Ready to hand in'),
  locked:t('Закрыт','Locked'),complete:t('Выполнен','Completed'),failed:t('Провален','Failed'),never:t('Не будет','Unavailable')
}
export const itemName=id=>itemCatalog[id]?.[t('ru','en')]
export const delivery=o=>['giveItem','giveQuestItem'].includes(o.type)
export const fmt=n=>n.toLocaleString(t('ru-RU','en-US'))
export const amount=o=>Math.max(1,o.count||1)
export const current=(api,q,o)=>api.statuses[q.id].status==='complete'&&!o.optional?amount(o):api.state.progress[q.id]?.counts?.[o.id]||0
export const destinations=q=>q.mapQuests.filter(link=>maps[link.mapId])
export const assigned=(api,q)=>destinations(q).some(link=>api.inRaid(q.id,link.mapId))
export const closed=s=>['failed','never','complete'].includes(s)
export function condition(r){
  return r.status.map(s=>({active:t('После принятия','After acceptance'),complete:t('После сдачи','After completion'),failed:t('После провала','After failure')})[s]||s).join(t(' или ',' or '))
}
function mapQuest({mapId,questId}){
  return maps[mapId]?.quests.find(q=>q.id===questId)
}
function photos(q){
  const frames=[]
  for(const link of destinations(q)){
    const map=maps[link.mapId],quest=mapQuest(link)
    if(!quest?.points.length)continue
    for(const [file,caption,point] of questGallery(map,quest,quest.points[0])){
      if(!frames.some(f=>f[0]===file))frames.push([file,txt(caption),[map.name,txt(point)].filter(Boolean).join(' · ')])
    }
  }
  return frames
}
function remaining(api,q,link){
  const done=new Set(q.objectives.filter(o=>current(api,q,o)>=amount(o)).flatMap(o=>o.points.filter(p=>p.mapId===link.mapId).map(p=>p.pointId)))
  return mapQuest(link)?.points.filter(p=>!p.unlocated&&!done.has(p.id))||[]
}
export function raids(api,q){
  if(api.statuses[q.id].otherPrestige)return []
  return destinations(q).map(link=>({...link,points:remaining(api,q,link),inRaid:api.inRaid(q.id,link.mapId)})).filter(l=>l.points.length||l.inRaid)
}

export function Finish({api,q}){
  const s=api.statuses[q.id].status
  const undo=s==='complete'||s==='failed'
  if(s==='never')return null
  return <button type="button" className="qmFinish" onClick={()=>api.action(q.id,undo?'undo':'complete')}>
    <Icon name={undo?'undo-2':'check'} size={14}/>{undo?t('Отменить','Undo'):t('Выполнено','Complete')}
  </button>
}

function Choices({api,q,graph,open}){
  const [picked,choose]=useState(q.id)
  const list=[q,...q.conflicts.map(id=>graph.byId.get(id)).filter(Boolean)]
  if(list.length<2||closed(api.statuses[q.id].status))return null
  const choice=graph.byId.get(picked)||q
  const other=list.filter(t=>choice.conflicts.includes(t.id))
  const benefits=list.flatMap(t=>graph.next.get(t.id).filter(e=>e.r.status.includes('failed')).map(e=>({...e,source:t})))
  return <div className="qmChoices">
    <h3>{t('Кому сдать','Choose a trader')}</h3>
    <div className="qmTags">{list.map(p=><button type="button" key={p.id} onClick={()=>choose(p.id)}
      aria-pressed={p.id===picked}>{p.trader}</button>)}</div>
    <p>{t('Будет выполнен','Will complete')} · {choice.name}</p>
    {other.length>0&&<p className="qmFail">{t('Провал при сдаче','Fails on completion')} · {other.map(o=>o.name).join(', ')}</p>}
    {benefits.map(b=><div key={b.q.id+b.source.id}>
      {b.source.id===picked?t('Не будет','Unavailable'):t('После провала','After failure')} · <button className="qmLink" onClick={()=>open(b.q.id)}>{b.q.name}</button>
    </div>)}
    <Button size="compact-sm" variant="default" disabled={closed(api.statuses[choice.id].status)} onClick={()=>api.action(choice.id,'complete')}>
      {t('Сдать','Hand in')} · {choice.trader}
    </Button>
  </div>
}

function ItemLine({o,api}){
  const [expanded,toggle]=useState(false)
  const choices=o.items.filter(id=>itemName(id))
  const min=o.minDurability,max=o.maxDurability
  return <section className="qmItemLine">
    {choices.length>1&&<div>{t('Подойдёт любой из списка','Any of the following')}</div>}
    {!choices.length&&<div>{o.name} × {fmt(amount(o))}</div>}
    {choices.slice(0,expanded?choices.length:3).map(id=><div key={id} className="qmItem">
      {itemCatalog[id]?.img&&<img src={'./assets/item-'+id+'.webp'} loading="lazy" alt=""/>}
      {o.type==='giveQuestItem'?<span>{itemName(id)}</span>:<button className="qmLink" onClick={()=>api.go('items',id)}>{itemName(id)}</button>}
      {choices.length===1&&<strong>× {fmt(amount(o))}</strong>}
    </div>)}
    {choices.length>3&&<button className="qmLink" onClick={()=>toggle(!expanded)}>{expanded?t('Свернуть','Collapse'):'+'+(choices.length-3)}</button>}
    {choices.length>1&&<div>{t('Всего','Total')} · {fmt(amount(o))}</div>}
    {o.foundInRaid&&<b>{t('Найдено в рейде','Found in raid')}</b>}
    {(min>0||max!=null&&max<100)&&<div>{t('Прочность','Durability')} · {min??0}–{max??100}%</div>}
    {o.dogTagLevel>0&&<div>{t('Уровень жетона','Dogtag level')} ≥ {o.dogTagLevel}</div>}
  </section>
}

function Objective({o,api,q}){
  const max=amount(o),count=current(api,q,o),locked=closed(api.statuses[q.id].status)
  const set=n=>api.setObjective(q.id,o.id,Math.min(max,Math.max(0,Math.floor(n))))
  return <div className="qmObjective">
    <Checkbox color="var(--accent)" autoContrast disabled={locked} label={o.name}
      checked={count>=max} onChange={()=>set(count>=max?0:max)}/>
    <div className="qmObjectiveMeta">
      {o.optional&&<span>{t('Необязательно','Optional')}</span>}
      {max>1&&<label className="qmCount">
        <NumberInput size="xs" value={count} min={0} max={max} allowDecimal={false} aria-label={o.name}
          disabled={locked} onChange={v=>set(Number(v)||0)}/> / {fmt(max)}
      </label>}
      {o.points.filter(p=>maps[p.mapId]?.quests.some(k=>k.points.some(v=>v.id===p.pointId&&!v.unlocated))).map(p=>
        <button key={p.mapId+p.pointId} className="qmLink" onClick={()=>api.showMap(q.id,p.mapId,p.pointId)}>
          {t('На карте','Show on map')} · {maps[p.mapId].name}
        </button>)}
    </div>
  </div>
}

function Requirement({c,q,api,graph,open}){
  if(c.conditionId)return <Checkbox color="var(--accent)" autoContrast label={c.text} checked={c.met}
    onChange={()=>api.update({conditions:{...api.state.conditions,[c.conditionId]:!c.met}})}/>
  const links=(c.taskIds||[c.taskId]).filter(id=>graph.byId.has(id))
  const configure=!links.length&&!c.variableId&&!c.at&&(c.prestige||c.traderId||c.text.includes(' · ?')||c.text.includes(t('не указано','not set')))
  return <div className="qmCondition">
    <span className={c.met?'qm-complete':''}>{c.met?'✓':'–'}</span>
    {links.length>1?<div>{links.map((id,i)=><span key={id}>
      {i>0&&t(' ИЛИ ',' OR ')}
      <button className="qmLink" onClick={()=>open(id)}>{graph.byId.get(id).name} · {condition(q.requires.find(r=>r.id===id))}</button>
    </span>)}</div>:links.length||configure?
      <button className="qmLink" onClick={()=>links.length?open(links[0]):api.settings()}>{c.text}</button>:<div>{c.text}</div>}
    {c.variableId&&<NumberInput size="xs" aria-label={t('Игровой счётчик','Game counter')} allowDecimal={false} min={0}
      value={api.state.variables?.[c.variableId]??''}
      onChange={v=>api.update({variables:{...api.state.variables,[c.variableId]:typeof v==='number'?v:null}})}/>}
  </div>
}

function Branches({q,api,graph,open,extra}){
  const before=q.requires.map(r=>({q:graph.byId.get(r.id),r})).filter(link=>link.q)
  const after=graph.next.get(q.id)
  const group=(links,previous)=>{
    const groups=new Map()
    for(const link of links){
      const key=previous?link.r.any??link:link
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(link)
    }
    return <section className={previous?'before':'after'}>
      <h4>{previous?t('← Предыдущие','← Previous'):t('Следующие →','Next →')}</h4>
      {!links.length&&<small>{previous?t('Нет известных предшественников','No known prerequisites'):t('Нет известных продолжений','No known follow-ups')}</small>}
      {[...groups.values()].map((group,j)=><div key={j}>
        {!!j&&previous&&<span className="qmJoin">{t('И','AND')}</span>}
        {group.map(({q:other,r},i)=>{
          const status=api.statuses[other.id].status
          return <div key={other.id}>
            {!!i&&<span className="qmJoin">{t('ИЛИ','OR')}</span>}
            <button type="button" className={'qmBranch qm-'+status} data-target={other.id} onClick={()=>open(other.id)}>
              <b>{other.name}</b>
              <span>{other.trader} · {condition(r)}</span>
              <small>{states[status]}</small>
            </button>
          </div>
        })}
      </div>)}
    </section>
  }
  return <>
    <div className="qmBranches">{group(before,true)}{group(after,false)}</div>
    {extra.length>0&&!closed(api.statuses[q.id].status)&&<strong>{t('Сразу после сдачи','Immediately after completion')} · {extra.length}</strong>}
  </>
}

export function QuestDetails({api,q,graph,open,close,back,chain,focus}){
  const s=api.statuses[q.id],status=s.status
  const frames=photos(q),source=q.objectives.filter(delivery)
  const next=graph.next.get(q.id)
  const extra=next.filter(({q:child})=>{
    const missing=api.statuses[child.id].conditions.filter(c=>!c.met)
    return api.statuses[child.id].status==='locked'&&missing.length===1&&missing[0].taskId===q.id&&child.requires.some(r=>r.id===q.id&&r.status.includes('complete'))
  })
  useLayoutEffect(()=>{
    const body=document.querySelector('.qmDetail')?.closest('.goalBody')
    if(body)body.scrollTop=0
  },[q.id])
  return <GoalWindow title={q.name} close={close} wide={frames.length>0} closeLabel={t('Закрыть квест','Close quest')}>
    <div className="qmDetail" key={q.id}>
      <div className="qmInfo">
        {back&&<button className="qmLink" onClick={back}>← {t('Назад','Back')}</button>}
        <span>{q.trader||t('Сюжет','Story')}{q.faction!=='Any'?' · '+q.faction:''}</span>
        <b className={'qm-'+status}>{states[status]}</b>
        {q.kappa&&<span>{t('Каппа','Kappa')}</span>}
        {q.wiki&&<a href={q.wiki} target="_blank" rel="noopener noreferrer">Wiki ↗</a>}
        {q.story&&q.source!==q.wiki&&q.source&&<a href={q.source} target="_blank" rel="noopener noreferrer">{t('Глава','Chapter')} ↗</a>}
      </div>
      <div className="qmTags">
        {status==='available'&&<button onClick={()=>api.action(q.id,'start')}>{t('Принять','Start')}</button>}
        {status==='active'&&<button onClick={()=>api.action(q.id,'fail')}>{t('Провален','Mark failed')}</button>}
        {status==='failed'&&q.restartable&&<button onClick={()=>api.action(q.id,'restart')}>{t('Начать заново','Restart')}</button>}
        <Finish api={api} q={q}/>
        <button onClick={()=>focus(q.id)}>{t('К карточке','Locate')}</button>
        <button onClick={()=>chain(q.id)}>{t('Цепочка','Chain')}</button>
      </div>
      {!closed(status)&&raids(api,q).map(l=><div className="qmRaid" key={l.mapId}>
        <button className="qmLink" disabled={!l.points.length} onClick={()=>api.showMap(q.id,l.mapId,l.points[0]?.id)}>
          {maps[l.mapId].name} · {l.points.length}
        </button>
        <Button size="compact-xs" variant="default" onClick={()=>api.raid(q.id,l.mapId,!l.inRaid)}>
          {l.inRaid?t('Убрать из рейда','Remove from raid'):t('В рейд','Add to raid')}
        </Button>
      </div>)}
      <Branches q={q} api={api} graph={graph} open={open} extra={extra}/>
      <Choices api={api} q={q} graph={graph} open={open}/>
      <h3>{t('Как открыть','Requirements')}</h3>
      {s.conditions.some(c=>c.taskIds?.length)&&<div>{t('Условия по предыдущим квестам','Previous quest requirements')} · {s.conditions.filter(c=>c.taskIds?.length&&c.met).length}/{s.conditions.filter(c=>c.taskIds?.length).length}</div>}
      {status==='never'&&<div>{t('Эта ветка недоступна с текущим выбором.','This path is unavailable with your current choices.')}</div>}
      {!s.conditions.length&&<span>{t('Нет известных ограничений','No known requirements')}</span>}
      {s.conditions.filter(c=>!c.taskIds?.length).map((c,i)=><Requirement key={i} c={c} q={q} api={api} graph={graph} open={open}/>)}
      {!!q.failures.length&&<><h3>{t('Условия провала','Failure conditions')}</h3>
        {q.failures.map((f,i)=><div key={i}>{f}</div>)}</>}
      {q.neededKeys.some(itemName)&&<><h3>{t('Ключи','Keys')}</h3>
        {q.neededKeys.filter(itemName).map(id=><div key={id}>{itemName(id)}</div>)}</>}
      <h3>{t('Задачи','Objectives')}</h3>
      {q.objectives.map(o=><Objective key={o.id} api={api} o={o} q={q}/>)}
      {!q.objectives.length&&<span>{t('Нет данных об этапах','No objective data')}</span>}
      {!!source.length&&<>
        <h3>{t('Сдать','Hand in')}</h3>
        {source.map(o=><ItemLine key={o.id} o={o} api={api}/>)}
      </>}
      {!!frames.length&&<>
        <h3>{t('Фото','Photos')}</h3>
        <Gallery frames={frames} name={q.name}/>
      </>}
      {!!q.rewards?.length&&<>
        <h3>{t('Награды','Rewards')}</h3>
        {q.rewards.map((r,i)=><div key={i}>{r}</div>)}
      </>}

    </div>
  </GoalWindow>
}
