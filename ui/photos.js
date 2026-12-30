// First frame is the objective itself. The others are approaches or possible spawns.
// File credits and the original wiki image pages are in docs/interchange-photos.md.
const gallery={
  book1:[['book1','Книга на полу у стеллажа'],['book1-store','Вход в «Музей истории»']],
  book2:[['book2','Нижний ряд книг на среднем стеллаже'],['book2-store','Вход в «Книгоед»']],
  bus1:[['bus1','На площадке с контейнерами']],
  bus2:[['bus2','У перекрытого спуска в паркинге']],
  bus3:[['bus3','Напротив безопасной комнаты']],
  idea:[['idea','Ведомость на столе'],['idea-office','Компьютерный зал'],['idea-entry','Вход в офис IDEA']],
  goshan:[['goshan','Рабочий стол в офисе «Гошана»']],
  oli:[['oli','Ведомость на столе за стойкой'],['oli-desk','Информационная стойка'],['oli-entry','Вид от эскалатора']],
  ...Object.fromEntries(['AVOKADO','KOSTIN','tRend','DINO CLOTHES','TOP BRAND'].map((name,i)=>['sale'+i,[['sale'+i,'Вход в '+name]]])),
  headset:[['avokado','Место закладки в AVOKADO'],['sale0','Вход в магазин']],
  helmet:[['avokado','Место закладки в AVOKADO'],['sale0','Вход в магазин']],
  gzhel:[['gzhel','Место закладки у сцены']],
  logistics:[['logistics','Документы на полке слева'],['logistics-door','Дверь в отдел логистики'],['logistics-entry','Вход в офисы OLI']],
  biz:[['biz','Примерочные магазина BIZARRO']],
  till:[['till','Девятая касса IDEA']],
  'oli-till':[['oli-till','Между кассами 7 и 8 в OLI']],
  'kiba-cam':[['kiba-cam','Место для камеры с видом на KIBA'],['kiba-box','Вид на ящик от входа в KIBA']],
  'rail-visit':[['rail-visit','Выход у железнодорожного моста']],
  'em-visit':[['em-visit','КПП на дороге за OLI']],
  'power-visit':[['power-visit','Автомобильный выход у ТЭЦ']],
  kart:[['kart','Картинг перед IDEA']],
  play:[['play','Детская площадка внутри IDEA']],
  mag:[['mag','Магазин «Музей истории»'],...[
    'Бильярдный стол','Картонные коробки','Ряд кресел','У основания стеллажа','Два кресла у прохода',
    'Стеллаж со стороны автоматов','Обратная сторона стеллажа','Верхняя полка со стороны автоматов','Полка с обратной стороны'
  ].map((text,i)=>['mag-'+(i+1),text])],
  'case-box':[['case-box','Ящик внутри контейнера'],['case-door','Красный контейнер #21WS']],
  tank1:[['tank1','За «Гошаном»'],['tank1-alt','У ТЭЦ']],
  tank2:[['tank2','У шоссе'],['tank2-alt','У стоянки прицепов']],
  'kiba-sausage':[['kiba-sausage','Деревянный ящик за оградой'],['kiba-entrance','Вид из магазина KIBA']],
  'safe-moonshine':[['safe-moonshine','Диван внутри безопасной комнаты'],['safe-door','Дверь в паркинге']],
  'container-roll':[['container-roll','Место закладки в контейнере'],['case-door','Красный контейнер #21WS']]
}

export function photosFor(map,point){
  if(map.id!=='interchange'||!point.q)return []
  const frames=gallery[point.id]??[]
  if(point.id==='tank1'||point.id==='tank2'){
    const original=map.quests.find(q=>q.id===point.q).points.find(p=>p.id===point.id)
    if(point.x===original.alternative[0]&&point.y===original.alternative[1])return frames.toReversed()
  }
  return frames
}
