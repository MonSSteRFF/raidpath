// Coordinates belong to the map, never to the screen or a particular graph build.
export const maxWaypoints=48

// Old Woods links may refer to the former watchtower overlay.
export const savedFloor=(map,floor)=>map.id==='woods'&&floor===1?0:floor

export function nearestPassage(graph,x,y,floor){
  if(graph.estimated){
    if(x<0||y<0||x>graph.width||y>graph.height||!graph.floors[floor])return null
    const id=graph.grid?.snap({x,y,floor})
    if(id==null||id<0)return null
    const [u,v]=graph.grid.nodes[id]
    return {node:graph.nodes.push([Math.round(x),Math.round(y),floor])-1,distance:Math.hypot(u-x,v-y)}
  }
  let distance=Infinity,node,visible,reach=32
  graph.nodes.forEach(([u,v,f],i)=>{
    if(f!==floor)return
    const d=Math.hypot(u-x,v-y)
    if(d<distance){distance=d;node=i}
    if(d<reach&&graph.clear?.([x,y],[u,v],floor)){visible=i;reach=d}
  })
  if(visible!=null)return {node:visible,distance:reach}
  return distance<=32?{node,distance}:null
}

export function defaultFloor(map,x,y){
  return map.id==='interchange'&&(x<138||y<260||x>705||y>584)?0:map.main
}

export function encodePoint(p){
  return [p.x,p.y,p.floor,Number(p.finished),p.name].join(',')
}

export function decodePoints(data,map,graph){
  if(!Array.isArray(data))return []
  const result=[]
  for(const entry of data.slice(0,maxWaypoints)){
    if(typeof entry!=='string')continue
    const match=/^(\d{1,4}),(\d{1,4}),(\d{1,2}),([01]),(.{1,48})$/u.exec(entry)
    if(!match)continue
    const [,u,v,z,completed,label]=match
    const x=Number(u),y=Number(v),floor=savedFloor(map,Number(z)),name=label.trim()
    if(!name||!map.floors[floor]||x>map.width||y>map.height)continue
    const snap=nearestPassage(graph,x,y,floor)
    if(!snap)continue
    result.push({custom:true,id:'via-'+result.length,x,y,floor,name,finished:completed==='1',...snap})
  }
  return result
}

export function escapeText(text){
  return text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
