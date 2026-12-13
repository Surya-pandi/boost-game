# BOOST

A real multiplayer folded-paper party game for 2–8 friends. Next.js + TypeScript + Tailwind CSS + Framer Motion on the web; a separate Node.js/Socket.IO process owns the game. No bots or simulated players.

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open **http://localhost:3000**. Create a room in one browser and join its six-character code in a second browser or an incognito window. Each tab has a separate session; reloading restores its seat. The websocket server runs on port 3001. No database credentials are needed to play locally.

For another device on your LAN, set `ALLOWED_ORIGINS=http://localhost:3000,http://YOUR_LAN_IP:3000` in `.env`, restart, and open `http://YOUR_LAN_IP:3000` on both devices. Allow ports 3000 and 3001 through your local firewall. Leave `NEXT_PUBLIC_SOCKET_URL` unset to derive the socket hostname from the page, or explicitly set the reachable game-server URL. Installable PWA features require HTTPS outside localhost.

## Play

1. Create a room, invite friends, and choose a category and 5–30 second timer. Everyone, including the host, marks themselves ready.
2. The host starts. Each person privately enters four names, exactly as they want them printed. Duplicate names are allowed. Agree on some shared names beforehand: four copies of a name must exist across the deck for a win to be possible.
3. Names remain unmodified. The server shuffles all 4 × player-count cards and deals four per player.
4. Each turn, select one card and confirm. All selected cards move simultaneously to the next clockwise seat when everyone confirms or the server deadline expires. On timeout, an unconfirmed selection is used; without a selection, a cryptographically random card is chosen.
5. Four matching names win. BOOST claims are verified by the server; automatic detection runs after each exchange. An initially dealt matching hand can be claimed with BOOST. Comparison uses Unicode NFKC, case folding, trimmed edges, and collapsed whitespace; printed text never changes.
6. After victory, the host returns everyone to the lobby for a new game.

An unwinnable deck displays an explicit warning and can be reset by the host. The game never silently substitutes entered names. For simultaneous winning hands, the earliest clockwise seat wins the tie, ensuring exactly one winner. These edge-case behaviors are visible in the rulebook.

## Architecture and security

- `server/game.ts`: authoritative state machine, ownership, shuffled deck, atomic exchanges, timeout and win handling. Crypto-generated room codes, card IDs, and 256-bit reconnect tokens.
- `server/index.ts`: Socket.IO transport. Every request validates membership and socket identity. Selection and confirmation include the turn number to reject stale messages. Requests have payload and per-socket rate limits.
- `shared/types.ts`: public view schema. Each socket receives only its own hand. Other players expose presence and progress only. The winning hand is revealed after the game ends.
- `app/page.tsx`, `app/globals.css`: responsive lobby, name entry, paper effects, table, victory, and accessible dialogs.
- `lib/sound.ts`: locally synthesized paper/game effects and optional ambient music. No third-party sound assets or tracking.
- `server/persistence.ts`: optional Supabase match-history writes. Storage failures do not block gameplay.
- `public/sw.js`: navigation fallback when offline; live game traffic and private state are never cached.

The implementation uses `room_state` snapshots to distribute authoritative state instead of separate card/timer events. Clients interpolate the displayed countdown from the server timestamp; only the server expires turns. Deadline transitions are checked every 100ms.

Disconnected players keep their seat for two minutes and receive automatic passes. A valid reconnect token restores their hand. Explicit leave or expiry during a game returns the room to the lobby, preventing missing cards or changed seat counts mid-game. If the host leaves, the first connected remaining player becomes host. Empty rooms are deleted.

Game state lives in memory in **one Node process**. A backend restart ends active rooms; Supabase metadata is not a game-state recovery store. Do not horizontally scale this backend without implementing shared authoritative state, a distributed room owner, and a Socket.IO adapter. Optional account login is not implemented; all players use guest sessions.

## Configuration

Copy `.env.example` to `.env` for local settings. The backend loads `.env` through dotenv; Next.js also reads it. On hosting providers, set environment variables in the project/service settings.

| Variable | Location | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SOCKET_URL` | Frontend, build time | Public HTTPS game-server URL in production. Unset locally derives hostname and port 3001. |
| `PORT` | Backend | Listening port, default 3001; most hosts supply this. |
| `ALLOWED_ORIGINS` | Backend | Comma-separated exact frontend origins; default `http://localhost:3000`. No trailing slash. |
| `SUPABASE_URL` | Backend only | Optional Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend only | Optional secret service-role key. Never prefix with `NEXT_PUBLIC_`. |

