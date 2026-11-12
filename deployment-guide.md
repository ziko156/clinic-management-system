# Cloudflare Pages Deployment Guide

This project deploys the static site from `public/`, serves its API through Cloudflare Pages Functions, and stores application data in Cloudflare D1.

## One-time setup

Use Node.js 22.12 or newer. Install dependencies with `npm install` and authenticate Wrangler with `npx wrangler login`.
2. Create a D1 database: `npx wrangler d1 create clinic-management-db`.
3. Put the returned database ID in `wrangler.toml` in place of its all-zero placeholder.
4. Create the Pages project: `npx wrangler pages project create clinic-management-system`.
5. Apply the schema: `npm run db:migrate:remote`.
6. Generate initial administrator SQL by setting `ADMIN_USERNAME` and `ADMIN_PASSWORD` (at least 8 characters) and running `npm run create-d1-admin`. Run the printed SQL once in the D1 console. Treat the output as sensitive because it contains a password hash.
7. Deploy using `npm run deploy:pages -- --project-name clinic-management-system`.

The deploy command prints the site's `*.pages.dev` address.

## Custom domain

In the Cloudflare dashboard, open **Workers & Pages**, select the Pages project, and add the domain under **Custom domains**. Follow Cloudflare's DNS instructions and verify that the HTTPS site loads. Update the custom URL in the README after you choose a domain.

## Local Pages development

Run `npm run db:migrate:local` once to initialize local D1, then run `npm run dev:pages`. Wrangler serves the Pages Functions and local D1 binding together.

## Verification checklist

- `/health` responds with `{"ok":true,"database":"d1"}`.
- Registration creates accounts that remain pending until an administrator approves them.
- Approved staff can sign in; unauthenticated API requests are rejected.
- Dashboard totals, patient records, notes, and appointments load and save.
- Administrator-only user listing and approval require an administrator account.
- The Pages deployment has the intended custom domain and valid HTTPS.

Do not store real patient information until the Cloudflare configuration and applicable healthcare privacy requirements have been reviewed.
