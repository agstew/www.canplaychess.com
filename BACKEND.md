# Express backend

Requires **Node 22.13+** (uses built-in SQLite), npm, and Python 3 with the packages in `requirements.txt`. Node 22 prints an expected experimental SQLite warning. Express handles accounts and HTTP; the root `chess_service.py` handles chess rules. No public endpoint can create an administrator.

## Local startup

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
DATABASE_PATH=server/data/accounts.sqlite
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_FROM=chess@canplaychess.local
# Optional: select your Python virtual environment instead of python3.
PYTHON_PATH=.venv/bin/python
```

Delete `PYTHON_PATH` if not using a virtual environment. Paths are relative to the project root; the Python executable is invoked directly, never through a shell. `PYTHON_EXECUTABLE` is also accepted for compatibility, with `PYTHON_PATH` taking precedence.

```sh
npm start
# Open http://localhost:3000 (use exactly APP_ORIGIN, not another hostname).
npm run test:backend
npm test                 # backend + existing frontend tests
npm run build:css        # sass --no-source-map styles.scss styles.css
```

The pre-existing root `.env.example` is not an Express configuration template. Express loads `server/.env` only. SMTP misconfiguration fails startup. SMTP connection/delivery failures return JSON `503`; reset links and credentials are never logged. `npm start` does not launch Mailpit.

### Docker and hosted deployment

Build the image with `docker build -t canplaychess:local .`. It includes Node, Python, the chess dependencies and Stockfish, and runs as the non-root `node` user. The Docker-specific ignore file restricts the build context to application files.

For Railway or Render, configure a web service using this Dockerfile, bind `HOST=0.0.0.0`, and set the production variables described below in the provider's secret settings. `APP_ORIGIN` must be the exact HTTPS origin for that deployment, and `PORT` must match the provider's assigned port. Provision persistent storage mounted at `/app/data`, writable by the image's `node` user, before accepting registrations; otherwise accounts are lost on redeploy. Use a single application instance with SQLite. Each independent deployment has its own accounts and needs its own persistent disk, secrets, email configuration and HTTPS origin. Confirm proxy settings against the platform's actual ingress before setting `TRUST_PROXY_HOPS`.

The local image build does not configure or deploy either hosting service. The PayPal Sandbox and AdSense limitations below still apply.

### Administrator bootstrap

Use a dedicated email not already registered. This CLI requires local filesystem access and reads the password from stdin, not command-line arguments. Bash example:

```bash
read -r -s -p 'Admin password (12–128 characters): ' ADMIN_PASSWORD; printf '\n'
printf '%s' "$ADMIN_PASSWORD" | npm run admin:create -- admin@example.com
unset ADMIN_PASSWORD
```

Then log in normally and choose **Admin** from the hamburger menu. `/admin` and its script require an administrator session; ordinary registered users cannot access them. An existing account cannot be overwritten or promoted by this setup command.

### Optional PayPal Sandbox memberships

Chess remains free for registered players. Paid memberships currently track subscription status only; paid benefits have not been defined. This integration is **Sandbox only**, not live payments.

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

### AdSense placement

An empty, hidden placement is reserved between the chess guide and membership section. **No ad code runs yet.** The example publisher text supplied is not an actual publisher ID or ad-slot ID, and the consent platform's integration details are not yet available. Supply the real public IDs and the platform's integration instructions before implementing and testing ads. The consent flow and site security headers, including Content Security Policy and cross-origin isolation, must be reviewed together with the provider's requirements; do not simply enable third-party scripts or assume consent.

## Exact frontend API contract

Use same-origin `fetch` with `credentials: 'same-origin'` (the default). Every POST must send `Content-Type: application/json` and a JSON object. Browsers attach `Origin` automatically; the API requires it to equal `APP_ORIGIN`, including port. Non-browser callers must supply that header explicitly. Cross-origin requests, absent/null origins, and cross-site Fetch Metadata are rejected with `403`; there is intentionally no CORS configuration. This origin check applies even to login, registration, and anonymous chess requests, preventing login CSRF as well as cookie-authenticated CSRF. No separate CSRF token is required.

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
| `POST /api/settings` | `{userId,boardTheme,showLegal,showCoordinates,sound}` | Saves preferences for the matching signed-in user; themes are `blue`, `green`, or `gold` |
| `POST /api/account/password` | `{userId,currentPassword,newPassword}` | Changes password and revokes all sessions and outstanding recovery/change links |
| `POST /api/account/email` | `{userId,email,currentPassword}` | Sends a confirmation link to the new address; the address does not change until confirmed |
| `POST /api/account/confirm-email` | `{token}` | Confirms the address and revokes all sessions and outstanding recovery/change links |
| `GET /api/admin/users` | none | `200 {users:[{id,email,role,createdAt,membershipPlan,membershipStatus,membershipVerifiedAt}]}`; `401` anonymous, `403` non-admin |
| `GET /api/membership/plans` | none | Six plans and their Sandbox configuration availability |
| `GET /api/membership` | none | Logged-in user's membership, refreshed with PayPal when applicable |
| `POST /api/membership/checkout` | `{plan}` | Requires login; returns a Sandbox approval URL when configured |
| `POST /api/chess/position` | `{moves:["e2e4","e7e5"]}` | Requires login; `200` unchanged Python JSON `{fen,turn,check,status,legalMoves,notation}` |

Emails are trimmed and lowercased; password whitespace is preserved. Passwords must be 12–128 characters and at most 512 UTF-8 bytes. Extra body fields are rejected (including `role` during registration). Registration always creates role `"user"`. Duplicate email: `409`; bad credentials: `401`; invalid fields/JSON: `400`; oversized body: `413`; wrong content type: `415`; rate limit: `429`.

Reset emails link to **`APP_ORIGIN/#reset=<urlencoded token>`**. The frontend reads the fragment, removes it from browser history, shows its reset form, and POSTs `{token,password}`. Fragments are not sent to web servers. Tokens expire after 30 minutes, are stored only as SHA-256 hashes, and are consumed atomically once. A successful reset invalidates every outstanding reset token and session for that account. Reset does not automatically log in. Invalid/expired/reused tokens return `400`. Unknown accounts get the same successful message; SMTP verification failures get the same `503` regardless of account existence. No reset email is sent to an unknown address.

