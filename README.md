# CYBER ARENA

**BATTLE. SURVIVE. DOMINATE.**

CYBER ARENA is a browser-based multiplayer 2D top-down shooter. The project
includes a responsive React frontend and an Express/Mongoose backend with
registration, login, JWT-protected player APIs, game catalogs, inventories,
friend requests, match history, leaderboards, and server-authoritative
Socket.IO matches for 2–4 authenticated players.

## Requirements

- Node.js 20.19+ or 22.12+ (Node.js 24 is also supported)
- npm 10+
- MongoDB Community Server running locally for development, or a reachable
  MongoDB Atlas database for a hosted backend

### Install MongoDB locally on macOS

With Homebrew:

```sh
brew tap mongodb/brew
brew install mongodb-community@8.0
brew services start mongodb-community@8.0
```

Confirm MongoDB is available before starting the API:

```sh
brew services list
mongosh "mongodb://127.0.0.1:27017/cyberarena" --eval 'db.runCommand({ ping: 1 })'
```

The API connects to `mongodb://127.0.0.1:27017/cyberarena` by default.
Set `MONGODB_URI` to use another local instance or Atlas.

## Installation and local development

From the project root:

```sh
npm ci
cp .env.example .env
```

Generate a private development JWT secret and put the output in `.env`:

```sh
openssl rand -base64 48
```

The API rejects secrets shorter than 32 characters. Keep `.env` private and
never commit or share it. Then start the local app:

```sh
npm run dev
```

The Vite frontend is at <http://localhost:5173>. Express and Socket.IO listen
on <http://localhost:3001>. Vite proxies `/api` and `/socket.io` to the local
server. The API waits for MongoDB before listening; check the terminal output
for a successful database connection.

Useful commands, all run from the project root:

```sh
npm run dev:client       # frontend only
npm run dev:server       # backend only
npm run build            # production frontend bundle, written to client/dist
npm start                # production backend process
```

`npm start` requires `.env` or equivalent environment variables, a running
MongoDB instance, and a valid `JWT_SECRET`. The application seeds the
character and weapon catalog on API startup.

To check API/database readiness:

```sh
curl -i http://localhost:3001/api/health
```

## Environment variables

The root `.env.example` contains non-secret development defaults. Copy it to
`.env` for local work. For a hosted backend, configure variables in the
hosting provider's secret/environment-variable settings instead of uploading
or committing `.env`.

| Variable | Required | Purpose | Local default |
| --- | --- | --- | --- |
| `NODE_ENV` | No | Runtime mode; use `production` on hosted backend | `development` |
| `PORT` | No | HTTP and Socket.IO port; hosting providers may assign this | `3001` |
| `CLIENT_ORIGIN` | No | Comma-separated, exact browser origins allowed by HTTP and Socket.IO CORS | `http://localhost:5173` |
| `MONGODB_URI` | No | Mongoose connection string | `mongodb://127.0.0.1:27017/cyberarena` |
| `JWT_SECRET` | Yes | JWT signing secret; at least 32 characters | None |
| `JWT_EXPIRES_IN` | No | JWT lifetime accepted by `jsonwebtoken` | `1d` |
| `LOG_LEVEL` | No | Pino log threshold | `info` |

`CLIENT_ORIGIN` entries must be origins only (scheme, hostname, optional
port), with no path or trailing slash. For local development plus the current
Netlify frontend, for example:

```dotenv
CLIENT_ORIGIN=http://localhost:5173,https://cyber-arena-sanju.netlify.app
```

The frontend's build-time variables are separate from backend `.env` values:

| Variable | Purpose | Example |
| --- | --- | --- |
| `VITE_API_URL` | Base origin used by browser API requests; `/api` is appended by the client | `https://your-api-host.example` |
| `VITE_SOCKET_URL` | Socket.IO server origin | `https://your-api-host.example` |

