// The first profile owns the original unprefixed progress. No bulk rewrite
// on upgrade, including for a player who never opens Settings.
export const owned=key=>/^(?:(?:season|pvp)\/)?(?:[a-z0-9-]+-(?:selection|done|counts|waypoints)|questUndo|season-2|landscapeDecks|mergedGroundZero|mergedFactory|campaign|profileMode)$/.test(key)
const registry='raidpath:profiles'
export function profiles(storage=localStorage){
  const saved=JSON.parse(storage.getItem(registry)||'null')
  if(saved?.list?.some(p=>p.id===saved.active))return saved
  return {active:'original',list:[{id:'original',name:''}]}
}

export function namespace(id,key){
  return 'raidpath:'+(id!=='original'&&owned(key)?'p:'+id+':':'')+key
}

export function updateProfiles(action,value,storage=localStorage){
  const state=profiles(storage)
  const {active,list}=state
  const name=value?.trim().slice(0,48)
  if(action==='create'&&name){
    state.active=crypto.randomUUID()
    list.push({id:state.active,name})
  }else if(action==='rename'&&name){
    list.find(p=>p.id===active).name=name
  }else if(action==='select'&&list.some(p=>p.id===value)){
    state.active=value
  }else if(action==='delete'&&list.length>1){
    state.list=list.filter(p=>p.id!==active)
    state.active=state.list[0].id
  }else return state
  storage.setItem(registry,JSON.stringify(state))
  if(action==='delete'){
    const prefix=active==='original'?'raidpath:':'raidpath:p:'+active+':'
    for(let i=storage.length-1;i>=0;i--){
      const key=storage.key(i)
      if(!key.startsWith(prefix))continue
      const part=key.slice(prefix.length)
      if(owned(part)&&!part.includes(':'))storage.removeItem(key)
    }
  }
  return state
}

export function exportProfile(id,storage=localStorage){
  const name=profiles(storage).list.find(p=>p.id===id)?.name||''
  const prefix=namespace(id,'campaign').slice(0,-'campaign'.length)
  const records={}
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i)
    if(key.startsWith(prefix)&&owned(key.slice(prefix.length)))records[key.slice(prefix.length)]=JSON.parse(storage.getItem(key))
  }
  return {format:'raidpath-profile',version:1,name,records}
}

function validateProgress(state){
  const record=obj=>obj&&typeof obj==='object'&&!Array.isArray(obj)
  const reject=()=>{throw Error('Invalid campaign data')}
  if('prestige' in state&&(!Number.isInteger(state.prestige)||state.prestige<0||state.prestige>6))reject()
  for(const field of ['traders','progress','items','history','questFilters','variables','conditions']){
    if(field in state&&!record(state[field]))reject()
  }
  for(const p of Object.values(state.progress||{})){
    if(!record(p)||!record(p.counts)||!Object.values(p.counts).every(n=>Number.isSafeInteger(n)&&n>=0))reject()
  }
  for(const h of Object.values(state.history||{})){
    if(!record(h)||!record(h.entries)||!record(h.reserved)||!Array.isArray(h.points)||!Array.isArray(h.removed))reject()
  }
  const items=state.items||{}
  for(const field of ['stock','reserved','levels','paid','filters']){
    if(field in items&&!record(items[field]))reject()
  }
  for(const stock of [items.stock||{},...Object.values(items.reserved||{})]){
    if(!record(stock))reject()
    for(const values of Object.values(stock)){
      if(!Array.isArray(values)||values.length!==2||!values.every(v=>Number.isSafeInteger(v)&&v>=0)||values[1]>values[0])reject()
    }
  }
}

export function parseBackup(text){
  const obj=JSON.parse(text,(key,value)=>{
    if(['__proto__','constructor','prototype'].includes(key))throw Error('Invalid field')
    return value
  })
  if(obj?.format!=='raidpath-profile'||obj.version!==1||typeof obj.name!=='string'||!obj.records||Array.isArray(obj.records)||typeof obj.records!=='object')throw Error('Invalid profile')
  for(const [key,value] of Object.entries(obj.records)){
    if(!owned(key))throw Error('Unexpected profile field')
    if(key==='profileMode'){
      if(!['pve','pvp','season'].includes(value))throw Error('Invalid mode')
    }else if(/-(selection|done|waypoints)$/.test(key)){
      if(!Array.isArray(value)||!value.every(v=>typeof v==='string'))throw Error('Invalid list')
    }else if(!/mergedGroundZero|mergedFactory|landscapeDecks/.test(key)){
      if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid data')
      if(key.endsWith('campaign'))validateProgress(value)
    }
  }
  return obj
}

export function importProfile(backup,title,storage=localStorage){
  const state=profiles(storage),id=crypto.randomUUID()
  let name=title.trim().slice(0,40)||'RaidPath'
  const base=name
  for(let i=2;state.list.some(p=>p.name.toLowerCase()===name.toLowerCase());i++)name=base+' '+i
  const written=[]
  try{
    for(const [key,value] of Object.entries(parseBackup(JSON.stringify(backup)).records)){
      const dest=namespace(id,key)
      storage.setItem(dest,JSON.stringify(value))
      written.push(dest)
    }
    storage.setItem(registry,JSON.stringify({active:id,list:[...state.list,{id,name}]}))
    return id
  }catch(e){
    for(const key of written)storage.removeItem(key)
    throw e
  }
}