Player preferences are stored in SQLite per account and applied after sign-in on each device. Defaults preserve the existing blue board and legal-move indicators, with coordinates and sound off. Email changes require the current password and an explicit confirmation from the new inbox; the fragment link is removed from browser history and expires after `RESET_SECONDS`. Confirmation and password changes revoke existing sessions, reset links, and pending email changes. Email confirmation and password resets require working SMTP; mail delivery failures are reported.

Chess accepts at most 512 lowercase UCI moves, with optional `q/r/b/n` promotion, matching the Python service limit. Each valid request invokes the Python script once with `{moves}` on stdin; JSON stdout is passed through. Invalid positions (`{error}` with exit 1) return `422`; process/protocol failure `502`; unavailable executable or capacity `503`; timeout `504`. There are no fake chess results or JavaScript fallbacks. The child process does not inherit JWT, database, or SMTP credentials. Timeout defaults to 10 seconds, output is bounded to 1 MiB (stdout + stderr), and concurrent workers are limited to four.

## Security and production

- Persistent SQLite holds scrypt password hashes (N=32768, r=8, p=1), hashed reset tokens, and hashed session identifiers. JWTs use HS256 with explicit issuer/audience and server-side session revocation; logout and password reset really invalidate cookies.
- Only the explicitly allowlisted frontend, `/assets/`, and `/vendor/` are served. `/app.js`, the Stockfish engine files, and the chess API require an authenticated session; the Stockfish license remains public. Keep **only public files** inside `assets/` and `vendor/`; dotfiles are denied. Backend code, configuration, source Sass, database, `.git`, and arbitrary project files are not served.
- Helmet headers allow same-origin scripts, `'wasm-unsafe-eval'` for WebAssembly compilation, and same-origin/blob workers for Stockfish. Cross-origin isolation uses COOP same-origin and COEP require-corp. It does not enable general `unsafe-eval` or inline scripts.
- Defaults: 200 API requests/minute/IP; 30 auth requests/15 minutes/IP (excluding session checks at `GET /api/auth/me`); forgot/reset share 5/15 minutes/IP; chess 60/minute/IP. Limits include failed requests. Local in-memory limits suit a single process; multiple replicas require shared rate-limit/session infrastructure and a persistent database strategy before scaling.
- Set `NODE_ENV=production`, `APP_ORIGIN=https://your-host`, a strong generated `JWT_SECRET`, persistent `DATABASE_PATH`, and authenticated SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`). Use port 465 with `SMTP_SECURE=true`, or port 587 with `SMTP_SECURE=false` (STARTTLS is mandatory in production). Certificate verification is never disabled.
- Terminate HTTPS at a trusted reverse proxy and bind Express privately. Set `TRUST_PROXY_HOPS=1` **only** if exactly one trusted proxy is the sole ingress; default `0` does not trust forwarding headers. More hops must match the actual deployment. Production cookies are Secure and will not work on plain HTTP.
- Optional configuration: `SESSION_SECONDS` (300–604800, default 86400), `RESET_SECONDS` (60–3600, default 1800), `CHESS_TIMEOUT_MS` (100–30000, default 10000). Remote development SMTP requires deliberate `SMTP_ALLOW_REMOTE_DEV=true`; local Mailpit needs no credentials.
- Database files are mode 600; newly created data directories are mode 700. Keep runtime files and `server/.env` outside version control; configure ignore rules in your deployment workflow. Back up the SQLite database securely and do not serve its directory.

Focused tests cover auth/role boundaries, revocation, reset expiry and concurrent reuse, real local SMTP protocol delivery, SMTP failures, CSRF, limits, static isolation, persistence, admin CLI, Python invocation/failures, and production configuration.
