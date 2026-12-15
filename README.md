# BOOST

A real multiplayer folded-paper party game for 2–8 friends. Next.js + TypeScript + Tailwind CSS + Framer Motion on the web; a separate Node.js/Socket.IO process owns the game. Two-human rooms include one explicitly labeled, server-controlled CPU opponent. Rooms for three to eight humans have no CPU.

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open **http://localhost:3000**. Create a room in one browser and join its six-character code in a second browser or an incognito window. Each tab has a separate session; reloading restores its seat. The websocket server runs on port 3001. No database credentials are needed to play locally.

For another device on your LAN, set `ALLOWED_ORIGINS=http://localhost:3000,http://YOUR_LAN_IP:3000` in `.env`, restart, and open `http://YOUR_LAN_IP:3000` on both devices. Allow ports 3000 and 3001 through your local firewall. Leave `NEXT_PUBLIC_SOCKET_URL` unset to derive the socket hostname from the page, or explicitly set the reachable game-server URL. Installable PWA features require HTTPS outside localhost.

## Play

1. Choose 2 to 8 **human players** when creating the room. The room reserves exactly that many human seats, and all must join and mark themselves ready. Two-human rooms automatically include a third player named **CPU**; larger rooms are human-only. Invite friends and choose a category and 5-30 second timer.
2. The host starts. Each person privately enters four names, exactly as they want them printed. The first player to confirm a word reserves it within that game. Other players see **Already taken** and must choose another word; case, Unicode-equivalent characters, and extra whitespace cannot bypass this check. Repeats on your own cards are allowed: use your word on all four cards to create a winning set. Availability checks do not reserve unconfirmed drafts. Claims reset on replay and do not apply across rooms.
   Card-name drafts are saved as you type in this browser, separately for each display name and category. Replays and page reloads prefill them, including your original spelling and whitespace. You can edit them and must still confirm before they enter the deck. Storage is local to the browser/device, not synced through Supabase; clearing browser data removes saved names.
3. Names remain unmodified. The server spreads matching names across four-card hands, giving everyone four distinct names whenever possible. Otherwise it minimizes the largest matching group in any starting hand, then minimizes unnecessary duplicate copies across the table. With four copies of each name, two players start with two pairs each; three players start with one pair and two singles each; four to eight players start with four distinct names each. Other decks use the hardest feasible spread without changing any card. Group order, seat order, and hand order are randomized. Once dealt, cards move only through player passes; difficulty does not secretly alter hands during play.
4. Take turns clockwise. The first seat passes one of its four cards and holds three until the card comes around. The next player receives a fifth card, sees it marked **Just received**, then chooses any one of the five to pass. After passing, that player holds four again. Only the active player can select or confirm, and each pass gives the next player a fresh server-controlled timer. A turn number rejects stale or duplicate passes. On timeout, the selected card passes; without a selection, a random card from the current hand passes.
5. Tap BOOST with exactly four matching names to win. A player holding five cards must pass the extra card first. BOOST claims are verified on the server. Matching cards, confirmed passes and timeout passes never award a human win automatically. Players may claim BOOST outside their turn. Comparison uses Unicode NFKC, case folding, trimmed edges, and collapsed whitespace; printed text never changes.
6. After victory, the host returns everyone to the lobby for a new game.

An unwinnable deck displays an explicit warning and can be reset by the host. The game never silently substitutes entered names. If multiple players hold four matching cards, the first valid BOOST claim received by the server wins, ensuring exactly one winner. These edge-case behaviors are visible in the rulebook.

The CPU chooses an unused word from the selected category and puts it on its own four cards. It never claims a word already confirmed by a human or modifies human entries. It receives a normal private hand and waits about 1.4 seconds on its turn before passing. Its strategy retains the strongest matching set using only its own hand, with random tie-breaking. The CPU makes its own BOOST action when it holds exactly four matching cards during its turn or after its chosen pass, using the same server validation. It never claims BOOST for a human. This adds an opponent and another stop in the passing cycle; it does not guarantee a minimum game length. CPU is ready automatically, resets on replay, and never becomes room host.

