# Floor plans and route estimates

RaidPath renders 63 local SVG plans for 14 locations. The base plans, derived vector layers and routing surveys are distributed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The original creators retain their rights. Noncommercial use only.

## Sources

- [Shebuka and contributors](https://github.com/the-hideout/tarkov-dev-svg-maps) and [tarkov.dev](https://tarkov.dev/) provide floor plans, map tiles, game data and [coordinate transforms](https://github.com/the-hideout/tarkov-dev/blob/main/src/data/maps.json). Icebreaker geometry originates with TarkovBOT.eu via tarkov.dev.
- [Tarkov Map Pro](https://tarkovmappro.com/maps/reserve/) supplies detailed geometry derived from the community plans, along with its own [End of the Line](https://tarkovmappro.com/maps/end-of-the-line/) plans and landmarks.
- The [Terminal route discussion on Reddit](https://www.reddit.com/r/EscapefromTarkov/comments/1qiyr15/my_route_and_guide_to_terminal/), [Tarkov.help walkthrough](https://tarkov.help/en/article/guide-terminal) and [TarkovHead quest guide](https://www.tarkovhead.com/ru/quest/regular/the-ticket) inform the separate 22-stage pier walkthrough. The guide mixes known triggers with approximate search areas. Check the actual fuse boxes, item locations, timer and ending conditions in the raid.
- The [pharmacy access card](https://www.reddit.com/r/EscapefromTarkov/comments/1piwssc) is marked at the entrance. The [southern route discussion](https://www.reddit.com/r/EscapefromTarkov/comments/1xa61hg/discussion_what_is_the_point_of_the_safe_south/) describes a detour near the water. Bosses may still appear along it.
- The Boreas walkthrough draws on [Tarkov.help](https://tarkov.help/ru/quest/borey), [TarkovHead](https://www.tarkovhead.com/ru/quest/regular/boreas) and [player reports](https://www.reddit.com/r/EscapefromTarkov/comments/1ttu63e). The five chapters separate story milestones that can require leaving the ship. A chapter can take several raids. Deck numbers run from −3 to 9.

## Season coverage

The 30 December 2026 snapshot checks the [Season 2 catalog](https://tarkov-changes.com/season) against [tarkov.dev seasonal data](https://json.tarkov.dev/pvp-season/tasks), [Tarkov Guide](https://tarkov.aquapado.com/guide/en/season/quests/), [Tarkov.help](https://tarkov.help/en/quest/untar-control-full-disclosure), [Norvinsk](https://norvinsk.net/quest/vanguard/) and the [Winter Drops list](https://outputlag.com/guides/tarkov-undesirable-elements/). Seasonal offers can expire. Some Russian names are working translations.

Search for `UNTAR`, `Winter Drops` or `Сезон 2`. The catalog separates 18 title-only entries from the eight UNTAR tasks with documented objectives. Title-only entries can be checked off manually. They have no map assignment and never add stops. A recommended search area is an estimate. Progress for a shared objective carries over between eligible locations.

## Building the plans

The site and Windows app ship with the generated files. No live map service is required. The optional generator reads the same local snapshots as the catalogue tools. To rebuild with new geometry, place the public SVG exports from `https://tarkovmappro.com/map-assets/{slug}.svg` at `tools/data/pro-{slug}.svg`. The aliases for The Lab, Streets of Tarkov and The Labyrinth are `labs`, `streets` and `labyrinth`. The remaining slugs match RaidPath location IDs.

The checked-in WebP layers provide floor outlines. Detailed fallback contours also use local level-five tarkov.dev tiles in `tools/data/tiles/{layer}_5_{x}_{y}.png` for the Customs underground and fourth floor and the upper Reserve floors. The source snapshots and tile cache are excluded from Git. Run `npm run plans` with these inputs present, or supply location IDs to `node tools/blueprints.mjs` and `node tools/survey.mjs` to update individual locations.

The generator extracts only path data. It registers the plans using common landmarks, traces additional floor outlines, quantizes polygons, and applies a new drawing order, palette, symbols and labels. Doorways are amber and stairs are blue. Icebreaker and Interchange display a 90° clockwise rotation. Icebreaker links keep the horizontal survey coordinates, so older waypoints still open on the same deck. The planner banners are original AI-generated illustrations.

## Routing

Diagonal hatching marks enclosed areas where the floor plan shows no known route or door. These areas are inferred and may miss passages. Run `node tools/blocked.mjs` after rebuilding the floor plans and navigation data to refresh the overlay.

The Lab and Interchange use visibility graphs built from the same detailed floor plans as the renderer. Other maps use a sampled grid with separate obstacles on the links between cells. Floor changes use surveyed stair locations where available. Inferred connections are labeled in the itinerary. Small obstructions, unlocked doors, special access requirements and vertical connections can differ in game.

Lines stop at the nearest known approach to a marker. A gap can indicate a wall, an inaccessible item or missing floor geometry. The estimate includes the remaining distance. Crossings such as the Lighthouse causeway and the Terminal checkpoint depend on meeting the in-game conditions. Walk time excludes combat, searching, waiting and interaction with doors.
