<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project workflow

- This is a local Next.js App Router website. Do not replace the live website or modify DNS without explicit user authorization.
- Keep contact information in `src/lib/site.ts` and service content in `src/lib/services.ts`. Do not invent business credentials, service areas or project claims.
- Keep generated editorial imagery clearly separate from authentic company projects. See `docs/assets.md`.
- Validate each functional milestone before committing. Use descriptive Conventional Commits and actual timestamps. Keep design, functionality, fixes, performance and refactoring separate.
- Run `npm run check`, `npm run build`, and relevant browser checks. `npm run test:e2e` starts its own development server on port 3100; stop another development server first to avoid the Next development lock.
- Never commit secrets, `.local` lead captures, `.next`, browser output, or temporary source assets.
- Production form delivery and indexing need explicit configuration; see `.env.example` and `docs/lead-delivery.md`.
