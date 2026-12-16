from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import achievements, auth, finance, insights, learning, life, planning, projects
from app.core.config import settings

app = FastAPI(
    title="Personal Progress OS API",
    description="Backend for Personal Progress OS: goals, daily planning, learning tracks, assessments, projects, achievements, finance, reviews and analytics.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(planning.router)
app.include_router(learning.router)
app.include_router(projects.router)
app.include_router(achievements.router)
app.include_router(finance.router)
app.include_router(life.router)
app.include_router(insights.router)


@app.get("/api/health", tags=["Health"])
def health():
    return {"status": "ok", "service": "personal-progress-os", "environment": settings.environment}


@app.get("/api", tags=["Health"])
def api_root():
    return {
        "name": "Personal Progress OS API",
        "tagline": "LEARN. BUILD. PRACTISE. IMPROVE.",
        "docs": "/docs",
        "health": "/api/health",
    }


# Optional single-server deployment: serve the built React app when frontend/dist exists.
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api") or full_path in {"docs", "redoc", "openapi.json"}:
            raise HTTPException(status_code=404, detail="Not found")
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        index = FRONTEND_DIST / "index.html"
        if index.exists():
            return FileResponse(index)
        raise HTTPException(status_code=404, detail="Frontend build not found")
