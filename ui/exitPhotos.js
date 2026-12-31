import index from './exitPhotoIndex.json' with {type:'json'}
export function exitPhotos(mapId,exitId){
  return index[mapId]?.[exitId]??[]
}
