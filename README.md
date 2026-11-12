# Clinic Management System

A small clinic administration tool built with Express.js, PostgreSQL-ready database access, and vanilla HTML/CSS/JavaScript. It supports user sign-in, administrator approval, patient records, appointment scheduling, and patient notes.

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

1. Copy `.env.example` to `.env` and update the values.
2. Install dependencies:
   `npm install`
3. Run database migrations (PostgreSQL or the local SQLite fallback):
   `npm run migrate`
4. Create the initial administrator account:
   `ADMIN_USERNAME=admin ADMIN_PASSWORD='ChangeMe123!' npm run create-admin`
5. Start the application:
   `npm start`
6. Open `http://localhost:3000` in a browser.

## Get a live URL (Render)

The included [Render Blueprint](./render.yaml) creates a public web service and a PostgreSQL database. To deploy:

1. Push this project to a GitHub or GitLab repository.
2. Create a Render account, choose **New → Blueprint**, and connect that repository.
3. Set the prompted `ADMIN_USERNAME` and `ADMIN_PASSWORD` values to credentials you choose. Do not commit them to the repository.
4. Deploy the Blueprint. Render will assign an HTTPS URL to the web service; open that URL to sign in.

The administrator is created on first startup only. Later restarts do not reset its password. The Blueprint uses Render's free plans for a demo: the web service may sleep when idle, and the free PostgreSQL database expires after 30 days. Upgrade to persistent paid resources before relying on the deployment. Do not store real patient information on this demo deployment; use a hosting and database setup that meets your clinic's privacy and regulatory requirements.

## Default admin setup

The first administrator can be created with the `create-admin` script. For production use, create a custom account and rotate the password as required.

## Important notes

This project is designed to be deployed with PostgreSQL in production. A local SQLite fallback is included so the app can run in a simple development environment without a PostgreSQL server installed. The user-facing application and route structure are the same; the database layer automatically selects the PostgreSQL driver when `DATABASE_URL` points to PostgreSQL.

## Accessibility check list

- Semantic structure and headings implemented
- Skip link included on public pages
- Keyboard-friendly focus states and controls
- Form controls and required labels included
- Dynamic status messages use `aria-live`
- Responsive layouts tested for mobile and desktop sizes
- Reduced-motion media query included

Not every WCAG criterion can be claimed as fully verified without a formal accessibility audit using a live browser and assistive technology review. This project includes the main criteria and should be reviewed by a qualified accessibility specialist before production use with real patient data.

## Privacy and legal note

This application is a healthcare administration prototype and not legal advice. The clinic must verify its local, national, and hosting privacy obligations before storing real patient information.
