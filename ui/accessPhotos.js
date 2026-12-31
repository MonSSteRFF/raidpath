import photos from './accessPhotoIndex.json' with {type:'json'}

// Separate galleries for keys that open different rooms, even on the same floor.
export function accessPhotos(mapId,kind,name,x,y,floor){
  const entry=photos[mapId]?.[kind]?.[name]
  const frames=Array.isArray(entry)?entry:entry?.[`${x},${y},${floor}`]
  return Array.isArray(frames)?frames:[]
}
