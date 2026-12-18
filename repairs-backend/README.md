# Repairs notice backend

This service stores only the site-wide repairs notice setting. The Railway
website uses it for the public notice and the admin switch; other website
features still use their existing backend or browser-local fallback.

## Railway setup

1. Deploy this directory as a Node.js service, and attach a persistent volume.
   Use one service replica.
2. Set `REPAIRS_DATA_DIR` to the volume's absolute mount path.
3. Generate a random administrator key with `openssl rand -base64 32` and set
   it privately as `REPAIRS_ADMIN_KEY`. Never commit the key or put it in a
   public webpage.
4. Generate a public HTTPS domain for the service. Update `REPAIR_STATUS_URL`
   and `USE_SHARED_REPAIR_STATUS` in `app.js`, and add the website's origin to
   the backend's allowed origins if deploying under a different domain.

`GET /api/site-status` returns the shared setting. `PUT /api/admin/site-status`
requires `Authorization: Bearer <administrator key>` and a JSON body such as
`{"repairsNoticeEnabled":false}`. The initial setting is on.

The switch asks for the administrator key each time and does not store it in
the browser. Keep the key private. Changes apply when visitors next load the
website. The service must stay running for the switch to work.

Run the tests with `npm test` on Node.js 20 or later.
