import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {Button,Modal,NumberInput,Tabs} from '@mantine/core'
import {english} from './i18n.js'
import {get,set} from './shared.js'
import {initItemResize} from './resize.js'
import {itemCatalog,hideout,crafts} from './itemData.js'
import {categories,currency,initialLevel,levelOf,itemPlan,sums,changeLevel,setStock,allocate,selectVariant,undoItems} from './itemModel.js'
import {Icon} from './quests.jsx'
import './Items.css'

const t=(ru,en)=>english?en:ru
const label=o=>o?.[english?'en':'ru']||o?.en||'—'
const short=o=>o?.[english?'shortEn':'shortRu']||label(o)
const category=o=>o[english?'categoryEn':'categoryRu']
const names={quests:t('Задания','Tasks'),story:t('Сюжет','Story'),hideout:t('Убежище','Hideout')}
const fmt=n=>n.toLocaleString('ru-RU').replaceAll('\u00a0',' ')
const stations=Object.fromEntries(hideout.map(s=>[s.id,s]))
const byName=(a,b)=>a.localeCompare(b,english?'en':'ru')
const normalize=s=>s.toLowerCase().replaceAll('ё','е').replace(/[^a-zа-я0-9]/g,'')
const matches=(item,q)=>item&&[item.ru,item.en,item.shortRu,item.shortEn].some(v=>v&&normalize(v).includes(q))
const empty={}
const stepLabel=n=>t('ур. ','Lv. ')+n

function Selector({title,value,onChange,list,placeholder,labeled}){
  const select=<select value={value??''} title={title} aria-label={title} onChange={e=>onChange(e.target.value)}>
    {placeholder&&<option value="">{placeholder}</option>}
    {list.map(([id,text])=><option key={id} value={id}>{text}</option>)}
  </select>
  return labeled?<label>{title}{select}</label>:select
}
function Photo({item}){
  return item.img?<img loading="lazy" decoding="async" src={'./assets/item-'+item.id+'.webp'} alt=""/>:<span className="itemAbbr">{short(item)}</span>
}

function StationList({api,items,filters,filter,change}){
  return <>
    <Selector title={t('Учитывать уровни','Upgrade scope')} value={filters.next?'next':'all'} onChange={v=>filter({next:v==='next'})}
      list={[[ 'all',t('Все оставшиеся уровни','All remaining levels')],['next',t('Ближайшее улучшение','Next upgrade')]]}/>
    <div className="storeLevels">
      {hideout.map(s=>{
        const edition=api.state.edition,level=levelOf(s,items,edition),bonus=initialLevel(s.id,edition)
        const max=s.levels.length
        return <div key={s.id} className="storeStation" data-station={s.id}>
          <button aria-pressed={filters.station===s.id} onClick={()=>filter({station:filters.station===s.id?'':s.id,source:''})}>
            {label(s)}<small>{level===0?t('Не построено','Not built'):level+' / '+max}
              {level<max?' → '+stepLabel(level+1):t(' · Макс.',' · Max')}
              {level===bonus&&bonus>0?t(' · Издание',' · Edition'):''}</small>
          </button>
          <Selector title={label(s)} value={level}
            list={Array.from({length:max-bonus+1},(_,i)=>[i+bonus,(i+bonus)||'—'])}
            onChange={v=>change(changeLevel(items,s,+v,edition))}/>
        </div>
      })}
    </div>
  </>
}