## Supabase

Run `supabase/schema.sql` once in the Supabase SQL editor, then set both server-only Supabase variables. The schema contains `profiles`, `game_rooms`, `room_players`, `game_sessions`, and `game_actions`. All five tables have RLS enabled, no guest read/write policies, and revoked anon/authenticated privileges. The service role writes only completed-match metadata. No entered card names, hands, or reconnect tokens are persisted. This metadata is optional; there is no public history UI or Supabase account authentication flow.

## Verify

```sh
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

Engine tests cover all room sizes, exact name preservation, impossible decks, ownership and stale-turn checks, timeouts, conservation of cards, private views, server-side wins, single-winner ties, and departures. Integration tests use actual Socket.IO clients and bearer-token reconnection. Playwright exercises independent browser contexts through room creation, joining, folding, exchanging, invalid BOOST, reload/rejoin, and leaving, plus mobile overflow and dialog keyboard behavior.

## Deployment

The frontend and persistent socket backend need separate hosting. Do not run this long-lived Socket.IO server inside a Vercel serverless function.

### Backend: Render, Railway, Fly.io, or another persistent Node host

1. Push this source to your repository and create a Node web service from it (or build the included Dockerfile).
2. Build command: `npm ci`. Start command: `npm run start:server`.
3. Set `NODE_ENV=production` and `ALLOWED_ORIGINS=https://YOUR_FRONTEND_DOMAIN`. Add optional Supabase secrets after running the schema. Use one instance and no sleeping while games are active.
4. Health path: `/health`. Enable HTTPS and websocket support. Record the service's public HTTPS URL.

### Frontend: Vercel

1. Import the same repository as a Next.js project.
2. Set `NEXT_PUBLIC_SOCKET_URL=https://YOUR_BACKEND_DOMAIN` before building. Use `npm run build` and the default Next.js output.
3. Deploy, then ensure its exact public origin appears in backend `ALLOWED_ORIGINS`. Add preview origins individually when testing previews; the backend intentionally rejects unknown browser origins.
4. Test room creation and joining from two physical devices over HTTPS. Confirm websocket connectivity, PWA install availability, and reconnect behavior.

### Fix “Connecting to the game server…” on the deployed site

The deployment at `https://boost-game-lyart.vercel.app` was verified to request `http://localhost:3001/socket.io/`. That address points to each visitor's own computer. Supabase credentials do not provide a Socket.IO endpoint.

1. Deploy the backend from this same repository to a persistent Node host. The included `render.yaml` can be imported as a Render Blueprint; it selects one paid Starter instance and allows your current Vercel origin. Review the plan before creating the service. Alternatively, use the Dockerfile on your existing Node host.
2. Open the backend's public HTTPS `/health` URL and confirm it returns `status: ok`.
3. In **Vercel → Project → Settings → Environment Variables**, change `NEXT_PUBLIC_SOCKET_URL` from `http://localhost:3001` to the actual backend HTTPS origin (without `/health` or `/socket.io`). Apply it to Production.
4. **Redeploy the frontend.** Next.js embeds `NEXT_PUBLIC_` values at build time, so an environment-variable change alone cannot update an existing deployment.
5. Create a room and join from another browser or device. If the connection is still blocked, verify backend `ALLOWED_ORIGINS` is exactly `https://boost-game-lyart.vercel.app`.

Keep local development values in `.env.local`; editing that file does not update Vercel's environment settings. Do not copy Supabase service-role credentials into frontend public variables.

Blueprint reference: [Render Blueprint specification](https://render.com/docs/blueprint-spec).

Alternatively run `npm run build`, `npm start`, and `npm run start:server` as two supervised processes behind an HTTPS reverse proxy.

Deployment and hosted Supabase validation require your hosting account, project, and secrets. This workspace contains the source and configuration; it does not create those external resources automatically.

Reference documentation: [Next.js installation](https://nextjs.org/docs/app/getting-started/installation), [Tailwind with Next.js](https://tailwindcss.com/docs/installation/framework-guides/nextjs), [Socket.IO server API](https://socket.io/docs/v4/server-api/).
