const base='https://escapefromtarkov.fandom.com/wiki/'
const terms={
  invitation:'The Guiding Hand Invitation',science:'Price of Scientific Discovery',
  'last-trump':'The Guiding Hand Last Trump',ticket:'The Ticket','reserve-intel':'Strategic Reserve Reconnaissance',
  'air-out':'Attic',bills:'Junction Station',risk:'Risk Management',anamnesis:'Suspicious Med History',
  prototype:'Dangerous Prototype','break-leash':'Break the Leash','no-knock':'Knocking'
}
export function wikiLink(q){
  if(q.wiki)return base+q.wiki
  return base+'Special:Search?query='+encodeURIComponent(terms[q.id]||q.aliases[0]||q.name)
}

