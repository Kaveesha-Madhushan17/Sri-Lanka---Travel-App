"""Swappable image storage service (Cloudinary implementation).

All image uploads go through this module so we can swap Cloudinary for S3/R2
later without touching any routers or frontend code (PLAN.md section 3).

How Cloudinary Signed Upload works (without blocking SDK calls):
1. Sort upload parameters alphabetically (`folder`, `timestamp`).
2. Append `CLOUDINARY_API_SECRET` and compute SHA-1 hex digest -> `signature`.
3. POST multipart/form-data to `https://api.cloudinary.com/v1_1/<cloud_name>/image/upload`.
"""

from dataclasses import dataclass
import hashlib
import time

import httpx

from app.core.config import settings

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


class ImageServiceError(Exception):
    """Raised on validation failure or Cloudinary upstream error."""


@dataclass
class UploadedImage:
    public_id: str
    url: str


def _cloudinary_signature(params: dict[str, str], api_secret: str) -> str:
    sorted_pairs = "&".join(f"{k}={params[k]}" for k in sorted(params))
    raw = f"{sorted_pairs}{api_secret}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()


def detect_image_mime(file_bytes: bytes) -> str | None:
    """Verify actual binary file header signatures (magic bytes) for JPEG, PNG, and WebP."""
    if file_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if file_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(file_bytes) >= 12 and file_bytes[:4] == b"RIFF" and file_bytes[8:12] == b"WEBP":
        return "image/webp"
    return None


async def upload_image(
    file_bytes: bytes,
    filename: str,
    content_type: str,
    folder: str = "tour-sri",
) -> UploadedImage:
    """Validate (size + Content-Type + magic bytes) and upload an image to Cloudinary."""
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise ImageServiceError("Only JPEG, PNG, and WebP images are supported.")
    if not file_bytes:
        raise ImageServiceError("Uploaded image file is empty.")
    if len(file_bytes) > MAX_IMAGE_BYTES:
        raise ImageServiceError("Image exceeds the 5 MB size limit.")
    verified_mime = detect_image_mime(file_bytes)
    if verified_mime is None:
        raise ImageServiceError(
            "File contents do not match a valid JPEG, PNG, or WebP image."
        )

    if not settings.cloudinary_configured:
        raise ImageServiceError(
            "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, "
            "CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in .env."
        )

    timestamp = str(int(time.time()))
    sign_params = {"folder": folder, "timestamp": timestamp}
    signature = _cloudinary_signature(sign_params, settings.cloudinary_api_secret)

    upload_url = (
        f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/image/upload"
    )
    form_data = {
        "api_key": settings.cloudinary_api_key,
        "timestamp": timestamp,
        "folder": folder,
        "signature": signature,
    }
    files = {"file": (filename or "upload.jpg", file_bytes, content_type)}

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            res = await client.post(upload_url, data=form_data, files=files)
            if res.status_code != 200:
                detail = res.json().get("error", {}).get("message", res.text)
                raise ImageServiceError(f"Cloudinary upload failed: {detail}")
            payload = res.json()
    except ImageServiceError:
        raise
    except (httpx.HTTPError, ValueError) as exc:
        raise ImageServiceError(f"Cloudinary request failed: {exc}") from exc

    public_id = payload.get("public_id")
    secure_url = payload.get("secure_url")
    if not public_id or not secure_url:
        raise ImageServiceError("Cloudinary returned an incomplete response.")
    return UploadedImage(public_id=public_id, url=secure_url)


async def delete_image(public_id: str) -> None:
    """Best-effort delete of an old Cloudinary asset when replacing an image."""
    if not public_id or not settings.cloudinary_configured:
        return
    timestamp = str(int(time.time()))
    sign_params = {"public_id": public_id, "timestamp": timestamp}
    signature = _cloudinary_signature(sign_params, settings.cloudinary_api_secret)
    destroy_url = (
        f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/image/destroy"
    )
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            await client.post(
                destroy_url,
                data={
                    "public_id": public_id,
                    "api_key": settings.cloudinary_api_key,
                    "timestamp": timestamp,
                    "signature": signature,
                },
            )
    except httpx.HTTPError:
        # Don't fail the main request if deleting an old asset has a network hiccup.
        pass
