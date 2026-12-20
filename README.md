# Bharat Scheme Finder

A React, TypeScript, Vite, Express, and PostgreSQL application for discovering verified scholarship and government-scheme information. It does not collect applications, payments, or personal documents. Visitors are sent to the official application portal.

## Requirements

- Node.js 20 or newer and npm
- PostgreSQL 14 or newer
- An SMTP account for email verification and password-reset links

## Local setup

1. Copy `.env.example` to `.env` and set `DATABASE_URL`, a long random `JWT_SECRET`, and SMTP settings.
2. Create the PostgreSQL database named in `DATABASE_URL`.
3. Install packages: `npm install`
4. Generate the Prisma client and apply the schema: `npm run db:generate` then `npm run db:push`
5. Create the first Super Admin with unique environment values (never use a shared or sample password):

   ```powershell
   $env:ADMIN_NAME = "Your name"
   $env:ADMIN_EMAIL = "admin@example.com"
   $env:ADMIN_MOBILE = "+910000000000"
   $env:ADMIN_PASSWORD = "Use-a-unique-secret-of-at-least-14-characters"
   npm run admin:create
   ```

6. Start the frontend and API: `npm run dev`
7. Sign in as the Super Admin. Add real states, districts, categories, and opportunity records sourced from official publications. Add scheme-specific rules and documents, verify source/application URLs, set a verification date, and only then publish.

The public catalog intentionally starts empty. No example scholarship, government scheme, login credentials, or eligibility result is seeded. Spreadsheet imports create unpublished, unverified records; administrators must review those records and add eligibility rules and required documents before publication.

## Commands

- `npm run dev` — Vite frontend and Express API
- `npm run build` — Type-check frontend and API, then create the Vite production build
- `npm test` — Focused eligibility-rule tests
- `npm run db:generate` — Generate Prisma client
- `npm run db:push` — Apply the current Prisma schema to the configured PostgreSQL database
- `npm run admin:create` — Create the first Super Admin from environment variables

## Project layout and implementation

- `src/` contains the responsive React application, routes, API client, and Tailwind styles.
- `api/prisma/schema.prisma` defines users, profiles, locations, verified opportunities, eligibility rules, required documents, saved records, and eligibility history.
- `api/src/routes/` contains authentication, public opportunity search, profile, and administrator endpoints.
- `api/src/services/eligibility.ts` compares submitted details with structured rules; unknown required details are reported as potential matches.
- `api/src/services/eligibility.test.ts` covers eligibility matching and missing-information behavior.

Development proceeds from schema and authentication to opportunity curation, eligibility comparison, and public discovery. Before adding a field or changing database relationships, update the Prisma schema, regenerate the client, and apply the schema with `npm run db:push`. Public records must be entered from official publications and reviewed by an administrator; imports are intentionally left unpublished until that review is complete.

## Safety and verification

- Public record queries require both `VERIFIED` and `isPublished`.
- Publishing requires an HTTPS official source and application URL, a last-verified date, and at least one eligibility rule.
- Eligibility results are computed only from stored rules. Unknown required values do not qualify; results are guidance, not an approval.
- Required document lists are administrator-entered from scheme-specific official guidance.
- Course, state, category, age, income, current-opening, and 30-day deadline filters use only structured record data. An opportunity without a recorded application start date is not labeled currently open.
- Email verification and password reset need SMTP configuration.
- Do not add records until their official details have been checked. The application does not claim complete nationwide coverage.

Spreadsheet import accepts CSV and Excel workbooks up to 5 MB and 500 rows per import. It is an administrator-only data import, not a document-upload feature.
