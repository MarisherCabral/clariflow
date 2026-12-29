# ClariFlow
**Know More. Sort Less.** Turns invoices, receipts and purchase orders into searchable records that a person has checked.

![Dashboard](docs/screenshots/dashboard.png)

## Features
- PDF and image upload, text extraction and OCR
- Classification and data extraction with a local AI model (Ollama)
- Human review: AI output is stored separately from approved data
- Rule-based confidence, validation and duplicate warnings
- Four roles, notifications, audit log, reports and CSV export

## Stack
Next.js, NestJS, PostgreSQL with Prisma, FastAPI with PyMuPDF and Tesseract, Ollama.

## Run locally
You need Node 22, Python 3, PostgreSQL and Ollama. Tesseract is needed for scans and photos.

1. `ollama pull qwen3.5:4b` (or `qwen3.5:2b` on slower PCs, with `OLLAMA_MODEL` set)
2. Copy `apps/api/.env.example` to `apps/api/.env` and set `DATABASE_URL`
3. In `apps/api`: `npm install`, `npx prisma migrate dev`, `node prisma/seed.mjs`, `npm run start:dev`
4. In `services/processor`: create a virtual environment, `pip install -r requirements.txt`, `uvicorn main:app --port 8000`
5. In `apps/web`: `npm install`, `npm run dev`, then open http://localhost:3000

The seed script creates development-only test accounts.

## Tests
`npm test` in `apps/api`.

## Design decisions and limits
- The documents table is the job queue, so run one API instance.
- The sign-in limit is kept in memory.
- Files are stored on local disk.
- Not yet built: multiple organizations, custom templates, configurable workflow rules, external integrations, deployment.
