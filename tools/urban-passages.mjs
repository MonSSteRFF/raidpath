export function urbanPassages(m,f,src){
  if(m.id==='factory'&&f===1){
    // The yard slab stops short of the gate. Fill only up to the open
    // leaves and connect the yard via the ground-floor office window.
    return src.replace('</svg>','<path d="M29 245.5H39 M112 284H121" stroke="white" stroke-width="3.5"/></svg>')
  }
  // Fill the Concordia rooms under the walls, leaving both courtyards
  // and the lift shaft empty.
  if(m.id!=='streets-of-tarkov'||f!==2)return src
  const deck='M56.9 698.5H69.6V693.4H67.4V689.6H72.1V698.5H85.3V689.6H114.9V692.5H121.4V698.5H127.8V700.8H104V709.5H92.6V700.8H88.3V709.5H81.1V700.8H56.9Z'
  return src.replace(/<path class="deck"[^>]+>/,shape=>shape+'<path d="'+deck+'" fill="white"/>')
}
