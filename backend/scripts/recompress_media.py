"""One-off: re-encode the images migrated from Supabase as WebP, rewrite DB URLs.

Uploads already go through compress_image; the files copied over by
migrate_supabase_images.py were written byte for byte and never did.

    cd /var/www/te4/backend
    sudo -u www-data .venv/bin/python -m scripts.recompress_media

Idempotent: only .png/.jpg/.jpeg URLs are touched. Originals stay on disk, so
rolling back is putting the old extension back in the database.
"""

import asyncio
import re
from pathlib import Path

from sqlalchemy import select

from app.core.config import get_settings
from app.core.database import get_session_factory
from app.core.security import compress_image
from app.models.guide import Guide
from app.models.outfit import Outfit

COLUMNS = ((Outfit, "image_url"), (Guide, "thumbnail_url"), (Guide, "content"))


def convert_urls(text: str, media_root: str, base_url: str) -> str:
    """Write a .webp next to every raster image `text` links to and return the new text."""

    def convert(match: re.Match[str]) -> str:
        source = Path(media_root) / match["path"]
        target = source.with_suffix(".webp")
        if ".." in source.parts or not source.is_file():
            print(f"  SKIP (no file) {match['path']}")
            return match[0]
        original = source.read_bytes()
        content, ext, _ = compress_image(original)
        if ext != "webp" or len(content) >= len(original):
            print(f"  SKIP (not smaller) {match['path']}")
            return match[0]
        target.write_bytes(content)
        print(f"  {match['path']}: {len(original):,} -> {len(content):,} bytes")
        return f"{match['base']}{Path(match['path']).with_suffix('.webp').as_posix()}"

    base = re.escape(f"{base_url.rstrip('/')}/media/")
    return re.sub(rf"(?P<base>{base})(?P<path>[\w./-]+\.(?:png|jpe?g))", convert, text)


async def main() -> None:
    settings = get_settings()
    async with get_session_factory()() as session:
        for model, column in COLUMNS:
            print(f"{model.__name__}.{column}")
            for row in (await session.execute(select(model))).scalars():
                if old := getattr(row, column):
                    new = convert_urls(old, settings.media_root, settings.media_base_url)
                    if new != old:
                        setattr(row, column, new)
        await session.commit()
    print("Done.")


if __name__ == "__main__":
    asyncio.run(main())
