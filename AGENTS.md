# AGENTS.md

## Cursor Cloud specific instructions

This repo is the **Astro Blog Starter Template** — a self-contained, content-driven
static site built with Astro and deployed to Cloudflare Workers. There is **no
backend, database, or external service** to run; running the single Astro dev
server is enough to develop and test end to end.

- Requires **Node.js >= 22** (see `engines` in `package.json`). The VM's default
  Node satisfies this.
- Standard commands are documented in `README.md` and `package.json` scripts;
  use those rather than duplicating here. Key ones:
  - `npm run dev` — dev server with HMR at `http://localhost:4321` (this is the
    primary way to run/develop the app).
  - `npm run build` — production build to `./dist/`.
  - `npm run check` — the closest thing to lint/typecheck: runs
    `astro build && tsc && wrangler deploy --dry-run` (no standalone linter).
  - `npm run preview` — builds then serves via `wrangler dev` in the real Workers
    runtime; only needed to validate edge/runtime parity, not for normal dev.
- Content lives in `src/content/blog/` as Markdown/MDX. Adding a file there makes
  a new post appear automatically (content collections + HMR); no restart needed.
- There are no automated tests in this repo.
