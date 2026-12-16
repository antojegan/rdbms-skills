# RDBMS Skills for Railway

This package contains the standalone frontend, Node.js backend, Google sign-in, SQLite migrations, and 15 weekly task PDFs. The deployment starts with an empty classroom database.

## Deploy from GitHub

1. Extract the ZIP and put the project files at the root of your GitHub repository. Include the dotfiles, Dockerfile, and package-lock.json.
2. Create a Railway service from that repository. Railway builds the included Dockerfile. Add a persistent volume mounted at `/data` and use one replica.
3. Generate a public domain for the service. In Google Cloud Console, configure the OAuth consent screen and create a **Web application** OAuth client. Set its **Authorized redirect URI** to the exact address `https://YOUR-RAILWAY-DOMAIN/auth/google/callback`.
4. Add the following Railway service variables, then deploy.

| Variable | Value |
| --- | --- |
| `APP_URL` | `https://YOUR-RAILWAY-DOMAIN` |
| `ADMIN_EMAIL` | Your approved administrator Google email |
| `GOOGLE_CLIENT_ID` | Google OAuth web client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth web client secret |
| `DATABASE_PATH` | `/data/rdbms.sqlite` |
| `STUDENT_ROSTER_JSON` | Optional. Paste the contents of a private roster JSON file into Railway Variables to provision the class. |

A roster is a JSON array of objects using `name`, `email`, and optional `registration` fields. The server inserts missing students at startup. Clear the variable after the roster is loaded. You can also add students from the Admin Panel. Keep the roster and credentials in Railway Variables.

If your Google OAuth app is in Testing mode, add the administrator and approved students under Google OAuth test users. The approved Google account must verify the same email listed in the RDBMS roster.

## Run locally

Use Node.js 24 or later. Copy `.env.example` to `.env` and supply OAuth credentials. Register `http://localhost:3000/auth/google/callback` as a redirect URI for local testing. Run:

```sh
npm ci
npm run build
node --env-file=.env server/index.mjs
```

Open `http://localhost:3000`. The server applies outstanding migrations on startup. Week 1 is open by default.

## Source layout

| Path | Contents |
| --- | --- |
| `dist/index.html`, `dist/course.js`, `dist/classroom.js` | Layout, 15-week course, admin tracker, student workspaces |
| `dist/diagrams.js`, `dist/tasks/`, `dist/vendor/` | Lesson diagrams, instruction PDFs, and licensed browser dependencies |
| `server/index.mjs` | HTTP server, Google OAuth and session cookies |
| `server/database.mjs`, `drizzle/` | Persistent SQLite database and migrations |
| `worker/index.js`, `worker/build.mjs` | Shared classroom routes and asset build |

GitHub verification checks accessible files and records provisional marks. The practice runner uses SQLite. Export Oracle-specific SQL and PL/SQL scripts to run them in Oracle. This Railway instance has its own database and release settings.