function CountInput({value,set,max,label}){
  return <NumberInput size="sm" label={label} min={0} max={max} allowDecimal={false} allowNegative={false}
    thousandSeparator=" " value={value} onChange={set} clampBehavior="none"/>
}
function Source({api,items,plan,card,row,change,visit,jump}){
  const [amount,quantity]=useState(1)
  const [message,setMessage]=useState('')
  const [search,query]=useState('')
  const selected=row.task?.name||label(row.station)+' · '+stepLabel(row.step.level)
  const act=kind=>{
    const next=allocate(items,plan,row,kind,amount)
    if(!next){setMessage(t('Проверь количество, резерв и статус «Найдено в рейде».','Check the amount, reservations and found-in-raid status.'));return}
    setMessage('');quantity(1);change(next)
  }
  const options=row.options.length>1&&row.remaining>0
  const allowed=row.fir?card.fir-card.heldFir:card.count-card.held
  const n=Number(amount)
  const keyReserved=row.key&&card.rows.some(s=>s.key&&s.held)
  const valid=Number.isSafeInteger(n)&&n>0
  const shown=options?row.options.filter(id=>!search||matches(itemCatalog[id],normalize(search))).slice(0,100):[]
  const o=row.objective
  return <article className="storeSource" data-requirement={row.id}>
    <div className="between">
      <button className="storeLink" onClick={()=>visit(row)}>{selected} <Icon name="arrow-up-right" size={14}/></button>
      <strong>{fmt(row.held)} / {fmt(row.need)}</strong>
    </div>
    {o?.name&&<div>{o.name}</div>}
    <div className="storeLine">
      {[row.task?.trader,row.future?t('Позже','Later'):t('Сейчас','Now'),
        row.key&&t('Ключ · остаётся в схроне','Reusable key'),row.conditional&&t('Зависит от выбора','Conditional'),
        row.optional&&t('Необязательно','Optional'),row.fir&&t('Найдено в рейде','Found in raid'),
        o?.minDurability>0&&t('Прочность от ','Min durability ')+o.minDurability+'%',
        o?.maxDurability<100&&t('Прочность до ','Max durability ')+o.maxDurability+'%',
        o?.dogTagLevel>0&&t('Жетон от ур. ','Dogtag level ≥ ')+o.dogTagLevel,
        t('Зачтено ','Credited ')+fmt(row.paid)+' / '+fmt(row.total)].filter(Boolean).join(' · ')}
    </div>
    {options&&<details className="storeVariants">
      <summary>{t('Подходит вариантов','Eligible variants')} · {row.options.length} · {t('ещё нужно ','still needed ')}{fmt(row.remaining)}</summary>
      {row.options.length>8&&<input placeholder={t('Поиск по заменам','Search substitutes')} value={search} onChange={e=>query(e.target.value)}/>}
      {shown.map(id=><button key={id} disabled={id===card.id&&!row.undecided} onClick={()=>{change(selectVariant(items,row,id));jump(id)}}>
        {label(itemCatalog[id])}</button>)}
      {!shown.length&&t('Ничего не найдено','No matches')}
    </details>}
    {row.need>0&&<div className="storeAct">
      <NumberInput aria-label={t('Количество','Amount')} value={amount} allowDecimal={false} allowNegative={false}
        min={1} size="xs" thousandSeparator=" " onChange={quantity} hideControls={currency.has(card.id)}/>
      <button onClick={()=>quantity(row.need)}>{t('Всё','All')}</button>
      <button onClick={()=>act('reserve')} disabled={keyReserved||!valid||n>Math.min(row.need-row.held,allowed)}>{t('Отложить','Reserve')}</button>
      <button onClick={()=>act('release')} disabled={!valid||n>row.held}>{t('Вернуть в запас','Release')}</button>
      {!row.key&&<button onClick={()=>act('submit')} disabled={!valid||n>Math.min(row.need,allowed+row.held)}>
        {row.tool?t('Зачесть','Record'):t('Сдать','Hand in')}</button>}
    </div>}
    {message&&<div role="alert">{message}</div>}
  </article>
}

function Recipes({item}){
  const recipes=crafts[item.id]
  if(!recipes?.length)return null
  return <details className="storeRecipes">
    <summary>{t('Рецепты крафта','Crafting recipes')} · {recipes.length}</summary>
    {recipes.map((r,i)=><div key={i}>
      <strong>{label(stations[r.station])} · {stepLabel(r.level)} → ×{r.count}</strong>
      {r.ingredients.map(([id,n,tool],k)=><div key={k}>{label(itemCatalog[id])} × {fmt(n)}{tool?t(' · инструмент',' · tool'):''}</div>)}
    </div>)}
  </details>
}

