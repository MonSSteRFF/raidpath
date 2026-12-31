import {missingFlights} from './missing-flights.mjs'
import {contour} from './contour.mjs'
// Build inert, floor-specific vector plans. Only path geometry is imported.
// Community geometry & attribution: see docs/maps.md. Output CC BY-NC-SA 4.0.
import fs from 'node:fs'
import sharp from 'sharp'
import {Resvg} from '@resvg/resvg-js'
import {maps} from '../public/catalog.js'
const aliases={'streets-of-tarkov':'streets',lab:'labs','the-labyrinth':'labyrinth'}
const decks={
  lighthouse:['ground','floor-2nd','floor-3rd','floor-4th','floor-5th','roof'],
  lab:['technical','ground','second-level'],
  interchange:['ground','floor-2nd','floor-3rd'],
  'end-of-the-line':['ground','depot-upper-level','terragroup-floor','residential-floor','medical-floor','upper-floor'],
  icebreaker:['engine-room','engine-room-upper','storage-security','ground','helipad','gym-canteen','accommodation-lower','accommodation-mid','accommodation-upper','officers-deck','stairs-blocked','bridge','bridge-roof']
}
// Register the geometry against quest zone coordinates in the API.
// Scale and origin are medians over matching landmark pairs. Interchange's
// local indoor groups also carry a separate 40-unit offset before rotation.
function projection(m){
  // Lay the ship out horizontally, stern on the left. Match project() in import.mjs.
  if(m.id==='icebreaker')return [0,-2,2,0,2,m.height-7.6]
  if(m.id==='interchange')return [0,-1.00029,.99748,0,1.18,1128.01]
  const [k,x,y]={
    lab:[3/.575,-86.73,17.61],factory:[4.033,24.57,34.36],customs:[1.00707,7.64,266.15],
    woods:[.95453,-36.515,-9.148],lighthouse:[1,.31,0],shoreline:[1.00027,16,279.48],
    reserve:[.71559,19.864,75.141],'streets-of-tarkov':[.9945,.504,0],
    'ground-zero':[.99735,70.28,.656],terminal:[1.0102,-43,-30],
    'the-labyrinth':[4/2.115,13.71,33.58],'end-of-the-line':[1,0,0]
  }[m.id]
  return [k,0,0,k,x,y]
}
// Layer order, fill, outline and thickness in drawing units.
const inks={
  ground:['#2c393a','#667675',.45], 'g-forest':['#253d32'],'g-earth':['#3a4039'],'g-sand':['#544e42'],
  'g-gravel':['#454845'],'g-dirt':['#464638'],'g-stone':['#414c4e'],'g-roaddirt':['#545248'],
  'g-asphalt':['#515d60','#718082',.2],'g-water':['#183b4b','#5b8291',.5],
  'g-rail':['#898780'],'g-tree':['#3f5b46'],tree:['#354d3c','#53674b',.15],rock:['#50564f','#81847a',.28],
  gbuilding:['#48585e','#9ba6a2',.32],fslab:['#455459','#87969c',.4],
  bridge:['#4b5a5f','#829092',.13],roadramp:['#52636a'],joint:['#98a5a9'],
  hazard:['#603d39','#c17a61',.45],boundary:['none','#a08f74',.5],
  low:['#54646a','#819094',.08],heap:['#464841','#707468',.08],
  struct:['#39474c','#899799',.11],barrier:['#655c49','#b5a57f',.17],
  pipe:['#675d4e','#9e8965',.1],pipeins:['#beb3a3'],veh:['#495255','#abbbbd',.14],
  railcar:['#655c50','#c2ac8f',.2],wagon:['#716352','#cfb597',.2],
  cont:['#5a666e','#afbdc1',.16],furn:['#354349','#869699',.09],
  bin:['#47564b','#8b9b8a',.15],obj:['#707c7f','#9ca7a7',.055],
  gfence:['#9c9d8e','#a6a99a',.14],gclosed:['#1b2428','#707875',.12],
  gwall:['#c3c4b8','#d3d9ce',.14],bwall:['#afbbb6','#d7ded6',.09],
  iwall:['#e0e1d3','#e5e9dd',.08],fwall:['#e0e1d3','#e5e9dd',.08],
  stair:['#417686','#a1def2',.16],stairstep:['#a4d5e0','#c8ebf3',.05],door:['#f5ba66','#ffcd88',.14]
}
// Quantize the survey's linear polygons. A precision of 1/20 drawing unit
// retains door gaps and step treads without shipping redundant decimals.
function compress(d){
  if(/[^MLZ0-9. ,\-]/.test(d))return d
  let out=''
  for(const p of d.split('M')){
    if(!p)continue
    let a=[],x0,y0
    for(const point of p.replace(/Z$/,'').split('L')){
      const [x,y]=point.split(/[ ,]/).map(q=>Math.round(Number(q)*20))
      if(!Number.isFinite(y))return d
      if(x===x0&&y===y0)continue
      a.push(x0==null?'M'+x+' '+y:y===y0?'h'+(x-x0):x===x0?'v'+(y-y0):'l'+(x-x0)+' '+(y-y0))
      x0=x;y0=y
    }
    if(a.length>=2)out+=a.join('')+(p.endsWith('Z')?'z':'')
  }
  return out
}
function extract(s,m){
  const paths=new Map()
  const firstGame=s.indexOf('class="tm-game"')
  for(const tag of s.matchAll(/<path\b[^>]*>/g)){
    const c=tag[0].includes('id="the_ground"')?'ground':tag[0].match(/class="tm-(?:p tm-p-)?([^" ]+)/)?.[1]
    if(!Object.hasOwn(inks,c))continue
    // On Boreas this is a background rectangle spanning the sea, not a building.
    if(m.id==='icebreaker'&&c==='gbuilding')continue
    const d=tag[0].match(/\sd="([^"]+)"/)?.[1]
    if(!d||/[^MmLlHhVvCcSsQqTtAaZz0-9., +\-e\n\r]/.test(d))continue
    // A compact canopy symbol for each surveyed tree, scaled by radius.
    if(c==='g-tree'){
      let crowns=''
      for(const [,sx,sy,sr] of d.matchAll(/M([.0-9-]+) ([.0-9-]+)a([.0-9]+)/g)){
        const x=Number(sx)+Number(sr),y=Number(sy)
        if(x<0||y<0||x>m.width*1.25||y>m.height*1.25)continue
        const r=Math.max(2,Math.round(Number(sr)*4))
        crowns+='M'+Math.round(x*2)+' '+Math.round(y*2-r)+'l'+r+' '+r+'-'+r+' '+r+'-'+r+'-'+r+'z'
      }
      if(crowns){
        if(!paths.has(c))paths.set(c,[])
        paths.get(c).push(`<path class="g-tree" fill="#435e4b" stroke="#68816a" stroke-width=".34" transform="scale(.5)" d="${crowns}"/>`)
      }
      continue
    }
    const line=compress(d)
    if(!line)continue
    const attrs=[]
    if(m.id==='interchange'&&firstGame>=0&&tag.index>firstGame)attrs.push('translate(-40 -40)')
    if(line!==d)attrs.push('scale(.05)')
    const [fill,stroke,width]=inks[c]
    const path=`<path class="${c}" fill="${fill}"${stroke?' stroke="'+stroke+'" stroke-width="'+(width*(line===d?1:20))+'"':''}${attrs.length?' transform="'+attrs.join(' ')+'"':''} d="${line}"/>`
    if(!paths.has(c))paths.set(c,[])
    paths.get(c).push(path)
  }
  return Object.keys(inks).flatMap(k=>paths.get(k)||[]).join('\n')
}
// Trace the outer deck and its cut-outs where no floor slab is supplied.
function wrap(m,s){return `<svg xmlns="http://www.w3.org/2000/svg" width="${m.width}" height="${m.height}" viewBox="0 0 ${m.width} ${m.height}" fill-rule="evenodd" stroke-linejoin="round">${s}</svg>`}
// Three small levels have no interior polygons in the vector survey.
// Trace the contours of their higher-resolution floor tiles, including the
// dark structural edges and the lighter fixtures, without embedding a bitmap.
async function traceTiles(m,f,accent=false){
  const prefix=m.art[f]+'_5_',tiles=fs.readdirSync('tools/data/tiles').filter(s=>s.startsWith(prefix))
  if(!tiles.length)throw Error('Missing floor tiles for '+prefix)
  const paths=[]
  for(const name of tiles){
    const [x,y]=name.slice(prefix.length,-4).split('_').map(Number)
    const rgba=await sharp('tools/data/tiles/'+name).ensureAlpha().blur(1).raw().toBuffer()
    for(const [cls,threshold,fill] of (accent?[['detail',51,'#546269'],['fixture',81,'#7c8987']]:[['deck',0,'#2d373e'],['detail',36,'#45545a'],['feature',65,'#5e6c6d'],['fixture',91,'#87938d']])){
      const mask=Buffer.alloc(256*256)
      for(let i=0;i<mask.length;i++)mask[i]=+(rgba[4*i+3]>95&&rgba[4*i]+rgba[4*i+1]+rgba[4*i+2]>=3*threshold)
      const d=contour(mask,256,256)
      if(d)paths.push(`<path class="${cls}" fill="${fill}" transform="translate(${x*256} ${y*256})" d="${d}"/>`)
    }
  }
  return `<g transform="scale(${m.width/8192})">${paths.join('\n')}</g>`
}
async function slab(m,f,body){
  if(!body)return traceTiles(m,f)
  const scale=m.id==='lighthouse'||m.id==='woods'?1:m.units>=3?2:3,w=m.width*scale,h=m.height*scale
  const slab=(d,color,layer)=>d?`<path class="${layer}" transform="scale(${1/scale})" fill="${color}" d="${d}"/>`:''
  if(m.art[f]&&m.id!=='icebreaker'&&m.id!=='lab'&&m.id!=='interchange'&&m.id!=='end-of-the-line'){
    let img=sharp('public/assets/'+m.art[f]+'.webp').ensureAlpha()
    if(m.id==='shoreline')img=img.resize(1560*scale,1033*scale,{fit:'fill'}).extend({left:16*scale,top:279*scale,right:24*scale,bottom:288*scale,background:'#00000000'})
    else img=img.resize(w,h,{fit:'fill'})
    const rgba=await img.raw().toBuffer(),floor=Buffer.alloc(w*h)
    for(let i=0;i<w*h;i++){
      floor[i]=+(rgba[4*i+3]>130)
    }
    const base=slab(contour(floor,w,h),'#435258','deck')
    if(m.id==='reserve'&&f>=2)return base+await traceTiles(m,f,true)
    if(m.id!=='streets-of-tarkov'||f!==0)return base
    // The underground footprint omits several cellars. Include those whose
    // walls and fixtures are present in the detailed survey.
    const extra=new Resvg(wrap(m,body),{fitTo:{mode:'zoom',value:scale}}).render()
    const a=await sharp(extra.pixels,{raw:{width:w,height:h,channels:4}}).extractChannel(3).blur(scale*1.1).threshold(9).raw().toBuffer()
    return base+slab(contour(a,w,h),'#435258','deck')
  }
  if(m.id==='interchange')return ''
  const img=new Resvg(wrap(m,body),{fitTo:{mode:'zoom',value:scale}}).render()
  const alpha=await sharp(img.pixels,{raw:{width:w,height:h,channels:4}}).extractChannel(3).blur(scale*m.units*(m.id==='lighthouse'?1.5:.7)).threshold(m.id==='lighthouse'?4:11).raw().toBuffer()
  return slab(contour(alpha,w,h),'#39484d','deck')
}
// Upper views only contain the landing in the survey. Carry the treads up
// at the same world coordinates, without adding walkable floor in the void.
function projectFlights(source,matrix,flights,id='flights'){
  const clip=flights.map(([x,y,w,h])=>`<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')
  const stairs=source.match(/<path class="stair(?:step)?"[^>]*>/g).join('').replaceAll('class="stair','class="flight')
  return `<defs><clipPath id="${id}">${clip}</clipPath></defs><g clip-path="url(#${id})"><g transform="matrix(${matrix.join(' ')})">${stairs}</g></g>`
}
function labUpperFlights(ground,matrix){
  return projectFlights(ground,matrix,[
    [205,101,18,21],[205,235,19,20],[420,109,20,17],
    [278.5,95,8,13],[358,95,8,13],
    [243,146,10,31],[393,146,10,31],[243,215,10,31],[393,215,10,31],
    [99,305,20,18],[99,398,20,18],[199,294,12,31],[198,398,13,31],
    [433,294,13,31],[433,398,13,31],[512,320,10,15],[512,386,10,17],
    [348,451,10,15],[495,522,13,9],[493,239,13,16]
  ])
}
// The upper survey includes the doors but drops the adjoining walls by
// Security. Match the room outlines in Labs.svg to the surveyed thresholds.
// Each piece is solid geometry so the routing mask uses the same gaps.
function labSecurityWalls(){
  const walls=[
    // West washroom, shared wall with Security and the inner/outer doors.
    'M404 65H423.6V124.5H422.4V66.2H405.2V124.2H404Z',
    'M405 105.8H417.25V107.1H405Z M420.15 105.8H423V107.1H420.15Z',
    'M404.4 123.9H417.25V125.1H404.4Z M420.15 123.9H423.8V125.1H420.15Z',
    // East washroom. Leave the stair landing between the two rooms free.
    'M439 65H458.5V124.8H457.3V66.2H440.2V124.8H439Z',
    'M440 105.8H451.95V107.1H440Z M454.6 105.8H458V107.1H454.6Z',
    'M438 124.1H451.95V125.35H438Z M454.6 124.1H458V125.35H454.6Z',
    // East service corridor, including the north wall of the cafeteria.
    'M469.5 124.5H498.5V125.8H469.5Z M466.1 148.7H498.5V150H466.1Z',
    'M469.5 149H470.7V175H469.5Z',
  ]
  const ink=walls.map(d=>`<path class="fwall" fill="#e0e1d3" d="${d}"/>`).join('')
  // Glazed partition along the west side of the cafeteria.
  return ink+'<path class="fwall" fill="#a8d1d9" d="M414.3 148.4H425.5V149.7H415.4V212H414.3Z"/>'
}
function labSharedFlights(floor){
  // Reconstruct the run between the surveyed ends of split flights.
  // These are visual layers, never additional walkable slabs.
  const runs=floor===0?[]:[
    [344,498,8,11,5],
    [279.5,107,5.75,17,14],[358.875,107,6,17,14],
    [296.5,302.75,9,27,17],[343.25,302.75,9,27,17],
    [296.5,393,9,27,17],[343.25,393,9,27,17],
    [496.75,514.5,9,14.75,9]
  ]
  runs.push([100,533,8,11,5])
  return runs.map(([x,y,w,h,n])=>{
    const steps=Array.from({length:n},(_,i)=>'M0 '+((i+1)*h/(n+1)).toFixed(2)+'H'+w).join('')
    return `<g transform="translate(${x} ${y})"><path class="flight" d="M0 0h${w}v${h}H0Z" fill="#417686" stroke="#a1def2" stroke-width=".65"/><path class="flightstep" d="${steps}" stroke="#c8ebf3" stroke-width=".5"/></g>`
  }).join('')
}
for(const m of Object.values(maps)){
  if(process.argv.length>2&&!process.argv.includes(m.id))continue
  let s=fs.readFileSync('tools/data/pro-'+(aliases[m.id]||m.id)+'.svg','utf8')
  if(!s.trim().endsWith('</svg>'))throw Error('Incomplete file for '+m.id)
  s=s.replace(/<g class="tm-plans">[\s\S]*?<!--\/tm-plans-->/g,'')
  const matrix=projection(m)
  const parts=s.split(/<g [^>]*data-floor="([^"]+)"[^>]*>/)
  const names=decks[m.id]||m.floors.map((_,f)=>f<m.main?({reserve:'bunkers','ground-zero':'garage',factory:'tunnels'}[m.id]||'underground'):['ground','floor-2nd','floor-3rd','floor-4th','floor-5th'][f-m.main])
  for(const [f,k] of names.entries()){
    const src=parts[parts.indexOf(k)+1]
    const path=parts.includes(k)?extract(src,m):''
    let body=path?`<g transform="matrix(${matrix.join(' ')})">${path}</g>`:''
    if(k!=='ground')body=await slab(m,f,body)+body
    // South doorway between the cafeteria and the east service passage.
    if(m.id==='lab'&&f===2)body+='<path class="door" fill="#ffca78" d="M509.3 257h1.7v7h-1.7Z"/>'
    const source=level=>extract(parts[parts.indexOf(level)+1],m)
    // Project the same treads onto the adjoining plan. The flight class
    // stays separate from the geometry used to infer walkable cells.
    const extra=missingFlights[m.id]?.[f]??[]
    for(const level of new Set(extra.map(row=>row[0]))){
      const windows=extra.filter(row=>row[0]===level).map(row=>row.slice(1))
      body+=projectFlights(source(names[level]),matrix,windows,'from-'+level)
    }
    if(m.id==='lab'){
      if(f===0)body+=projectFlights(source('ground'),matrix,[[349.5,509,8,12.5]])
      if(f===1)body+=projectFlights(source('technical'),matrix,[[185,68,8,12]])
      if(f===2)body+=labSecurityWalls()+labUpperFlights(source('ground'),matrix)
      body+=labSharedFlights(f)
    }
    // Building 2 at water treatment, above the south steps.
    if(m.id==='lighthouse'&&!f)body+='<path class="door" fill="#f5ba66" stroke="#ffcd88" stroke-width=".14" d="M621.8 269.8h2.5v1.6h-2.5Z"/>'
    // Make the edges of the narrow lake pier visible on either side
    // of the route line, including the connector to the floating walkway.
    if(m.id==='lighthouse'&&!f){
      const pier='M890.5 368V356 M879.5 373L879 378L880 380'
      body+='<path class="pier" fill="none" stroke="#a4b3b6" stroke-width="2.1" d="'+pier+'"/><path class="pier" fill="none" stroke="#596b70" stroke-width="1.7" d="'+pier+'"/>'
    }
    if(!body)throw Error('No geometry for '+m.id+' '+k)
    const file=wrap(m,'<!-- Geometry adapted from Tarkov Map Pro and tarkov.dev, CC BY-NC-SA 4.0. See docs/maps.md -->\n'+body)
    fs.writeFileSync(`public/assets/plan-${m.id}-${f}.svg`,file)
    console.log(m.id,k,Math.round(file.length/1000),'kB',path?'':'contour')
  }
}
