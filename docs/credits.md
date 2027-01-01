# Build notes and credits

The browser loads static files from `public/`. The checked-in bundle lets the local server and the desktop build work without installing JavaScript dependencies.

- Run `npm ci` and `npm run build` after editing the React and Mantine components in `ui/`.
- Run `npm test` to verify the catalogue, assets, and routing. `npm run check:ui` and `npm run check:pages` also require Microsoft Edge.
- Pushes to `main` rebuild and test the site before publishing only `public/` to GitHub Pages.
- Settings shows `1.0.<commit count> · <short SHA>` for builds from a full Git checkout. Pages and the standalone app embed the version at build time. Source archives without a Git history show `dev`.
- On Windows, run `.\Build.ps1` to build the executable. `RaidPath.exe --test-embedded` exercises the embedded site with a temporary WebView2 profile.
- The optional import tools read local snapshots under `tools/data/`. Those snapshots are excluded from Git. The generated catalogue, map assets, and path data are included.

### Quest map and item tracker

The local task catalogue uses the same Tarkov.dev snapshots as the map importer. Run `node tools/task-data.mjs --items-dir tmp` with the English item locale in that directory. Story checkpoints draw on [Tarkov Task Map](https://tarkovtaskmap.github.io/tasks/story/), [Tarkov.help](https://tarkov.help/ru/trader/storyteller/quests) and [Aquapado](https://tarkov.aquapado.com/guide/en/story/). Task-specific sources and manual corrections live in the generator. Story cards summarize chapters. Requirements without a verified mapping can be recorded manually.

The item index uses [hideout data](https://json.tarkov.dev/regular/hideout), [recipes](https://json.tarkov.dev/regular/crafts), [Cultist Circle edition information](https://tarkov.help/en/article/cultist-circle-recipes) and Battlestate Games artwork from [Tarkov.dev](https://assets.tarkov.dev/). Run `node tools/items-catalog.mjs --refresh --images` with the item and locale snapshots in `tmp/`. Common item images are stored locally. Alternatives without artwork display an item name.

## Maps

[Interchange](https://assets.tarkov.dev/maps/svg/Interchange.svg) and [The Lab](https://assets.tarkov.dev/maps/svg/Labs.svg) by Shebuka and [Tarkov.dev SVG Maps contributors](https://github.com/the-hideout/tarkov-dev-svg-maps/). Adaptations include rotation, colors, labels, and routing graphs. The original plans and derived cartographic material are available under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Noncommercial use only. The authors prohibit use in cheats.

Additional map imagery, quest and item data come from [Tarkov.dev](https://tarkov.dev/api/), its [map metadata](https://github.com/the-hideout/tarkov-dev/blob/main/src/data/maps.json), and [TarkovLab](https://github.com/TarkovLab/TarkovData). [Tarkov Map Pro](https://tarkovmappro.com/maps/end-of-the-line/) provides survey geometry and the six levels of End of the Line. See [map sources and limitations](maps.md) for credits, generation notes and route assumptions.

## Quest references

Interchange includes [55 screenshots from Escape from Tarkov Wiki](interchange-photos.md) covering 33 objectives. Only the current image loads when the player opens an objective or changes the displayed photo.

- [TarkovQuesting · Interchange](https://www.tarkovquesting.com/wiki/ru/maps/interchange) and [The Lab](https://www.tarkovquesting.com/wiki/ru/maps/the-lab)
- [Inventory Files](https://v-tarkov.ru/quests/baraholshik/kartoteka-1), [The Key to Success](https://tarkovtactical.ru/quests/the-key-to-success), [TerraGroup Employee](https://v-tarkov.ru/quests/mirotvorec/sotrydnik-terragroup), and [Following the Bread Crumbs](https://tarkov.help/en/quest/following-the-bread-crumbs)
- [Invitation](https://tarkov.help/ru/quest/na-povodu-priglashenie), [The Ticket](https://www.tarkovhead.com/ru/quest/regular/the-ticket), and [End of the Line objectives](https://tarkovkit.com/en/guides/map-guide/end-of-the-line)

Wiki buttons use article links from the catalogue. When an article is missing, the button opens a labeled Fandom search. External references require an internet connection.

## Interface

The planner uses [Mantine](https://mantine.dev/), [React](https://react.dev/), and [Lucide](https://lucide.dev/). Local font and icon licenses are in [public/assets](../public/assets/). The two original location banners are [generated illustrations](../tools/banners.md). Screenshots show the application itself.

