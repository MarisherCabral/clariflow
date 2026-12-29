from fastapi import FastAPI

app = FastAPI(title="ClariFlow processor")

@app.get("/health")
def health():
    return {"status": "ok"}
