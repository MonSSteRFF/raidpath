import {english} from './i18n.js'
import {taskData,traderData} from './taskData.js'

const lang=english?1:0
const tr=(ru,en)=>english?en:ru
const dealer=id=>traderData[id]?.[lang]??id
const title=row=>tr(row.ru,row.en)
export const traders=Object.keys(traderData).map(id=>({id,name:dealer(id)}))
export const tasks=taskData.map(t=>({
  ll:null,minLevel:null,story:false,kappa:false,lightkeeper:false,neededKeys:[],requires:[],conflicts:[],
  faction:'Any',restartable:false,...t,name:title(t)+(t.prestigeTarget?' · '+t.prestigeTarget:''),trader:dealer(t.traderId),traderNames:traderData[t.traderId],
  source:t.source||t.wiki,rewards:t.rewards?.[lang]||[],failures:t.failures?.[lang]||[],
  objectives:t.objectives.map(o=>({count:1,items:[],optional:false,foundInRaid:false,...o,name:title(o)}))
}))

const known=v=>v!=null&&v!==''
const otherPrestige=(t,state)=>known(t.requiredPrestige)&&known(state.prestige)&&
  (t.prestigeTarget?state.prestige!==t.requiredPrestige:state.prestige<t.requiredPrestige)
function compare(value,op,target){
  if(!known(value))return false
  switch(op){
    case '<':return value<target
    case '<=':return value<=target
    case '>':return value>target
    case '>=':return value>=target
    case '==':case '=':return value===target
    default:return false
  }
}
const labels={
  active:tr('принят','active'),complete:tr('выполнен','complete'),failed:tr('провален','failed'),
  never:tr('недоступен после выбора','excluded by choice')
}
const or=tr(' или ',' or ')
function requirements(rows){
  const groups=new Map()
  for(const row of rows){
    const key=row.any??row
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(row)
  }
  return [...groups.values()]
}

