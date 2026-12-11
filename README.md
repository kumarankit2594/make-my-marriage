# Make My Marriage

A shared wedding workspace for both families. The starter app uses Next.js App Router, React, strict TypeScript, and Tailwind CSS. It runs without service credentials.

## Local setup

Use the Node.js version in [`.node-version`](.node-version) and its bundled npm.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Family workspace

1. Copy `.env.example` to `.env.local`. Set `MONGODB_URI` and `MONGODB_DB_NAME` for a dedicated development database on a MongoDB replica set. Use the browser origin for `APP_BASE_URL`, including its port.
2. Run `npm run db:prepare` to create the collections and indexes.
3. Select **Family Sign In** on the homepage and enter your email and a password of at least 12 characters. The first sign-in creates a family account that can create its own wedding. Use the same credentials to return to it.

Operators can also provision an account with `npm run db:create-organizer -- organizer@example.test "Test Organizer"`. The public homepage runs without database credentials.

For a hosted preview, connect the repository to a protected Vercel project. Set the MongoDB variables in its Preview environment with credentials for a separate Atlas database that contains only synthetic data. Apply the indexes against that same preview database. The sign-in and wedding POST requests use the deployed hostname automatically when `APP_BASE_URL` is unset and Vercel system environment variables are exposed. Set `APP_BASE_URL` to the HTTPS origin if using a stable preview alias. Verify that `/api/health` returns HTTP 200, then sign in with a synthetic account and create a wedding.

Expose Vercel system environment variables so sign-in can apply both the per-account limit and a limit based on the [Vercel client IP header](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for). Direct local development uses per-account throttling. Run `npm run db:prepare` for existing environments to install the wedding creation audit indexes.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Run `npm start` after a successful build to preview the production server. GitHub Actions runs the same checks on pull requests and pushes to `main`.

The integration tests start their own loopback MongoDB replica set and use synthetic accounts. The first run downloads a MongoDB binary.

## Project documentation

- [Product requirements](docs/Make_My_Marriage_PRD_v1.0.md)
- [System architecture](docs/Make_My_Marriage_System_Architecture_v1.0.md)
- [Database design](docs/Make_My_Marriage_Database_Design_v1.0.md)
- [REST API design](docs/Make_My_Marriage_API_Design_v1.0.md)
