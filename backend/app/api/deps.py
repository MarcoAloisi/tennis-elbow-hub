"""Dependency injection for API endpoints."""

import hashlib
import hmac
from typing import Annotated, Any

from collections.abc import AsyncGenerator

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from supabase import Client, create_client

from app.core.config import Settings, get_settings
from app.core.database import get_session_factory
from app.core.logging import get_logger
from app.services.scraper import ScraperService, get_scraper_service

logger = get_logger("api.deps")

# Type aliases for dependency injection
SettingsDep = Annotated[Settings, Depends(get_settings)]
ScraperDep = Annotated[ScraperService, Depends(get_scraper_service)]


# ─── Supabase Client ─────────────────────────────────────────────────

_supabase: Client | None = None


def get_supabase() -> Client:
    """Get or initialize a shared Supabase client."""
    global _supabase
    if _supabase is None:
        settings = get_settings()
        if not settings.supabase_url or not settings.supabase_key:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Supabase configuration is missing",
            )
        _supabase = create_client(settings.supabase_url, settings.supabase_key)
    return _supabase


# ─── Database Session ────────────────────────────────────────────────


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Dependency for getting async database sessions."""
    session_factory = get_session_factory()
    async with session_factory() as session:
        yield session


# ─── Authentication & Authorization ──────────────────────────────────


def get_user_from_token(token: str) -> Any | None:
    """Validate a Supabase JWT and return the user, or None if it's invalid/expired.

    Unlike get_current_user, this never raises. Callers that should fail
    open on a bad token (e.g. presence tracking, which is a headcount, not
    an access gate) call this directly instead of the get_current_user
    dependency.
    """
    try:
        supabase = get_supabase()
        user_response = supabase.auth.get_user(token)
        return user_response.user if user_response and user_response.user else None
    except HTTPException:
        # Raised by get_supabase() when Supabase config is missing/broken —
        # a genuine server-side outage, not an invalid token. Let it
        # propagate so callers (get_current_user) report 500, not 401.
        raise
    except Exception:
        logger.exception("Token validation failed")
        return None


def get_current_user(authorization: Annotated[str, Header()]) -> Any:
    """Verify the JWT token and return the Supabase user.

    Raises:
        HTTPException 401: If the token is missing, invalid, or expired.
    """
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization header",
        )

    parts = authorization.split(" ", 1)
    if len(parts) != 2 or not parts[1]:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization header",
        )

    user = get_user_from_token(parts[1])
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )
    return user


def require_admin(user: Any = Depends(get_current_user)) -> Any:
    """Require that the authenticated user has the 'admin' role.

    Uses ``app_metadata`` (``raw_app_meta_data``) which can **only** be set
    server-side via the Supabase service-role key, preventing users from
    self-escalating via the client SDK.

    Set the role in Supabase SQL Editor:
        UPDATE auth.users
        SET raw_app_meta_data = raw_app_meta_data || '{"role": "admin"}'::jsonb
        WHERE email = '...';

    Raises:
        HTTPException 403: If the user is not an admin.
    """
    app_meta = getattr(user, "app_metadata", None) or {}
    if app_meta.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return user


def require_partner_key(
    settings: SettingsDep, x_api_key: Annotated[str, Header()] = ""
) -> None:
    """Require the XKT Tour key. It opens the partner routes and nothing else.

    An unset hash never equals a digest, so the routes stay closed.
    """
    digest = hashlib.sha256(x_api_key.encode()).hexdigest()
    if not hmac.compare_digest(digest, settings.partner_api_key_hash.strip().lower()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid API key",
        )
