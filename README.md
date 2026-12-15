# Verticopolis components

The TypeScript pieces of [Verticopolis](https://verticopolis.com) that a
frontend builds on: the renderer and Excalibur scene, the Win95 windows and
menus, and the procedural sprites and audio. The web game is built from them,
and so can any other game. The components know nothing about the
simulation: they draw a render model (`render/renderModel`) that the game
fills.

[ARCHITECTURE.md](ARCHITECTURE.md) is a tour of the package in diagrams: the
render model, a frame, input, the sprites and atlas, the windows and styles,
audio, and the build and release. The deeper pages are in `docs/`: the
[sprite atlas](docs/atlas.md), the [design system](docs/design-system.md),
[the desk](docs/desk.md) and the [audio layer](docs/audio.md).

## The Verticopolis repositories

| Repository | What it holds |
| --- | --- |
| [Verticopolis/engine](https://github.com/Verticopolis/engine) | The Rust simulation engine, its WebAssembly package and the conformance lock |
| **[Verticopolis/components](https://github.com/Verticopolis/components)** (this one) | The renderer, windows and menus, and audio |
| [Verticopolis/web](https://github.com/Verticopolis/web) | The web game at [verticopolis.com](https://verticopolis.com) and its player's manual |
| [Verticopolis/storage](https://github.com/Verticopolis/storage) | Save storage for any game (`@verticopolis/storage`), with atomic writes and a backup |

The web game depends on the engine and the components and joins them: it
runs the engine and hands what the engine reports to the renderer as the
render model. The components
do not depend on the engine.

## Use it

```sh
npm install @verticopolis/components excalibur tone lit-html
```

Excalibur, Tone.js and lit-html are peer dependencies, so the game installs
its own copy of each beside the components.

The one direct dependency is fflate, which the sprite atlas bake
(`render/atlas/archive`, `render/atlas/png`) uses to write PNG and zip files.
No module a game draws with imports it, so a game that uses fflate itself
(the web game reads and writes saves with it) installs one copy for both.

Each release on GitHub (tagged `v<version>`, or `components-v<version>` up
to 0.2.1) carries the same tarball npm serves, with its SHA-256 checksum,
so a download can be checked against the release. Versions published from
the release workflow also carry npm provenance.

The package ships compiled JavaScript (ES modules, one file per source
module, with `.d.ts` types and source maps). The types are written for a
bundler (`"moduleResolution": "bundler"` in a game's tsconfig). Only the CSS files count as side
effects, so a bundler drops every module a game does not import.

Each folder is a subpath export, and each subpath is either **stable** or
**internal**:

- **Stable** subpaths follow semver. A breaking change to one (a removed or
  renamed export, a narrower type, a selector a page styles against) waits
  for the next major version, so a game can depend on a range
  (`"@verticopolis/components": "^1.0.0"`).
- **Internal** subpaths are the parts the stable ones are built from. A game
  may import them, but they can change in any minor version, so a game that
  does pins an exact version. Members marked `@internal` in a stable module
  are internal too.

| Import | Folder | What it is | Promise |
| --- | --- | --- | --- |
| `@verticopolis/components/windows/*` | `src/ui/` | The Win95 windows, menus and message boxes | Stable |
| `@verticopolis/components/styles.css` | `src/styles.css` | The styles the windows use | Stable |
| `@verticopolis/components/styles/*` | `src/styles/` | The stylesheets `styles.css` imports, one by one | Stable |
| `@verticopolis/components/model/*` | `src/model/` | Input events, the vacate reasons' wording and `wellFormed` (a string with a lone surrogate repaired) | Stable |
| `@verticopolis/components/render/renderModel` | `src/render/renderModel.ts` | What the renderer reads (below) | Stable |
| `@verticopolis/components/render/towerSource` | `src/render/towerSource.ts` | How a game gives each tower its catalog and rules | Stable |
| `@verticopolis/components/render/excalibur/*` | `src/render/excalibur/` | The Excalibur scene a game mounts (`TowerEngine`) and the modules it is built from | Internal |
| `@verticopolis/components/render/*` (the rest) | `src/render/` | The tower renderer's geometry, the procedural sprites, the overview map and the atlas bake | Internal |
| `@verticopolis/components/presentation/*` | `src/presentation/` | What the view shows for each kind of room | Internal |
| `@verticopolis/components/audio/*` | `src/audio/` | The procedural music and ambience on Tone.js | Internal |

One stable module names types from an internal one, and those types share
the stable promise: `MapCamera`, `MapCameraCenter`, `MapExtent`, `MapLayout`
and `MapRect` from `render/overviewMap/geometry`, which
`windows/overviewMapInput` takes and returns. No other stable declaration
imports an internal module. The Map window's other modules
(`windows/overviewMapWindow`, `windows/overviewMapViews` and the modules they
are built from) name the overview map's internal types throughout, so they
are internal for now, and a game that mounts the Map pins an exact version.

The inspect card is two stable modules. `windows/inspectCard` draws the
card bodies for a room, a shaft and a refused build from the facts the
game's simulation reports (`InspectUnit`, `InspectTransport`), the
catalog and the hour. Its problem lines come from three more stable
modules: `windows/problemLines` words a room's problem facts (its access,
a long walk, a far lobby, the main gripe, why it won't lease, a notice
and the amenity helping it, `RoomProblemFacts`) in order, with an optional
Help link after each line the game's manual answers;
`windows/serviceLines` words a room's service facts (`ServiceFacts`: a
hotel room, housekeeping, parking, a venue's trade) and a recycling
center's bins; and `windows/problemCopy` holds the words themselves. The
simulation decides every fact, and the catalog's rules say whether a line
adds its fix. `windows/inspectPanel` shows a body in the game's `#inspector`
element and pins it beside its facility (`InspectPanel`), and decides
which card a pick shows, keeping a card the player closed from popping
back up under the pointer (`InspectController`).

The editor card is built from stable modules. `windows/editorCard` draws its
frame (`editorCardTemplate`: a title bar with its ✕, a grid of facts, an
optional block and rows of buttons) for the game's `#editor` element.
`windows/shaftEditor` builds a shaft's card on it from the facts the game's
simulation reports (`ShaftEditorFacts`) and the catalog: floors, an
elevator's cars, capacity and stops, and the buttons the game offers, each
calling the game's `act` with its action (`ShaftEditAction`). The rules stay
the game's: it words the stops line and names any offered button that is off
(`– Car` at its fewest cars). The game runs the command and draws the card
again.

`windows/roomEditor` builds a room's card the same way (`roomEditorTemplate`
over `RoomEditorFacts`): where it is, its status, its people or customers,
elevator access, its eval, what it charges and its resale value, with the
buttons the game offers (`RoomEditAction`: rename, price, Set all, ticket
price, variety, sell). The game words what its catalog prices (`RoomPrice`,
`RoomCinema`: the price line, the films, the ticket price), and the card draws
a ladder's rung picker (`windows/rungPicker`) or a band's – and + buttons.
Set all opens `windows/batchPricingDialog` (`showBatchPricingDialog`), which
prices every room of a kind from the game's own preview and apply;
`windows/batchPricing` holds its bodies.

The scene is internal for now: `TowerEngine`'s public members mix what a game
calls with what the scene's own modules share, and its declarations name
internal types (`render/scale`'s `FLOOR` and `TILE`, `PinchTracker`,
`FlightPass` and others), so a game that mounts it pins an exact version.

For example, `import { MenuBar } from "@verticopolis/components/windows/menuBar"`.
A component draws itself from a model with lit-html, so a page writes no
markup for it:

```ts
import { MenuBar } from "@verticopolis/components/windows/menuBar";

const bar = new MenuBar(host, {
  label: "Game menu",
  menus: [{ id: "mb-file", label: "File", mnemonic: 0, items: [{ label: "New…", onPick: newTower }] }],
});
```

### The render model

`render/renderModel` declares everything the renderer reads: `RenderSim` (the
clock, the tower, the crowd and the effects of one frame), `RenderCatalog`
(the catalog fields it draws from) and `RenderRules` (whether a room is
present and operating, and the zoom limits). A game fills them from its own
simulation; the types are plain interfaces, so a game whose objects already
have those fields passes them through with no copy, and its typecheck fails
when one of them drops or retypes a field the renderer reads.

Each tower's catalog and rules are set with
`useTowerSource(tower, { catalog, rules })` from `render/towerSource`.
`presentation/catalogCheck`'s `refuseForeignCatalogs` lets a game refuse a
catalog with a kind this build has no art for, and `presentation/clockOf`
words the header's date and the clock for the panels.

### A game's own room, transport and scenery art and cast

A game can draw its rooms from its own image sheet and dress the crowd in its
own clothes, without forking the painters:

- `render/roomSheet`'s `setRoomSheet(sheet)` registers a `RoomSheet`: decoded
  pages and a `room(unit, scene)` function that answers a settled room's
  picture (a base rect, layers over it such as people, and whether to mirror
  it or repeat it across a lobby), `undefined` for a room it leaves to the
  procedural painters, or `null` for a room it should cover but has no frame
  for, which draws magenta stripes and logs an error. Rects use the atlas
  archive's `AtlasRect` and `Placed`. A room repaints only when its
  signature changes, so `room` reads only the signature's inputs: the unit's
  kind, state, width, occupants, `outForMeal` and subtype, and the scene's
  lights, opening hours, late-night bit and a layout `pick` fixed by the
  room's spot. With nothing registered the renderer draws exactly as before.
- `render/transportSheet`'s `setTransportSheet(sheet)` registers a
  `TransportSheet`: decoded pages, `shaft(kind)` answering an elevator kind's
  pieces (a `stop` and a `pass` floor stacked down the shaft, a top and a
  bottom cap, and the cab's back and front), and `flight(kind)` answering a
  straight one-story stair or escalator, a floor tall on the departure floor.
  `undefined` leaves a kind to the procedural painters, and flights that wind
  or climb a tall lobby always stay procedural. Every cab front still draws the
  FULL bar and the direction lantern over the sheet's picture. Set it before
  the scene is built: shafts redraw at the next structural sync and new cabs
  take the new pictures. With nothing registered nothing changes.
- `render/sceneryLook`'s `setSceneryLook(look)` registers a `SceneryLook`:
  `sky(hour)` answering the sky's `#rrggbb` fill for an in-game hour (read
  every frame), `cloud(weather)` answering the clouds' fill on a cloudy or
  rainy day, and `building(body)` answering a city building's pieces, once
  per building body as the city is built. A piece (`CityPart`) is a rect of
  a canvas the game drew, set from the body's bottom-left corner and drawn in
  order; a rect past the picture's edge repeats it (window grids), and a
  `night` piece fades in with the street lamps. Pieces share their pictures,
  one texture each, so a whole city stays a few textures. With `building` set
  the city's own roofs, window grids and beacons are left out, and a body it
  answers `undefined` for stays a plain silhouette. `crane(ctx, t, lit)`
  draws the rooftop crane in place of the tower crane, on the crane's base
  grid (`CRANE_GRID_W` by `CRANE_GRID_H`, mast at `CRANE_GRID_MAST_X`; the
  context comes scaled to it), with the decorative clock `t` in seconds and
  the evening lights. Each part left out draws as before; set it before the
  scene is built.
- `render/pixelSprites/cast`'s `setCast({ civilians, staff })` dresses every
  figure the scene draws (the ten civilians, the staff roles and the
  housekeeping crew, who keep their faces), and `setCast(null)` puts the
  default cast back. Set it before the scene is built. A look may wear a
  `fedora`, `bowler`, `cloche` or `newsboy` hat in its `hat` color, a
  `longSkirt`, a `coat` or an `apron`, and carry a `newspaper`.

### Styles

The whole game look is one import, which pulls in the tokens, the shared
components, every piece, the game layers and both color schemes, in cascade
order:

```js
import "@verticopolis/components/styles.css";
```

A page that wants only some pieces imports them from one stylesheet of its
own. Each piece imports what it needs (the tokens, and a window's title-bar
button), so naming a piece is enough, and inside one stylesheet a bundler
inlines each file once, in the order of its first `@import`:

```css
/* page.css: import this file once, from JS or a <link> */
@import "@verticopolis/components/styles/button.css";       /* .btn and its looks */
@import "@verticopolis/components/styles/window.css";       /* .win, .win-title (with the button) */
@import "@verticopolis/components/styles/well.css";         /* .well, .field */
@import "@verticopolis/components/styles/kv.css";           /* .kv */
@import "@verticopolis/components/styles/menu-bar.css";     /* the Win95 menu bar */
@import "@verticopolis/components/styles/overview-map.css"; /* the overview map (with the window) */
@import "@verticopolis/components/styles/overview-map-views.css"; /* its View row (with the map) */
```

The window modules bring their own stylesheet. `windows/menuBar` imports
`menu-bar.css`, and `windows/uiModal` and `windows/movableWindow` (so
`windows/desk/deskWindow` too) import `window.css`, so a page that uses only
those modules needs no stylesheet import for them. That needs a bundler that
loads CSS imported from JavaScript, as Vite does: plain Node has no loader
for `.css` and cannot import those modules, while a test runner built on a
bundler (Vitest) can. Their declarations do not carry the CSS imports.

When a module and a page's stylesheet bring the same sheet, the bundle may
hold two copies of it. That changes nothing on screen: each piece sits in a
cascade layer of its own and the tokens in theirs (see "Cascade layers"), so
a copy cannot move one piece ahead of another, and a page's own rules, a
token override on `:root` included, beat every copy. Importing the other
pieces from one CSS file rather than one JS `import` each still keeps the
bundle to one copy of each.

- `styles/retro-tokens.css` holds the colors, bevels and fonts every piece is
  skinned from. Every piece imports it, so a page imports it on its own only
  to read the custom properties.
- `styles/retro-components.css` is the button, window, well and key/value grid
  together, in that order.
- `styles/retro-page.css` is for a standalone page (the sprite gallery, the
  404 page): it imports the tokens and components itself and adds a full-page
  layout and a dark-ground override. `styles.css` does not include it.
- `styles/not-found.css` is the "page not found" page. It imports
  `retro-page.css` itself, so it is the only file that page needs.
- `styles/starlight.css` dresses a [Starlight](https://starlight.astro.build)
  docs site in the game's look: the tokens, `styles/starlight-theme.css` (the
  How to Play window's title bar, sidebar and well, and the title screen for a
  page with a hero), `styles/title-bar.css` and `styles/starlight-schemes.css`,
  in that order (a `customCss` entry). Starlight puts its own CSS in the `starlight` layer, so the site
  declares `@layer starlight, vc;` in a `<style>` through Starlight's `head`
  option: `head: [{ tag: "style", content: "@layer starlight, vc;" }]`. A
  `customCss` entry comes too late for that, since Astro puts the CSS a
  page's scripts import (the menu bar's, from `windows/menuBar`) ahead of
  `customCss`, and that CSS would set `vc` first.
  The title screen's skyline is `styles/splash-skyline.svg`, which the build
  writes beside the stylesheet, so a site serves nothing of its own for it.
- `astro/TitleBar.astro` and `astro/TitleScreen.astro` are the docs title bar
  and the title screen as [Astro](https://astro.build) components, for a
  Starlight site's `Header` and `Hero` overrides. Each takes everything it
  shows as props (the site's name, logo, links and buttons) and reads nothing
  from Starlight; the title bar takes Starlight's `Search` and `ThemeSelect`
  in its `search` and `theme` slots. The package lists the `astro-component`
  keyword, so Astro compiles them from `node_modules`. The gallery's
  [Docs sites](https://components.verticopolis.com/docs-sites/) page shows
  both:

  ```astro
  ---
  import TitleBar from "@verticopolis/components/astro/TitleBar.astro";
  import Search from "@astrojs/starlight/components/Search.astro";
  import ThemeSelect from "@astrojs/starlight/components/ThemeSelect.astro";
  import logo from "../assets/logo.png";
  const { siteTitle, siteTitleHref } = Astro.locals.starlightRoute;
  ---
  <TitleBar logo={logo} title={siteTitle} short="Help" href={siteTitleHref} github="https://github.com/Verticopolis/web">
    <Search slot="search" />
    <ThemeSelect slot="theme" />
  </TitleBar>
  ```
- `styles/starlight-schemes.css` gives a Starlight docs site's chrome the
  game's color schemes (the header, the selected row, the buttons and, in
  High Contrast, Starlight's own colors). Like the game's scheme files, each
  rule applies only under `html[data-scheme="skyline"]` or
  `html[data-scheme="high_contrast"]`, which the site sets from the scheme
  the player picked. `styles/starlight.css` includes it.
- `styles/starlight-menu-bar.css` puts the game's menu bar (`menu-bar.css`,
  which it imports) across the top of a Starlight site, above the title bar:
  the header grows by the bar's height. A site with the bar adds it as a
  second `customCss` entry after `starlight.css`, gives its Header override a
  host element with the `starlight-menubar` class first, and draws the bar
  into it with `windows/siteMenu`. A site without the bar leaves it out.
- `windows/siteMenu` is that bar. Every docs site wears the same one: File
  (the site's own items, then Print), Edit (Find, Copy Link to This Page),
  Options (Light, Dark or Match My Device, and the appearance schemes when the
  site offers them) and Help (the site's own items). `mountSiteMenu(root,
  deps, items)` draws it; `starlightDeps()` wires Print, Find, Copy Link and
  the look to a Starlight page, and `schemeDeps(key)` adds the schemes, kept
  under `key`. A `picked(code)` dep hears each built-in item's code (`print`,
  `find`, `copy_link`, `theme_light`, `theme_dark`, `theme_auto`,
  `scheme_<id>`), so a site can count picks:

  ```ts
  import { mountSiteMenu, schemeDeps, starlightDeps } from "@verticopolis/components/windows/siteMenu";

  mountSiteMenu(host, { ...starlightDeps(), ...schemeDeps("my-site-scheme") }, {
    file: [{ label: "Play Verticopolis", href: "https://verticopolis.com/" }],
    help: [{ label: "Player's Manual", href: "https://help.verticopolis.com/" }],
  });
  ```
- `styles/title-bar.css` is the docs title bar on its own: the `.vc-bar`
  markup a docs site draws in its header, and that a page outside Starlight
  (such as `cargo doc` output) can draw on a navy bar of its own. Such a page
  takes the rules out of their `vc.page` layer (and drops the `@import`)
  when it inlines the file: rustdoc's own stylesheets are unlayered, so they
  beat a layered rule, and the bar's links come out navy on navy.
- `styles/schemes/skyline.css` and `styles/schemes/high-contrast.css` are the
  optional color schemes. Each applies only under `html[data-scheme="skyline"]`
  or `html[data-scheme="high_contrast"]`, and goes last. `windows/schemes`
  lists the schemes with their names and sets or reads the attribute
  (`applyScheme`, `schemeOf`, and `loadScheme` and `saveScheme` under a key
  the page names). It imports no stylesheet and no lit, so a site's config
  can import it in Node. `windows/appearance` is the Appearance dialog that
  picks one (`openAppearanceDialog`, or `appearanceView` for a `ModalShell`
  the caller drives); it imports `styles/game/appearance.css`.
- `windows/settingsDialog` is the Settings dialog every game shares
  (`openSettingsDialog(shell, state, controls, { about })`): sound levels,
  reduced motion, the steady clock (shown on and greyed, with the game's own
  line, where a game always runs it), the passers-by and the tower's bridging
  (each left out where the tower has none). `windows/settingsPrefs` reads and
  writes the settings it shows under `vc.prefs`. `windows/sharedSettings`
  shares those, the appearance scheme (`vc.appearance`) and the screen
  saver's choices (`vc.screensaver`) between the games in one desktop shell:
  `SharedSettings.open(localStorage, { inShell })` asks the shell once at
  `/api/settings` on the game's own host, folds the shell's copy into the
  page's storage, and sends every later change of those keys back, so the
  other game opens with it. Pass it as the storage to `loadPrefs`,
  `savePrefs`, `loadScheme`, `saveScheme`, `loadSaverPrefs` and
  `saveSaverPrefs`. A change the shell does not keep (any answer but a
  2xx, or no answer) stays owed under `vc.settings.unsent`: the next open
  lets the page's value win for that key and sends it again. Outside a shell
  it is the page's storage alone.
- `windows/desk/deskManager` runs the 1994 desk's windows for a page:
  `DeskManager` keeps the focus, the stack, the taskbar's entries, the saved
  places and a maximize in step, for window ids the page names.
  `windows/desk/deskScreen` reads the screen for `deskMode` (with the
  `?desk=` switch), `windows/desk/deskTitle` puts a title screen on the desk,
  and `windows/desk/deskStore` reads and writes storage without throwing. See
  the site's desk doc.
- `windows/fileDialog/fileDialog` is the Open and Save As windows
  (`showFileDialog(shell, ctx)` in a `ModalShell`), and
  `windows/fileDialog/versionsDialog` is Previous Versions. They hold no
  storage: the caller lists the files, runs each command and names its files
  (`words`, `kinds` with their icon marks from `windows/fileDialog/fileIcons`,
  the kind Save As writes, and the name rules). Both import
  `styles/game/file-dialog.css`.
- `windows/elevatorSchedule/elevatorSchedule` is the elevator Schedule
  dialog (`showElevatorScheduleDialog(modal, ctx, { apply })` on a
  `ModalShell`): one row per floor of a shaft, top first, with its Serve stop
  and each car's home, the Waiting Car Response and Standard Floor Departure
  steppers, the cars-on-shift strip by hour, and, where the game's
  `scheduleAssist` rule offers them (`scheduleDialogUX` in
  `windows/elevatorSchedule/scheduleRules`), the presets, Auto-tune, the
  Auto check box and the advice line. The game gives every answer through
  the context (`ScheduleDialogCtx` in `windows/elevatorSchedule/scheduleState`,
  its shapes in `windows/elevatorSchedule/scheduleTypes`): its live stops,
  which apply at once, its Auto-tune, facts and preset answers, the
  ranges its controls keep to, and the words for an express whose stops
  follow a rule of the game's (`expressRule`). OK hands the schedule to `apply`; Cancel, Esc,
  the ✕ and a click outside ask once before discarding changes. Like every
  modal view it is the shared modal's fixed box: centered, moved by its
  title bar, with no resize, minimize or maximize; its body scrolls on a
  short screen. It imports `styles/game/elevator-schedule.css`.
- `windows/titleScreen/titleScreen` is the game's title screen: the dusk
  sky, sun and skyline (`titleSceneTemplate`), the wordmark
  (`wordmarkTemplate`), and `titleScreenTemplate(view)` with the buttons, the
  small print and the optional mute, install and sponsor corners the caller
  hands in. A page renders it into its own `#splash` container. It imports
  `styles/game/splash.css` and `styles/game/splash-corners.css`.
- `windows/alertCard` is the alert card (`new AlertCard(doc, id, view)`): a
  modal dialog that holds the page until one of its buttons is pressed, such
  as a crash card, or a wait card with no buttons that its caller closes.
  `windows/updateBox` is the update box (`updateBoxView(view, actions)` for a
  `ModalShell`): what is new, the build lines, Later and Update now. The
  caller writes every word. Their look is `styles/game/dialogs.css`, part of
  `styles.css`.
- `windows/fireworks` is the pixel fireworks (`playFireworks(doc, host,
  opts)`, which returns `stop`), drawn first inside the dialog a caller
  names; its look is `styles/game/launch-fireworks.css`. The sky's steps
  (`newSky`, `stepSky`, `stillSky`, `drawSky`) are exported too.
- `windows/notFoundDesk` is the "page not found" desk
  (`notFoundDeskTemplate(view)`, with `trayClock` and `msToNextMinute`) that
  a site's 404 page renders into its `#app` with `styles/not-found.css`.
- `windows/bars/topBar` is the game's Information bar (the badge, the six
  meters and the speed, history, save and sound buttons) and
  `windows/bars/statusBar` the status bar under the tower:
  `topBarTemplate(view, actions)` and `statusBarTemplate(view)` render into
  the game's own `<header id="topbar">` and `<footer id="statusbar">`, keep
  the ids the stylesheets name, and take every text ready to show. Every
  Information bar control but the speeds is optional: an action left out of
  `TopBarActions` draws no control, and `brand: false` leaves out the
  badge. Their look
  is `styles/game/topbar.css` and `styles/game/menubar.css`.
- `windows/palette/toolPalette` is the game's Tools window: `ToolPalette`
  draws the pinned tools and a section per category into the game's
  `.palette-scroll`, and the phone's category tabs into its `.palette-tabs`.
  The game hands in each tool's name, price, swatch (a color, and optionally
  a `swatchImage` picture drawn over it) and description and which are locked, out of reach of the funds or picked (`update(view)`); the window
  keeps the open tab, the "new" pips and the folds (stored under a key the
  game names). `windows/palette/paletteFit` (`PaletteFit`) fits the desktop
  window's tools without a scrollbar, and `windows/palette/paletteCollapse`
  (`PaletteCollapse`) adds the title bar button that folds the window into a
  strip. Its look is `styles/game/tools-stage.css`.
- `styles/game/*` is the game page's own layout. It targets the game's markup
  and depends on the order `styles.css` gives it, so import `styles.css`
  rather than these files one by one.

#### Cascade layers

Every rule the components ship sits in a cascade layer under `vc`, declared
in this order at the top of every stylesheet:

```css
@layer vc.tokens, vc.base, vc.components, vc.windows, vc.page;
```

- `vc.tokens`: `retro-tokens.css`, the custom properties.
- `vc.base`: `game/base.css`, the reset and the document.
- `vc.components`: the button, window, well, key/value grid and menu bar,
  each in a layer of its own in that order (`vc.components.button` through
  `vc.components.menu-bar`, declared in a second statement), so a second copy
  of a sheet cannot change their order.
- `vc.windows`: the game sheets a window module imports itself
  (`game/file-dialog.css`, `game/splash.css` with `game/splash-corners.css`, `game/screen-saver.css`,
  `game/appearance.css`, `game/scenario-list.css`, `game/elevator-schedule.css`), each in a layer of its own in that order
  (`vc.windows.file-dialog` through `vc.windows.elevator-schedule`, declared in a
  third statement). A bundler can put the copy a module imports after the
  page's `styles.css`; in its own layer below `vc.page`, that copy cannot
  undo what the game's layout, phone and scheme sheets change in it. Every
  `vc.page` rule beats these sheets, so the few of their rules that must
  still beat a page-wide rule (their focus rings over a docs site's and High
  Contrast's, the splash's buttons on the desk title screen, the screen
  saver's missing outline, the sponsor label's color) sit in a `vc.page`
  block at the end of the sheet. Each of those wins by its specificity, so a
  late second copy of it changes nothing.
- `vc.page`: the overview map (`overview-map.css`, `overview-map-views.css`,
  which lay out the game's stage around the map), the game's layout
  (the rest of `styles/game/*`), the color schemes and the standalone pages
  (`retro-page.css`, `not-found.css`), in the order `styles.css` imports them,
  and the docs pages (`starlight-theme.css`, `title-bar.css`,
  `starlight-schemes.css`, then `starlight-menu-bar.css`).

A later layer beats an earlier one whatever the selectors, and a rule a page
writes outside any layer beats every `vc` rule, wherever the bundler puts the
two stylesheets. So a page restyles a piece with an ordinary rule, and a
token override on `:root` always wins. Two things work the other way round:
a `!important` inside a `vc` layer beats an unlayered `!important`, and a page
that puts its own CSS in layers orders them against `vc` with a statement of
its own before it loads the components (for example `@layer vc, app;`, or
`@layer starlight, vc;` on a Starlight site so the menu bar keeps its look).
That statement has to come before the first components CSS on the page,
including the sheet a window module imports, which a bundler may put ahead of
the page's own stylesheets.

Every stylesheet counts as a side effect, so a bundler keeps a CSS import even
though nothing names what it exports.

## Build and test

```sh
npm ci
npm run typecheck        # the library, then its tests, scripts/ and e2e/ (gallery/ reads lib/, so the Gallery workflow checks it after building)
npm run lint             # ESLint on src/, scripts/, gallery/ and e2e/, with eslint-plugin-lit on the templates
npm run icons:check      # the pixelarticons paths match the package; `npm run icons` rewrites them
npm run format:check     # Prettier; `npm run format` rewrites the files
npm test
npm run build                 # compiles src/ into lib/, what the package ships
npm run pack -- 0.0.0-local   # writes dist/verticopolis-components-0.0.0-local.tgz
```

The unit tests and the sprite atlas bake draw from hand-written render
catalogs (`src/tests/catalogFixture.ts`, one per mode) and render rules
(`src/tests/renderRules.ts`), so they need no simulation. A game bakes the
atlas from its own Modern catalog with
`npm run atlas -- --catalog <file>` ([docs/atlas.md](docs/atlas.md)). Every pull request and
push to `main` packs the tarball as a workflow artifact.

## Gallery

The component gallery is an Astro and Starlight site in `site/`, built on the
same shell as the player's manual and the engine docs: the package's
Starlight stylesheet, a title bar, and a working menu bar across the top.
Its File menu opens the game, the package on npm and the source, and prints
the page; Edit finds and copies a link; Options picks light, dark or the
device's look and a color scheme (Standard, Skyline, High Contrast); Help
links to the manual, the engine docs and the issue form.

Each page mounts demos from `gallery/` (`gallery/demos.ts`), which load the
built package from `lib/` the way a consumer would:

| Page | What it shows |
| --- | --- |
| Buttons, Windows, Wells | the chrome, in the scheme Options picks |
| Menu bar | a sample menu bar, the same component the site's own bar uses |
| Message boxes | `windows/messageBox` in the modal: a message, a question, a warning with its icon, and a notice |
| Alert cards and updates | `windows/alertCard`: a crash card with a status line and a wait card; `windows/updateBox` in the modal, after one version and after several |
| Appearance | the Appearance dialog; OK dresses the site in the picked scheme |
| Open and Save As | the Open, Save As and Previous Versions windows over a made-up folder that lives only on the page |
| Elevator schedule | `windows/elevatorSchedule`, the elevator Schedule dialog, over a made-up Modern elevator and a Classic express, with what the game hands it |
| Title screen | the game's title screen in a frame, with sample buttons and every corner, and the same screen on the desk, where the main button wears the scheme's accent |
| Map window | the tower map in a stage of its own over a made-up tower, with its views, legends, keys and taps |
| Fireworks | `windows/fireworks` behind a sample welcome box; a still frame with reduced motion |
| Page not found | `windows/notFoundDesk`, the 404 desk, in a frame |
| The desk | the 1994 desk live: desk windows that move, minimize, maximize and resize, the window menu, the Help window over a sample manual, and the taskbar with its Start menu and tray |
| Pocket desk | the desk on an upright phone: the tower window filling the screen with the Information bar, the view and Tools inside it, and the Bulletin opening across its top |
| Control Panel | the desk's Control Panel with its large icons; a press says which icon it was, and Sounds flips its name |
| Screen saver | each of the five savers as a still frame, and the Screen Saver dialog with its preview |
| Information bar and status bar | the game's top bar of meters and buttons and its status bar, in a frame over the game's desktop stylesheet |
| Tools window | the game's Tools window with made-up tools: stars lock and unlock them, low funds dim them, and a category folds |
| Where windows open | `defaultLayout` drawn to scale on three screen sizes |
| Icons | every icon |
| Docs sites | the Astro title bar and title screen a docs site builds with |
| Sounds | each action effect, both music tracks and the ambience of each part of a tower |
| Lobbies, Stairs and escalators, Elevators | hand-written slices of a tower: ground and sky lobbies one to three stories tall, halls of two heights, stairs, escalators and elevators |
| Rooms | every room and variant at an hour it is open, with a share of its capacity inside so its furniture shows |
| People | every look a figure wears (the visitors, the housekeeping crew, the staff and the thief), each walk frame, pose and mood, and the room builds |
| Docs | [ARCHITECTURE.md](ARCHITECTURE.md) and the pages in `docs/`, copied from the repository at build time |

```mermaid
flowchart LR
  lib["lib/ (npm run build)"] --> demos["gallery/demos.ts"]
  fixture["src/tests/catalogFixture.ts"] --> demos
  demos --> pages["site/src/content/docs/*.mdx"]
  docs["ARCHITECTURE.md · docs/*.md"] -->|"sync-pages.mjs"| pages
  pages --> dist["site/dist/"]
```

Each room, scene and section of the People page links to where the player's
manual (help.verticopolis.com) covers it; the pages and anchors live in
`gallery/manual.ts`.

The Docs pages have one source, the Markdown files in this repository:
`site/scripts/sync-pages.mjs` copies the pages listed in `site/pages.json`
into the site before each build, points their links at the site or at
GitHub, and turns each mermaid block into a diagram drawn in the browser.

The scenes, rooms and people are painted from the components' own render
catalog (`src/tests/catalogFixture.ts`). The overview map is not on it, since
it draws a running tower.

```sh
npm run build           # first: the gallery and its config (site.mjs) read lib/
npm run gallery:install # the site's own packages (site/package-lock.json)
npm run gallery         # a local server with the site
npm run gallery:build   # writes site/dist/
```

The Gallery workflow builds it on every pull request that touches the source,
the demos, the site or the docs it shows (its "Build the gallery" check reports on every pull
request, and skips the build when none of those changed), and publishes it to
GitHub Pages from `main`
(components.verticopolis.com). Each open pull request that changes the
gallery gets a preview at `pr-preview/pr-<number>/` under the same site,
linked in a comment on the pull request; the preview goes away with the next
deploy after the pull request closes. `GALLERY_BASE` sets the folder a build
is served from.

## Screenshot tests

The Screenshots workflow drives the gallery site in Chromium and compares
each piece with the images in `e2e/__screenshots__`, with a spec of its own
for most desktop pages and dialogs (`e2e/*.spec.ts`) and `gallery.spec.ts`
for the other controls, the tower pages and the docs pages: the site's header and each menu of its menu bar open,
the buttons, windows, wells, icons, the sound board, the sample menu bar
closed and with each menu open, each message box, the alert cards and update
boxes, the Appearance dialog, the Open window and its focus rings, the title
screen on its own and on the desk, the Information bar, the Tools window, the
Map window, the Control Panel, the Screen Saver dialog and the Settings
dialog, mostly in every
color scheme; the desk with its Start menu, its window menu, the Help window
and a maximized and a minimized window in every color scheme; the pocket
desk on an upright phone in every color scheme and held sideways, clear of a
notch's insets; the fireworks, the page not found desk and the docs sites'
title bar and title screen; plus the desk layouts, each tower scene, room
sprite and people figure once, on a desktop and a phone screen. Many specs
also press the pieces and check what the page heard. A change that moves a
pixel fails the check, and the run keeps the diffs as an artifact.

"Compare the gallery screenshots" and "Build the gallery" are required checks
on `main`. Each reports on every pull request and skips its work when the
pull request changes nothing it reads.

The baselines come only from the pinned Playwright image
(`mcr.microsoft.com/playwright:v<version>-jammy`, the version in
`package-lock.json`), since glyph and canvas rasterization differ across
Chromium builds. To refresh them, push a commit whose message contains
`[update-screenshots]`; the Update screenshots workflow renders them in that
image and pushes them back as a commit on the branch. Run from the Actions
tab on `main`, it opens a pull request with the images instead of pushing to
`main`. Review that commit's images like code. The same image works locally:

```sh
npm ci && npm run gallery:install
docker run --rm --ipc=host -v "$PWD":/work -w /work \
  mcr.microsoft.com/playwright:v<version>-jammy \
  sh -c 'CI=1 npx playwright test --update-snapshots'
```

`npm run screenshots` on any other browser runs the specs but skips the
pixel comparison (`PW_VISUAL=1` compares anyway).

## Releasing

A pull request that changes what the package ships adds a change note under
[`.changes/`](.changes/README.md), named after its branch, with its level
and its [`CHANGELOG.md`](CHANGELOG.md) entries: **major** for a breaking
change to a stable subpath's exports or a stylesheet's selectors, **minor**
for a new export, component or look, or any change to an internal subpath,
**patch** for a fix, and `none` for a change that ships nothing new. Notes keep two open pull requests from editing the
same changelog lines. The **Change notes** check requires one when a pull
request changes what the package ships (the paths are in
[`.changes/README.md`](.changes/README.md)), and refuses a feature pull
request that changes the version or the changelog's version sections.

A game can also install the package straight from a GitHub commit
(`"@verticopolis/components": "github:<owner>/<repo>#<commit>"`): the
`prepare` script builds `lib/` when npm installs it from git, the way
`prepack` does for `npm pack`.

**Cut release** (`.github/workflows/cut-release.yml`) opens the release PR,
as in the game's repository: run it from the Actions tab on `main`. It runs
`scripts/cut-release.ts`, which takes the highest level among the change
notes, raises `version` in `package.json` and `package-lock.json` with
`npm version`, writes the notes' entries into a new `## <version> (<date>)`
section of `CHANGELOG.md` (each led by its level, the highest first),
deletes the notes, commits that to `release/<version>` and
opens the "Release components <version>" PR. While the package is 0.x, a
**major** note raises the minor version; 1.0.0 comes only when the version
is named in the run. Leave the version empty for the level the notes ask
for, or name a later one. It refuses while another release PR is open. The
PR comes from the workflow token, which starts no checks, so start them with
the run button on the PR, or close and reopen it. The workflow needs "Allow
GitHub Actions to create and approve pull requests" (Settings, Actions,
General). To cut one by hand instead, run `node scripts/cut-release.ts` on a
clean `release/<version>` branch off `main`.

When the release PR merges, **Release components**
(`.github/workflows/components-release.yml`) packs that commit, tags
`v<version>` on it, publishes the GitHub release (named after the tag, and
Latest unless it is a prerelease) with the version's changelog section, the
tarball and its checksum, and then publishes that same tarball to npm and
bakes the sprite atlas onto the release ([docs/atlas.md](docs/atlas.md)). It
refuses a version with no changelog section, before it tags anything. Only the npm publish waits on the
`registry` environment, which only the owner approves, so a release takes
one approval. npm publishing uses
trusted publishing, so no npm token is stored anywhere and each version
carries an npm provenance statement.

A push that leaves the version alone releases nothing. A tag, release or npm
version that already exists is left alone, so running the workflow again
from the Actions tab on `main` finishes what a failed run started.

## Contributing

The components came out of the game's repository, and its rules came with
them: American English, no em-dashes in prose, a 500-line ceiling per source
file, and unit tests that assert what they name, with hand-written fakes.
Every piece of UI is drawn with lit-html templates and `@event` bindings;
markup strings and hand-built DOM are not allowed.
[CONTRIBUTING.md](CONTRIBUTING.md) has the rules in full.

Pull requests and issues for the components open here. The game takes a
change when a pull request in Verticopolis/web raises its
`@verticopolis/components` pin.

## History

This repository was extracted from `maniator/verticopolis`, now
Verticopolis/web, with every past path of every file kept, so `git log` and
`git blame` reach back to each line's first commit with the original authors,
dates and messages. `#123` in an old commit message was rewritten to
`Verticopolis/web#123`, the issue or pull request it meant.
`history/commit-map.txt` maps each commit here to the one it came from.

## License

Code is MIT, see [LICENSE](LICENSE). The visual and audio assets are CC BY 4.0,
see [ASSETS-LICENSE.md](ASSETS-LICENSE.md).
