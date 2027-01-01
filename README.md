# Stephen Dashboard

A personal dashboard that works like a desktop: tap an icon and the app opens in its own window.

- **Computer:** windows can be dragged, resized, minimized, maximized, and switched from the taskbar. The windows you had open come back when you reload.
- **Phone:** you get a home screen of icons. Apps open full screen, and the bottom bar has **All apps**, **Home**, and **Open apps** (switcher) buttons.
- **Installable:** it's a Progressive Web App (PWA), so it can be added to a phone home screen or installed on a computer, opens without browser chrome, and keeps working offline.

**To-do sticky note:** the dashboard has a sticky note that gathers what needs doing from every app: Rolodex follow-ups, LOI follow-up tasks and quiet companies, investor follow-ups and updates owed, Land Search follow-ups, Vendor Hall meetings, tours, follow-ups, and to-dos, stale card prices, and unfinished Tasks. Tick an item to finish it, or tap it to jump straight to it in its app. Tap "To do" to fold the note away.

## Built-in apps

| App | What it does |
| --- | --- |
| Notes | Write and keep notes |
| Tasks | To-do list with filters |
| Rolodex | Your contacts as a turning card file: reach-out reminders, iPhone import, export (.vcf / .csv), a corkboard of who knows whom, and a map of where everyone lives |
| Calculator | Basic calculator (keyboard supported) |
| Clock | Time, date, and a stopwatch with laps |
| Settings | Theme, wallpaper, accent colour, web apps, install, reset |
| LOIs *(Astra Retrieval folder)* | Astra Retrieval business development: companies, pipeline, LOIs, follow-ups, analytics |
| Land Search *(Astra Retrieval folder)* | Go through every government in the country for ground-station sites: **Governments** (state → county → city/town/township drop-downs from the Census Bureau, plus tribal nations); **School districts** (every district in each state from the Census Bureau, with phone, office, enrollment, and school counts from the NCES directory); each one gets its map/GIS data link, website, phone, current leadership (Wikidata), contacts, parcels of interest, and notes, marked Interested / Maybe / Not interested; **Institutions** on a map (universities & colleges from IPEDS, museums and planetariums from OpenStreetMap + Wikidata) with the same interest tracking; a **Pipeline** of everything marked Interested (found → contacted → talking → agreement / declined) with an activity log and follow-ups a week out that land on the sticky note; **Coverage** notes what's connected and has a connection check |
| Investors *(Astra Retrieval folder)* | Fundraising tracker: rounds, investors with contact info and people, stages (to contact → contacted → following up → meeting → due diligence → term sheet → committed / passed), why they passed, "keep in mind" firms carried into the next round, an investor-update list, Paste from spreadsheet (websites, emails, contact links) and Export to Excel |
| Outreach *(Crew Orchard folder)* | Crew Orchard customer outreach: everyone you reach out to with name, position, company, industry, company size, location, email, phone, LinkedIn, website, and how you found them; a searchable **Customers** list (filter by stage or industry), a **Pipeline** board (to contact → contacted → following up → replied → meeting / demo → trial / pilot → customer / not interested), a timeline per person ("Log contact"), follow-ups that land on the sticky note, **Import** from a spreadsheet (.xlsx with several sheets, or .csv: any sheet with a Company, Lab, University, or Name column; each sheet's name becomes the industry, matching columns fill their fields, the rest goes to notes, duplicates are skipped) and Export CSV |
| Vendor Hall | Planning a hall of permanent and temporary vendors with plenty of seating: an **Overview** (the vision, target spots and seats, opening date, vendor rent signed against the leading location's rent, and what's coming up); **Vendors** as a list or a board by status (not contacted, contacted, meeting set, interested, signed, and not interested), each with contact info, permanent or temporary spot, needs, and a timeline, plus **Import** from a spreadsheet (.csv, or pasted rows; vendors already there are skipped); **Locations** with rent, size, spots, seats, features, pros, and cons, as cards or compared side by side, with tours and landlord follow-ups; **To-dos** with an optional starter checklist; and **Notes** by topic. Meetings, tours, follow-ups, and to-dos that are due land on the sticky note |
| The Manavault *(Collecting folder)* | Magic and Pokémon cards kept in **binders** on the shelves of a lamp-lit card room drawn to look real (walnut shelves on iron brackets, damask wallpaper, leather binders, and a gilt-framed portrait of the dog under the picture lamp). Make, name, rename, recolour, and reorder binders (drag them along the shelves). Each binder mirrors a real one: pick its **pocket grid** (4, 9, 12, or 16-pocket, or any rows × columns) and **page count**, and whether page 1 sits on the right of the inside cover. Each binder is for one game, **Magic** or **Pokémon**, chosen when you make it (Pokémon binders carry a gold PKMN tag on the spine). A Pokémon binder can be a **Pokédex binder**: each pocket holds one Pokémon in Pokédex order (from #001, or wherever you choose), filled to start with a random card of that Pokémon as one you're looking for; click a spot to choose the exact card from every card of that Pokémon, and fill in its details. Each time a Pokédex binder is opened it checks TCGdex for new Pokémon and fills any new or empty spots. When the Pokédex doesn't fit, it offers to **continue in a new binder** (same size, starting where this one ends) or to add pages. The plaque over the shelves counts cards owned and wanted for Magic and Pokémon separately. Inside a binder, add cards from **Scryfall** for Magic or **TCGdex** for Pokémon: type a name and pick from every printing, run any Scryfall search (`e:dsk r:m`), or search for a **set** and tick which of its cards to add from a checklist (filter, rarity, art style, and hide ones you already have). Search in **any language** with the language picker beside the search box, or All languages: Magic through Scryfall (English, Japanese, French, German, Italian, Spanish, Portuguese, Korean, Russian, Chinese, and Phyrexian), and Pokémon through TCGdex (17 languages, Japanese, Chinese, and Korean cards under their own names, like ピカチュウ); the choice syncs, and a non-English card shows its language tag (JA, FR, and so on). For a card neither source has, or one you'd rather show with your own photo, **＋ Add a card by hand**: its name, set, number, rarity, year, language, finish, your own market price, and a photo you take or choose. Any card's editor can swap its picture for your photo and back. Every printing shows its **art style** (Regular, Borderless, Showcase, Galaxy foil, Poster, and so on), and Style chips narrow the results to the styles you want. Put new cards after the last card, in empty pockets, at a page and pocket, or insert there and push later cards along; clicking an empty pocket aims the next add at it. Cards you don't own yet show in **grey** and colour in once you own them. Hover a card in the binder for quick buttons: **+ / ✓** marks it owned, and **✦** switches it between non-foil, foil, and etched (whichever that printing comes in), with its market price following. Each card keeps its exact printing, finish, copies (duplicates are flagged, including the same card in other binders), purchase price, its share of shipping, market price (TCGplayer, via Scryfall or TCGdex, or your own), grading (raw / sent to grade / graded with company and grade), signed, the deck it's in, on display, and notes. Flip through the binder spread by spread, or see all pages (drag cards between pockets to swap them, or set a card's page and pocket), or switch to a **spreadsheet**, for one binder or every binder at once: edit in the cells (the column headings stay frozen while you scroll), sort by any column, filter, bulk-change selected rows, totals (value, paid, gain, cost to complete), and CSV download. Each binder's figures row has a **Show…** button to hide or show Value, Paid, Shipping, and Gain (one synced choice for every binder). On a phone, the open binder is zoomed to fit: **pinch to zoom**, drag to move around, or use **− / + / Fit** (ctrl + scroll zooms on a computer). A **Sales & trades ledger** (the green book on the shelf) records sales, trades, and buys: the cards that went out and came in, money either way, and fees and postage, with profit against what you paid, the trade balance in market value, and totals; saving a deal updates the binders (fewer copies, emptied pockets, incoming cards filling the wants they match). Deals still waiting on payment or cards go on the sticky note |
| Collectibles *(Collecting folder)* | A log of everything else you collect (coins, comics, LEGO, figures, sneakers, watches, and so on): name, category, quantity, condition, grading, what you paid and when, what it's worth now, where it's kept, a photo (shrunk and stored with the item, so it syncs), a link, and notes, each marked **own it**, **want it**, or **sold** (with what it sold for). Totals of value, paid, and gain, plus sales against what you paid; category chips, search, sort, grid or list, and CSV download |
| Game Plan *(Planning folder)* | Goals, ideas, and a place to think them through, grouped into sections (Business and career, and Money, to start; add, rename, reorder, or remove your own). Jot down an idea in a line; it can stand alone, sit under a goal, or become a goal for a year. Each has its own page with a status, free-form notes, four guided questions (why it matters, what's in the way, the smallest first step, and what done looks like), and steps with dates, plus two optional extras: a **number to track** (dollars or a count, with progress, history, and how much a month it takes) and a **money calculator** (still needed, left each month, first year, and how long until it pays for itself). The **Ladder** tab shows how each thing pays for the next: put goals, ideas, or anything else on rungs (a regular job, a first business, and so on), with what each costs to start and what it adds a month. A rung can hold several things you do at once (a job and a book), and you choose what from lower down stops when you reach it; drag to reorder, mark the rung you're on, and it estimates when you'd reach each one. Steps that are due, goals whose number hasn't been updated in a month, and a next rung you've saved enough for land on the sticky note |
| New Year's Bingo Cards *(Planning folder)* | Bingo cards for the year ahead: pick a size (3 × 3, 4 × 4, or 5 × 5, with or without a free space), fill the squares with what you hope to do (or tap an idea), and shuffle them. Then mark squares off as they happen: finished rows, columns, and diagonals light up as bingos. Make as many cards as you like, for any year, and save one as a picture to print or share. Cards with empty squares show on the sticky note |

**Web apps:** in Settings → Web apps you can add any website. It gets the site's own icon, and it opens inside a window. Some sites (Google, Facebook, banks, …) refuse to be shown inside other pages. For those, use the **Open in tab** button in the window's toolbar.

Data is stored in the browser on each device. Connect **Supabase** to sign in and sync across devices, with the database managed from this GitHub repo. See **[docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md)** for the step-by-step guide.

## Run it locally

There's no build step, just static files. Serve the folder with any web server:

```bash
npx http-server -c-1 .     # or: python3 -m http.server 8080
```

Then open <http://localhost:8080>. To try it on your phone, open `http://<your-computer-ip>:8080` while both are on the same Wi-Fi. Offline mode and installing need HTTPS, so you'll want a deployed copy for those.

## Where it's hosted

Live at **<https://stephendashboard.vercel.app>**. It's hosted on Vercel, which redeploys automatically whenever `main` changes on GitHub, and needs no build step.

Install it from there:
- iPhone/iPad (Safari): Share → Add to Home Screen
- Android (Chrome): menu → Install app
- Computer (Chrome/Edge): install icon in the address bar, or Settings → Install inside the dashboard

Any static host works too (Netlify, Cloudflare Pages, GitHub Pages). If you move it, update `supabase/auth.json` so sign-in emails link to the new address.

When you deploy changes, bump `VERSION` in `sw.js` so installed copies pick up the new files.

**Arranging icons:** drag an icon to a new spot on the dashboard or inside a folder (on a phone, press and hold it first, then drag). Alt + arrow keys move the focused icon too. The order syncs to your other devices.

**Phones and the iPhone Duo:** narrow screens, and short touch screens (a phone on its side, an unfolded iPhone Duo in landscape, or either half of its Split View), get the phone layout: one app at a time, full screen. In landscape the to-do note sits beside the icons, the bars get slimmer, and The Manavault fits a whole binder spread on screen. On the iPhone Duo (any phone screen that keeps a column down its right edge for the time and status icons), the dashboard runs edge to edge: no top bar and no taskbar, with app backgrounds running under the status column and their content kept clear of it, and a faint shade keeping the time readable. One round **Controls** button at the foot of that column opens Home, All apps, Open apps, your account, and Sign out. When iOS reports a stale, shorter page after the Duo unfolds or turns, the installed app sizes itself from the real screen height. Other wide phone screens get a side rail of those buttons, and plain iPhones keep the bottom bar in portrait.

## Project layout

Every app is self-contained so it can be split off later: **one folder of code + styles, and (if it stores data) one migration file**.

```
index.html                    page shell (desktop, taskbar, launcher, switcher)
manifest.webmanifest          PWA metadata (name, icons, colours)
sw.js                         service worker (offline cache)
css/styles.css                shell styles + shared buttons/inputs; theme tokens at the top
js/main.js                    wires up icons, taskbar, launcher, switcher, session restore
js/wm.js                      window manager (open/focus/drag/resize/min/max/close)
js/config.js                  Supabase URL + publishable key (empty = local-only)
js/account.js                 top bar sign-in / sign-out and the sign-in dialog
js/cloud.js                   Supabase sign-in + offline-first synced collections
js/synced.js                  settings that sync between devices (loadSetting / saveSetting)
js/settings-sections.js       lets apps add their own section to Settings
js/prefs.js, storage.js, ui.js, pwa.js   small shared helpers

js/apps/index.js              app registry: the one list of installed apps
js/apps/notes/                notes.js, notes.css        ⇄ supabase/migrations/*_notes.sql
js/apps/tasks/                tasks.js, tasks.css        ⇄ supabase/migrations/*_tasks.sql
js/apps/web-apps/             web-apps.js, web-apps.css  ⇄ supabase/migrations/*_web_apps.sql
js/apps/rolodex/              rolodex.js (entry), drum.js (the turning card file), cards.js, contact.js,
                                followups.js, web.js (connection corkboard), editor.js, import.js + vcard.js
                                (iPhone .vcf / .csv import), export.js, map.js + geo.js (map, places looked
                                up on OpenStreetMap), config.js (quick-tap choices)
                                ⇄ supabase/migrations/*_rolodex*.sql
js/apps/calculator/           calculator.js, calculator.css   (no data)
js/apps/clock/                clock.js, clock.css             (no data)
js/apps/settings/             settings.js, settings.css
js/apps/astra-retrieval/      Astra Retrieval folder (logo + list of apps inside it)
js/apps/crew-orchard/         Crew Orchard folder (logo from creworchard.com + list of apps inside it)
js/apps/crew-outreach/        the Outreach app (inside Crew Orchard): customer outreach. config.js (stages, industries, sources),
                                data.js, views.js (customers list, pipeline, customer page, forms, CSV export),
                                import.js (Import from .xlsx / .csv)
                                ⇄ supabase/migrations/*_crew_customers.sql
js/apps/loi-tracker/          the LOIs app (inside Astra Retrieval): Astra Retrieval business development
                                config.js (products, use cases, stages, reminder days), data.js, form.js,
                                editors.js, views/  ⇄ supabase/migrations/*_lois.sql, *_business_development.sql
js/apps/investor-tracker/     the Investors app (inside Astra Retrieval): fundraising rounds and investor outreach
                                config.js (stages, pass reasons, reminder days), data.js, form.js, editors.js,
                                views/ (pipeline, investors + firm page, updates),
                                excel.js + xlsx.js (Export to Excel), import.js (Paste from spreadsheet)  ⇄ supabase/migrations/*_investors.sql
js/apps/land-search/         the Land Search app (inside Astra Retrieval): governments-view.js, institutions-view.js
                                (+ institutions.js, leaflet.js), pipeline-view.js, coverage-view.js (+ diagnostics.js),
                                schools-view.js + schools.js (school districts), record-editor.js (interest, stage, map link,
                                contacts, parcels of interest…), data.js,
                                sources.js (Census TIGERweb + OpenStreetMap), contacts.js (Wikidata), config.js, geo.js
                                ⇄ supabase/migrations/*_land_sites*.sql
js/apps/vendor-hall/          the Vendor Hall app: vendor-hall.js (entry), overview.js, vendors.js, locations.js, tasks.js, notes.js,
                                import.js (vendors from a spreadsheet),
                                parts.js (forms, timeline, and "Log contact", shared by the screens), data.js,
                                config.js (statuses, categories, features, starter checklist)
                                ⇄ supabase/migrations/*_vendor_hall.sql
js/apps/collecting/           Collecting folder (The Manavault and Collectibles open from inside it)
js/apps/collectibles/         the Collectibles app (inside Collecting): collectibles.js, collectibles.css
                                ⇄ supabase/migrations/*_collectibles.sql
js/apps/card-tracking/        The Manavault app (inside Collecting): card-tracking.js (entry), shelves.js (the room and its binders),
                                binder.js (binder pages, the card editor, copies with their own details),
                                graded.js (the graded case: every graded card, in binders or not),
                                finder.js (adding cards), sheet.js (the spreadsheet), deals.js (the sales & trades ledger),
                                sources.js (which source each game uses, and price refreshes for both),
                                scryfall.js (Magic: names, printings, searches, prices), pokemon.js (Pokémon, from TCGdex), dex.js (Pokédex binders),
                                textures.js (wood, wallpaper, leather, felt drawn as SVG), parts.js, data.js, config.js
                                ⇄ supabase/migrations/*_card_binders.sql, *_card_deals.sql, *_card_case_and_condition.sql, *_card_games.sql, *_card_lang.sql, *_card_pokedex.sql
js/apps/planning/             Planning folder (Game Plan and New Year's Bingo Cards open from inside it)
js/apps/game-plan/            the Game Plan app (inside Planning): game-plan.js (entry), home.js (sections), page.js (one goal or
                                idea), ladder.js + climb.js (the Ladder view, and its sums), parts.js, data.js (and the sums), config.js (starting sections, statuses, and questions)
                                ⇄ supabase/migrations/*_game_plan.sql, *_plan_ladders.sql
js/apps/new-years-bingo/      the New Year's Bingo Cards app (inside Planning): new-years-bingo.js (entry), card.js (the rules:
                                squares, sizes, shuffling, and bingos), ideas.js (suggested squares), picture.js (the card as a PNG)
                                ⇄ supabase/migrations/*_bingo_cards.sql
js/folder.js                  createFolder() helper used by folders
js/arrange.js                 moving icons around (dashboard and folders); the order syncs
js/todos.js                   the dashboard's to-do sticky note (gathers every app's todos())
js/intents.js                 open an app at a particular record (used by the sticky note)

supabase/migrations/          database tables, applied by GitHub Actions
.github/workflows/supabase.yml   the Action that applies them
```

Apps only depend on the shared helpers in `js/` (never on each other).

## The Manavault: prices and cards

- **Card data and market prices** come from **Scryfall** for Magic and **TCGdex** for Pokémon, straight from the browser, no keys. Both give TCGplayer's market prices (TCGplayer's own API is closed to new developers). Pokémon cards come in TCGplayer's printings (Normal, Holo, Reverse holo, 1st Edition, and Unlimited), each with its own price; TCGdex's Pokémon TCG Pocket cards are left out, since they're only in the phone game. Where TCGdex has no TCGplayer price (most Japanese and other non-English cards), the Cardmarket trend price in euros is used, converted to dollars at the current exchange rate (frankfurter.dev, from the European Central Bank), fetched afresh every time prices are refreshed. **↻ Prices** fetches today's price for every card; a sticky-note to-do appears when prices are more than a week old.
- **Your own market price:** type over a card's market price (e.g. for a graded or signed card) and refreshes leave it alone; clear it to go back to TCGplayer's.
- **Where cards go:** every card has a page and a pocket, counted like the real binder (pocket 1 is top-left, reading left to right). Gaps are kept, so empty pockets stay empty; **Close up empty pockets** in the binder's settings packs them together. If a binder holds more cards than its pages, the extra pages show as "doesn't fit".
- **Art styles:** a card can have several printings in one set (regular, galaxy foil, poster, borderless, showcase, and more). Each is its own printing with its own picture and price, and each shows its style under it. Styles come from what Scryfall marks on the card (frame effects and promo types); a new treatment Scryfall adds shows up with a tidied-up name even before the app knows it.
- **Adding a whole set:** switch the add box to **Sets**, pick the set, then tick cards (shift-click ticks a run, double-click adds one) and **Add ticked**.
- **Sales, trades, and buys:** open the ledger (the green book on the shelf, or **📒 Sales & trades**), or click a card you own and choose **Sell or trade…**.
  - *Sale:* profit = what it sold for − fees − postage − what you paid for the cards (cards with no purchase price count as $0 and are marked *).
  - *Trade:* the **trade balance** compares market values (what you got vs what you gave, money included); **profit** compares what you got with what you paid for what you gave. Cards that come in keep their trade value as their purchase price.
  - *Buy:* what you paid each becomes the card's purchase price.
  - *Shipping:* postage on a buy, or on a trade where cards come in, is split across the incoming cards by price and becomes part of what each one cost you (purchase price + shipping each), so gains and later sale profits include it and it's never counted twice. Postage on a sale, or a trade where nothing comes in, is a cost of that deal. The ledger shows a **Shipping** total for whatever deals are shown; each binder and spreadsheet shows **Shipping** (the cards in it) next to **Paid (with shipping)**; a card's **Shipping (each)** can also be typed in by hand.
  - Saving a deal changes the binders once: outgoing cards lose copies, and the last copy empties its pocket (or stays grey as a want, if you choose). Incoming cards fill a grey want they match, or go after the last card in a binder you pick. While a deal is **waiting**, incoming cards stay grey and the deal sits on the sticky note; **Mark done** (or tick it on the note) colours them in. After that a deal's cards are fixed; prices, money, and status can still change.
- **Adding many cards at once:** in a binder, type any Scryfall search (`e:mh3 r:m`, `t:dragon is:showcase`, `set:lea`) and press Enter, then **Add all**. Up to 700 cards per search.

## Adding your own app

> **✅ Every new app: hook it into the to-do sticky note.** If the app has anything that
> needs doing (follow-ups, due dates, overdue items, things waiting on you), add a
> `todos()` function and fire `badges-changed` when its data changes, so its items show up
> on the dashboard's sticky note. If it can open at a specific record, handle intents too.
> See **To-dos on the sticky note** below. If the app truly has nothing to do, say so
> in a comment next to its definition (`// No todos: …`) so the next person knows it was considered.

**New app checklist**

- [ ] Folder `js/apps/<name>/` with its code and styles, added to `APPS` in `js/apps/index.js`
- [ ] Migration in `supabase/migrations/` if it stores data
- [ ] **`todos()` for the sticky note** (or a `// No todos: …` comment), plus `badges-changed` events and `onIntent()` if items should open a record
- [ ] `badge()` / `reminder()` if it has something urgent
- [ ] A row in the **Built-in apps** table and the **Project layout** above
- [ ] Bump `VERSION` in `sw.js`


1. Create a folder `js/apps/habits/` with `habits.js` and `habits.css`:

```js
// js/apps/habits/habits.js
import { h, loadStyles } from '../../ui.js';
import { createCollection } from '../../cloud.js';
import { uid } from '../../storage.js';

loadStyles(new URL('./habits.css', import.meta.url));

// Optional: data that syncs to Supabase (table defined in step 3).
const store = createCollection({
  table: 'habits',
  key: 'habits',
  toRow: (x) => ({ id: x.id, name: x.name }),
  fromRow: (r) => ({ id: r.id, name: r.name }),
  order: { column: 'id', ascending: true },
});

export default {
  id: 'habits',
  name: 'Habits',
  icon: '🔥',            // any emoji
  color: '#f97316',      // icon background
  size: { w: 500, h: 400 },

  // root is the window's content area. Return a function to clean up on close.
  mount(root, ctx) {
    const render = () => root.replaceChildren(h('div', { class: 'app habits' },
      ...store.all().map((x) => h('p', {}, x.name)),
      h('button', { class: 'btn primary', onclick: () => { store.upsert({ id: uid(), name: 'New habit' }); render(); } }, 'Add')));
    render();
    return store.subscribe(render); // re-render when data arrives from another device
  },
};
```

   Saving is automatic. If the app could hold thousands of records (like The Manavault's cards), add `big: true`: the device copy then lives in IndexedDB instead of localStorage, which only holds about 5 MB for the whole dashboard. Every collection downloads all of its rows, page by page (Supabase sends at most 1,000 at a time), uploads in batches, keeps changes that haven't uploaded yet, even across a sign-out, and shares changes between open tabs. If the server turns down a record, the rest still upload and that one stays queued, and the sync dot in the top bar says what's waiting or wrong.

   Everything you'd want on another device syncs: records through `createCollection`, and settings (saved tabs, filters, views, and spreadsheet columns) through `loadSetting(key, fallback)` / `saveSetting(key, value)` from `js/synced.js`. Use `load`/`save` from `storage.js` only for things that belong to one device, like window positions or a cache that can be downloaded again.

2. Import it and add it to `APPS` in `js/apps/index.js`.
3. If it stores data, add `supabase/migrations/<timestamp>_habits.sql` (copy `…_tasks.sql` and change the columns), then merge to `main` and GitHub creates the table.

**Sign-in:** every app requires sign-in by default (set in `js/apps/index.js`). Add `requiresSignIn: false` to an app to leave it open, as Settings does. When someone opens an app while signed out, its icon shows a 🔒 and the dashboard's sign-in dialog appears first, and the app opens once they're signed in. Signing out closes it. Inside the app, `currentUser()` from `js/cloud.js` gives the signed-in user, and the Supabase client from `getClient()` already carries their session, so the one sign-in carries over to every app. (Without Supabase configured, apps open without sign-in.)

**To-dos on the sticky note:** add `todos: () => [...]` to the app. Each item is
`{ id, text, detail?, tone?: 'overdue' | 'today', open?, done? }`:

- `text` is what to do ("Reach out to Ada Lovelace"); `detail` is the small line under it ("3 days overdue").
- `tone: 'overdue'` shows the detail in red.
- `done: () => …` adds a checkbox; ticking it should update the app's data (mark the task done, log the follow-up). Leave it out for items that can't be finished from a list.
- `open` is passed to the app when the item is tapped. Listen for it in `mount()`:

```js
import { onIntent } from '../../intents.js';
// in mount(root, ctx):
const offIntent = onIntent('habits', (intent) => { if (intent?.habit) showHabit(intent.habit); });
return () => offIntent();
```

Keep `todos()` fast and only include things that need doing now (due today or overdue), not everything in the app.
When the data changes, fire `window.dispatchEvent(new Event('badges-changed'))` (e.g. in a `store.subscribe`) so the note and icon badges refresh. The Rolodex, LOIs, Investors, Land Search, Outreach, Vendor Hall, and Tasks apps are working examples.

**Badges and reminders:** an app can add `badge: () => number` (a red count on its icon; folders show the total of their apps) and `reminder: () => 'message' | null` (shown as a pop-up once a day when the dashboard opens). The LOIs app uses both for companies needing a follow-up.

`ctx` gives you `ctx.open(appId)`, `ctx.close()` and `ctx.setTitle(text)`. Store methods are `all()`, `get(id)`, `upsert(item)`, `upsertMany(items)` (one save and one upload for a batch, e.g. an import), `remove(id)` and `subscribe(fn)`.

**Removing / splitting off an app:** delete its line in `js/apps/index.js` and its folder. If it had a table, add a migration that drops it, or keep the migration file with the app if you're moving it to its own project.

## Turning it into a store app later

The code is plain web code, so you can wrap it without rewriting anything:

- **[PWABuilder](https://www.pwabuilder.com/):** paste your deployed URL to generate Android (Play Store), Windows (Microsoft Store) and iOS packages.
- **[Capacitor](https://capacitorjs.com/):** wraps the folder as native iOS/Android projects and gives you access to native APIs (notifications, files, camera).
- **[Tauri](https://tauri.app/) / Electron:** desktop apps for Windows, macOS, and Linux.

To rename the dashboard, change "Stephen Dashboard" in `index.html` and `manifest.webmanifest`.
