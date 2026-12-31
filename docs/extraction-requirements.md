# Extraction steps and raid inventory

[Extraction rules](../public/extraction.js) use the stable ID of each exit, plus the door and switch coordinates already in the map catalogue. A route visits controls in the specified order. A key stop means the locked door, never a loose loot spawn. Gate 0 and Ariadne’s Path use thresholds read from the Factory and Labyrinth floor plans. These two doors were absent from the source lock list.

| Location | Reference |
| --- | --- |
| The Lab | [Parking control room](https://tarkov.help/en/map/labs/extractions/parking-gate-extraction-point), [elevator, hangar and drain controls](https://tarkovmappro.com/maps/labs/) |
| Interchange | [Power station, #11SR reader and saferoom](https://tarkov.help/en/map/interchange/extractions/saferoom-exfil) |
| Reserve | [D-2 power and door](https://tarkov.help/en/map/reserve/extractions/ep-d-2), [bunker exit](https://tarkov.help/en/map/reserve/extractions) |
| Factory | [Gate 0](https://tarkov.help/en/map/factory/extractions/gate-0-extraction-point), [Med Tent](https://tarkov.help/en/map/factory/extractions/med-tent-gates-extraction-point), [Cellars](https://tarkov.help/en/map/factory/extractions/sellars-extraction-point), [Lab transit](https://tarkov.help/en/map/factory/extractions/transit-to-the-lab) |
| Customs, Woods | [ZB-1013 key](https://tarkov.help/en/item/zb-1013-key), [ZB-014 and optional exits](https://tarkov.help/en/map/woods/extractions) |
| Shoreline and Labyrinth | [Knossos door and Labrys card](https://tarkov.help/en/map/shoreline/extractions/passage-to-the-labyrinth), [Ariadne symbol key](https://thetarkovhandbook.com/Labyrinth.html) |
| Icebreaker | [Transit repair kit](https://steamdb.info/patchnotes/25187105/), [green flare and helicopter fare](https://tarkov.help/en/map/icebreaker/extractions/extraction-via-helicopter) |
| End of the Line | [Access from Woods versus direct entry](https://gamerblurb.com/articles/tarkov-how-to-get-to-end-of-the-line-on-woods), [flooded basement and boss route](https://tposegaming.com/tarkov-end-of-the-line/) |

The [UNTAR update](https://steamcommunity.com/app/3932890/?l=english) changed vehicle fares to euros. The [Season 2 extraction guide](https://www.dtgre.com/2026/12/tarkov-season-2-cant-extract-gps-skill-untar-requirements.html) lists approximate prices by map. The money section uses these per-player estimates. Check the actual fee and availability in the raid. The 50/50 label denotes uncertain availability, not a measured spawn rate. [Secret exit notes and minefield maps](https://primagames.com/TIPS/ALL-SECRET-EXFIL-LOCATIONS-IN-ESCAPE-FROM-TARKOV) are marked for collection in the current raid.

## Item data

[The item index](../ui/raidItems.json) includes localized names, slot dimensions, required quantities and door references. Artwork from Escape from Tarkov by Battlestate Games is provided through [Tarkov.dev](https://tarkov.dev/items/keys). Each local file `item-<id>.webp` uses the corresponding `https://assets.tarkov.dev/<id>-grid-image.webp` or icon fallback. Files load locally on demand, including in the desktop app.

The inventory counts only remaining objectives with structured item requirements, selected door stops and extraction requirements. It does not read the player’s stash. A representative option is shown for tasks that accept multiple items. A key is counted once per distinct lock. Gear conditions for kills, unstructured story instructions and optional rewards are outside this calculation.

To rebuild, use the same local `live-maps`, `live-items_ru`, `live-tasks`, `live-tasks_ru` and `live-tasks_en` JSON snapshots under `tools/data/` as the catalogue. Place `live-items.json` and `locale-items_en.json` there or point `--items-dir` to their folder. Run `node tools/raid-items.mjs --items-dir tmp --images` to update the index and fetch missing art. Omit `--images` for offline regeneration.
