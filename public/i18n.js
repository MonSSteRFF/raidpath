import {translations} from './english.js'

function activeLanguage(){
  if(typeof window==='undefined')return 'ru'
  const requested=new URLSearchParams(location.search).get('lang')
  if(['ru','en'].includes(requested))return requested
  try{return JSON.parse(localStorage.getItem('raidpath:language'))==='en'?'en':'ru'}catch{return 'ru'}
}
export const english=activeLanguage()==='en'
if(typeof document!=='undefined')document.documentElement.lang=english?'en':'ru'

// Keep IDs, URLs, player notes and search aliases independent of the UI language.
export function translate(text){
  if(!text||typeof text!=='string')return text
  if(Object.hasOwn(translations,text))return translations[text]
  if(text.startsWith('Вход в '))return 'Entrance to '+text.slice(7)
  if(text.startsWith('Возможный лут · ')){
    const parts=text.split(' · ')[1].split(' и ещё ')
    return 'Loose loot · '+parts[0].split(' / ').map(translate).join(' / ')+(parts[1]?' + '+parts[1]+' more':'')
  }
  if(text.includes(' · '))return text.split(' · ').map(translate).join(' · ')
  return text
}
export const txt=text=>english?translate(text):text
const mechanisms={
  'Alarm Switch':'Выключатель сигнализации','Sealed Door':'Гермодверь',
  'Fire Trap Switch':'Выключатель огненной ловушки',
  'Toxic Pool Trap Switch':'Выключатель ловушки с токсичным бассейном',
  'Shotgun Trap Switch':'Выключатель ловушки с дробовиком',
  'Toxic Puddle Trap Switch':'Выключатель ловушки с токсичной лужей',
  'Steam Trap Switch':'Выключатель паровой ловушки'
}
export const accessLabel=(name,inEnglish=english)=>inEnglish?name:mechanisms[name]||name

export function localize(m){
  for(const q of m.quests){
    const original=q.name
    q.originalName=original
    q.aliases=[...new Set([...q.aliases,original,translate(original)])]
    if(!english)continue
    q.name=txt(original)
    q.trader=txt(q.trader)
    if(q.season)q.season=txt(q.season)
    if(q.chapters)q.chapters=q.chapters.map(txt)
    for(const p of q.points){
      if(p.tip)p.tip=p.tip.startsWith(p.name)?[txt(p.name),txt(p.tip.slice(p.name.length).trim())].filter(Boolean).join(' '):txt(p.tip.trim())
      p.name=txt(p.name)
      if(p.area)p.area=txt(p.area)
    }
  }
  if(!english)return
  m.name=txt(m.name)
  m.floors=m.floors.map(txt)
  m.short=m.short.map(txt)
  m.stairs=m.stairs.map(row=>row.map(txt))
  for(const p of m.exits){p.name=txt(p.name);p.tip=txt(p.tip)}
  for(const kind of ['keys','padlocks','switches','keySpawns']){
    if(!m[kind])continue
    m[kind]=m[kind].map(row=>{
      const translated=row.map(txt)
      translated.sourceName=row[0]
      return translated
    })
  }
}
