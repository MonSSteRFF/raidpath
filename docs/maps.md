# Floor plans and route estimates

RaidPath renders 64 local SVG plans for 14 locations. The base plans, derived vector layers and routing surveys are distributed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The original creators retain their rights. Noncommercial use only.

## Sources

- [Shebuka and contributors](https://github.com/the-hideout/tarkov-dev-svg-maps) and [tarkov.dev](https://tarkov.dev/) provide floor plans, map tiles, game data and [coordinate transforms](https://github.com/the-hideout/tarkov-dev/blob/main/src/data/maps.json). Icebreaker geometry originates with TarkovBOT.eu via tarkov.dev.
- [Tarkov Map Pro](https://tarkovmappro.com/maps/reserve/) supplies detailed geometry derived from the community plans, along with its own [End of the Line](https://tarkovmappro.com/maps/end-of-the-line/) plans and landmarks.
- The [Terminal route discussion on Reddit](https://www.reddit.com/r/EscapefromTarkov/comments/1qiyr15/my_route_and_guide_to_terminal/), [Tarkov.help walkthrough](https://tarkov.help/en/article/guide-terminal) and [TarkovHead quest guide](https://www.tarkovhead.com/ru/quest/regular/the-ticket) inform the separate 22-stage pier walkthrough. The guide mixes known triggers with approximate search areas. Check the actual fuse boxes, item locations, timer and ending conditions in the raid.

## Building the plans

The site and Windows app ship with the generated files. No live map service is required. The optional generator reads the same local snapshots as the catalogue tools. To rebuild with new geometry, place the public SVG exports from `https://tarkovmappro.com/map-assets/{slug}.svg` at `tools/data/pro-{slug}.svg`. The aliases for The Lab, Streets of Tarkov and The Labyrinth are `labs`, `streets` and `labyrinth`. The remaining slugs match RaidPath location IDs.

The checked-in WebP layers provide floor outlines. Detailed fallback contours also use local level-five tarkov.dev tiles in `tools/data/tiles/{layer}_5_{x}_{y}.png` for the Customs underground and fourth floor and the upper Reserve floors. The source snapshots and tile cache are excluded from Git. Run `npm run plans` with these inputs present, or supply location IDs to `node tools/blueprints.mjs` and `node tools/survey.mjs` to update individual locations.

The generator extracts only path data. It registers the plans using common landmarks, traces additional floor outlines, quantizes polygons, and applies a new drawing order, palette, symbols and labels. Doorways are amber and stairs are blue. Map points and the progress saved on the device use the original RaidPath coordinate system.

## Routing

Interchange and The Lab retain their dedicated graphs. Other maps use a sampled grid with separate obstacles on the links between cells. Floor changes use surveyed stair locations where available. Inferred connections are labeled in the itinerary. Small obstructions, unlocked doors, special access requirements and vertical connections can differ in game.

A dashed approach shows a short gap to the nearest mapped passage. For longer gaps the line ends at the approach and the panel shows a warning. The estimate includes the remaining distance. Crossings such as the Lighthouse causeway and the Terminal checkpoint depend on meeting the in-game conditions. Walk time excludes combat, searching, waiting and interaction with doors.
