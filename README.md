# WorldFront

Browser strategy game: React + PixiJS client, Node + WebSocket authoritative server.

## Run (Node 20.19+ or 22.12+)

    npm install
    npm run dev          # game on http://localhost:5173, server on :8080

Production:

    npm run build
    npm start            # http://localhost:8080

`npm test` runs the simulation and validation tests. `npm run map` rebuilds `shared/map.json`.

## Layout

- `shared/` rules, types, simulation (used by the server; the client only imports types, constants and the map)
- `server/` WebSocket sessions, message validation, game loop, static files
- `client/` React UI and PixiJS map

## What works now

- 3D menu and HUD with icons; Persian, English, Arabic, Turkish and Russian (RTL for Persian and Arabic)
- 175 territories from Natural Earth 1:110m data, land borders and sea lanes, zoom/pan/pinch
- Political, military and terrain views
- 1–11 AI nations, neutral conquest, combat with terrain and forts, naval transport
- Gold, food, supplies, population, industry, taxes, farms, industry, fortifications
- Server-side validation and rate limit; reconnect within 5 minutes; speed and pause
- Win at 55% of world land

## Not built yet

- Human multiplayer, lobbies, matchmaking (today each connection is its own match against AI)
- Diplomacy, tanks/artillery/aircraft/fleets as separate units, missiles, nuclear warfare
- Game modes, ranking, profiles, statistics
- PostgreSQL and Redis: matches live in server memory and are lost on restart

## Notes

- Population and resources are derived from country area, not real statistics.
- Borders follow the Natural Earth dataset and are not a political statement.
- Balance numbers are in `shared/rules.ts` and `shared/engine.ts` and need playtesting.
