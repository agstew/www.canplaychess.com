# Membership application photo service

Applicants submit a name, email and one JPEG, PNG or WebP photo (up to 5 MB).
Images are validated and re-encoded without embedded metadata before storage.
The owner signs in at `/admin` to download photos, approve or reject submissions,
and delete submissions and their photos. Submissions do not automatically
notify anyone, create accounts, verify identities or unlock the chess board.
The owner must check the review page and contact applicants separately.
Photos remain until manually deleted; configure a separate backup retention
policy because deleting a record does not immediately remove backup copies.

## Deployment prerequisites

This service is not deployed or connected to the website automatically.
Use a private MongoDB database with authentication, encrypted connections,
restricted network access, monitored storage and encrypted backups. Choose
backup retention and restore procedures before accepting personal information.
This project has not undergone an independent security audit.

Create a separate Railway service using this directory as its root. Set these
private environment variables in Railway; never commit them or paste them in
public chat:

- `MONGODB_URI`: the MongoDB connection string for a restricted database user.
- `MONGODB_DATABASE`: the database name.
- `ADMIN_KEY`: a unique high-entropy secret, at least 32 characters. Generate
  one privately, for example with `openssl rand -base64 36`, and store it in
  a password manager and Railway's private variables.
- `PUBLIC_ORIGIN`: the exact public HTTPS origin of this service, for example
  `https://your-service.up.railway.app`, without a trailing slash.

Railway supplies `PORT`. Configure one replica: administrator sessions and
basic rate limits are held in memory and reset on restart. The service must be
reachable only through HTTPS in production; HTTP is allowed only on localhost.
Enable platform-level request limits and monitoring before public use.

Once deployed, test submission, owner login, download and deletion with a
non-sensitive test image. Link the website to the service's `/` page only
after confirming its actual address and privacy arrangements. The owner
reviews submissions at `/admin` and signs in with `ADMIN_KEY`; do not share
that key with applicants.

Run tests with `npm ci` followed by `npm test` on Node.js 20.9 or newer. Tests
use an in-memory collection and do not test a live MongoDB deployment.
