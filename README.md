# ClariFlow
Needs Node 22, Python 3.11+ and Docker.

    docker compose up -d
    cd apps/api && cp .env.example .env && npm install && npx prisma migrate dev --name init && npm run start:dev   # :3001
    cd apps/web && npm install && npm run dev                                                                       # :3000
    cd services/processor && python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt && uvicorn main:app --reload --port 8000
    # Windows: .venv\Scripts\activate
