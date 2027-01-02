# Express backend

Requires **Node 22.13+**, npm, PostgreSQL, and Python 3 with the packages in `requirements.txt`. Express handles accounts and HTTP; the root `chess_service.py` handles chess rules. PostgreSQL is the only runtime account database; MongoDB and automatic SQLite fallback are not used. Built-in SQLite is used only by the optional, read-only import tool. No public endpoint can create an administrator.

## Local startup

The hamburger button includes a visible **Menu** label and appears only on signed-in internal page views. The homepage, landing page, and policies remain public and hide both the button and its menu. Registration and sign-in are required for chess and every internal page. Signed-out internal links, including direct hash URLs and settings destinations, open registration without loading chess and retain the requested destination for after authentication; existing registered users can select Sign in. Player and Settings remain hidden until an account is verified, and Admin remains restricted to verified administrators. Returning to the homepage or signing out hides and closes the menu.

The internal header stays visible while scrolling, so the signed-in Menu button remains accessible on the board and learning pages. Guests can use Sign in to access account navigation. The Play page has no New game button; choosing a playable game mode still starts a fresh board.

The public landing page includes more than 3,500 words of original chess reading in 25 sections, with links to play and the guide. Twelve captioned PNG/SVG illustrations and six chess-piece icons break up the reading; below-the-fold images use lazy loading, explicit dimensions, and responsive sizing. Decorative images use empty alternative text with descriptive captions or piece labels. It explains the supported shared-device and Stockfish modes, view-only default, rules, learning habits, required accounts, and current preview limitations. This reading is outside-page content and hides when an internal page view opens. The Docker build includes the public piece images alongside the other illustration assets. The main website footer displays today's local date, refreshed on page load and internal navigation, with a matching machine-readable date.

### Online two-player chess

The Play page includes **Invite a friend** and **Find an opponent**. Both players must register and sign in, and each controls their assigned color from their own device. Invitations use `/#play&game=<game UUID>`; authentication preserves that destination. The creator plays White and the joining player plays Black. Matchmaking pairs the oldest available waiting game with another registered player.

