# Clinic Management System

A clinic administration tool built with Cloudflare Pages Functions and D1. It supports user sign-in, administrator approval, patient records, appointment scheduling, and patient notes.

## Features

- Staff sign-in and account creation
- Administrator approval flow before access is granted
- Dashboard with summary metrics and today's agenda
- Appointment creation, listing, filtering, and status changes
- Patient registration and record management
- Patient notes history with author tracking
- Audit log entries for key actions
- Server-side validation and protected API routes

## Local setup

Use Node.js 22.12 or newer.

1. Install dependencies with `npm install`.
2. Apply the local D1 schema: `npm run db:migrate:local`.
3. Start the local Pages development server: `npm run dev:pages`.
4. Open the local URL Wrangler prints.

## Deploy to Cloudflare Pages

The Pages deployment uses the `public/` directory for the website, Pages Functions for the API, and D1 for patient, appointment, account, and session data.

1. Install dependencies and authenticate: `npm install` and `npx wrangler login`.
2. Create a D1 database named `clinic-management-db`: `npx wrangler d1 create clinic-management-db`.
3. Copy the database ID from Wrangler's output into `database_id` in [`wrangler.toml`](./wrangler.toml).
4. Create the Pages project: `npx wrangler pages project create clinic-management-system`.
5. Apply the D1 schema: `npm run db:migrate:remote`.
6. Prepare the first administrator SQL. In PowerShell, set the account values and run the generator:

   ```powershell
   $env:ADMIN_USERNAME = "your-admin-username"
   $env:ADMIN_PASSWORD = "your-unique-strong-password"
   $env:ADMIN_FULL_NAME = "Clinic Administrator"
   npm run create-d1-admin
   ```

   Run the generated SQL once in the D1 console. The statement contains a password hash; keep it private and do not commit it.
7. Deploy with `npm run deploy:pages -- --project-name clinic-management-system`.
8. Open the Pages URL Wrangler reports and sign in with the administrator account.

Set a custom domain in **Cloudflare Dashboard → Workers & Pages → your Pages project → Custom domains** after the first deployment. Do not store real patient information until your hosting configuration and applicable privacy/regulatory requirements have been reviewed.

**Custom URL:** Add your custom URL after deployment

## Important notes

- Pages deployments require the D1 database ID in `wrangler.toml`; the checked-in all-zero ID is a local-development placeholder and must be replaced before deployment.
- The application is a healthcare administration prototype, not legal advice. Verify hosting and privacy requirements before using real patient data.

## Accessibility checklist

- Semantic structure and headings implemented
- Skip link included on public pages
- Keyboard-friendly focus states and controls
- Form controls and required labels included
- Dynamic status messages use `aria-live`
- Responsive layouts tested for mobile and desktop sizes
- Reduced-motion media query included

Not every WCAG criterion can be claimed as fully verified without a formal accessibility audit using a live browser and assistive technology review. This project should be reviewed by a qualified accessibility specialist before production use with real patient data.
