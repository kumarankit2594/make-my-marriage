# Repository conventions

- Use npm and the Node.js version in `.node-version`. Keep TypeScript strict.
- Use the [PRD](docs/Make_My_Marriage_PRD_v1.0.md) for product scope and record material decisions when resolving differences among the design documents.
- Keep App Router pages and Route Handlers focused on presentation and HTTP. Add business rules to the owning module under `src/modules/` as each feature is built.
- Validate untrusted inputs with Zod and authorize protected operations on the server. Scope reads, writes, and joins for wedding-owned records to the authorized wedding.
- Keep secrets out of Git, browser bundles, and logs. Use isolated MongoDB and synthetic fixtures for tests.
- Run `npm run lint`, `npm run typecheck`, and `npm run build` before submitting changes. Add or run feature tests when applicable.
