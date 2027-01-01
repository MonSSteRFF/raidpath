import http from 'node:http'
import {stamp} from './tools/version.mjs'
import {readFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'

const port=4173
export const base='http://127.0.0.1:'+port
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',svg:'image/svg+xml',woff2:'font/woff2',webp:'image/webp',png:'image/png',txt:'text/plain; charset=utf-8'}
export function serve(){
  const server=http.createServer(async(req,res)=>{
    const path=(req.url||'').split('?')[0]
    const send=(status,body,type='text/plain')=>{res.writeHead(status,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});res.end(body)}
    if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host))return send(403,'Local access only')
    if(path==='/health')return send(200,'raidpath-v1')
    const name=path==='/'?'/index.html':path
    const type=types[name.split('.').at(-1)]
    if(!type || !/^\/(assets\/)?[a-zA-Z0-9._-]+$/.test(name))return send(404,'Not found')
    try{
      const body=await readFile(new URL('./public'+name,import.meta.url))
      send(200,name==='/index.html'?stamp(body.toString()):body,type)
    }
    catch{send(404,'Not found')}
  })
  server.listen(port,'127.0.0.1',()=>console.log(base))
  return server
}
async function live(){
  try{return (await (await fetch(base+'/health',{signal:AbortSignal.timeout(600)})).text())==='raidpath-v1'}catch{return false}
}
export async function ensureSite(){
  if(await live())return base
  const proc=spawn(process.execPath,[fileURLToPath(import.meta.url)],{stdio:'ignore',detached:true,windowsHide:true})
  proc.unref()
  for(let i=0;i<30;i++){
    await delay(120)
    if(await live())return base
  }
  throw Error('Не удалось запустить Raidpath на '+base)
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)serve()
