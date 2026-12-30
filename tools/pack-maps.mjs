import fs from 'node:fs'
import sharp from 'sharp'
import {Resvg} from '@resvg/resvg-js'
const dir='tools/data/tiles/'
const out='public/assets/'
const list=fs.readdirSync(dir)
const selected=process.argv.slice(2)
for(const name of new Set(list.map(s=>s.replace(/_\d+_\d+_\d+.png$/,'')))){
  if(selected.length&&!selected.includes(name))continue
  const path=out+name+'.webp'
  const n=name.startsWith('icebreaker')?4:8
  const width=name.startsWith('icebreaker')?1:n
  const parts=[]
  for(let x=0;x<width;x++)for(let y=0;y<n;y++){
    const input=dir+[name,Math.log2(n),x,y].join('_')+'.png'
    if(fs.existsSync(input))parts.push({input,left:x*256,top:y*256})
  }
  if(parts.length!==width*n && !(name==='terminal_satellite' && parts.length===56 && parts.every(p=>p.left<1792))){console.log('missing',name,width*n-parts.length);continue}
  if(!fs.existsSync(path))await sharp({create:{width:width*256,height:n*256,channels:4,background:'#00000000'}})
    .composite(parts).webp({quality:90,effort:4}).toFile(path)
  if(/1st|_main|satellite|infirmary/.test(name))await sharp(path).resize(440).flatten({background:'#16191b'}).png().toFile('tmp/'+name+'.png')
}
// Keep each community floor separate. SVG styles are scoped by the rasterizer.
for (const name of ['StreetsOfTarkov','Lighthouse','Shoreline']){
  const svg=fs.readFileSync('tools/data/'+name+'.svg','utf8')
  const ids=[...svg.matchAll(/<g\s+[^>]*?id="([^"]+)"/g)].map(g=>g[1]).filter(x=>/^(Ground_Level|Underground_Level|\w+_Floor)$/.test(x))
  console.log(name,ids)
  for(const id of ids){
    const path=out+name+'_'+id+'.webp'
    if(fs.existsSync(path))continue
    let filtered=svg
    for(const k of ids)if(k!==id)filtered=filtered.replace('id="'+k+'"','id="'+k+'" display="none"')
    const data=new Resvg(filtered,{fitTo:{mode:'width',value:name==='Lighthouse'?2250:3200}}).render().asPng()
    await sharp(data).webp({quality:92}).toFile(path)
  }
}
