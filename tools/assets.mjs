import fs from 'node:fs'
import { maps } from '../public/catalog.js'
const files='public/assets/'
const copy=(from,to)=>fs.copyFileSync('node_modules/'+from,files+to)
for(const [pkg,name,w] of [['@fontsource-variable/golos-text','golos-text','wght'],['@fontsource/oswald','oswald','600'],['@fontsource/ibm-plex-mono','ibm-plex-mono','500']]){
  for(const lang of ['latin','cyrillic']) copy(pkg+'/files/'+name+'-'+lang+'-'+w+'-normal.woff2',name+'-'+lang+'.woff2')
  copy(pkg+'/LICENSE',name+'-license.txt')
}
copy('lucide-static/LICENSE','lucide-license.txt')
const names=new Set(('clipboard-list map circle-help map-pin search chevron-down chevron-right chevron-left chevron-up x check plus minus crosshair list-filter route layers share-2 link-2 arrow-up-right arrow-right arrow-left arrow-down arrow-up arrow-down-up panel-left-close panel-left-open panel-left expand maximize minimize rotate-ccw eye eye-off menu mouse-pointer-click info list-checks log-out flag locate-fixed square-dashed zap skull archive briefcase-medical monitor wrench vault door-open navigation compass scan target signpost triangle-alert footprints pin mouse mouse-pointer-2 copy trash-2 check-check settings-2 list sliders-horizontal circle-check circle-dashed external-link stairs-arrow-up-right move-vertical map-pinned shield-check backpack radar circle-dot navigation-2 list-restart funnel corner-down-right undo-2 globe lock-keyhole').split(' '))
names.add('clock')
names.add('bug')
names.add('flame')
names.add('lock-keyhole-open')
for(const m of Object.values(maps))for(const q of m.quests)if(q.icon)names.add(q.icon)
let icons=''
for(const name of names){
  const path='node_modules/lucide-static/icons/'+name+'.svg'
  if(!fs.existsSync(path)){ console.log('Missing',name);continue }
  const body=fs.readFileSync(path,'utf8').match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1]
  icons+='<symbol viewBox="0 0 24 24" id="'+name+'">'+body+'</symbol>\n'
}
fs.writeFileSync(files+'icons.svg','<svg xmlns="http://www.w3.org/2000/svg">'+icons+'</svg>')
