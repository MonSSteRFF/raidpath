// Translate landmarks while retaining recognisable storefront and hotel names.
const names=new Map()
function pairs(src,ru){
  const en=src.split('|'),translations=ru.split('|')
  if(en.length!==translations.length)throw Error('Landmark translations '+en[0])
  en.forEach((key,i)=>names.set(key,translations[i]))
}
pairs('Office Building|Main Office|Breach Room|Locked Office|North Stairs|South Stairs|Sky Bridge|Connector|Locker Rooms|Sinks|Hole|Platform|Servers|Med Tent|Silos|Heli Crash|Pit|Underground Stash|Scav Bunker|Blue Containers|Wood Room|Glass Hall|Boilers|Pumping Station|East Halls|Forklifts|Rafters',
  'Офисный корпус|Главный офис|Выбиваемая дверь|Запертый офис|Северная лестница|Южная лестница|Мостик|Переход|Раздевалки|Умывальники|Пролом|Платформа|Серверная|Медпалатка|Силосы|Вертолёт|Яма|Тайник в подвале|Бункер Диких|Синие контейнеры|Деревянная комната|Стеклянный коридор|Котлы|Насосная|Восточные залы|Погрузчики|Балки')
pairs('Big Red|Dorms|New Gas|Old Gas|Fortress|Crackhouse|Streamer House|Main Bridge|Sniper Hill|Storage|Trailer Park|Junk Bridge|Repair Shop|Sniper Ridge|Old Construction|Skeleton|Depot|Military Checkpoint|Bus Station|Powerline Tower',
  'Красный склад|Общежития|Новая АЗС|Старая АЗС|Крепость|Медлаборатория|Стримерская|Главный мост|Холм снайпера|Гаражи|Трейлерный парк|Переправа|Мастерская|Снайперская гряда|Старая стройка|Скелет|Депо|Военный КПП|Автостанция|Опора ЛЭП')
pairs("Sawmill|Scav Town|Old Sawmill|Cultist Village|USEC Camp|Military Camp|Ponds|Crash Site|Checkpoint|Shack|Lumber|Cabins|Bus Stop|Jaeger's Camp|Sniper Rock|Convoy",
  'Лесопилка|Деревня Диких|Старая лесопилка|Затопленная деревня|Лагерь USEC|Военный лагерь|Пруды|Место крушения|КПП|Хижина|Брёвна|Домики|Остановка|Лагерь Егеря|Скала снайпера|Колонна')
pairs('Train Yard|Drug Lab|Water Treatment|Pipes|Gunner Nest|Island|Cottages|Convenience|Red Brick|Hillside|Boathouses|Dead Tree|Construction|Grand Chalet|Tennis Court|Lightkeeper Island',
  'Ж/д станция|Нарколаборатория|Очистные сооружения|Трубы|Пулемёт|Остров|Коттеджи|Магазин|Красный кирпич|Склон|Эллинги|Сухое дерево|Стройка|Большое шале|Теннисный корт|Остров Смотрителя')
pairs('Resort|Power Station|Gas Station|Weather Station|Radio Tower|Swamp|Village|Tank Bridge|Pier|Scav Island|Bunker|Crane|Scav Farm|West Wing|East Wing|Admin',
  'Санаторий|ГЭС|АЗС|Метеостанция|Радиовышка|Болото|Деревня|Мост с танком|Пирс|Остров Диких|Бункер|Кран|Ферма Диких|Западное крыло|Восточное крыло|Админкорпус')
pairs('K Buildings|White Queen|White Pawn|Black Bishop|White Bishop|White King|Black Knight|White Knight|White Rook|Train Station|Black Pawn|Barracks|E1 Bunkers|E2 Bunkers|д - Warehouse Bunkers|Garage|Mechanic|Shipping Yard|Dome|Tarmac',
  'Ангары К|Белый ферзь|Белая пешка|Чёрный слон|Белый слон|Белый король|Чёрный конь|Белый конь|Белая ладья|Вокзал|Чёрная пешка|Казармы|Бункеры Е1|Бункеры Е2|Бункеры Д|Гараж|Механик|Погрузка|Купол|Площадка')
pairs('Primorsky Ave.|Kilmov St.|Nikitskaya St.|Verhnyaya St.|Malevecha St.|Chekannaya St.|Nizhnyaya St.|Razvedchikov St.|Zmejskij Alley|Kamchatskaya St.|Kilmov Shopping Mall|Beluga|Cardinal Apartments|Sparja Grocery|Cinema|Shestyorochka|Pinewood Hotel|Concordia|Cardinal Bank|Post Office|Office|Corner Restaurant|Tarbank|School|Vet Clinic|Hive|Family Market|Marked Hotel|South Hotel|Abandon Factory|Diner|Primorskij 49|ASAP Winery|GAGRIN Hotel|Science Office',
  'Приморский проспект|ул. Климова|Никитская|Верхняя|Малевича|Чеканная|Нижняя|Разведчиков|Змейский пер.|Камчатская|ТЦ Климова|Белуга|Апартаменты Кардинал|Спаржа|Кинотеатр|Шестёрочка|Отель Pinewood|Конкордия|Банк Кардинал|Почта|Офис|Ресторан|Тарбанк|Школа|Ветклиника|Улей|Семейный магазин|Меченый отель|Южный отель|Заброшенный завод|Закусочная|Приморский, 49|Винный магазин|Отель Гагарин|Офис учёного')
export const landmark=name=>names.get(name)||name.replace(/^Warehouse /,'Склад ').replace(/^Plant /,'Корпус ').replace(/^Pharmacy /,'Аптека ')

