"""Vercel entrypoint for the WAYORA API.

Vercel looks for a FastAPI instance named `app` at the project root.
The real application lives in `app/main.py`; this file only re-exports it so
the same code runs locally with uvicorn and on Vercel Functions.
"""

from app.main import app  # noqa: F401  (exported for Vercel)