function StockEditor({card,items,plan,change}){
  const [total,set]=useState(card.count),[fir,mark]=useState(card.fir)
  const money=currency.has(card.id)
  const patch=setStock(items,plan,card.id,+total,+fir)
  return <>
    <div className="storeStock">
      <CountInput label={t('В схроне','In stash')} value={total} set={set}/>
      {!money&&<CountInput label={t('Из них с галкой','Of which FIR')} value={fir} set={mark}/>}
      <Button variant="default" size="sm" disabled={!patch||card.count===total&&card.fir===fir} onClick={()=>change(patch)}>{t('Сохранить','Save')}</Button>
    </div>
    {!patch&&<p role="alert">{t('Количества должны включать все резервы. С галкой не может быть больше, чем всего.','Counts must include reserved copies. FIR cannot exceed the total.')}</p>}
    <p className="storeLine">{t('Свободно в схроне','Available stock')} {fmt(card.count-card.held)}
      {!money&&' · '+t('Из них с галкой','Of which FIR')+' '+fmt(card.fir-card.heldFir)}</p>
  </>
}

function CardDetails({api,plan,items,card,change,visit,jump,initial,undo}){
  const [group,select]=useState(initial||'')
  const rows=card.rows.filter(r=>!r.done)
  const direct=sums(rows.filter(r=>!r.optional&&!r.conditional))
  const unknown=rows.some(r=>r.optional||r.conditional||r.options.length>1)
  return <div className="storeDetail">
    <div className="storeHero">
      <Photo item={card}/>
      <div><small>{category(card)}</small><h2>{label(card)}</h2>
        <div className="storeLine">{unknown?t('Потребность уточняется','Needs depend on choices'):
          t('Свободно сверх плана ','Spare beyond plan ')+fmt(Math.max(0,card.count-direct.need))}</div>
        {direct.fir>0&&<strong>{t('Оставь с галкой ','Keep as FIR ')}{fmt(direct.fir)}</strong>}
      </div>
    </div>
    <StockEditor key={[card.id,card.count,card.fir].join()} {...{plan,items,card,change}}/>
    <div className="storeTips">{t('Сначала используются обычные экземпляры. При сдаче предметы списываются из схрона.','Ordinary copies are used first. Handing items in reduces your stash.')}</div>
    {unknown&&<div className="storeLine">{t('Условия выбора и необязательные цели показаны отдельно. У замен общий остаток.','Choice and optional requirements are listed separately. Substitutes share one balance.')}</div>}
    <Recipes item={card}/>
    <div className="storeGroups">
      <Selector title={t('Назначение','Purpose')} list={Object.entries(names)} placeholder={t('Все источники','All sources')} value={group} onChange={select}/>
      <button className="storeLink" onClick={undo} disabled={!items.undo}>{t('Отменить действие','Undo action')}</button>
    </div>
    {card.rows.filter(r=>!group||r.group===group).sort((a,b)=>Number(!!a.done)-Number(!!b.done)||Number(!!a.future)-Number(!!b.future)).map(row=>
      <Source key={row.id} {...{api,items,plan,card,row,change,visit,jump}}/>)}
  </div>
}
function GridCard({card,totals,show,possible}){
  const money=currency.has(card.id)
  return <article className={'storeCard'+(money?' money':'')} data-item={card.id}>
    <button className="storeOpen" onClick={()=>show('')}>
      <span className="storeLine">
        <small>{category(card)}</small>
        {totals.fir>0&&<small>{t('В рейде','FIR')}</small>}
      </span>
      <Photo item={card}/>
      <strong title={label(card)}>{label(card)}</strong>
      {possible>0&&<div className="storeLine">{t('По выбору до ','Optional up to ')}{fmt(possible)}</div>}
      <div className="between">
        <span>{totals.missing||possible?t('Ещё найти','Still needed'):t('Собрано','Collected')}</span>
        <b>{fmt(totals.missing)}</b>
      </div>
    </button>
    <div className="storeCounters">
      {categories.map(group=>{
        const {need,held}=totals.counters[group]
        return <button key={group} onClick={()=>show(group)} disabled={!card.rows.some(r=>r.group===group)}>
          <span>{names[group]}</span><b>{fmt(held)} / {fmt(need)}</b>
        </button>
      })}
    </div>
  </article>
}

