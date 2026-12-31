# PvE route estimates

The heatmap and the safer route share one risk estimate for each floor. Green means lower exposure and red means higher exposure. The colours are relative. They do not predict the chance of dying or read the current raid. Human player traffic is excluded.

## How to read the map

- Hover over the route mode button, or press and hold on touchscreens. Blue dashes show the alternative. The numbers are differences from the selected route. Exposure estimates movement through the upper end of the PvE scale (0.72 and above), excluding time spent searching or fighting. The automatic order may differ between modes. Drag a stop to fix the order or restore automatic ordering from the route list.
- The loot planner estimates value from container type, possible spawns and nearby loot density. It checks up to eight nearby candidates on the walking graph. It has no live price, spawn or inventory feed. Lock warnings indicate nearby doors and may include a neighbouring room.
- Set the actual minutes left in Filters or Route. The initial 35 minutes are a planning example. The optional timer runs locally while the map is open. Ten minutes are reserved by default. Allow two minutes per manually selected locked room, 25 seconds per container and 12 seconds per loose spawn. The pace dialog estimates movement only.

- The fire button turns the overlay on and off. Select a floor to see that level, or compare the floors side by side. The overview uses the main floor, with the outdoor base also visible on Interchange.
- The enemy filters control individual markers and areas. Hiding them does not make the route planner ignore the risk.
- Exposure fades out around hazardous areas and at the edges of firing arcs. Each floor has its own cached overlay. Smoothing happens before the colour scale is applied, with missing floor cells excluded from the average. Route planning uses the original resolution so narrow hazards keep their full cost.
- Purple circles mark **possible PMC bot areas**. These include places where players report early encounters and patrols. Their centres and radii are estimates. An encounter does not establish a fixed spawn point.
- Boss outlines are combined within a boss and floor. The overview merges overlapping projections for the same boss. The Goons share one control for Knight, Big Pipe and Birdeye.
- A purple heatmap core marks extreme exposure to The Wedge on Icebreaker or Tagilla in The Labyrinth. Colour falls off with distance from the spawn perimeter. Snipers and Black Division have separate switches. The latter also covers the arsenal and pharmacy approaches on Terminal.
- Safer routing adds a cost to exposed parts of the path, including every leg used to choose the order of objectives. The distance and stamina calculation still use physical lengths. A required objective can take the route through a red area. Fixed walkthroughs keep their stage order and hand-traced passages.

## Inputs and limits

[The Tarkov.dev map export](https://json.tarkov.dev/regular/maps) provides geometry for marked hazards, sniper spawn zones, mounted weapons and possible enemy positions. The import projects those objects into the same local coordinates as each floor. Weapon positions are better established than the arcs. Directions and ranges in [pve.js](../public/pve.js) estimate exposed approaches from the plan. They do not simulate ballistics, windows, individual sight lines or whether an emplacement is occupied.

The [PvE update](https://steamdb.info/patchnotes/25753588/) and [map-by-map analysis of AI PMCs](https://senseos.gg/guides/escape-from-tarkov/how-pve-pmc-bots-work/) distinguish PMC bots from Raiders and other groups. There are no assumed PMC patrol circles on Terminal or Icebreaker. For the newer End of the Line map, [PvE reports](https://www.reddit.com/r/EscapefromTarkov/comments/1yudnao/end_of_the_line_discussion/) support the presence of AI PMCs. The approach zones on this map are particularly tentative. [Community reports](https://www.reddit.com/r/EscapeFromTarkovPvE/comments/1qor0h8) and [observations on Streets and Lighthouse](https://www.reddit.com/r/EscapefromTarkov/comments/1o8b04d) help identify potential encounter areas. Patches and the time elapsed in a raid can change them.

| Location | Higher exposure considered by the planner |
| --- | --- |
| [The Lab](https://escapefromtarkov.party/en/guides/the-lab-guide/) | The balcony faces the recreation area. The cafeteria offers some cover and the service corridor to its east offers more. The enclosed medical stairs and upper corridor bypass the exposed elevator lobby. |
| [Interchange](https://www.gamepur.com/GUIDES/ESCAPE-FROM-TARKOV-INTERCHANGE-GUIDE) | Central retail galleries, escalators and possible Killa areas. The garage can provide an alternative. |
| [Customs](https://diamondlobby.com/escape-from-tarkov/where-to-find-scavs-customs-eft/) | Rooftop snipers, stronghold weapons, Dorms and gas station spawns. |
| [Woods](https://www.reddit.com/r/EscapeFromTarkovPvE/comments/1x56orn/quest_help_any_tips_on_how_you_approach_sawmill/) | Sawmill, Shturman’s patrol areas, Sniper Rock and open crossings. |
| [Shoreline](https://www.gamepur.com/guides/escape-from-tarkov-shoreline-map-extraction-points) | Power station and bunker snipers, resort and Sanitar areas. |
| [Lighthouse](https://note.com/yu_channel_jp/n/ne2f0b3877e2e?hl=en) | Rogue positions and the exposed approaches to the water treatment plant. |
| [Reserve](https://www.gamepur.com/guides/escape-from-tarkov-reserve-map-guide) | Rail yards, bunker Raiders and Glukhar zones. |
| [Streets of Tarkov](https://mgn.gg/tarkov/kaban-boss-guide) | LexOs, its guards and rooftop snipers, plus the [approaches exposed to mounted weapons](https://www.reddit.com/r/EscapefromTarkov/comments/1th1ipl). The model extends past the compound onto the avenue, the intersection and side approaches. |
| [Ground Zero](https://www.ggrecon.com/guides/escape-from-tarkov-shooting-cans-quest-walkthrough/) | Main street and the firing lanes of the mounted machine gun and grenade launcher. |
| [Factory](https://www.gamepur.com/guides/escape-from-tarkov-factory-guide) | Factory floor, Tagilla zones and [likely PMC activity near offices and gates](https://www.reddit.com/r/EscapefromTarkov/comments/1swr274). |
| [The Labyrinth](https://leprestore.com/guides/eft/tarkov-labyrinth-guide/) | Mapped traps and the central chambers. |
| [Terminal](https://www.reddit.com/r/EscapefromTarkov/comments/1qiyr15/my_route_and_guide_to_terminal/) | Port ambushes, shoreline approaches, guards and the bridge. |
| [Icebreaker](https://www.reddit.com/r/EscapefromTarkov/comments/1wxglpj/discussion_icebreaker_designed_to_get_us_mad/) | Exposed deck, engine room, Black Division, The Wedge and The Goons. |
| [End of the Line](https://outputlag.com/guides/tarkov-end-of-the-line/) | Depot, laboratory corridors and Povodyr’s area. |

The outlines and exposure values are planning aids. A locked door still requires its key and a mission event can change which passages are available.

On Customs, the crossings below the main bridge and the approach east of New Gas have more cover. The rail fence near the depot can only be crossed from left to right on the map. This restriction applies in both modes.

On Lighthouse, the safer approaches follow the ridge east of Lower Chalet and the perimeter of water treatment. The warehouses, south fence and pipes provide cover. The route follows gaps in the fences and still accounts for mines.

On The Lab, both modes allow extra travel time for the recreation stairs and tight gaps among the tables. The distance shown is the physical path length. The safe route also samples exposure every half metre or less along each corridor. The nine colours in the legend blend continuously.
