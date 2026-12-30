export const $=s=>document.querySelector(s)
export const icon=(name,size=18)=>'<svg aria-hidden="true" class="icon" width="'+size+'" height="'+size+'"><use href="./assets/icons.svg#'+name+'"/></svg>'
export const check=on=>'<span class="check '+(on?'checked':'')+'">'+(on?icon('check',15):'')+'</span>'
export const plural=(n,one,few,many)=>n+' '+(n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many)
export const goals=n=>plural(n,'цель','цели','целей')
export function questProgress(q,done,counts){
  const first=q.points[0]
  return q.points.length===1&&first.limit?[counts[first.id],first.limit]:[q.points.filter(p=>done.has(p.id)).length,q.points.length]
}
export const countQuests=n=>plural(n,'квест','квеста','квестов')
export function get(key,initial){
  try{return JSON.parse(localStorage.getItem('raidpath:'+key))??initial}catch{return initial}
}
export function set(key,value){
  try{localStorage.setItem('raidpath:'+key,JSON.stringify(value))}catch{notify('Браузер не разрешил сохранить настройки')}
}
let timer
export function notify(s){
  const t=$('#toast')
  t.textContent=s;t.classList.add('visible')
  clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('visible'),2700)
}
export const floorLabel=(m,p)=>p.unlocated?'Без точки':p.floor===0&&m.id==='interchange'?
  (p.x<138||p.y<258||p.x>705||p.y>582?'Улица':'Паркинг'):m.floors[p.floor]
export const closeButton='<button class="minimal" data-action="close" aria-label="Закрыть">'+icon('x',20)+'</button>'
export function showModal(title,body){
  const el=$('#dialog')
  el.innerHTML='<div class="flex between"><h2>'+title+'</h2>'+closeButton+'</div>'+body
  el.showModal()
}
export function counter(p,counts,skipped){
  if(!p.limit)return ''
  const n=counts[p.id]||0
  const button=(action,label,i,disabled)=>`<button class="minimal" data-action="${action}" data-id="${p.id}" aria-label="${label}" ${disabled?'disabled':''}>${icon(i,16)}</button>`
  return `<div class="combat"><div class="flex">
    ${button('minusKill','Уменьшить счётчик','minus',n===0)}
    <output>${n} / ${p.limit}</output>
    ${button('plusKill','Увеличить счётчик','plus',n>=p.limit)}
    ${p.oneRaid?button('resetKill','Сбросить счётчик рейда','rotate-ccw',!n):''}
    ${skipped&&!p.unlocated&&n<p.limit?`<button class="link" data-action="skip" data-id="${p.id}">${skipped.has(p.id)?'Вернуть в маршрут':'Пропустить в рейде'}</button>`:''}
  </div></div>`
}
