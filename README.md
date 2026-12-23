# Sankalp Library Website

Official website for **Sankalp Library** in Rajgurunagar, Maharashtra — designed to represent a peaceful, disciplined, and focused study environment for students preparing for academic and competitive examinations.

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, React Router DOM, Lucide React
- **Forms & Validation**: React Hook Form + Zod (shared client & server validation)
- **Backend API**: Node.js, Express 5, Helmet, CORS, Express Rate Limit, Nodemailer

## Project Structure

```text
├── public/                 # Favicon, robots.txt, sitemap.xml
├── server/                 # Express backend API & Nodemailer email service
│   ├── routes/enquiry.ts   # Validated, rate-limited POST /api/enquiry endpoint
│   ├── services/emailService.ts
│   ├── utils/sanitize.ts
│   └── index.ts
├── src/
│   ├── assets/images/      # Library & study hall photography (replaceable)
│   ├── components/         # Header, Footer, BrandLogo, FloatingActions, sections/
│   ├── config/library.ts   # Centralized library metadata, halls, services & contact
│   ├── hooks/              # Custom hooks (active section observer)
│   ├── layouts/            # MainLayout wrapper
│   ├── pages/              # HomePage, PrivacyPolicyPage, TermsPage
│   ├── schemas/            # Zod validation schemas & unit tests
│   ├── services/           # Frontend API client
│   ├── types/              # TypeScript interfaces
│   └── utils/              # Utility helpers
└── .env.example            # Environment variable template
```

## Installation

1. Install dependencies:

```bash
npm install
```

2. Create a `.env` file in the project root from `.env.example`:

```bash
cp .env.example .env
```

## Environment Variables & Email Provider Configuration

Configure the following variables in `.env`:

| Variable | Description |
| --- | --- |
| `PORT` | Backend API port (default: `3001`) |
| `NODE_ENV` | `development` or `production` |
| `ALLOWED_ORIGIN` | Allowed frontend origin for CORS (e.g. `http://localhost:5173`) |
| `SMTP_HOST` | SMTP server host (e.g. `smtp.gmail.com`) |
| `SMTP_PORT` | SMTP port (`465` for SSL/TLS, `587` for STARTTLS) |
| `SMTP_SECURE` | `true` for port `465`, `false` for `587` |
| `SMTP_USER` | Authenticated SMTP username / sender email |
| `SMTP_PASS` | SMTP password or Gmail App Password |
| `SMTP_FROM` | Formatted sender address (e.g. `"Sankalp Library <sender@gmail.com>"`) |
| `ENQUIRY_TO_EMAIL` | Destination email for enquiries (`visionacademy510@gmail.com`) |

> **Security note**: Never commit `.env` or expose SMTP credentials in frontend code.

## Development Commands

Start both the Vite frontend (`http://localhost:5173`) and Express API server (`http://localhost:3001`) concurrently:

```bash
npm run dev
```

Or run them individually:

```bash
npm run dev:client
npm run dev:server
```

## Validation, Linting & Testing

```bash
npm run lint     # Run oxlint checks
npm test         # Run Vitest unit & schema validation tests
npm run build    # Type-check with tsc -b and create production bundle in dist/
```

## Production Build & Deployment

1. Build the frontend bundle:

```bash
npm run build
```

2. Start the production Express server (serves both `/api/*` and the built `dist/` frontend):

```bash
npm start
```

3. Before deploying to your production domain, update the canonical URL and Open Graph URL in `index.html` and `public/sitemap.xml`.

## Temporary Visual Assets

The photographs currently in `src/assets/images/` (`hero-library.jpg`, `about-library.jpg`, `hall-combined.jpg`, `hall-boys.jpg`, `hall-girls.jpg`) are bespoke temporary architectural assets created for initial launch and can be replaced directly with original photographs of Sankalp Library at any time.
