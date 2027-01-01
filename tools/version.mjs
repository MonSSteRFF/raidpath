import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()

export function buildVersion(){
  try{
    const hash=git('rev-parse','HEAD')
    if(git('rev-parse','--is-shallow-repository')==='true')return 'dev · '+hash.slice(0,7)
    return '1.0.'+git('rev-list','--count',hash)+' · '+hash.slice(0,7)
  }catch(error){
    if(process.env.GITHUB_ACTIONS)throw error
    return 'dev'
  }
}

export function stamp(html,version=buildVersion()){
  return html.replace('name="raidpath-version" content="dev"',`name="raidpath-version" content="${version}"`)
}

// Only write to the disposable checkout used for the Pages artifact.
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const file=new URL('../public/index.html',import.meta.url)
  const version=buildVersion()
  if(!/^1\.0\.\d+ · [a-f0-9]{7}$/.test(version))throw Error('Full Git history required to publish RaidPath')
  const html=readFileSync(file,'utf8'),result=stamp(html,version)
  if(result===html)throw Error('Missing version placeholder')
  writeFileSync(file,result)
  console.log('RaidPath',version)
}
