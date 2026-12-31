// Enclosed service spaces on the Interchange garage plan. The source's
// continuous ground layer also covers the interiors of these outlines.
// Keep the recesses for the escalators, the safe room and the minibus.
const parking=[
  // A, between IDEA and the eastern parking lanes
  'M150 461V413H287.5V473H299V449H308V484H265V461Z',
  // B, west and centre
  'M395 574V512H450V574H432V562H415V574Z',
  'M288 378V328H406V362L401 367V380H406V431H398V487H385V439L397 431V439H327V378Z',
  // C, west and centre
  'M488 574V517H593V555H580V538H562V574Z',
  'M439 431V357H449V328H528V409H518Q512 410 512 423V434H490V487H477V439L488 431H458L461 439V487H448V431Z',
  // D, between the two runs of parking lanes
  'M558 410V448H562V416H578V440H670V489H693V444H706V410Z'
].join(' ')

export const sealedCorridor='M436 134H439V148H436Z'
export function closures(id,floor){
  // Thin slab lip behind the south wall of the upstairs medical corridor.
  if(id==='lab'&&floor===2)return 'M195 529H253V533H195Z'
  if(id==='interchange'&&floor===0)return parking
  if(id==='icebreaker'&&floor===2)return sealedCorridor
  return ''
}