The active player has a bright table marker and a persistent turn banner. Each turn announces who is playing; your hand highlights when it unlocks, and the prompt identifies who receives your pass.

## Architecture and security

### Saved friends

Choose **Add friends** in the header to open the dedicated `/friends` page. **Back to game** returns to your table; navigating between these pages keeps your live connection and seat. Set your friend profile name, share your 12-character friend code, and accept incoming requests. Accepted friends can see each other's live online status. **Invite to play** creates a two-human table (with the existing CPU opponent) when you are not already at a table, or invites into your current lobby. **Join** enters a friend's open lobby. Full tables and games already in progress cannot be joined; leave your current table first. Invitations expire after one minute. Removing a friend removes the relationship for both players.

Paste a friend code and choose **Send request**. The recipient gets an in-game notification with **Accept**, **Decline**, and **Later**, and a pending-request count beside **Add friends**. Requests are also shown at the top of the Friends page. **Later** hides the notification for the current page session without accepting or deleting the request. Pending requests return after reload or when an offline player reconnects. Only acceptance adds both players to **My friends**; these notifications are delivered inside BOOST, not as operating-system push notifications.

Each browser keeps a random private identity token in local storage; the server stores only its SHA-256 hash. Friend codes are public identifiers, not login credentials. Friendships, requests and profile names are saved atomically to `data/friends.json`, or the backend path in `FRIENDS_FILE`. Online presence and invitations are transient. Clearing browser data loses access to that guest identity; account login and cross-device recovery are not implemented.

**Production requires a persistent disk** mounted at the configured `FRIENDS_FILE` path. The Render Blueprint includes a 1 GB persistent disk at `/var/data` for this purpose. Apply that configuration to an existing service before relying on saved friendships; ephemeral container storage will not survive redeployment. Keep this file backed up and run only one backend process. Supabase match history is separate from friends storage.

- `server/game.ts`: authoritative state machine, ownership, constrained starting deal, sequential clockwise passes, timeout and win handling. Crypto-generated room codes, card IDs, and 256-bit reconnect tokens.
- `server/index.ts`: Socket.IO transport. Every request validates membership and socket identity. Selection and confirmation include the turn number to reject stale messages. Requests have payload and per-socket rate limits.
- `shared/types.ts`: public view schema. Each socket receives only its own hand and received-card marker. Other players expose presence, progress, and card count only. The winning hand is revealed after the game ends.
- `app/page.tsx`, `app/globals.css`: responsive lobby, name entry, paper effects, table, victory, and accessible dialogs.
- `lib/sound.ts`: locally synthesized paper/game effects and optional ambient music. No third-party sound assets or tracking.
- `server/persistence.ts`: optional Supabase match-history writes. Storage failures do not block gameplay.
- `public/sw.js`: navigation fallback when offline; live game traffic and private state are never cached.

The implementation uses `room_state` snapshots to distribute authoritative state instead of separate card/timer events. Clients interpolate the displayed countdown from the server timestamp; only the server expires turns. Deadline transitions are checked every 100ms.

Disconnected players keep their seat for two minutes and receive automatic passes on their turn. A valid reconnect token restores their hand. Explicit leave or expiry during a game returns the room to the lobby, preventing missing cards or changed seat counts mid-game. If the host leaves, the first connected remaining player becomes host. Empty rooms are deleted.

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

Engine tests cover all room sizes, exact name preservation, impossible decks, ownership and stale-turn checks, timeouts, conservation of cards, five-card receipt, active-seat enforcement, constrained starting deals, private views, server-side wins, single-winner ties, and departures. Integration tests use actual Socket.IO clients and bearer-token reconnection. Playwright exercises independent browser contexts through room creation, joining, folding, exchanging, invalid BOOST, reload/rejoin, and leaving, plus mobile overflow and dialog keyboard behavior.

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
