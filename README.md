# Make My Marriage

A shared wedding workspace for both families. The starter app uses Next.js App Router, React, strict TypeScript, and Tailwind CSS. It runs without service credentials.

## Local setup

Use the Node.js version in [`.node-version`](.node-version) and its bundled npm.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Checks

```bash
npm run lint
npm run typecheck
npm run build
```

Run `npm start` after a successful build to preview the production server. GitHub Actions runs the same checks on pull requests and pushes to `main`.

## Project documentation

- [Product requirements](docs/Make_My_Marriage_PRD_v1.0.md)
- [System architecture](docs/Make_My_Marriage_System_Architecture_v1.0.md)
- [Database design](docs/Make_My_Marriage_Database_Design_v1.0.md)
- [REST API design](docs/Make_My_Marriage_API_Design_v1.0.md)
