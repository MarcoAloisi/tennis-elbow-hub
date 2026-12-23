"""FastAPI application entry point.

This module configures and creates the FastAPI application with:
- CORS middleware for cross-origin requests
- Security headers middleware
- Rate limiting
- API routes
- Health check endpoint
"""

from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api.router import api_router
from app.core.config import get_settings
from app.core.limiter import limiter
from app.core.logging import get_logger, setup_logging
from app.core.security import get_security_headers
from app.services.presence import presence_manager
from app.services.scraper import get_scraper_service

# Initialize logging
setup_logging()
logger = get_logger("main")

# Initialize settings
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifespan handler for startup/shutdown events.

    Args:
        app: The FastAPI application instance.

    Yields:
        None during application lifetime.
    """
    # Startup
    logger.info(f"Starting {settings.app_name} in {settings.app_env} mode")

    # Initialize database
    from app.core.database import init_db, close_db
    from app.services.stats_service import get_stats_service

    await init_db()
    logger.info("Database initialized")

    # Start background polling
    scraper = get_scraper_service()
    # Use configured interval or default to 60s if not set
    # Ensure interval is at least 5s for stats tracking
    interval = getattr(settings, "score_refresh_interval", 60)
    interval = max(int(interval), 5)
    
    await scraper.start_polling(interval=interval)

    await presence_manager.start_periodic_broadcast()

    yield

    # Shutdown
    logger.info("Shutting down...")

    await presence_manager.stop_periodic_broadcast()

    # Stop background polling
    scraper = get_scraper_service()
    await scraper.stop_polling()

    # Save any pending stats
    stats_service = get_stats_service()
    await stats_service.save_to_db()

    # Close connections
    await scraper.close()
    await close_db()


# Create FastAPI application
app = FastAPI(
    title=settings.app_name,
    description="Live tennis score tracker and match analyzer for Tennis Elbow 4",
    version="0.1.0",
    docs_url="/docs" if settings.debug else None,
    redoc_url="/redoc" if settings.debug else None,
    lifespan=lifespan,
)

# Add rate limiter to app state
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# Configure CORS
if settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )
elif settings.debug:
    # Development: allow common local origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:5173",
            "http://localhost:3000",
            "http://127.0.0.1:5173",
        ],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )
else:
    # Production with no explicit CORS origins: deny all cross-origin requests
    logger.warning(
        "CORS_ORIGINS is not set in production. All cross-origin requests will be blocked. "
        "Set CORS_ORIGINS env var to allow your frontend domain."
    )


# JSON is parsed on the event loop before any route or rate limit runs, so its size
# is checked first. Files and guide text are sent as multipart, which nginx caps.
MAX_NON_MULTIPART_BYTES = 1024 * 1024


@app.middleware("http")
async def limit_body_size(request: Request, call_next) -> Response:
    """Refuse large bodies that are not file uploads."""
    if not request.headers.get("content-type", "").lower().startswith("multipart/form-data"):
        length = request.headers.get("content-length", "0")
        if "transfer-encoding" in request.headers:
            return JSONResponse({"detail": "Content-Length required."}, status_code=411)
        if not length.isdecimal() or int(length[:20]) > MAX_NON_MULTIPART_BYTES:
            return JSONResponse({"detail": "Request body too large."}, status_code=413)
    return await call_next(request)


@app.middleware("http")
async def add_security_headers(request: Request, call_next) -> Response:
    """Add security headers to all responses.

    Args:
        request: Incoming request.
        call_next: Next middleware/handler.

    Returns:
        Response with security headers added.
    """
    response = await call_next(request)

    # Add security headers
    for header, value in get_security_headers().items():
        response.headers[header] = value

    return response


# Include API routes
app.include_router(api_router)


@app.get("/", tags=["Health"])
async def root() -> dict[str, str]:
    """Root endpoint - basic health check.

    Returns:
        Welcome message and API info.
    """
    return {
        "message": f"Welcome to {settings.app_name}",
        "docs": "/docs" if settings.debug else "Disabled in production",
        "version": "0.1.0",
    }


@app.get("/health", tags=["Health"])
async def health_check() -> dict[str, str]:
    """Health check endpoint for monitoring.

    Verifies database connectivity before reporting healthy.

    Returns:
        Health status and environment.

    Raises:
        HTTPException 503: If the database is unreachable.
    """
    from sqlalchemy import text

    from app.core.database import get_session_factory

    try:
        session_factory = get_session_factory()
        async with session_factory() as session:
            await session.execute(text("SELECT 1"))
    except Exception as exc:
        logger.error(f"Health check failed — database unreachable: {exc}")
        raise HTTPException(status_code=503, detail="Database unavailable")

    return {
        "status": "healthy",
        "environment": settings.app_env,
    }