Online game creation, joining, moves, resignation, cancellation, and draw offers are adapted from [CodeByPartho/chess-multiplayer](https://github.com/CodeByPartho/chess-multiplayer). The MIT notice is preserved in `vendor/freechess/LICENSE` and included in Docker. This integration uses the existing Express authentication, PostgreSQL database, Python chess validator, and board rather than adding Supabase, MongoDB, or another account service.

`online_games` is added by the existing PostgreSQL startup migration. Game state is server-authoritative: transactions lock each game, validate the acting player's color and revision, and validate full move sequences with Python before committing. The matchmaking queue uses a schema-specific transaction advisory lock so two simultaneous arrivals can pair. A player can have only one waiting or active online game. Only participants can read games; registered holders of an unused invitation can fill its second seat. Responses do not expose email addresses or private profile fields.

Boards poll their authenticated game endpoint every two seconds. Waiting matchmaking players send a heartbeat through those reads; queue admission cancels waiting entries inactive for more than 30 seconds. Keep the tab open while finding an opponent. Waiting games can be cancelled, active games can be resigned, and draws require the other player's acceptance. Playing a move clears an outstanding draw offer. Undo is disabled online. Server-supported automatic endings, including checkmate, are persisted.

Online games are casual and untimed: there are no ratings, chess clocks, chat, rematches, spectator views, or game-history directory. Both boards use their own account's appearance/input preferences; Black sees Black at the bottom. Local move-duration timestamps are not shown online. Reloading or signing in again restores an unfinished online game; completed games can be reopened through their existing game links. Local shared-device and Stockfish games still live in tab memory. No automatic online-game deletion policy is implemented.

All `/api/online/*` routes require a valid, unrevoked session and return non-cacheable responses. Writes retain the existing same-origin JSON checks and rate limits. `GET /api/online/current` restores a player's unfinished game; `GET /api/online/games/:id` reads and heartbeats a game; `POST /api/online/games` accepts `{mode:"invite"|"match"}`; `POST /api/online/games/:id/join` accepts `{}`; and `POST /api/online/games/:id/action` accepts `{action,revision}` plus `uci` for moves. Actions are `move`, `resign`, `draw`, and `cancel`. Stale revisions and unavailable games return explicit conflicts.

Online backend tests exercise the real Python validator. Set `PYTHON_PATH` to an interpreter with `requirements.txt` installed (for example `.venv/bin/python`) when running them, in addition to `TEST_DATABASE_URL`.

`npm run test:online` exercises registration, invitation joining, moves in both directions, reload/resume, menu navigation, mobile layout, resignation, and matchmaking in two independent headless browsers. It uses only its own temporary PostgreSQL test schema, never application accounts. Run `npx playwright install chromium` once to install its development-only browser, and provide `TEST_DATABASE_URL` and `PYTHON_PATH` as above.
On systems unsupported by the bundled Chromium (such as macOS 13), use `PLAYWRIGHT_CHANNEL=chrome` with an installed Google Chrome. The test still uses fresh isolated profiles, not your existing browser cookies or tabs.

```sh
npm install
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
# Start Mailpit (for example, with Mailpit installed locally):
mailpit --smtp 127.0.0.1:1025 --listen 127.0.0.1:8025
```

Mailpit's inbox is at `http://127.0.0.1:8025`. Keep its SMTP and web ports bound to loopback. In another terminal create **`server/.env`** with mode `600`; do not commit it:

```sh
mkdir -p server
touch server/.env
chmod 600 server/.env
```

Put these settings into that file, replacing the JWT value with the output of `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"`:

```dotenv
NODE_ENV=development
HOST=127.0.0.1
PORT=3000
APP_ORIGIN=http://localhost:3000
JWT_SECRET=<generated value, not this placeholder>
POSTGRES_PASSWORD=<generated hexadecimal password, not this placeholder>
DATABASE_URL=postgresql://canplaychess:<same generated password>@127.0.0.1:5432/canplaychess
DATABASE_SSL=false
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_FROM=chess@canplaychess.local
# Optional: select your Python virtual environment instead of python3.
PYTHON_PATH=.venv/bin/python
```

Delete `PYTHON_PATH` if not using a virtual environment. Paths are relative to the project root; the Python executable is invoked directly, never through a shell. `PYTHON_EXECUTABLE` is also accepted for compatibility, with `PYTHON_PATH` taking precedence.

```sh
docker compose --env-file server/.env up -d --wait postgres
npm start
# Open http://localhost:3000 (use exactly APP_ORIGIN, not another hostname).
npm run build:css        # sass --no-source-map styles.scss styles.css
```

Generate a URL-safe database password with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. The Compose service binds PostgreSQL only to loopback and stores data in a named volume. Do not remove the volume to restart the service. If port 5432 is occupied, set `POSTGRES_PORT` and the matching port in `DATABASE_URL`. Compose starts the database only; run Express and Mailpit separately.

### Tests and existing account migration

Create a separate test database on the local PostgreSQL service:

```sh
docker compose exec postgres psql -U canplaychess -d canplaychess -c 'CREATE DATABASE canplaychess_test;'
```

Set `TEST_DATABASE_URL` to the connection URL for `canplaychess_test`, using the same generated password and local port. Then run `npm run test:backend` or `npm test`. Backend and membership tests require real PostgreSQL and create/drop only their own uniquely named schemas; they do not clear application tables. Use a dedicated local test database, not a production connection.

To preserve an existing SQLite account database, stop registrations and account changes while taking a backup, then configure `DATABASE_URL` for the intended **empty** PostgreSQL account database and run:

```sh
npm run db:import-sqlite -- /absolute/path/to/accounts.sqlite
```

The importer reads a consistent SQLite snapshot without changing the source. It preserves identifiers, password hashes, sessions, reset/confirmation records, profiles, settings, and Sandbox memberships. Missing newer setting columns receive their existing defaults. All inserts use one PostgreSQL transaction; nonempty targets, unsupported source columns, or constraint failures abort without overwriting records. Keep the SQLite backup until migrated account login and preferences have been verified. Never point this command at an unapproved production database.

The pre-existing root `.env.example` is not an Express configuration template. Express loads `server/.env` only. SMTP misconfiguration fails startup. SMTP connection/delivery failures return JSON `503`; reset links and credentials are never logged. `npm start` does not launch Mailpit.

### Docker and hosted deployment

Build the image with `docker build -t canplaychess:local .`. It includes Node, Python, the chess dependencies and Stockfish, and runs as the non-root `node` user. The Docker-specific ignore file restricts the build context to application files.

The image also includes the standalone Connect page and the public PNG/SVG illustrations used by guides and profile choices. The build context excludes local environment files, databases, and unrelated workspace files.

Public legal drafts are available at `/terms`, `/privacy`, and `/cookies`, with `.html` aliases. They are included in the Docker image and linked from the main and Connect footers. Main-page links open new tabs so they do not reset an in-memory game. These pages do not set cookies or load third-party scripts; the Cookie Policy is not a consent-management integration. Public operator/contact details and legal review remain pending, and the pages visibly disclose that they are drafts.

For Railway or Render, configure a web service using this Dockerfile, bind `HOST=0.0.0.0`, and set the production variables described below in the provider's secret settings. `APP_ORIGIN` must be the exact HTTPS origin for that deployment, and `PORT` must match the provider's assigned port. Connect a persistent PostgreSQL service with `DATABASE_URL`; application-container disks are not used for new account storage. Retain any old SQLite disk until migration and backups are verified. Each independent deployment needs its own database, secrets, email configuration and HTTPS origin. Confirm proxy settings against the platform's actual ingress before setting `TRUST_PROXY_HOPS`. Provisioning a hosted database may incur additional cost and is separate from building or pushing source.

The local image build does not configure or deploy either hosting service. The PayPal Sandbox and AdSense limitations below still apply.

GitHub Pages cannot run this Express backend. For a custom domain, first verify the Render or Railway service is healthy, then add the domain in that provider's dashboard and use its displayed DNS records. Do not leave the domain pointing to GitHub Pages. Verify HTTPS for both the bare domain and `www`; publishing source code alone does not configure DNS or certificates.

### Administrator bootstrap

Use a dedicated email not already registered. This CLI requires local filesystem access and reads the password from stdin, not command-line arguments. Bash example:

```bash
read -r -s -p 'Admin password (12–128 characters): ' ADMIN_PASSWORD; printf '\n'
printf '%s' "$ADMIN_PASSWORD" | npm run admin:create -- admin@example.com
unset ADMIN_PASSWORD
```

Then log in normally and choose **Admin** from the hamburger menu. `/admin` and its script require an administrator session; ordinary registered users cannot access them. An existing account cannot be overwritten or promoted by this setup command.

### Microsoft 365 email with OAuth

For Microsoft 365, including GoDaddy Microsoft 365, use `smtp.office365.com`, port `587`, and `SMTP_SECURE=false` (STARTTLS remains mandatory in production). The hostname is not an email address. This app supports app-only Microsoft OAuth without a mailbox password:

```dotenv
SMTP_AUTH_TYPE=microsoft-oauth2
SMTP_HOST=smtp.office365.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_FROM=<verified sender mailbox>
SMTP_USER=<authorized sender mailbox>
SMTP_MICROSOFT_TENANT_ID=<Directory tenant ID>
SMTP_MICROSOFT_CLIENT_ID=<Application client ID>
SMTP_MICROSOFT_CLIENT_SECRET=<generated client secret VALUE, not its Secret ID>
```

Keep the secret only in private environment settings and remove `SMTP_PASSWORD` for this mode. Invalid or incomplete OAuth configuration fails startup. Tokens are requested from the tenant's Microsoft HTTPS endpoint using the client-credentials grant and `https://outlook.office365.com/.default`. They are cached only in process memory, renewed 60 seconds before expiration or when the SMTP server requests fresh OAuth credentials, and never returned by account APIs. Concurrent requests share token acquisition. Permanent SMTP rejections are not retried. Authentication, permission, or delivery failures still return the existing generic email-unavailable `503`, not successful reset messages.

A Microsoft 365 tenant administrator must:

1. Register a single-tenant Microsoft Entra application and create its client secret. Record the Directory tenant ID and Application client ID; put the secret **value** directly into the hosting provider's private settings.
2. Add the **Office 365 Exchange Online** application permission **SMTP.SendAsApp** and grant tenant administrator consent. Do not substitute Microsoft Graph `Mail.Send` for this SMTP integration.
3. Register the application's service principal in Exchange Online. Use the **Enterprise application** Object ID, not the App Registration Object ID. Grant the application access and Send As permission only for the intended sender mailbox, following Microsoft's [SMTP app-only setup](https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth#use-client-credentials-grant-flow-to-authenticate-smtp-imap-and-pop-connections).
4. Confirm the sender is a licensed, configured mailbox, its domain is verified, and SMTP AUTH is permitted for that mailbox under the tenant's security policy. Do not disable MFA or security defaults to make legacy authentication work. Configure the domain's exact email DNS records from Microsoft/GoDaddy; do not invent an MX target.

Application registration, administrator consent, mailbox permissions, and secret entry are not performed by building or pushing the app. Microsoft recommends OAuth and is [retiring legacy SMTP password authentication](https://techcommunity.microsoft.com/blog/exchange/exchange-online-smtp-auth-basic-authentication-deprecation-timeline/4489835). Other SMTP providers retain the existing username/password mode (`SMTP_AUTH_TYPE=password`, the default); local Mailpit remains unchanged.

### Optional PayPal Sandbox memberships

Chess remains free for registered players after sign-in. Paid memberships currently track subscription status only; paid benefits have not been defined. This integration is **Sandbox only**, not live payments.

Create a PayPal Sandbox business account, REST app, and six subscription plans in that account. Each plan must be active, USD, indefinitely recurring, with no trial, setup fee, tax, or tiered pricing, and one unit per billing interval:

| Environment variable | Price |
| --- | --- |
| `PAYPAL_RUBY_MONTHLY_PLAN_ID` | $30/month |
| `PAYPAL_RUBY_YEARLY_PLAN_ID` | $240/year |
| `PAYPAL_SILVER_MONTHLY_PLAN_ID` | $50/month |
| `PAYPAL_SILVER_YEARLY_PLAN_ID` | $480/year |
| `PAYPAL_DIAMOND_MONTHLY_PLAN_ID` | $70/month |
| `PAYPAL_DIAMOND_YEARLY_PLAN_ID` | $720/year |

Set `PAYPAL_SANDBOX_CLIENT_ID` and `PAYPAL_SANDBOX_CLIENT_SECRET` together in `server/.env`, along with the applicable plan IDs, then restart the server. Unconfigured plans cannot be purchased. Plan details are checked against the advertised price immediately before checkout. Use a separate Sandbox buyer to test the complete approval and recurring billing flow; no real checkout has been verified without Sandbox credentials.

The player page checks subscription status with PayPal when opened; the admin page shows the last status verified during a player request. There are no webhooks or automatic background synchronization, so admin data may be stale. Players manage or cancel subscriptions through PayPal. If creation cannot be confirmed, the record remains `CREATING` and blocks another checkout to prevent duplicate subscriptions. An administrator must reconcile it with PayPal before any manual recovery; there is no automated recovery tool.

**Settings → Membership** reads the existing authenticated status API when opened and links to the existing Sandbox plan section. Missing subscriptions are shown as Free; verification failures are reported rather than assumed to be Free or active. Session changes clear the settings status, and late responses cannot restore it after sign-out. Billing history, receipts, card updates, and in-site cancellation are disabled previews. No renewal amounts, payment dates, card details, or premium access periods are invented; players manage existing Sandbox subscriptions in their PayPal Sandbox buyer account.

### AdSense placement

An empty, hidden placement is reserved between the chess guide and membership section. **No ad code runs yet.** The example publisher text supplied is not an actual publisher ID or ad-slot ID, and the consent platform's integration details are not yet available. Supply the real public IDs and the platform's integration instructions before implementing and testing ads. The consent flow and site security headers, including Content Security Policy and cross-origin isolation, must be reviewed together with the provider's requirements; do not simply enable third-party scripts or assume consent.

## Exact frontend API contract

The public homepage advertises the supported chess experience and links to Play now, Create account, and Sign in. The hamburger opens separate signed-in page views: `/#inside` (Inside home), `/#play`, `/#features`, `/#learn`, `/#courses`, and `/#membership`. Only the selected internal page is visible; the menu highlights it and the browser title identifies it. **All features** remains a directory linking to play, the guide, Courses, Connect, all ten settings categories, and Sandbox membership plans. Public marketing sections hide while inside. These views share one document and keep the existing chessboard mounted, so switching pages or using browser Back/Forward does not reload or reset a game. Guide-topic fragments reveal the Learn page after sign-in. Settings fragments require sign-in and open the existing dialogs; non-game page navigation temporarily exits focus mode. Connect retains its separate authenticated page and private APIs remain authenticated.

Entry to `/#play` opens the real game immediately without sign-in; `/#inside` opens the dedicated Inside home page with a link to the board. Navigating preserves moves; only the Play page retains saved focus mode for signed-in players. Guests use default preferences, can play on one device with another person or Stockfish, and can check positions. Guest startup does not request private settings, and navigation or a late anonymous account check does not reset play. Guest loading errors show a retry control. Profile, saved settings, account changes, and subscriptions still require sign-in. Signing out hides the internal content without automatically reopening the sign-in dialog.

The outside homepage chessboard image is labelled as a non-playable picture preview, cannot be dragged, and links to `#play` for the real board.

**More → Courses** opens a registered-player topic selector for Openings, Tactics, Strategy, and Endgame. Cards reuse the existing original guide text and artwork; Continue navigates to the selected guide article, while Skip opens the general guide. Changing categories selects the first topic in that category. The guide also links back to the selector. This is a reading-navigation layout, not a timed course, enrollment service, or progress tracker, and it makes no course or payment API requests.

**Connect** is a separate authenticated page at `/connect` (also `/connect.html`) with Community, Players, and Content groups. Signed-out requests redirect to `/#connect`, which opens registration while retaining the destination. The main-menu link opens a new tab so the current game remains in its original tab. The old `/#connect` section contains only a link to the new page. All twelve community feature buttons remain disabled: friends, clubs, member/coach directories, top players, rankings, leaderboards, live coverage, news, article feeds, blogs, and forums are unavailable. Working links return to signed-in `/#learn` and `/#courses`; direct entry to these sections temporarily bypasses focus mode without changing its saved preference. The page reads authenticated appearance settings only, with explicit loading errors. No public profiles, community APIs, messaging, rankings, subscriptions, or third-party content feeds are added.

The signed-in **My account** button opens Account settings, and **Player** in the hamburger opens Profile. Signed-out visitors see the sign-in form instead.

The signed-in hamburger menu opens Settings with searchable ten-category navigation. Board & Pieces includes Boards, Pieces, Background, and Presets panels, inside/outside coordinates, last-move highlighting, drag/click movement, piece animations, optional result effects and win confetti, and ten original synthesized sound themes. Presets change board/piece/background choices only. The sample board and preview buttons do not modify the current game; reduced-motion preferences suppress animations and confetti. Special Themes adds an accent to Stockfish boards only; opponent-theme sharing and event themes are unavailable and are explained in the UI. Win confetti does not play for draws or Stockfish victories. Interface links to appearance and sounds.

Accessibility mirrors the existing sound toggle/theme, dark mode, and Stockfish Special themes controls without adding form names or stored fields. Its sound options are copied from the canonical Board & Pieces selector. Changes stay synchronized across categories, Save sound theme saves all current preferences, and Cancel restores the saved draft. The same original board presets and working board/animation shortcuts are available. English-only language controls, multilingual content filters, voice control, low-time warnings, live membership badges, and opponent-theme sharing are disabled previews. No translation service, speech recognition, microphone permission, game clock, or licensed sound collection is added.

General includes auto-queen (hold ALT/Option on the destination click/drop to choose a promotion), resign/draw confirmation, legal-move indicators, focus mode, white-bottom orientation, Normal/Legacy castling, per-move confirmation, and elapsed move timestamps. Disabling white-bottom orientation turns shared-device boards and coordinate labels toward the side to move; Stockfish keeps the human’s white pieces at the bottom. Normal castling targets the king’s destination; Legacy targets the friendly rook, but both obey normal castling rules. Move confirmation applies to human moves only. Focus mode hides non-game sections, retains the account menu, and can be exited for the current visit without changing the saved preference. Navigating from the menu or settings to non-game content also exits focus mode.

Resign ends the current game. In Stockfish mode the human always resigns as White, including during the engine’s turn. Agree draw is for mutual agreement on a shared device, not an online offer or a Stockfish negotiation. Undo can withdraw these local results without undoing a move. Move timestamps are per-turn wall-clock durations in the current browser game only; undo starts a fresh turn timer. No competitive clocks, premoves, online/Daily games, challenges, rated puzzles, coaching analysis, or persistent training/bot/lesson histories exist, and their settings are marked unavailable rather than inventing limits, scores, or reset actions.

Choose **Save preferences** (or **Save sound theme**, which saves all current preferences) to persist choices per account without resetting a game. **Cancel changes** restores saved choices. Switching categories keeps unsaved edits until the session changes. Account retains verified email changes and password controls, and Membership links to existing status and Sandbox plans. Social, Coach, and Notifications explain current capabilities and unavailable features; they do not save unsupported preferences.

Profile is a **private editor**, not a public page. It stores an optional username, first/last name, location, ISO country/region, timezone, plain-text About Me (up to 1000 characters), an original built-in chess avatar, and decorative chess flair. No pasted personal information is prefilled. Username is a private display name, not a unique public handle or a login credential. Join date comes from account creation and is displayed in the selected timezone. Save profile and Cancel profile changes are separate from game preferences and never reset play. English is the only interface language; translations, multilingual content filters, membership badges, image uploads, and verified OTB ratings are unavailable.

Authenticated `GET /api/profile` returns `{userId, profile, options}` with allowed avatar/flair choices, ISO countries, and the runtime's supported IANA timezones (plus UTC). `POST /api/profile` requires exactly nine string fields: `username`, `firstName`, `lastName`, `location`, `country`, `timeZone`, `aboutMe`, `avatar`, and `flair`. Optional text and choices may be blank, except timezone, which defaults to UTC. Username, when set, must be 3–30 ASCII letters, digits, or underscores; first/last names allow 50 characters and location 100. Invalid choices, extra fields, and unsupported control characters return 400. Responses contain only the signed-in user's profile; neither route accepts a target user ID. The additive `player_profiles` table leaves existing accounts and board settings intact. No public profile route or directory is provided.

Startup migrates older `player_settings` tables by adding defaulted columns without replacing existing preferences. The optional new API fields are `pieceStyle` (`classic`, `outline`, `letters`), `coordinatePosition` (`inside`, `outside`), `highlightLastMove` (boolean), and `moveMethod` (`both`, `click`, `drag`). GET returns all fields. Older POST bodies remain accepted and preserve any saved values for omitted new fields.

Additional optional fields are `backgroundTheme` (`none`, `mist`, `midnight`), `pieceAnimation` (`none`, `slow`, `medium`, `fast`, `natural`, `arcade`, `dynamic`, `playful`), `winCelebration` (`none`, `confetti`), `resultAnimations` and `specialThemes` (booleans), and `soundTheme` (`default`, `nature`, `metal`, `marble`, `space`, `beat`, `silly`, `lolz`, `newspaper`, `pebbles`). Sounds use Web Audio rather than third-party recordings. Web Animations and audio failures are reported explicitly; chess remains playable without either browser capability.

General adds optional booleans `autoQueen`, `confirmResignOrDraw`, `confirmMove`, `focusMode`, `whiteOnBottom`, and `showTimestamps`, plus `castlingMethod` (`normal`, `legacy`). Defaults preserve manual promotion, immediate moves, white-bottom orientation, and hidden timestamps. New resign/draw actions ask for confirmation by default.

Interface adds optional booleans `darkMode` and `showPieceIcons` (both default false), plus `siteBackground` (`none`, `mist`, `chess`; default `none`). Dark mode styles the current site, including game panels and account/settings forms. Built-in site backgrounds use original artwork and are independent of board backgrounds. Piece icons decorate move-list notation without changing stored notation, engine moves, or timestamps. Preview changes remain drafts until Save; Cancel restores saved settings. Interface's Special themes control shares the existing Stockfish-only preference. Saving never resets the game, older POST bodies preserve the new fields, and startup adds defaulted columns to existing databases. Signing out restores default appearance.

Ratings, membership badges, streaks, puzzle points, Coach recaps, event themes, customizable sidebar ordering, online homepage recommendations/events/puzzles, social/Daily popups, post editors, beta criteria, and image uploads are unavailable and are explained rather than represented as working saved controls. No third-party artwork is copied.

Social includes a searchable, read-only Chat & Messaging and Blog layout. Direct-message audiences, game-chat audiences, blog address/title/visibility, and custom sidebar blocks are disabled previews, not active privacy rules. No blog URL or public blog is created. Save social settings is disabled, and no Social API or preferences are stored. The section links to the existing private Profile editor and explains shared-device play.

Coach includes original opening, tactics, and endgame guide illustrations, plus disabled Coach selection, General, and Puzzle controls. The gallery is illustrative, not a selectable or saved Coach library. Personalized coaching, voice, reminders, skill feedback, auto-saved Coach games, puzzle goals, mistake explanations, and chat hints are unavailable. No Coach API or preferences are created, and no third-party portraits or endorsements are used. The working chess-guide link remains available; Stockfish practice uses the existing game-mode selector.

Notifications provides read-only Play, Features, Social, and Announcements tables with disabled Email/Mobile/Web controls. Content tracking and promotions are also disabled. The current account's email is masked; Manage account email opens the existing Account settings. The mask updates when settings open and clears on session changes. No notification API, subscriptions, permissions, contact imports, or marketing messages are created. User-requested password-reset and email-confirmation delivery remains conditional on the configured SMTP service; optional notification controls do not govern those account messages.

Account shows a masked contact email and the existing email-change confirmation form. Password changes require matching New password and Retype password fields in the editor; only the existing `{userId,currentPassword,newPassword}` body is sent to the API. Mismatches show an error without submitting or clearing the draft. Successful changes revoke all sessions and reopen sign-in. Phone numbers, connected accounts, unusual-activity detection, and verification codes are explicitly unavailable with disabled controls; no example contact information is prefilled and no extra-security setting is stored.

Use same-origin `fetch` with `credentials: 'same-origin'` (the default). Every POST must send `Content-Type: application/json` and a JSON object. Browsers attach `Origin` automatically; the API requires it to equal `APP_ORIGIN`, including port. Non-browser callers must supply that header explicitly. Cross-origin requests, absent/null origins, and cross-site Fetch Metadata are rejected with `403`; there is intentionally no CORS configuration. This origin check applies even to login and registration, preventing login CSRF as well as cookie-authenticated CSRF. No separate CSRF token is required.

All errors are `{ "error": "human-readable message" }`; no internal exceptions, Python traces, credentials, or reset tokens appear in errors. Auth responses never return a JWT in JSON. Sessions use a `cpcc_session` HttpOnly, SameSite=Lax cookie, Secure in production, with a one-day default expiry.

| Endpoint | Body | Success |
| --- | --- | --- |
| `POST /api/auth/register` | `{email,password}` | `201 {user:{id,email,role}}`, sets session cookie |
| `POST /api/auth/login` | `{email,password}` | `200 {user:{id,email,role}}`, sets session cookie |
| `POST /api/auth/logout` | `{}` | `200 {message:"Logged out."}`, revokes this session and clears cookie; idempotent |
| `GET /api/auth/me` | none | `200 {user:{id,email,role}}`, or `401` |
| `POST /api/auth/forgot-password` | `{email}` | `200 {message:"If an account exists, a password reset email has been sent."}` |
| `POST /api/auth/reset-password` | `{token,password}` | `200 {message:"Password reset. Please log in."}`; clears cookie and revokes all user's sessions |
| `GET /api/settings` | none | Signed-in user's ID and saved board/play preferences, or defaults |
| `POST /api/settings` | `{userId,boardTheme,showLegal,showCoordinates,sound}` plus optional fields described above | Saves preferences for the matching signed-in user; themes are `blue`, `green`, or `gold` |
| `POST /api/account/password` | `{userId,currentPassword,newPassword}` | Changes password and revokes all sessions and outstanding recovery/change links |
| `POST /api/account/email` | `{userId,email,currentPassword}` | Sends a confirmation link to the new address; the address does not change until confirmed |
| `POST /api/account/confirm-email` | `{token}` | Confirms the address and revokes all sessions and outstanding recovery/change links |
| `GET /api/admin/users` | none | `200 {users:[{id,email,role,createdAt,membershipPlan,membershipStatus,membershipVerifiedAt}]}`; `401` anonymous, `403` non-admin |
| `GET /api/membership/plans` | none | Six plans and their Sandbox configuration availability |
| `GET /api/membership` | none | Logged-in user's membership, refreshed with PayPal when applicable |
| `POST /api/membership/checkout` | `{plan}` | Requires login; returns a Sandbox approval URL when configured |
| `POST /api/chess/position` | `{moves:["e2e4","e7e5"]}` | Authenticated, same-origin and rate-limited; `200` unchanged Python JSON `{fen,turn,check,status,legalMoves,notation}` |

Emails are trimmed and lowercased; password whitespace is preserved. Passwords must be 12–128 characters and at most 512 UTF-8 bytes. Extra body fields are rejected (including `role` during registration). Registration always creates role `"user"`. Duplicate email: `409`; bad credentials: `401`; invalid fields/JSON: `400`; oversized body: `413`; wrong content type: `415`; rate limit: `429`.

Reset emails link to **`APP_ORIGIN/#reset=<urlencoded token>`**. The frontend reads the fragment, removes it from browser history, shows its reset form, and POSTs `{token,password}`. Fragments are not sent to web servers. Tokens expire after 30 minutes, are stored only as SHA-256 hashes, and are consumed atomically once. A successful reset invalidates every outstanding reset token and session for that account. Reset does not automatically log in. Invalid/expired/reused tokens return `400`. Unknown accounts get the same successful message; SMTP verification failures get the same `503` regardless of account existence. No reset email is sent to an unknown address.

Player preferences are stored in PostgreSQL per account and applied after sign-in on each device. Defaults preserve the existing blue board and legal-move indicators, with coordinates and sound off. Email changes require the current password and an explicit confirmation from the new inbox; the fragment link is removed from browser history and expires after `RESET_SECONDS`. Confirmation and password changes revoke existing sessions, reset links, and pending email changes. Email confirmation and password resets require working SMTP; mail delivery failures are reported.

Chess accepts at most 512 lowercase UCI moves, with optional `q/r/b/n` promotion, matching the Python service limit. Each valid request invokes the Python script once with `{moves}` on stdin; JSON stdout is passed through. Invalid positions (`{error}` with exit 1) return `422`; process/protocol failure `502`; unavailable executable or capacity `503`; timeout `504`. There are no fake chess results or JavaScript fallbacks. The child process does not inherit JWT, database, or SMTP credentials. Timeout defaults to 10 seconds, output is bounded to 1 MiB (stdout + stderr), and concurrent workers are limited to four.

Move rows use the ordered list's native turn numbers (`1. e4 e5`). The game renderer writes notation only, avoiding duplicate numbering. This changes display only, not moves, timestamps, or game history.

The chessboard starts in **View-only board** mode. Clicks, keyboard moves, dragging, computer replies, undo, and new-game actions cannot move pieces in this mode. Selecting a playing mode explicitly starts a new game; selecting View-only again stops Stockfish and preserves the current position and move history. An unfinished promotion is cancelled back to the last completed position.

## Security and production

- Persistent PostgreSQL holds scrypt password hashes (N=32768, r=8, p=1), hashed reset tokens, and hashed session identifiers. JWTs use HS256 with explicit issuer/audience and server-side session revocation; logout and password reset really invalidate cookies. Account changes and checkout reservations use dedicated transactional connections and per-account row locks.
- Only the explicitly allowlisted frontend, `/assets/`, and `/vendor/` are served. `/app.js`, `/connect.js`, `/connect`, `/connect.html`, Stockfish engine assets, and the chess API require a valid, unrevoked session; protected responses are not cached. The Stockfish license remains public. Profile, saved settings, accounts, administration, and subscription APIs retain their existing authorization. Keep **only public files** inside `assets/` and `vendor/`; dotfiles are denied. Backend code, configuration, source Sass, database, `.git`, and arbitrary project files are not served.
- Helmet headers allow same-origin scripts, `'wasm-unsafe-eval'` for WebAssembly compilation, and same-origin/blob workers for Stockfish. Cross-origin isolation uses COOP same-origin and COEP require-corp. It does not enable general `unsafe-eval` or inline scripts.
- Defaults: 200 API requests/minute/IP; 30 auth requests/15 minutes/IP (excluding session checks at `GET /api/auth/me`); forgot/reset share 5/15 minutes/IP; chess 60/minute/IP. Limits include failed requests. Local in-memory limits suit a single process; multiple replicas require shared rate-limit/session infrastructure and a persistent database strategy before scaling.
- Set `NODE_ENV=production`, `APP_ORIGIN=https://your-host`, a strong generated `JWT_SECRET`, `DATABASE_URL` for persistent PostgreSQL, and authenticated SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`). PostgreSQL TLS defaults to enabled in production with certificate verification. Use `DATABASE_SSL=true` for hosted/public connections; explicit `false` is intended only for a trusted private connection such as local Docker. SSL parameters in the URL are rejected so they cannot override certificate verification. Use SMTP port 465 with `SMTP_SECURE=true`, or port 587 with `SMTP_SECURE=false` (STARTTLS is mandatory in production). Certificate verification is never disabled.
- Terminate HTTPS at a trusted reverse proxy and bind Express privately. Set `TRUST_PROXY_HOPS=1` **only** if exactly one trusted proxy is the sole ingress; default `0` does not trust forwarding headers. More hops must match the actual deployment. Production cookies are Secure and will not work on plain HTTP.
- Optional configuration: `SESSION_SECONDS` (300–604800, default 86400), `RESET_SECONDS` (60–3600, default 1800), `CHESS_TIMEOUT_MS` (100–30000, default 10000). Remote development SMTP requires deliberate `SMTP_ALLOW_REMOTE_DEV=true`; local Mailpit needs no credentials.
- Keep database credentials and `server/.env` outside version control, with private files mode 600. Use the PostgreSQL provider's secure backups and access controls; never expose PostgreSQL directly to the public internet for local development. Preserve old SQLite backups privately during migration and never serve their directory.

Focused tests cover auth/role boundaries, revocation, reset expiry and concurrent reuse, real local SMTP protocol delivery, SMTP failures, CSRF, limits, static isolation, persistence, admin CLI, Python invocation/failures, and production configuration.
