// Restore only the traversable strip where the terrain underneath a crossing
// is water, or the road continues beyond a flare checkpoint.
export function outdoorPassages(m,f,src){
  if(f!==m.main)return src
  const lane=(d,width)=>{
    const stroke=`<path d="${d}" stroke="white" fill="none" stroke-width="${width}" stroke-linejoin="round"/>`
    // Restore the road after the sniper overlay but before vehicles,
    // barricades and structural walls, in untransformed plan coordinates.
    const group=src.match(/<g transform="matrix\([^)]+\)">/)?.[0]
    const last=src.lastIndexOf('<path class="hazard"')
    if(!group||last<0)throw Error('Missing hazard layer: '+m.id)
    const at=src.indexOf('>',last)+1
    return src.slice(0,at)+'</g>'+stroke+group+src.slice(at)
  }
  // Signal areas are closed to through traffic. Keep only a terminal
  // approach down the track or road after the player has fired the flare.
  if(m.id==='customs')return lane('M502 326L565 248',3.2)
  if(m.id==='streets-of-tarkov')return lane('M508 330L551 336L572 341L586 339',2.8)
  if(m.id==='ground-zero')return lane('M103 155V135L104 131V102L102.7 97V85',2.5)
  // The pontoons reach the south-west corner of the island. Stay outside
  // the shack on the south apron, then follow the east pier to the extract.
  if(m.id==='lighthouse')return src.replace('</svg>','<path d="M863 406L869 400L871 397L876 393L884 383L880 380L879 375L881 373H890.5V356" stroke="white" fill="none" stroke-width="1.8" stroke-linejoin="round"/></svg>')
  // Power Line Passage (Flare). The exit requires a green flare. Keep the
  // hazard over the shoulders, with a single dead end on the asphalt.
  if(m.id==='woods')return lane('M132 848L92 839L34 820',4.2)
  return src
}
