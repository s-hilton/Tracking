# Notes for Claude

- Read README.md → "Adding your own app" before building or changing an app, and follow its **New app checklist**.
- Every app that has anything to do must feed the dashboard's to-do sticky note through `todos()` (see README → "To-dos on the sticky note", js/todos.js, js/intents.js). If an app has nothing to do, leave a `// No todos: …` comment next to its definition.
- Bump `VERSION` in sw.js whenever shipped files change.
- Use the Oxford comma everywhere: UI text, comments, docs, commit messages, and PR descriptions ("sales, trades, and buys").
- Everything the user makes or chooses must sync to Supabase: records through `createCollection` (cloud.js), settings and saved views through `loadSetting`/`saveSetting` (synced.js). Use storage.js `load`/`save` only for device-only things (window positions, caches).
