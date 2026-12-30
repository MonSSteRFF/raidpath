import fs from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { maps } from '../public/catalog.js'

// Rasterize the community's floor polygons, excluding labels, arrows and drop shadows.
// All horizontal links below require line of sight on one walkable component.
function mask(m, floor, scale) {
  const lab=m.id==='lab'
  let svg=fs.readFileSync('public/assets/'+(lab?'Labs':'Interchange')+'.svg','utf8')
  const layer=(id)=>svg.split('<g id="'+id+'"')[1].split('\n  </g>')[0].replace(/^[^>]+>/,'')
  if(lab){
    const paths=layer(['Technical_Level','First_Level','Second_Level'][floor])
    svg=paths.replace(/<g id="(Arrows|Details)"[^>]*>[\s\S]*?<\/g>/g,'')
  }else{
    const paths=layer(['Ground_Level','First_Floor','Second_Floor'][floor])
    svg='<g transform="translate(0 1128) rotate(-90)">'+paths
      .replace(/<g id="(Ramps|Ramps-1|Ramps-2|Powerlines|Powerline_Towers|Train_Tracks|Roads|Gravel|Rocks)" /g,'<g display="none" ')
      .replace(/class="shadow building"/g,'class="building"')+'</g>'
    svg='<style>.land,.cement,.floor{fill:white}.fence,.map_border{fill:none;stroke:black;stroke-width:1.55}</style>'+svg
  }
  // Bridge the 1–2px outlines across door symbols on the original diagram.
  if(lab&&floor===2) svg+='<path stroke="white" stroke-width="5" d="M322 300v11 M322 444v11 M329 478h11 M515 497v25 M448 446v10 M376 446v10 M478 345h17 M478 370h17 M190 444v10 M225 258v12 M420 258v12"/>'
  const w=m.width*scale,h=m.height*scale
  const pixels=new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+m.width+' '+m.height+'">'+svg+'</svg>',{background:'black'}).render().pixels
  const walk=new Uint8Array(w*h)
  for(let i=0;i<walk.length;i++) walk[i]=Number((lab?Math.max(pixels[i*4],pixels[i*4+2])>54:pixels[i*4]>134) && i>w && i<w*(h-1) && i%w>1 && i%w<w-2)
  // Ignore dust and isolated rooms. Several separate lab basement corridors have their own stairs.
  const queue=new Int32Array(w*h)
  for(let i=0;i<walk.length;i++)if(walk[i]===1){
    let n=1
    queue[0]=i
    walk[i]=2
    for(let j=0;j<n;j++){
      const v=queue[j]
      for(const z of [v-1,v+1,v-w,v+w])if(walk[z]===1){walk[z]=2;queue[n++]=z}
    }
    if(n<(lab?1100:900*scale**2))for(let j=0;j<n;j++)walk[queue[j]]=0
  }
  return {walk,w,h}
}
function build(m) {
  const nodes=[], edges=[], ids={}, landings=[]
  for(let f=0;f<=2;f++){
    const scale=m.id==='interchange' && f?2:1
    const {w,h,walk}=mask(m,f,scale)
    const start=nodes.length
    const used=new Map()
    const add=(x,y)=>{
      if(!used.has(x+y*w)){
        used.set(x+y*w,nodes.length)
        nodes.push([x/scale,y/scale,f])
      }
      return used.get(x+y*w)
    }
    function snap(x,y,tag){
      x*=scale;y*=scale
      let nearest,dist=Infinity
      for(let d=0;d<=85*scale&&d<=dist;d++){
        for(let i=-d;i<=d;i++)for(let [u,v] of [[x+i,y-d],[x+i,y+d],[x-d,y+i],[x+d,y+i]]){
          if(walk[u+v*w]&&u>=0&&u<w&&Math.hypot(u-x,v-y)<dist){
            nearest=[u,v];dist=Math.hypot(u-x,v-y)
          }
        }
      }
      if(!nearest)throw new Error(tag+' outside')
      if(dist>3*scale)console.log('snap',m.id,f,tag,x/scale,y/scale,nearest.map(a=>a/scale),Math.round(dist/scale))
      return add(...nearest)
    }
    for(let p of [...m.quests.flatMap(q=>q.points),...m.exits])if(p.floor===f&&!p.id.startsWith('obj-')&&!p.id.startsWith('exit-')){
      // Reuse existing passage nodes for new stops so old start links stay valid.
      if(p.transit||p.limit&&p.id!=='camp')continue
      ids[p.id]=snap(p.x,p.y,p.id)
      if(p.alternative)ids[p.id+'-alt']=snap(...p.alternative,p.id+'-alt')
    }
    m.stairs.forEach(([a,x,y,b,u,v],i)=>{
      const pair=landings[i]??=[]
      if(a===f)pair[0]=snap(x,y,'up '+i)
      if(b===f)pair[1]=snap(u,v,'down '+i)
    })
    // Corners and intermediate waypoints for long hallways and open ground.
    const spacing=(f===0&&m.id==='interchange'?30:22)*scale
    const sampled=new Set()
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
      const i=x+y*w
      if(!walk[i]||!walk[i+1]||!walk[i-1]||!walk[i-w]||!walk[i+w])continue
      if(x%spacing===0&&y%spacing===0)add(x,y)
      if(!walk[i+w+1]||!walk[i+w-1]||!walk[i-w-1]||!walk[i-w+1]){
        const granularity=f===0&&m.id==='interchange'?5:2
        const bucket=(x/ granularity|0)+(y/granularity|0)*w
        if(!sampled.has(bucket)){add(x,y);sampled.add(bucket)}
      }
    }
    const clear=(x,y,dx,dy)=>{
      const n=Math.max(Math.abs(dx),Math.abs(dy))
      let a=x,b=y
      for(let i=1;i<=n;i++){
        const c=x+Math.round(i*dx/n),d=y+Math.round(i*dy/n)
        if(!walk[c+w*d]||(!walk[c+w*b]&&!walk[a+w*d]))return false
        a=c;b=d
      }
      return true
    }
    for(let i=start;i<nodes.length;i++){
      const [x,y]=nodes[i]
      for(let j=start;j<i;j++){
        const dx=nodes[j][0]-x,dy=nodes[j][1]-y
        if(dx*dx+dy*dy<=145**2 && clear(x*scale,y*scale,dx*scale,dy*scale))edges.push([j,i])
      }
    }
  }
  for(const [i,[a,b]] of landings.entries())edges.push([a,b,i])
  const visited=new Set([Object.values(ids)[0]])
  for(let count=0;count!==visited.size;){
    count=visited.size
    for(const [a,b] of edges)if(visited.has(a)||visited.has(b)){visited.add(a);visited.add(b)}
  }
  for(const p of [...m.quests.flatMap(q=>q.points),...m.exits])if(!p.unlocated&&!p.id.startsWith('obj-')&&!p.id.startsWith('exit-')&&!(p.id in ids)){
    ids[p.id]=nodes.findIndex(([x,y,f])=>x===p.x&&y===p.y&&f===p.floor)
  }
  const missing=Object.entries(ids).filter(([,n])=>!visited.has(n))
  if(missing.length)throw Error('Disconnected points on '+m.name+' '+JSON.stringify(missing))
  console.log(m.name,nodes.length,'nodes,',edges.length,'edges')
  for(const [i,pair] of landings.entries())if(!visited.has(pair[0]))console.log('Missing stairs',i)
  const map=new Map([...visited].sort((a,b)=>a-b).map((id,i)=>[id,i]))
  fs.writeFileSync('public/assets/'+m.id+'.graph.json',JSON.stringify({
    nodes:[...map.keys()].map(id=>nodes[id]),
    edges:edges.filter(([a])=>map.has(a)).map(([a,b,s])=>s===undefined?[map.get(a),map.get(b)]:[map.get(a),map.get(b),s]),
    ids:Object.fromEntries(Object.entries(ids).map(([k,v])=>[k,map.get(v)]))
  }))
}
for(const m of [maps.lab,maps.interchange])build(m)
