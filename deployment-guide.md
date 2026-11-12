# Deployment Guide

This project includes a Render Blueprint (`render.yaml`) for creating a public demo URL backed by PostgreSQL. Its free plans are not suitable for production or patient records.

## Render demo deployment

1. Push the project to a GitHub or GitLab repository.
2. In Render, choose **New → Blueprint** and connect the repository.
3. Set the prompted `ADMIN_USERNAME` and `ADMIN_PASSWORD` secrets.
4. Deploy. The app initializes the database schema and creates the administrator if it does not already exist.
5. Open the HTTPS URL Render assigns to the web service and sign in.

The free web service can sleep while idle. The free PostgreSQL database expires after 30 days, so do not rely on it for persistent data. Upgrade to persistent paid resources for longer-lived use, and verify that the provider and configuration meet applicable healthcare privacy requirements before storing real patient data.

## Other production providers

For another Node.js host, use a managed PostgreSQL database and set these environment variables:

- `PORT` (usually provided by the host)
- `NODE_ENV=production`
- `SESSION_SECRET` (a long random secret)
- `DATABASE_URL` (PostgreSQL connection string)
- `ADMIN_USERNAME`
- `ADMIN_PASSWORD`

Set the start command to `npm run bootstrap-admin && npm start`. It creates the configured administrator only if that username does not already exist; it does not reset an existing password. Keep credentials in the host's secret/environment-variable settings, never in source control.

## Custom domain

1. Buy a domain from a registrar.
2. Update DNS records to point the domain to the host.
3. In the host dashboard, add the custom domain and verify the certificate.
4. After DNS propagation, confirm the HTTPS version of the website loads correctly.

## HTTPS

Most managed hosts provide TLS certificates automatically. The app sets `secure: true` for session cookies in production, so serve it over HTTPS.

## Verification checklist

- Health endpoint responds at `/health`
- Registration works and accounts remain pending until admin approval
- Login works for approved staff accounts
- Dashboard shows correct totals
- Appointment creation and status changes work
- Patient creation and patient details pages work
- Notes save with author metadata
- Protected routes reject unauthorized access
