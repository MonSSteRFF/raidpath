import {useState} from 'react'
import {Button,Combobox,TextInput,useCombobox} from '@mantine/core'
import {profiles,updateProfiles} from './profiles.js'
import {english,txt} from './i18n.js'
import {notify} from './shared.js'
import {Small} from './quests.jsx'

const label=(ru,en)=>english?en:ru
const display=p=>p.name||label('Основной','Default')

export function ProfilePicker(){
  const [state,update]=useState(()=>{try{return profiles()}catch{return null}})
  const [editing,change]=useState(null)
  const [remove,confirm]=useState(false)
  const combo=useCombobox()
  if(!state)return null
  const {active,list}=state
  const current=list.find(p=>p.id===active)
  const value=editing??display(current)
  const valid=value.trim()&&!list.some(p=>display(p).toLowerCase()===value.trim().toLowerCase())
  function apply(action,id){
    combo.closeDropdown()
    if(action==='select'&&id===active){change(null);return}
    try{
      const next=updateProfiles(action,id)
      if(next.active!==active){
        // A shared URL can carry another player's completed objectives.
        const params=new URLSearchParams(location.search)
        for(const key of ['q','done','kills','trail','hide','skip','via','order','route','raid','start','exit','loot','omitLoot','minutes','visited'])params.delete(key)
        history.replaceState(history.state,'',location.pathname+(params.size?'?'+params:''))
        location.reload()
      }
      change(null);confirm(false);update(next)
    }catch{notify(txt("Браузер не разрешил сохранить настройки"))}
  }
  return <section className="profilePicker">
    <div className="settingsTitle">{label('Профиль прогресса','Progress profile')}</div>
    <div className="flex">
      <Combobox store={combo} onOptionSubmit={id=>apply('select',id)} withinPortal={false}>
        <Combobox.Target>
          <TextInput id="profileName" value={value} maxLength={48} aria-label={label('Название профиля','Profile name')}
            rightSection={<Combobox.Chevron/>} rightSectionPointerEvents="none" style={{flex:1,minWidth:0}}
            onClick={()=>combo.openDropdown()} onFocus={e=>e.target.select()}
            onBlur={()=>combo.closeDropdown()} onChange={e=>{combo.closeDropdown();confirm(false);change(e.target.value)}}
            onKeyDown={e=>{if(e.key==='Enter'&&valid&&!combo.dropdownOpened)apply('rename',value)}}/>
        </Combobox.Target>
        <Combobox.Dropdown>
          <Combobox.Options mah={172} style={{overflowY:'auto'}}>
            {list.map(p=><Combobox.Option key={p.id} value={p.id} active={p.id===active}>{display(p)}</Combobox.Option>)}
          </Combobox.Options>
        </Combobox.Dropdown>
      </Combobox>
      <Small icon="plus" label={label('Создать профиль','Create profile')} onClick={()=>{
        let i=list.length+1
        const title=label('Профиль ','Profile ')
        while(list.some(p=>display(p)===title+i))i++
        apply('create',valid?value:title+i)
      }}/>
      <Small icon="trash-2" label={label('Удалить профиль','Delete profile')} disabled={list.length===1} onClick={()=>confirm(!remove)}/>
    </div>
    {remove?<div className="between">
      <span>{label('Удалить прогресс профиля','Delete progress for')} «{display(current)}»?</span>
      <Button color="red" size="compact-sm" onClick={()=>apply('delete')}>{label('Удалить','Delete')}</Button>
      <Button variant="subtle" color="gray" size="compact-sm" onClick={()=>confirm(false)}>{txt("Отмена")}</Button>
    </div>:editing!=null&&value!==display(current)?<div className="between">
      <Button disabled={!valid} variant="default" size="compact-sm" onClick={()=>apply('rename',value)}>{label('Переименовать','Rename')}</Button>
      <Button variant="subtle" color="gray" size="compact-sm" onClick={()=>change(null)}>{txt("Отмена")}</Button>
    </div>:<p className="caption">{!current.name?label('Текущий прогресс сохранён здесь. Введи название, чтобы переименовать профиль.','Your existing progress is here. Edit the name to rename this profile.'):label('Измени имя в поле или нажми + для нового профиля.','Edit the name or press + to create a profile.')}</p>}
  </section>
}
