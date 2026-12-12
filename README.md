# Stephen Dashboard

A personal dashboard that works like a desktop: tap an icon and the app opens in its own window.

- **Computer:** windows can be dragged, resized, minimized, maximized and switched from the taskbar. The windows you had open come back when you reload.
- **Phone:** you get a home screen of icons. Apps open full screen, and the bottom bar has **All apps**, **Home** and **Open apps** (switcher) buttons.
- **Installable:** it's a Progressive Web App (PWA), so it can be added to a phone home screen or installed on a computer, opens without browser chrome and keeps working offline.

**To-do sticky note:** the dashboard has a sticky note that gathers what needs doing from every app: Rolodex follow-ups, LOI follow-up tasks and quiet companies, investor follow-ups and updates owed, Land Search follow-ups, wanted cards at your price and stale card prices, unfinished Tasks. Tick an item to finish it, or tap it to jump straight to it in its app. Tap "To do" to fold the note away.

## Built-in apps

| App | What it does |
| --- | --- |
| Notes | Write and keep notes |
| Tasks | To-do list with filters |
| Rolodex | Your contacts as a turning card file: reach-out reminders, iPhone import, export (.vcf / .csv), a corkboard of who knows whom and a map of where everyone lives |
| Calculator | Basic calculator (keyboard supported) |
| Clock | Time, date and a stopwatch with laps |
| Settings | Theme, wallpaper, accent colour, web apps, install, reset |
| LOIs *(Astra Retrieval folder)* | Astra Retrieval business development: companies, pipeline, LOIs, follow-ups, analytics |
| Land Search *(Astra Retrieval folder)* | Go through every government in the country for ground-station sites: **Governments** (state → county → city/town/township drop-downs from the Census Bureau, plus tribal nations); **School districts** (every district in each state from the Census Bureau, with phone, office, enrollment and school counts from the NCES directory); each one gets its map/GIS data link, website, phone, current leadership (Wikidata), contacts, parcels of interest and notes, marked Interested / Maybe / Not interested; **Institutions** on a map (universities & colleges from IPEDS, museums and planetariums from OpenStreetMap + Wikidata) with the same interest tracking; a **Pipeline** of everything marked Interested (found → contacted → talking → agreement / declined) with an activity log and follow-ups a week out that land on the sticky note; **Coverage** notes what's connected and has a connection check |
| Investors *(Astra Retrieval folder)* | Fundraising tracker: rounds, investors with contact info and people, stages (to contact → contacted → following up → meeting → due diligence → term sheet → committed / passed), why they passed, "keep in mind" firms carried into the next round, an investor-update list, Paste from spreadsheet (websites, emails, contact links) and Export to Excel |
| Outreach *(Crew Orchard folder)* | Crew Orchard customer outreach: everyone you reach out to with name, position, company, industry, company size, location, email, phone, LinkedIn, website and how you found them; a searchable **Customers** list (filter by stage or industry), a **Pipeline** board (to contact → contacted → following up → replied → meeting / demo → trial / pilot → customer / not interested), a timeline per person ("Log contact"), follow-ups that land on the sticky note, **Import** from a spreadsheet (.xlsx with several sheets, or .csv: any sheet with a Company, Lab, University or Name column; each sheet's name becomes the industry, matching columns fill their fields, the rest goes to notes, duplicates are skipped) and Export CSV |
| Card Tracking | Pokémon and Magic cards, kept in a lamp-lit card room drawn to look real (walnut shelves on iron brackets, damask wallpaper, a glass display cabinet with LED light, leather binders, plastic deck boxes, cardboard bulk boxes with marker labels). **The Collection** works like Moxfield's: a **quick-add box** (start typing a name and every printing shows up as pictures to pick from; choose finish / condition / language / count and which deck, binder or box it goes in, Enter; or type "4 Lightning Bolt (M10) 146 *F*"), four views (**Table** with inline +/− counts and **tradelist** counts, a compact **List**, **Cards** and **Binder** pages, in three card sizes), sort by price / name / set / mana value / rarity / date added and more in either direction, a **Filters** form that writes the keywords for you, **search keywords** (`t:creature c:ur s:mh3 r:m usd>5 is:foil in:"trade binder"` …), group by set / rarity / type / colour / finish / place, **bulk edit** (move, condition, language, finish, tradelist, proxy/alter, tags, delete), and **Import** (Moxfield CSV and other sites' CSVs or pasted lists, with a check-and-fix step and add-to or replace) / **Export** (Moxfield CSV, text). Every card keeps its exact printing, set, year, number, finish, parallel/variant, serial (/99), language, raw condition or grade (PSA / BGS / CGC / SGC / TAG + cert), proxy/alter, what you paid, your own value, tags, notes, a photo, and which deck, binder or bulk box each copy is in (click a card's Where to set it, fill a deck or binder from your collection, a **To sort** tray on the Bulk shelf for cards with no home yet). Prices from TCGplayer (market), Mana Pool and eBay (graded), totals for value, cost and gain. A **Wantlist** (cards at your price land on the sticky note) and a **Ledger** of buys, sells and trades with profit/loss. Shelves for **Decks** (divided by format), **Binders** and **Bulk** |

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
js/apps/card-tracking/        the Card Tracking app: card-tracking.js (entry), room.js (the room and its shelves),
                                collection.js (collection / wantlist / ledger tabs, table, bulk edit, export),
                                quickadd.js (Moxfield-style add box), query.js (search keywords), card-editor.js (one card),
                                where.js (which deck / binder / box the copies are in, filling a place),
                                ledger.js (buys, sells, trades), import.js (the importer) + formats.js (CSV/text in and out),
                                textures.js (wood, wallpaper, leather, felt, cardboard drawn as SVG),
                                sources.js (Scryfall, Pokémon TCG API, card-prices function), photos.js, data.js, config.js
                                ⇄ supabase/migrations/*_card_tracking.sql, supabase/functions/card-prices (Mana Pool + eBay)
js/folder.js                  createFolder() helper used by folders
js/todos.js                   the dashboard's to-do sticky note (gathers every app's todos())
js/intents.js                 open an app at a particular record (used by the sticky note)

supabase/migrations/          database tables, applied by GitHub Actions
supabase/functions/           Edge Functions (server code), deployed by the same Action
.github/workflows/supabase.yml   the Action that applies migrations and deploys functions
```

Apps only depend on the shared helpers in `js/` (never on each other).

## Card Tracking: price sources

- **TCGplayer market prices** come through Scryfall (Magic) and the Pokémon TCG API (Pokémon), straight from the browser, no keys. (TCGplayer's own API is closed to new developers; these two publish TCGplayer's market prices.)
- **Mana Pool** (Magic) and **eBay** (graded cards) go through the `card-prices` Edge Function, so you need to be signed in. eBay needs a developer keyset: create one at developer.ebay.com (Production → App ID and Cert ID), then add them in Supabase → Edge Functions → Secrets as `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET`. eBay's numbers are the median of **active** fixed-price listings (eBay's sold-price API isn't open to most developers); every card also links to eBay's sold listings so you can check comps by hand and set **Your own value**.
- Photos are stored in the private `card-photos` storage bucket when signed in.
- **Importing from Moxfield:** Collection → Export → CSV on Moxfield, then Import in the Collection and drop the file in. The importer also reads ManaBox, Archidekt, Deckbox, TCGplayer app, Dragon Shield, Delver Lens and Collectr CSVs (it recognises their column names), and text lists. Moxfield has no public API, so importing straight from a Moxfield link isn't possible; the CSV carries everything.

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
When the data changes, fire `window.dispatchEvent(new Event('badges-changed'))` (e.g. in a `store.subscribe`) so the note and icon badges refresh. The Rolodex, LOIs, Investors, Land Search, Outreach and Tasks apps are working examples.

**Badges and reminders:** an app can add `badge: () => number` (a red count on its icon; folders show the total of their apps) and `reminder: () => 'message' | null` (shown as a pop-up once a day when the dashboard opens). The LOIs app uses both for companies needing a follow-up.

`ctx` gives you `ctx.open(appId)`, `ctx.close()` and `ctx.setTitle(text)`. Store methods are `all()`, `get(id)`, `upsert(item)`, `upsertMany(items)` (one save and one upload for a batch, e.g. an import), `remove(id)` and `subscribe(fn)`.

**Removing / splitting off an app:** delete its line in `js/apps/index.js` and its folder. If it had a table, add a migration that drops it, or keep the migration file with the app if you're moving it to its own project.

## Turning it into a store app later

The code is plain web code, so you can wrap it without rewriting anything:

- **[PWABuilder](https://www.pwabuilder.com/):** paste your deployed URL to generate Android (Play Store), Windows (Microsoft Store) and iOS packages.
- **[Capacitor](https://capacitorjs.com/):** wraps the folder as native iOS/Android projects and gives you access to native APIs (notifications, files, camera).
- **[Tauri](https://tauri.app/) / Electron:** desktop apps for Windows, macOS and Linux.

To rename the dashboard, change "Stephen Dashboard" in `index.html` and `manifest.webmanifest`.
