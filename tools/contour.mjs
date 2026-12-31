// Use four-connected pixel edges, keeping holes with the even-odd rule.
export function contour(buf,w,h){
  const N=w+1,edges=new Map()
  function edge(a,b){if(!edges.has(a))edges.set(a,[]);edges.get(a).push(b)}
  for(let i=0;i<buf.length;i++)if(buf[i]){
    const x=i%w,y=Math.floor(i/w),k=i+y
    if(!buf[i-w])edge(k,k+1)
    if(x===w-1||!buf[i+1])edge(k+1,k+N+1)
    if(!buf[i+w])edge(k+N+1,k+N)
    if(!x||!buf[i-1])edge(k+N,k)
  }
  let d=''
  for(const start of edges.keys()){
    let p=start,line='',prev=0,len=0,steps=0
    const flush=()=>{if(len)line+=(Math.abs(prev)===N?'v':'h')+Math.sign(prev)*len}
    do{
      const a=edges.get(p),q=a.pop()
      if(!a.length)edges.delete(p)
      if(q-p!==prev){flush();prev=q-p;len=0}
      len++;steps++;p=q
    }while(p!==start)
    flush()
    if(steps>10)d+='M'+start%N+' '+Math.floor(start/N)+line+'z'
  }
  return d
}
