import {trace} from './passages.js'

// Only cells containing both open floor and an obstacle need finer checks.
// Decode them on first use of a floor. A cell record is a delta from the
// previous cell index (base 128), followed by an n × n obstacle bitset.
export function fineSight(survey){
  if(!survey.detail)return ()=>true
  const {w,h,detail:{n,width,height,floors}}=survey
  const cache=[],stride=Math.ceil(n*n/8),sx=w*n/width,sy=h*n/height
  function decode(f){
    const bytes=atob(floors[f]),offsets=new Map()
    let k=0,pos=0
    while(pos<bytes.length){
      let byte,shift=0
      do{
        byte=bytes.charCodeAt(pos++)
        k+=(byte&127)<<shift
        shift+=7
      }while(byte&128)
      offsets.set(k,pos)
      pos+=stride
    }
    return (x,y)=>{
      if(x<0||y<0||x>=w*n||y>=h*n)return false
      const start=offsets.get(Math.floor(y/n)*w+Math.floor(x/n))
      if(start===undefined)return true
      const bit=(y%n)*n+x%n
      return !(bytes.charCodeAt(start+(bit>>3))&(1<<(bit&7)))
    }
  }
  return ([x,y],[u,v],f)=>{
    const open=cache[f]??=decode(f)
    const a=Math.floor(x*sx),b=Math.floor(y*sy)
    return open(a,b)&&trace(a,b,Math.floor(u*sx),Math.floor(v*sy),
      (x,y,i,j)=>open(i,j)&&(i===x||j===y||open(i,y)&&open(x,j)))
  }
}

// The survey's sub-cell paths keep narrow entrances at the actual door,
// rather than opening an entire wall to connect two nearby rooms.
export function linkPortals({survey,index,nodes,adj,link,units}){
  const area=survey.w*survey.h
  for(const [floor,paths] of (survey.portals??[]).entries()){
    for(const [start,end,...points] of paths){
      let from=index[floor*area+start]
      const to=index[floor*area+end]
      if(from<0||to<0)continue
      for(let i=0;i<=points.length;i+=2){
        let next=to
        if(i<points.length){
          next=nodes.push([points[i],points[i+1],floor])-1
          adj.push([])
        }
        const [x,y]=nodes[from],[u,v]=nodes[next]
        link(from,next,Math.hypot(u-x,v-y)/units)
        from=next
      }
    }
  }
}
