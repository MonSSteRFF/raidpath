<p align="center">
  <img src="public/assets/mark.svg" width="54" alt="">
</p>
<h1 align="center">RaidPath</h1>
<p align="center">
  An interactive raid planner for Escape from Tarkov.<br>
  Pick your quests, add a few stops for loot, and find your way to extraction.
</p>
<p align="center">
  <strong><a href="https://monssterff.github.io/raidpath/">Open RaidPath</a></strong> &nbsp; · &nbsp;
  <a href="https://monssterff.github.io/raidpath/?map=interchange&amp;q=success,minibus,files&amp;route=1">Try an Interchange route</a>
</p>

[![An eight-stop Interchange route with floor changes, distance and travel time](docs/screenshots/interchange.png)](https://monssterff.github.io/raidpath/?map=interchange&q=success,minibus,files&route=1)

### Plan a raid

- Follow prerequisites, story chapters and branching decisions on the [Quest map](https://monssterff.github.io/raidpath/?view=quests). Open a quest to see its objectives, hand-ins and photos or add it to a raid.
- Check [Items](https://monssterff.github.io/raidpath/?view=items) to see how much loot to keep for quests, story chapters and hideout upgrades. Track found-in-raid copies and reserve supplies for specific goals.
- In Settings, choose an edition, set trader levels and switch between separate PvE, PvP and seasonal progress. Export a profile to JSON and import it as a new profile on another device.

- Search quests across **14 locations**. Mark a whole quest complete or track individual objectives and kills. Hide completed quests in search without changing your raid plan.
- Browse each quest’s [photo gallery](docs/quest-photos.md). Drag the card to compare a screenshot with the map while you move around.
- Open [door and switch photos](docs/access-photos.md), add a stop and mark it complete. A close-up of the floor plan appears when a photo is unavailable.
- Click an [extract or transit](docs/exit-photos.md) to check its surroundings, set it as your destination or open the next map.
- Hover over the route mode or hold it on touchscreens to compare distance, time and exposure on the [PvE heatmap](docs/pve.md). Drag stops to set your own order.
- Add exits in sequence. RaidPath inserts known switches and locked doors before each exit. Open the chest in the header to check [keys, supplies, fees and quest pickups](docs/extraction-requirements.md).
- Toggle **With loot** next to the routing mode. The estimate includes travel, searches and time to check the walkable area around loot stops. Overlapping areas count once. Set the minimum time you want left in Settings. A warning shows the shortfall if the route exceeds your budget.
- Completed stops and the paths leading to them turn green. Reopen the route to plan around the remaining stops.
- Use the minus button to skip a stop without changing its progress. Restore it from the list below the route.
- Right-click to add a stop. Pick a starting point and an extract to see the route, distance, and estimated travel time.
- Choose which floors to show side by side. Hide a floor without removing its stops, then reopen it from the layers menu. Stair markers line up across floors. Pan and zoom together or unlock each view.
- Filter loot, locked doors, boss areas, and transits without leaving a route. Search for `UNTAR` to find season tasks.
- Follow [The Ticket on Terminal](https://monssterff.github.io/raidpath/?map=terminal&q=ticket-route&route=1) in story order, or track the base quest separately.
- Explore all 13 decks of [Icebreaker](https://monssterff.github.io/raidpath/?map=icebreaker&q=boreas-route&raid=1&route=1) with a five-part Boreas walkthrough (beta).
- Right-click a blocked passage to mark a wall, one-way crossing or restricted area. Export your corrections as JSON from Settings.
- Share your plan with a link. Switch between local progress profiles in Settings.

| Quest planner | The Lab · Three floors |
| :---: | :---: |
| [![Choosing quests and tracking individual objectives](docs/screenshots/planner.png)](docs/screenshots/planner.png) | [![Lab floor plans with filters and a route](docs/screenshots/lab.png)](docs/screenshots/lab.png) |

| PvE routing around LexOs | Quest photo gallery |
| :---: | :---: |
| [![A safer route around the dealership on Streets](docs/screenshots/pve.png)](docs/screenshots/pve.png) | [![The Key to Success photo gallery on Interchange](docs/screenshots/gallery.png)](docs/screenshots/gallery.png) |

[Report a bug](https://github.com/MonSSteRFF/raidpath/issues/new?template=bug_report.yml)

### Run locally

Use the language switch in the top right to choose Russian or English. Open the [web app](https://monssterff.github.io/raidpath/) or run `npm start` with Node.js 22+ and visit [localhost](http://127.0.0.1:4173/).

For a standalone Windows build, run `.\Build.ps1` with Rust MSVC and Visual Studio Build Tools. The resulting `RaidPath.exe` embeds the site and maps, uses WebView2, and runs offline. [Build notes and credits](docs/credits.md)

<sub>Unofficial fan project. Escape from Tarkov belongs to Battlestate Games. Map data by <a href="https://tarkov.dev/">Tarkov.dev</a> and contributors. Floor geometry from <a href="https://tarkovmappro.com/">Tarkov Map Pro</a> and <a href="https://github.com/the-hideout/tarkov-dev-svg-maps">Shebuka and contributors</a> under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>. Routes are estimates and may miss obstacles or access restrictions.</sub>
