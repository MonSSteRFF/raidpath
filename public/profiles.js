// The first profile owns the original unprefixed progress. No bulk rewrite
// on upgrade, including for a player who never opens Settings.
const owned=key=>/-(selection|done|counts|waypoints)$/.test(key)||['questUndo','season-2','landscapeDecks','mergedGroundZero','mergedFactory'].includes(key)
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
