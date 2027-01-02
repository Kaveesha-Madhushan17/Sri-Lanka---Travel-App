"""Application settings.

pydantic-settings reads values from environment variables (and an optional
.env file), validates their types, and exposes them as a typed object.
This keeps secrets out of the code: rule #3 in PLAN.md.
"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Sri Lanka Travel API"
    environment: str = "development"

    # Async SQLAlchemy URL. Inside Docker the host is the service name "db".
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/tour_sri"

    # Comma-separated list of origins allowed to call the API from a browser.
    cors_origins: str = "http://localhost:3000"
    frontend_url: str = "http://localhost:3000"

    # --- Auth & JWT (Phase 4) ---
    # Override JWT_SECRET_KEY in .env for any non-dev deployment!
    jwt_secret_key: str = "dev-insecure-change-me-in-production-32bytes"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 14
    # Set COOKIE_SECURE=true in production (HTTPS). False in dev (HTTP localhost).
    cookie_secure: bool = False

    # --- Google OAuth (optional in dev; leave blank to hide/disable) ---
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/v1/auth/google/callback"

    # --- Cloudinary (Image Upload via image_service.py) ---
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""

    # --- AI / RAG (Phase 5) ---
    llm_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_embedding_model: str = "gemini-embedding-001"
    embedding_dimensions: int = 768

    # Vector Store: "pgvector" (PostgreSQL, default) or "pinecone" (Cloud Vector DB)
    vector_store: str = "pgvector"
    pinecone_api_key: str = ""
    pinecone_index_name: str = "tour-sri"
    pinecone_index_host: str = ""  # optional; auto-resolved from index name if empty
    pinecone_namespace: str = "tour-sri"

    # Hybrid RAG (Corrective RAG) settings
    rag_top_k: int = 5
    rag_similarity_threshold: float = 0.64
    rag_web_fallback_enabled: bool = True

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def cloudinary_configured(self) -> bool:
        return bool(
            self.cloudinary_cloud_name
            and self.cloudinary_api_key
            and self.cloudinary_api_secret
        )

    @property
    def google_oauth_configured(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)

    @property
    def ai_configured(self) -> bool:
        return bool(self.gemini_api_key)

    @property
    def pinecone_configured(self) -> bool:
        return bool(self.pinecone_api_key and (self.pinecone_index_host or self.pinecone_index_name))

    def validate_production_security(self) -> None:
        """Fail fast at startup if insecure dev defaults are left enabled in production."""
        if self.environment.lower() in ("development", "dev", "test"):
            return
        if (
            self.jwt_secret_key == "dev-insecure-change-me-in-production-32bytes"
            or len(self.jwt_secret_key) < 32
        ):
            raise RuntimeError(
                "Insecure JWT_SECRET_KEY in production! Set a random secret of at least 32 characters."
            )
        if not self.cookie_secure:
            raise RuntimeError(
                "COOKIE_SECURE must be true in production so auth cookies only travel over HTTPS."
            )


@lru_cache
def get_settings() -> Settings:
    """Create settings once and reuse them (cached)."""
    return Settings()


settings = get_settings()