Set both Vite variables in the frontend provider's build environment to the
public HTTPS backend origin, then rebuild/redeploy the frontend. Do not set
them to the Netlify frontend URL unless that host is explicitly configured to
proxy both `/api/*` and `/socket.io/*` to the backend. Vite's local proxy is
development-only and is not included in the deployed static site. For a local
production build, copy `client/.env.production.example` to
`client/.env.production`, replace the placeholder origin, and then run
`npm run build`. The generated local `.env.production` is ignored by Git.

## Deployment guide (Netlify + Render + MongoDB Atlas)

The frontend URL configured for this project is
<https://cyber-arena-sanju.netlify.app/>. Netlify serves static files; the
Express API and persistent Socket.IO server must run on a Node.js host. The
included `render.yaml` defines a Render web service, but a working deployment
also requires a real MongoDB URI and the actual public backend URL. Do not
assume that the Netlify hostname is the API host.

1. Create a MongoDB Atlas database and database user. Configure Atlas Network
   Access to allow the backend host to connect. Use the Atlas SRV connection
   URI as `MONGODB_URI` in the backend host's environment settings. Do not
   put credentials in the repository.
2. Deploy the repository to Render using the included blueprint. Confirm the
   service has `NODE_ENV=production`, the exact Netlify origin in
   `CLIENT_ORIGIN`, the Atlas `MONGODB_URI`, and a generated private
   `JWT_SECRET` (Render's blueprint generates the secret). The service must
   listen on the platform-provided `PORT`.
3. Copy the Render service's actual public HTTPS URL. In Netlify site
   environment settings, configure `VITE_API_URL` and `VITE_SOCKET_URL` to
   that URL. Trigger a new frontend build after setting them. These values
   are embedded in the public JavaScript bundle; they must never contain
   secrets.
4. Verify `https://<backend-host>/api/health` returns HTTP 200 and a healthy
   database status. Then verify registration/login, authenticated API calls,
   and Socket.IO room creation using the deployed frontend.
5. In Render, confirm WebSocket upgrades are supported for the service and
   that any proxy/CDN in front of it forwards `/socket.io/` WebSocket
   connections. Keep the game API on a single backend instance unless a
   shared Socket.IO adapter and shared authoritative room-state design are
   implemented; live rooms are in process memory.

Do not treat deployment configuration as evidence that the game is
production-ready. Public deployment should wait for the verification gates
and known limitation at the end of this guide.

## Project architecture

```text
client/
  index.html                     Vite document and application metadata
  vite.config.js                 React/Tailwind plugins and API/socket proxies
  src/
    app/                         Root React application
    components/
      common/                    Reusable UI primitives
      layout/                    Shared application shell and navigation
    data/                        Temporary player, match, and ranking data
    game-engine/                  Canvas rendering, simulation, and collision systems
    pages/                       Landing, auth, dashboard, lobby, loadout,
                                 leaderboard, profile, and settings screens
    services/                    HTTP API and Socket.IO client factories
    styles/                      Global styling and Tailwind entry point
    main.jsx                     Browser entry point
server/
  src/
    config/                      Environment validation and structured logger
    controllers/                 HTTP request/response orchestration
    db/                          MongoDB/Mongoose connection lifecycle
    middleware/                  Request logging, auth, and error handling
    models/                      Mongoose persistence models
    routes/                      Versionable API route composition
    services/                    Health, token, and password operations
    socket/
      handlers/                  Socket connection lifecycle handlers
      services/                  In-memory authoritative room simulation
      gameWorld.js               Server collision, world, and movement rules
      events.js                  Shared server-side event names
    app.js                       Express middleware and route composition
    server.js                    HTTP startup, MongoDB, sockets, shutdown
shared/
  catalogDefaults.js             Shared catalog seeds and local-game defaults
```

### Extension points

- Add feature-specific React modules under `client/src/features/`, and keep
  reusable presentation components in `components/`.
- React Router screens are registered in `client/src/app/App.jsx`. The landing,
  login, registration, dashboard, lobby, operator, arsenal, leaderboard,
  profile, and settings screens live in `client/src/pages/`.
- `client/src/data/mockData.js` holds temporary display data. Demo account
  details and settings use browser local storage; authenticated loadouts and
  item ownership are persisted in MongoDB.
- The Canvas game is available from the lobby or directly at `/game?mode=practice`.
  Practice remains a local bot simulation. FFA and TDM support both local
  simulation and authenticated server-authoritative rooms.
- `client/src/game-engine/` owns the animation loop, simulation, collision,
  combat, and Canvas rendering. React owns the overlays and touch controls,
  with game state updates kept outside the per-frame render loop.
- Add API features as a route, controller, service, and model as appropriate.
- Register socket event names in `server/src/socket/events.js`; connection
  authentication and the in-memory simulation live under `server/src/socket/`.
- `User`, the password/token service, and auth middleware provide backend
  authentication and player profile APIs. Passwords are bcrypt-hashed, tokens
  are JWTs, and registration/login are rate limited.
- Character and weapon definitions are seeded from `shared/catalogDefaults.js`.
  The catalog is the source of configurable health, movement, ability,
  projectile, reload, magazine, appearance, and price values used by the game.
  New accounts receive the free Soldier and Assault Rifle.
- Signed-in players can unlock catalog items with coins earned from completed
  online matches, equip unlocked items, and use the persisted inventory in
  local and online matches. Purchase prices and balances are checked on the
  server; clients cannot choose item stats or wallet changes.
- Room create/join and social invitations are real-time and server-authoritative.
  Character/weapon purchases use the protected API.

## Canvas game

Practice supports first to 15 player eliminations, free-for-all (FFA) first to
20, and team deathmatch (TDM) first team to 30. All modes end after three
minutes if the score limit is not reached. In online rooms, the server starts a
three-second countdown when the second player joins. Rooms accept up to four
players before the match starts; TDM assigns each new player to the smaller
team. Online player movement, aim, firing, ammunition, bullets, collision,
health, kills, deaths, and respawns are simulated on the server. Clients send
only input flags, an aim angle, and reload requests; clients cannot submit
positions, damage, scores, or match results.

Online rooms require users to be signed in. Use **Create Room** in the lobby,
choose FFA or TDM, and share the displayed six-character code. Other signed-in
players choose **Join Room** and enter that code. Leaving an active match is
treated as a forfeit. Match results and player match statistics are persisted
once per completed match; movement snapshots are never written to MongoDB.

| Input | Action |
| --- | --- |
| `W` / `A` / `S` / `D` or arrow keys | Move |
| Mouse | Aim |
| Hold left mouse button | Fire |
| `R` | Reload |
| `Space` | Equipped character's special ability |
| `Escape` | Pause or resume |

Touch layouts include a movement pad, reload, and ability controls in local
practice and online matches. The ability is determined by the equipped
character. Tap/hold the arena to aim and fire. The local pause menu can resume,
restart, or return to the lobby. Online matches cannot be paused by one player.

## Multiplayer event flow

Socket.IO connections authenticate the JWT stored by the login/register
screens (`socket.handshake.auth.token`). The server validates the token and
loads the account before accepting room or input events. Failed handshakes
receive a Socket.IO `connect_error`.

| Direction | Event | Payload / effect |
| --- | --- | --- |
| Client → server | `room:create` | `{ mode, isPrivate?, maxPlayers? }`; acknowledgement returns room code, mode, owner, player ID, and phase |
| Client → server | `room:join` | `{ roomId }`; acknowledgement returns the joined room details |
| Server → room | `player:joined` | New public player state |
| Server → room | `match:countdown` | `{ startsIn }` once two players are present; countdown resets when another player joins |
| Client → server | `player:input` | Boolean movement/firing flags plus bounded `angle`; position and velocity are not accepted |
| Client → server | `player:reload` | Reload request; server uses the equipped weapon's magazine and reload time |
| Client → server | `player:ability` | Ability request; server applies the equipped character ability and cooldown |
| Server → room | `player:shot` | Server-created bullet and authoritative ammunition count |
| Server → room | `player:damaged`, `player:died`, `player:respawned` | Server-calculated combat and respawn events |
| Server → room | `room:state` | Authoritative player, bullet, score, and timer snapshot (20 Hz) |
| Server → room | `match:started`, `match:ended` | Match lifecycle and persisted server-computed result |
| Client → server | `room:leave` or socket disconnect | Leaves the room; active departure counts as a forfeit |
| Server → room | `player:left` | Departure or disconnection notification |
| Server → client | `arena:error` | Room or result-persistence failure |
| Client → server | `social:chat:send` | Send global, accepted-friend direct, or joined-room chat |
| Server → clients | `social:chat:message` | Deliver validated chat text with sender and timestamp |
| Server → clients | `social:presence` | Publish an authenticated player's online/offline transition |
| Server → recipient | `social:friend:request`, `social:friend:update` | Friend request and relationship notifications |
| Client → server | `social:friend:invite` | Invite an accepted, online friend to an owned waiting room |
| Server → friend | `social:room:invite` | Deliver room code and mode for joining |
| Client → server | `room:start` | Owner-authorized private-room match start |

### Socket.IO connection and event contract

The browser connects with WebSocket transport and sends its JWT as
`auth: { token }` in the Socket.IO handshake. There is no unauthenticated
multiplayer connection. Invalid or expired tokens produce `connect_error`.
Events are emitted on the `room:*`, `player:*`, `match:*`, `social:*`, and
`arena:error` names in the table above.

Room creation and joining accept optional acknowledgement callbacks. Their
response shape is `{ ok: true, roomId, mode, playerId, phase, ... }` on success,
or `{ ok: false, error }` on rejection. `room:create` accepts `{ mode:
"ffa" | "tdm", isPrivate?, maxPlayers? }`; room capacity is constrained to
2–4. `room:join` accepts `{ roomId }`. `room:start` and social send/invite
events also acknowledge with `{ ok, error? }`. Movement, reload, ability, and
leave requests have no acknowledgement; the server ignores invalid or
out-of-phase player input.

`player:input` accepts booleans `up`, `down`, `left`, `right`, and `firing`,
plus an `angle` in radians in the range `[-π, π]`. Clients must not send
positions, health, damage, kills, rewards, or match results. `room:state`
snapshots include authoritative room phase, scores, timer, players, and
bullets. Clients should treat these as server output, not modify them and send
them back as game state.

Chat uses `{ scope: "global", text }`, `{ scope: "direct", targetUserId,
text }`, or `{ scope: "room", roomId, text }`. Direct chat and invitations
require an accepted friendship; room chat requires current room membership.
Message acknowledgements report acceptance only, not durable delivery to a
specific recipient.

The simulation runs at up to 30 ticks per second in process memory. Inputs are
rate-limited and movement is normalized and speed-capped; server collision
checks cover arena boundaries and obstacles. Server-side fire cooldown,
bullet creation, swept hit detection, team rules, damage, death, score limits,
and match timeout determine the outcome. Results are saved in `Match` and
increment `User` match/win/loss/kill/death/XP/coin statistics. A room is
removed after its result has been available to clients for 30 seconds; waiting
rooms expire after five minutes. Live room state is intentionally not stored
in MongoDB. The active room state, presence map, and chat rate-limit counters
are process-local; they are not shared across multiple backend instances.

### Social and private rooms

The lobby provides global chat, friend search/requests, live friend presence,
and private messages with accepted friends. The in-game interface includes
room chat. Global and direct messages are persisted in MongoDB for 30 days;
room messages are delivered live only. Text is trimmed, control characters
are removed, messages are limited to 500 characters, and each socket may send
at most 8 messages per 10 seconds. The React interface renders message text
as text rather than HTML.

Private rooms use a server-generated unique six-character invite code and
support configurable limits of 2–4 players. Only the owner can invite accepted
online friends or start the match, and starting requires at least two players.
Ownership transfers if the owner leaves a waiting room. The server verifies
live room membership for room chat and validates owner identity, room phase,
and player count before starting. Anyone holding the invite code may join
until the room is full.

### Multi-client smoke test

Run `npm run dev`, register two separate accounts in two browser profiles or
tabs, create a room from one, and join its room code from the other. Once the
countdown ends, move with WASD, aim with the mouse, fire with the left button,
and reload with `R`. In TDM, the server distributes players between blue and
red; in FFA, every player is an opponent. Closing a tab disconnects that
player, and match completion appears in both players' match history.

## Backend API

All endpoints are under `/api`. Private endpoints require a valid JWT access
token in the `Authorization` header. Authentication routes allow 10 attempts
per 15 minutes per IP; the API-wide limit is 300 requests per 15 minutes.
Invalid input returns `400`, duplicate
accounts return `409`, and unauthorized requests return `401`. List endpoints
accept `page` and `limit` query parameters (maximum 100 items).

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | API and MongoDB readiness |
| `POST` | `/auth/register` | Public, rate limited | Create account, starter inventory, and JWT |
| `POST` | `/auth/login` | Public, rate limited | Verify credentials and issue JWT |
| `GET` | `/auth/me` | Private | Authenticated account summary |
| `GET` | `/profile/me` | Private | Full own profile |
| `PATCH` | `/profile/me` | Private | Update username, email, and/or avatar |
| `GET` | `/profile/:userId` | Public | Public player profile |
| `GET` | `/characters`, `/characters/:id` | Public | Character catalog |
| `GET` | `/weapons`, `/weapons/:id` | Public | Weapon catalog |
| `GET` | `/inventory` | Private | Unlocked and equipped items |
| `POST` | `/inventory/purchase` | Private | Unlock a catalog item using server-checked coins |
| `PATCH` | `/inventory/equip` | Private | Equip an unlocked character and/or weapon |
| `GET` | `/matches?page=1&limit=20` | Private | Authenticated player's match history |
| `GET` | `/leaderboard?period=global&page=1&limit=20` | Public | Global, weekly, or monthly ranking |
| `GET` | `/progression` | Private | XP, level thresholds, career stats, and achievement progress |
| `GET` | `/progression/transactions?page=1&limit=20` | Private | Paginated reward ledger for the signed-in player |
| `POST` | `/progression/daily-login` | Private | Claim the once-per-UTC-day login coin reward |
| `GET` | `/friends` | Private | Accepted friends and incoming/outgoing requests |
| `GET` | `/friends/search?q=username` | Private | Search operators to add |
| `POST` | `/friends/:userId` | Private | Send a friend request |
| `PATCH` | `/friends/requests/:friendshipId` | Private | Accept/decline an incoming request |
| `DELETE` | `/friends/:friendshipId` | Private | Remove a friendship/request |
| `GET` | `/chat/messages?scope=global&page=1&limit=50` | Private | Recent global chat history |
| `GET` | `/chat/messages?scope=direct&targetUserId=<friendId>` | Private | Recent accepted-friend conversation |

### API smoke tests

Start MongoDB and the app (`npm run dev`), then register a user:

```sh
curl -sS -X POST http://localhost:3001/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"username":"NOVA_TEST","email":"nova@example.com","password":"a-long-demo-password"}'
```

Copy the returned token to use for protected routes:

```sh
TOKEN='paste-token-here'
curl -sS http://localhost:3001/api/profile/me \
  --oauth2-bearer "$TOKEN"

curl -sS http://localhost:3001/api/inventory \
  --oauth2-bearer "$TOKEN"

curl -sS -X POST http://localhost:3001/api/inventory/purchase \
  --oauth2-bearer "$TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"type":"weapon","itemId":"<catalog-item-id>"}'

curl -sS -X PATCH http://localhost:3001/api/inventory/equip \
  --oauth2-bearer "$TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"weaponId":"<unlocked-weapon-id>"}'

curl -sS 'http://localhost:3001/api/leaderboard?period=weekly&page=1&limit=10'
curl -sS http://localhost:3001/api/characters
curl -sS http://localhost:3001/api/weapons
```

Login uses `POST /api/auth/login` with `{ "email": "...", "password": "..." }`.
Profile updates accept only `username`, `email`, and `avatar`; attempts to
submit XP, coins, kills, match results, or other server-owned fields are
rejected. There is deliberately no public match-result write endpoint. A future
match result is recorded only after the authoritative game service validates
the outcome and calculates its rewards.

### Rewards and progression

The backend awards match rewards after the authoritative Socket.IO match ends:

- Participation: 50 XP and 25 coins.
- Per kill: 20 XP and 2 coins.
- Victory: an additional 75 XP and 50 coins.
- Daily login: 100 coins, once per UTC calendar day (on successful login or
  through the protected claim endpoint).
- XP levels use cumulative thresholds of `level² × 100`; level is calculated
  automatically and capped at 100.

Achievements are `First Blood` (1 career kill), `First Victory` (1 win),
`10 Kills`, `50 Kills`, `100 Matches`, and `Unstoppable` (win with at least
10 kills and no deaths in one match). The authenticated progression endpoint
returns each achievement's progress and unlock time. The transaction endpoint
exposes only the caller's server-recorded match and daily-login rewards.

Match reward processing is idempotent by room and per-player reward reference.
The match result and reward ledger are persisted before applying balance and
stat increments; each player's atomic user update records the applied reward
reference alongside the increments. Pending match rewards are retried during
server startup and periodically, so a partial database failure on a standalone
local MongoDB instance can recover without relying on replica-set transactions.
Clients cannot submit payout values. Global leaderboard rows show lifetime
wins, kills, and level; weekly and monthly rankings use completed match
results in the last 7 and 30 days respectively, counting every member of a
winning TDM team.

## Database schema

Mongoose creates collections and indexes from the models in
`server/src/models/`. Catalog documents are seeded from
`shared/catalogDefaults.js` when the backend starts.

| Collection / model | Main fields and relationships | Notes |
| --- | --- | --- |
| `User` | Unique `usernameNormalized`, `email`, bcrypt `passwordHash`; avatar, level, XP, coins, match/win/loss/kill/death counters, achievements, selected character/weapon references | Hash and idempotency reference fields are excluded from normal reads. Wallet/stat updates are server-owned. |
| `Character` | Unique key/name, description, health, speed, special ability config, appearance, price, image | Seeded catalog; ability parameters and character stats are configurable data. |
| `Weapon` | Unique key/name, type, damage, fire rate, reload time, magazine, bullet speed, projectile count/spread, hue, price | Seeded catalog and equipped loadout source. |
| `Inventory` | Unique `userId`, unlocked character/weapon references, equipped item references | A user's purchase and equip state. |
| `Match` | Unique reward key, room ID, mode, player result subdocuments, winner/team, duration, total kills, end reason, progression status | Written after server-authoritative match completion. Live movement is not persisted. |
| `RewardTransaction` | User, match/daily-login type, unique per-user reference, optional match, coins/XP, status, description | The ledger supports idempotent reward application and recovery. |
| `Friendship` | Sender, receiver, canonical pair key, pending/accepted status | Pair key is unique; rejecting a request deletes the pending relationship. |
| `ChatMessage` | Global/direct scope, conversation key, sender/recipient, text, creation time | Global and direct history expires after 30 days through a MongoDB TTL index; room chat is not persisted. |

MongoDB stores long-lived accounts, catalog, inventories, friendship
relationships, match results, reward transactions, and selected social
messages. The application does not write each movement tick or live bullet to
the database.

### Database backup and restore

Back up the database before schema migrations, production changes, or
maintenance. For local MongoDB, run these commands from a terminal with
MongoDB Database Tools installed:

```sh
mongodump --uri="mongodb://127.0.0.1:27017/cyberarena" --out="./backups"
mongorestore --uri="mongodb://127.0.0.1:27017/cyberarena" ./backups/cyberarena
```

Treat backup files as sensitive user data: restrict access, encrypt backups
at rest and in transit, keep copies outside the application host, and test
restore procedures periodically. For Atlas, enable an appropriate managed
backup/snapshot policy and use Atlas restore tools. Never place production
credentials in shell history, documentation, or source control. These are
local examples and should be adapted to the organization's retention and
recovery requirements before production use.

## Development and health checks

- `npm run dev`: runs the Vite client and Express/Socket.IO server together.
- `npm run dev:client`: runs only the client.
- `npm run dev:server`: runs only the server.
- `npm run build`: builds the client bundle.
- `npm start`: starts the server in production mode.
- `GET /api/health`: reports API and MongoDB readiness (`200` when connected,
  `503` otherwise).

The server uses Helmet, a restricted CORS origin, request-size limits, Pino
HTTP logging, a JSON 404 response, and a centralized error handler. Pino logs
to standard output; development uses pretty output and production uses
structured logs. Forward and retain production logs through the hosting
provider or a logging service, restrict access, and alert on startup/database
errors. Authorization headers, passwords, and tokens are redacted from
configured logs. Do not commit `.env`; `.env.example` is a local-only
placeholder template.

## Troubleshooting

| Symptom | Checks |
| --- | --- |
| Backend exits with `Missing required environment variables: JWT_SECRET` | Copy `.env.example` to `.env`, replace the placeholder with a random secret of at least 32 characters, and restart `npm run dev`. |
| `JWT_SECRET must be at least 32 characters long` | Generate a longer value with `openssl rand -base64 48`; do not reuse a checked-in example value. |
| Mongo connection timeout or health endpoint returns 503 | Start the local MongoDB service; confirm `MONGODB_URI`; verify the URI using `mongosh`; for Atlas, check the database user, password/URI encoding, and Network Access allowlist. |
| Browser reports CORS failure | Set `CLIENT_ORIGIN` to the exact frontend origin (scheme, hostname, optional port), separated by commas if needed. Restart the backend after changes. |
| Frontend shows API/network errors after deploy | Set `VITE_API_URL` and `VITE_SOCKET_URL` to the backend's public HTTPS origin in the frontend build environment, then rebuild. A Netlify SPA fallback is not an API or WebSocket proxy. |
| Socket.IO fails to connect or remains disconnected | Confirm the backend is reachable over HTTPS, WebSocket upgrade is forwarded, `CLIENT_ORIGIN` matches, the user is logged in, and the JWT has not expired. Inspect backend logs for handshake failures. |
| Room create/join says a loadout is missing | Sign in, ensure the starter catalog seeded successfully, and check that inventory has an unlocked equipped character and weapon. |
| Register reports a duplicate account | Use a unique email and username. Normalized usernames are case-insensitive. |
| `npm ci` fails | Use a supported Node.js/npm version, run from the project root (where the lockfile is), and check registry/network availability. Do not run `npm ci` inside an individual workspace. |
| Backend works locally but not after scaling | Current authoritative room state, presence, and chat throttles are in process memory. Use one backend instance; multi-instance operation needs shared state and a Socket.IO adapter, neither of which is configured here. |

## Verification status and deployment gate

This repository is **not being declared production-ready**. Prior checks
recorded for this workspace include a successful Vite production build,
backend JavaScript syntax checks, a production dependency audit with zero
reported vulnerabilities, local MongoDB startup, and a browser load of the
landing page. A project-owned automated test suite was not present when
checked. Those checks do not constitute full verification of every route,
form, button, responsive layout, socket event, failure mode, or 2–4-player
match.

A security review also identified that room snapshots can expose the
coordinates of invisible opponents. This remains a known multiplayer
concealment limitation until corrected and re-tested. Before public
production use, address it and run repeatable API, authentication,
authorization, Socket.IO multi-client, mobile/desktop UI, backup/restore, and
load/recovery tests against the intended deployment configuration. Treat
deployment steps above as configuration instructions, not a certification.
