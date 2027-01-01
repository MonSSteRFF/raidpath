import {build} from 'esbuild'
import {readFile,readdir,writeFile} from 'node:fs/promises'

// Keep catalogue data and the routing engine shared with the plain ES modules.
const {metafile}=await build({
  metafile:true,
  entryPoints:['ui/index.jsx'],
  outfile:'public/ui.js',
  external:['./catalog.js','./shared.js','./pace.js','./wiki.js','./layers.js','./pve.js','./i18n.js','./projection.js',
    './profiles.js','./extraction.js','./corrections.js','./taskModel.js','./itemData.js','./itemModel.js','./resize.js'],
  define:{'process.env.NODE_ENV':'"production"'},
  bundle:true,format:'esm',jsx:'automatic',minify:true,legalComments:'inline'
})


// Distribute notices for the packages that actually contribute to the browser bundle.
const packages=new Set()
for(const output of Object.values(metafile.outputs))for(const [path,input] of Object.entries(output.inputs)){
  const name=path.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)\//)?.[1]
  if(name&&input.bytesInOutput)packages.add(name)
}
const notices=new Map()
for(const name of [...packages].sort()){
  const folder='node_modules/'+name+'/'
  const license=(await readdir(folder)).find(file=>/^license(\..*)?$/i.test(file))
  if(!license)throw Error('Missing license for '+name)
  const text=(await readFile(folder+license,'utf8')).trim()
  notices.set(text,[...notices.get(text)??[],name])
}
await writeFile('public/assets/ui-licenses.txt',[...notices].map(([text,names])=>names.join(', ')+'\n\n'+text).join('\n\n---\n\n')+'\n')