// Evaluate immutable snapshots. Only an explicit completion causes fail
// conditions. Finishing the last objective just means ready to hand in.
export function evaluate(list,state={},now=Date.now()){
  const progress=state.progress||{}
  const byId=new Map(list.map(t=>[t.id,t]))
  const passed=new Map()
  const pool=t=>t.traderId+'-'+(t.groupLevel||t.ll)
  // The game does not publish an exhaustive task list for every counter.
  // Estimate it from explicitly completed quests, with per-counter overrides.
  for(const t of list)if(progress[t.id]?.status==='complete'&&(t.groupLevel||t.ll)){
    const key=pool(t)
    passed.set(key,(passed.get(key)||0)+1)
  }
  const statuses={},dead=new Map(),chains=new Map()
  const explicit=id=>progress[id]?.status
  const started=t=>explicit(t.id)==='active'||Object.values(progress[t.id]?.counts||{}).some(v=>v>0)
  const ended=id=>['complete','failed'].includes(explicit(id))
  for(const t of list){
    chains.set(t.id,requirements(t.requires||[]))
    const winner=[...t.conflicts||[],...t.excludedBy||[]].find(id=>explicit(id)==='complete')
    const excluded=t.faction&&t.faction!=='Any'&&state.faction&&state.faction!==t.faction
    if(winner)dead.set(t.id,winner)
    if(ended(t.id))statuses[t.id]={status:explicit(t.id)}
    else if(winner&&started(t))statuses[t.id]={status:'failed'}
    else if(winner||excluded||t.id.endsWith('-pvp-zone')&&state.mode==='pve'){
      statuses[t.id]={status:'never'}
    }else if(started(t)&&!otherPrestige(t,state))statuses[t.id]={status:'active'}
  }
  // A quest ready to hand in is still active until the user actually
  // confirms it. This must not depend on the catalogue iteration order.
  const statusOf=id=>statuses[id]?.status==='ready'?'active':statuses[id]?.status
  const matches=r=>r.status.includes(statusOf(r.id))
  const impossible=r=>{
    const v=statusOf(r.id)
    if(v==='never')return true
    if(v==='failed'&&byId.get(r.id)?.restartable)return false
    return (v==='complete'||v==='failed')&&!matches(r)
  }
  // Propagate only proven exclusions. Incomplete catalogs and dependency
  // cycles stay inspectable. A remaining OR option keeps its chain alive.
  let changed=true
  while(changed){
    changed=false
    for(const t of list){
      if(statuses[t.id])continue
      const group=chains.get(t.id).find(rows=>rows.every(impossible))
      if(!group)continue
      statuses[t.id]={status:'never'}
      changed=true
    }
  }
  for(const t of list){
    const conditions=[],id=t.id,entry=progress[id],counts=entry?.counts||{}
    const add=(text,met,info={})=>conditions.push({text,met:!!met,...info})
    const amount=(text,actual,target,op='>=',info={})=>{
      add(text+' '+op+' '+target+' · '+(known(actual)?actual:tr('не указано','not set')),compare(actual,op,target),info)
    }
    if(t.minLevel)amount(tr('Уровень ЧВК','PMC level'),state.level,t.minLevel)
    if(known(t.requiredPrestige))amount(tr('Текущий престиж','Current prestige'),state.prestige,t.requiredPrestige,t.prestigeTarget?'=':'>=',{prestige:true})
    if(t.faction&&t.faction!=='Any')add(tr('Фракция','Faction')+' · '+t.faction+' / '+(state.faction||'?'),t.faction===state.faction)
    if(t.id.endsWith('-pvp-zone'))add('PvP Zone',state.mode==='pvp'||state.mode==='season')
    const reqs=t.traderRequirements??(t.ll?[{trader:t.traderId,requirementType:'level',compareMethod:'>=',value:t.ll}]:[])
    for(const r of reqs){
      const trader=state.traders?.[r.trader],level=r.requirementType==='level'
      const name=dealer(r.trader)+' · '+(level?'LL':tr('репутация','standing'))
      amount(name,level?trader?.level:trader?.rep,r.value,r.compareMethod,{traderId:r.trader})
    }
    for(const group of chains.get(id)){
      const ok=group.some(matches)
      const texts=group.map(r=>{
        const row=byId.get(r.id),value=statusOf(r.id)
        return (row?.name||r.id)+' · '+r.status.map(s=>labels[s]||s).join(or)+
          (impossible(r)?' ('+labels[value]+')':'')
      })
      add(texts.join(or),ok,{taskId:group.find(r=>!impossible(r))?.id||group[0].id,taskIds:group.map(r=>r.id)})
    }
    for(const r of t.other||[]){
      if(r.type==='dialogue'){
        for(const traderId of r.traders)add(tr('Разговор с торговцем','Talk to')+' · '+dealer(traderId),!!state.conditions?.[r.id],{traderId,conditionId:r.id})
      }else if(r.type==='globalVariable'){
        const manual=state.variables?.[r.variableId]
        const info={variableId:r.variableId,target:r.value}
        if(t.groupLevel){
          const estimate=(passed.get(pool(t))||0)-Number(explicit(t.id)==='complete')
          const n=known(manual)?manual:estimate
          const text=t.trader+tr(' · задания LL',' · LL')+t.groupLevel+(english?' tasks':'')+
            ' · '+n+' / '+r.value+(known(manual)?'':tr(' (оценка)',' (estimate)'))
          add(text,compare(n,r.compareMethod,r.value),info)
        }else amount(tr('Игровой счётчик','Game counter')+' #'+r.variableId.slice(-6),manual,r.value,r.compareMethod,info)
      }else if(r.type==='story'){
        add(title(r),!!state.conditions?.[r.id],{conditionId:r.id})
      }else add(tr('Проверь условие в игре','Check condition in game')+' · '+r.type,false)
    }
    if(t.delayMin||t.delayMax){
      const times=chains.get(id).map(group=>Math.min(...group.filter(matches).map(r=>progress[r.id]?.at||Infinity)))
      const from=Math.max(...times)
      const min=t.delayMin||0,max=t.delayMax||min
      const exact=Number.isFinite(from)&&min===max
      const at=exact?from+min*1000:undefined
      const period=(min===max?min/60:min/60+'–'+max/60)+tr(' мин',' min')
      add(tr('Ожидание ','Wait ')+period+(exact?' · '+new Date(at).toLocaleString(english?'en-US':'ru-RU'):tr(' · уточнить в игре',' · check in game')),
        Number.isFinite(from)&&now>=from+max*1000,{at})
    }
    if(dead.get(id))add(tr('Выбран другой вариант','Alternate choice')+' · '+byId.get(dead.get(id))?.name,false,{taskId:dead.get(id)})
    const required=(t.objectives||[]).filter(o=>!o.optional)
    const ready=required.length>0&&required.every(o=>(counts[o.id]||0)>=(o.count||1))
    let status=statusOf(id)
    if(status==='active'&&ready)status='ready'
    statuses[id]={status:status||(conditions.every(c=>c.met)?'available':'locked'),conditions,otherPrestige:otherPrestige(t,state)}
  }
  return statuses
}
