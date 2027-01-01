import {useState,useRef} from 'react'
import {Button,NativeSelect,NumberInput} from '@mantine/core'
import {english} from './i18n.js'
import {notify,set} from './shared.js'
import {exportProfile,parseBackup,importProfile} from './profiles.js'
import {editions} from './itemModel.js'
import {ProfilePicker} from './ProfilePicker.jsx'
import {Items} from './Items.jsx'
import {QuestMap} from './QuestMap.jsx'

const t=(ru,en)=>english?en:ru
const modes=[{value:'pve',label:'PvE'},{value:'pvp',label:'PvP'},{value:'season',label:t('Сезон','Seasonal')}]
const options=values=>Object.entries(values).map(([value,label])=>({value,label}))
const blank={value:'',label:'—'}
function reopen(){
  const url=new URL(location.href)
  for(const key of [...url.searchParams.keys()])if(!['view','map','lang'].includes(key))url.searchParams.delete(key)
  history.replaceState(history.state,'',url)
  location.reload()
}
function Backup({api}){
  const [backup,preview]=useState(null)
  const input=useRef(null)
  const invalid=()=>notify(t('Не удалось прочитать профиль RaidPath','Cannot read the RaidPath profile'))
  async function load(e){
    const file=e.target.files?.[0]
    e.target.value=''
    if(!file)return
    preview(null)
    try{
      if(file.size>5*1024*1024)throw Error()
      preview(parseBackup(await file.text()))
    }catch{invalid()}
  }
  function save(){
    const profile=exportProfile(api.profileId)
    const link=document.createElement('a')
    link.download='RaidPath-'+api.profileName.replace(/[^\wа-яё-]/gi,'_')+'.json'
    link.href=URL.createObjectURL(new Blob([JSON.stringify(profile,null,2)],{type:'application/json'}))
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),3000)
  }
  function restore(){
    try{
      importProfile(backup,backup.name||t('Импорт','Import'))
      reopen()
    }catch{invalid()}
  }
  return <div className="backupTools">
    <input hidden ref={input} type="file" accept=".json,application/json" onChange={load}/>
    <div className="between">
      <Button variant="default" size="compact-sm" onClick={save}>{t('Экспорт профиля','Export profile')}</Button>
      <Button variant="default" size="compact-sm" onClick={()=>input.current.click()}>{t('Импорт JSON','Import JSON')}</Button>
    </div>
    {backup&&<div className="importPreview">
      <b>{backup.name||t('Основной','Default')}</b> · {t('записей','records')} {Object.keys(backup.records).length}
      <p>{t('Текущий профиль останется без изменений.','Your current profile will be preserved.')}</p>
      <Button fullWidth onClick={restore}>{t('Открыть как новый профиль','Open as a new profile')}</Button>
      <Button fullWidth variant="subtle" color="gray" onClick={()=>preview(null)}>{t('Отмена','Cancel')}</Button>
    </div>}
  </div>
}
export function Character({api,traders,expand}){
  const {state,update}=api
  function switchMode(mode){
    if(!confirm(t('Открыть отдельный прогресс для этого режима? Текущий набор отметок сохранится.','Open separate progress for this mode? Your current progress will be kept.')))return
    set('profileMode',mode)
    reopen()
  }
  const trader=(id,field,n)=>update({traders:{...state.traders,[id]:{...state.traders[id],[field]:n}}})
  const dealers=api.traders.filter(({id})=>id!=='season'&&id!=='story')
  const split=Math.ceil(dealers.length/2)
  return <>
    <section className="character">
    <ProfilePicker/>
    <div className="characterRow">
      <NativeSelect id="edition" label={t('Издание','Edition')} value={state.edition} data={options(editions)}
        onChange={e=>update({edition:e.currentTarget.value})}/>
      <NativeSelect label={t('Режим','Mode')} value={state.mode} data={modes} onChange={e=>switchMode(e.currentTarget.value)}/>
    </div>
    <div className="characterRow statsRow">
        <NativeSelect label={t('Фракция','Faction')} value={state.faction} data={[blank,'USEC','BEAR']} onChange={e=>update({faction:e.currentTarget.value})}/>
        <NumberInput id="playerLevel" label={t('Уровень','Level')} min={1} max={79} allowDecimal={false} value={state.level??''} onChange={n=>update({level:typeof n==='number'?n:null})}/>
        <NativeSelect id="prestige" label={t('Престиж','Prestige')} value={state.prestige}
          data={Array.from({length:7},(_,i)=>String(i))} onChange={e=>update({prestige:Number(e.currentTarget.value)})}/>
    </div>
    <details open={traders} onToggle={e=>expand(e.currentTarget.open)}>
      <summary aria-controls="dealerSettings">{t('Лояльность и репутация торговцев','Trader loyalty and standing')}</summary>
    </details>
    <Backup api={api}/>
    </section>
    {traders&&<section id="dealerSettings">
      {[dealers.slice(0,split),dealers.slice(split)].map((group,i)=><div key={i} className="traderLevels">
        <span>{t('Торговец','Trader')}</span><span>{t('Лояльность','Loyalty')}</span><span>{t('Репутация','Standing')}</span>
        {group.map(({id,name})=><div key={id}>
          <b>{name}</b>
          <NativeSelect size="xs" aria-label={name+' LL'} data={[blank,'1','2','3','4']} value={state.traders[id]?.level??''}
            onChange={e=>trader(id,'level',+e.currentTarget.value||null)}/>
          <NumberInput aria-label={name+' '+t('репутация','standing')} size="xs" hideControls decimalScale={2} step={.01}
            value={state.traders[id]?.rep??''} onChange={n=>trader(id,'rep',typeof n==='number'?n:null)}/>
        </div>)}
      </div>)}
    </section>}
  </>
}
export function ProgressHub({view,api}){
  return <div className="progressHub">{view==='quests'?<QuestMap api={api}/>:<Items api={api}/>}</div>
}