const scrolls=new Map(),batch=72

// Keep the observer inside the relevant scroll area. Recheck after each
// batch in case a tall viewport still has room for another row.
function MoreItems({root,limit,more}){
  const end=useRef(null)
  useEffect(()=>{
    const observer=new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting)more(n=>Math.max(n,limit+batch))
    },{root:root.current,rootMargin:'0px 0px 600px'})
    observer.observe(end.current)
    return ()=>observer.disconnect()
  },[root,limit,more])
  return <div ref={end} className="storeEnd" aria-hidden="true"/>
}

function Substitutes({matches,choose,expanded}){
  const root=useRef(null)
  const [limit,more]=useState(batch)
  return <details className="storeAlt" ref={root} open={expanded}>
    <summary>{t('Подходит как замена','Eligible substitutes')} · {matches.size}</summary>
    {[...matches.entries()].slice(0,limit).map(([id,r])=><button key={id} onClick={()=>choose(id,r)}>
      {label(itemCatalog[id])} · {r.task?.name}
    </button>)}
    {limit<matches.size&&<MoreItems {...{root,limit,more}}/>}
  </details>
}

export function Items({api}){
  const {tasks,statuses,state}=api,items=state.items||empty,filters=items.filters||empty
  const {open:aside,setOpen:toggle}=api.itemPanel
  const [tab,switchTab]=useState('filters')
  const list=useRef(null),pane=useRef(null),grid=useRef(null)
  const [limit,more]=useState(batch)
  const [columns,chooseColumns]=useState(()=>get('storeColumns',0))
  const [capacity,resize]=useState(8)
  useLayoutEffect(()=>initItemResize(pane.current),[])
  useLayoutEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{
      const mobile=window.innerWidth<=760
      const gap=mobile?6:10
      const min=mobile?100:156
      resize(Math.max(1,Math.min(8,Math.floor((entry.contentRect.width+gap)/(min+gap)))))
    })
    observer.observe(grid.current)
    return ()=>observer.disconnect()
  },[])
  function filter(patch){
    list.current.scrollTop=0
    more(batch)
    api.update({items:{...items,filters:patch?{...filters,...patch}:{}}})
  }
  const [detail,details]=useState(null)
  const scrollKey=api.profileId+state.mode
  const plan=useMemo(()=>itemPlan(tasks,state,statuses),[tasks,state,statuses])
  const open=(id,group='')=>details({id,group})
  const card=plan.cards.get(detail?.id)
  const current=items.undo?.objective
  const canUndo=items.undo&&(!current||state.progress?.[current.task]?.counts?.[current.id]===current.after)
  const undo=()=>{
    if(!canUndo)return
    const before=undoItems(items)
    if(current)api.setObjective(current.task,current.id,current.before,before)
    else api.update({items:before})
  }
  const change=next=>{
    const goal=next.undo?.objective
    if(goal)api.setObjective(goal.task,goal.id,goal.after,next)
    else api.update({items:next})
  }
  const visit=row=>{
    if(row.task){
      scrolls.set(scrollKey,{top:list.current.scrollTop,limit})
      api.go('quests',row.task.id)
      return
    }
    details(null);switchTab('hideout');toggle(true)
    requestAnimationFrame(()=>document.querySelector('.storeStation[data-station="'+row.station.id+'"]')?.scrollIntoView({block:'center'}))
    filter({station:row.station.id,source:'',query:'',scope:'',trader:'',category:''})
  }
  useLayoutEffect(()=>{
    const saved=scrolls.get(scrollKey)
    if(!saved)return
    more(saved.limit)
    const el=list.current
    requestAnimationFrame(()=>{el.scrollTop=saved.top})
    scrolls.delete(scrollKey)
  },[scrollKey])
  const focus=api.focus
  useEffect(()=>{
    if(!focus)return
    if(focus==='kappa')api.update({items:{...items,filters:{kappa:true}}})
    else if(plan.cards.has(focus))open(focus)
    else if(itemCatalog[focus]&&!itemCatalog[focus].quest){
      const source=plan.sources.find(r=>r.options.includes(focus)&&r.total>r.paid)
      if(source){
        change(selectVariant(items,source,focus));open(focus)
      }
    }
    api.setFocus?.('')
  },[focus])

  const reset=()=>filter(null)
  const q=normalize(filters.query||'')
  const rows=[],cats=new Map()
  const relevant=r=>(!filters.station||r.station?.id===filters.station)&&
    (!filters.next||!r.later)&&(!filters.trader||r.task?.traderId===filters.trader)&&
    (!filters.source||r.group===filters.source)&&(!filters.kappa||r.task?.kappa||r.task?.id==='collector')&&
    (!filters.fir||r.fir)&&(!filters.scope||(filters.scope==='now'?!r.future:r.future))&&
    (!filters.optional||r.optional)&&(!filters.choice||r.conditional)
  for(const item of plan.cards.values()){
    const needs=item.rows.filter(relevant)
    if(!needs.length)continue
    const mandatory=needs.filter(r=>!r.conditional&&!r.optional&&!r.undecided)
    const totals=sums(mandatory)
    const possible=sums(needs.filter(r=>r.conditional||r.optional||r.undecided)).missing
    if(!filters.done&&!totals.missing&&!possible)continue
    if(q&&!matches(item,q))continue
    cats.set(item.categoryEn,category(item))
    if(filters.category&&filters.category!==item.categoryEn)continue
    rows.push({card:item,totals,possible})
  }
  rows.sort((a,b)=>Number(!a.totals.missing)-Number(!b.totals.missing)||
    Number(!currency.has(a.card.id))-Number(!currency.has(b.card.id))||
    Number(!b.card.held)-Number(!a.card.held)||byName(label(a.card),label(b.card)))
  const altMatches=new Map()
  if(q)for(const r of plan.sources){
    if(r.options.length<2||!relevant(r)||r.total<=r.paid)continue
    for(const id of r.options)if(matches(itemCatalog[id],q)&&!plan.cards.get(id)?.rows.some(a=>a.id===r.id)){
      if(filters.category&&itemCatalog[id].categoryEn!==filters.category)continue
      if(!altMatches.has(id))altMatches.set(id,r)
    }
  }
  if(filters.category&&!cats.has(filters.category)){
    const match=Object.values(itemCatalog).find(i=>i.categoryEn===filters.category)
    if(match)cats.set(filters.category,category(match))
  }
  const options=Object.keys(names).map(k=>[k,names[k]])
  const checks=[
    ['fir',t('Найдено в рейде','Found in raid')],['kappa',t('Каппа','Kappa')],
    ['optional',t('Необязательные','Optional')],['choice',t('Развилки','Branches')],['done',t('Показать собранные','Show collected')]
  ]
  return <div className="itemStore">
    {aside&&<button className="storeShade" aria-label={t('Закрыть панель','Close panel')} onClick={()=>toggle(false)}/>}
    <div id="itemPanel" className="storePane" ref={pane} hidden={!aside}>
      <Tabs value={tab} onChange={switchTab} color="var(--accent)" className="storeAside">
        <Tabs.List grow>
          <Tabs.Tab value="filters">{t('Фильтры','Filters')}</Tabs.Tab>
          <Tabs.Tab value="hideout">{names.hideout}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="filters">
          <div className="storeFilters">
            <Selector labeled title={t('Категория','Category')} placeholder={t('Все категории','All categories')} list={[...cats].sort((a,b)=>byName(a[1],b[1]))} value={filters.category} onChange={category=>filter({category})}/>
            <Selector labeled title={t('Назначение','Purpose')} list={options} placeholder={t('Все назначения','All purposes')} value={filters.source} onChange={source=>filter({source,station:'',trader:''})}/>
            <Selector labeled title={t('Торговец','Trader')} list={api.traders.map(o=>[o.id,o.name])} placeholder={t('Все торговцы','All traders')} value={filters.trader} onChange={trader=>filter({trader,station:'',source:''})}/>
            <Selector labeled title={t('Постройка','Station')} list={hideout.map(o=>[o.id,label(o)])} placeholder={t('Все постройки','All stations')} value={filters.station} onChange={station=>filter({station,trader:'',source:''})}/>
            <Selector labeled title={t('Когда нужны','When needed')} list={[[ 'now',t('Сейчас','Now')],['later',t('На будущее','Future')]]} placeholder={t('Все этапы','All stages')} value={filters.scope} onChange={scope=>filter({scope})}/>
          </div>
          <div className="storeChecks">
            {checks.map(([key,title])=><label key={key}><input type="checkbox" checked={!!filters[key]} onChange={e=>filter({[key]:e.target.checked})}/>{title}</label>)}
            <button className="storeLink storeReset" onClick={reset}>{t('Сбросить','Reset')}</button>
          </div>
        </Tabs.Panel>
        <Tabs.Panel value="hideout">
          <StationList {...{api,items,filters,filter,change}}/>
        </Tabs.Panel>
      </Tabs>
    </div>
    <main className="storeMain" ref={list}>
      <div className="storeToolbar">
        <div className="storeTop">
          <div className="storeSearch">
            <Icon name="search" size={16}/>
            <input type="search" aria-label={t('Поиск предметов','Search items')} value={filters.query||''} placeholder={t('Найти по названию или сокращению','Search by name or abbreviation')}
              onChange={e=>filter({query:e.target.value})}/>
            <span className="count" aria-live="polite">{rows.length}</span>
          </div>
          <label className="storeColumns">
            <span>{t('В ряд','Columns')}</span>
            <Selector title={t('Предметов в ряд','Items per row')} value={Math.min(columns,capacity)}
              list={[[0,t('Авто','Auto')],...Array.from({length:capacity},(_,i)=>[i+1,i+1])]}
              onChange={v=>{chooseColumns(+v);set('storeColumns',+v)}}/>
          </label>
          <button className="storeLink storeUndo" disabled={!canUndo} onClick={undo}
            title={t('Отменить действие','Undo action')} aria-label={t('Отменить действие','Undo action')}>
            <Icon name="undo-2" size={16}/><span>{t('Отменить действие','Undo action')}</span>
          </button>
        </div>
      </div>
      <div className="storeLegend">
        {filters.next?t('Только ближайшие улучшения','Next upgrades only'):t('Все оставшиеся уровни','All remaining levels')}
        {' · '}{t('Отложено / к сдаче','Reserved / outstanding')}
        {' · '}{t('По текущему фильтру','Current filters')}
      </div>
      {altMatches.size>0&&<Substitutes key={q} matches={altMatches} expanded={!rows.length}
        choose={(id,r)=>{change(selectVariant(items,r,id));open(id)}}/>}
      {!rows.length&&!altMatches.size&&<p className="storeEmpty">{t('Нет предметов по этим условиям.','No items match these filters.')}</p>}
      <div ref={grid} className="storeGrid" style={columns?{gridTemplateColumns:'repeat('+Math.min(capacity,columns)+',minmax(0,1fr))'}:undefined}>
        {rows.slice(0,limit).map(r=><GridCard key={r.card.id} {...r} show={group=>open(r.card.id,group)}/>)}
      </div>
      {limit<rows.length&&<MoreItems root={list} limit={limit} more={more}/>}
    </main>
    <Modal opened={!!card} onClose={()=>details(null)} title={t('Запасы и требования','Stock and requirements')} size="lg" centered>
      {card&&<CardDetails key={card.id} {...{api,plan,items,card,change,visit,undo}} jump={open} initial={detail.group}/>}
    </Modal>
  </div>
}
