# BLINDSPOT local platform

This Node.js service serves the public landing page at `/`, a citizen and
administrator portal at `/portal`, and JSON APIs. It uses Node built-ins and
SQLite; no package install is required. The scheme catalogue is a small curated
JSON snapshot with official source links.

## Start and test

Requires Node.js 24 or newer (the service uses built-in `node:sqlite`). From the project folder:

```powershell
node backend/server.js
```

Open <http://127.0.0.1:4173>. Check the service with `GET /api/health`.

```powershell
node --test backend/server.test.js
node work/check_inline.js
```

`PORT` and `BLINDSPOT_DB_PATH` can change the local service port and SQLite
location. By default it binds only to `127.0.0.1` and writes the SQLite database
under `work/blindspot.sqlite`.

## Implemented workflows

- Citizen registration and login with scrypt password hashes.
- Citizen profile read/update.
- Source-linked scheme search and detail records.
- Explainable preliminary eligibility checks with MATCHED, NOT_MATCHED, and
  UNKNOWN conditions.
- Citizen investigation creation and tracking.
- Citizen-reported root-cause categories with evidence notes; the service does not infer causes from eligibility alone.
- Application progress tracking recorded by the citizen.
- Private PDF/PNG/JPEG upload, list, authenticated download, and delete. Files
  are capped at 5 MB and stored under `work/private-documents/<user-id>`.
- Administrator case list and detail, staff creation, case assignment, notes,
  human verification outcomes, analytics, and CSV report export.
- Administrator scheme record publishing, editing, and soft-archive, restricted
  to HTTPS `gov.in` and `nic.in` source URLs.
- Source-grounded assistant endpoint with deterministic fallback. Optional
  Gemini responses are configured below.
- Audit events for profile, investigation, application, document, and case
  changes.
- In-portal notifications for human case review outcomes.

Profiles and uploaded documents are stored locally by this demo backend.
Application tracking is citizen-entered only; the platform does not submit
applications to government portals. Eligibility findings are not government
decisions. Investigation outcomes require a human administrator.

## Administrator bootstrap

Set these variables before starting the service. The first account with this
email is created as an administrator if it does not exist already. Use a unique
password of at least 14 characters.

```powershell
$env:BLINDSPOT_ADMIN_EMAIL = 'admin@example.org'
$env:BLINDSPOT_ADMIN_PASSWORD = 'a-long-unique-password'
node backend/server.js
```

Administrators can create officer and analyst accounts in the portal. Staff
roles have narrower permissions than administrators.

## Optional Gemini assistant

Without `GEMINI_API_KEY`, chat uses deterministic, source-aware answers from the
local catalogue. With a key set on the server, the service calls Gemini using
`GEMINI_MODEL` (default `gemini-3.8-flash`). It sends the chat message and
curated public scheme summaries; it does not send stored profile data or
documents. Identity/contact/bank-like strings are blocked before the provider
request. Provider failures fall back to local guidance. The portal tells users
that chat messages are sent to Google when Gemini is enabled.

```powershell
$env:GEMINI_API_KEY = 'your-key-from-google-ai-studio'
node backend/server.js
```

Do not commit the key. Gemini access is subject to Google's model availability,
quotas, billing, and data terms.

## Scheme data

`data/schemes.json` contains two curated myScheme records, source URLs, and
snapshot-check dates. It is not a live mirror of the thousands of schemes on
myScheme. Confirm current rules and deadlines at the linked government source.

## Production boundary

This local demo is not ready to expose publicly. Before deployment, add
expiring durable sessions, password recovery and email verification, enforced
organization tenant isolation, rate limits, encrypted storage/backups, upload
malware scanning, monitoring, strict production CORS, security review, and
approved privacy/retention controls. Never collect Aadhaar numbers, bank
credentials, or medical records through this demo.
