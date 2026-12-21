from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    PROJECT_NAME: str = "SkillsTree"
    DEBUG: bool = False
    API_V1_STR: str = "/api/v1"
    FRONTEND_ORIGIN: str = "http://192.168.1.27:5173,http://localhost:5173"
    SECRET_KEY: str = "dev-only-secret-change-me"

    DATABASE_URL: str = "postgresql+asyncpg://sofskills:sofskills@localhost:5432/sofskills"
    REDIS_URL: str = "redis://localhost:6379/0"
    RATE_LIMIT_BACKEND: str = "local"

    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    LOGIN_RATE_LIMIT: int = 5
    LOGIN_RATE_WINDOW_MINUTES: int = 15
    LOGIN_LOCK_MINUTES: int = 30

    # Emergency switch: set true if wrong reCAPTCHA keys keep everyone out.
    CAPTCHA_DISABLED: bool = False

    WEBHOOK_SECRET: str = "dev-only-webhook-secret"
    ENCRYPTION_KEY: str = ""

    DEFAULT_COMMISSION_RATE: float = 10.0
    REFUND_DAYS: int = 7
    MIN_PAYOUT: float = 50.0

    # Safepay (https://getsafepay.com), a Pakistani payment gateway open to individuals.
    # Online payment is offered at checkout only when the keys below are set.
    SAFEPAY_ENV: str = "sandbox"  # "sandbox" for testing, "production" for real money
    SAFEPAY_API_KEY: str = ""
    SAFEPAY_SECRET_KEY: str = ""
    # The shared secret of the webhook endpoint, from the Safepay dashboard.
    SAFEPAY_WEBHOOK_SECRET: str = ""
    SAFEPAY_INTENT: str = "CYBERSOURCE"
    # The public address of this site, where Safepay sends the buyer back to.
    SITE_URL: str = ""

    # Manual payment destinations shown at checkout. Leave blank to hide them.
    JAZZCASH_ACCOUNT_NAME: str = "SkillsTree"
    JAZZCASH_NUMBER: str = ""
    EASYPAISA_ACCOUNT_NAME: str = "SkillsTree"
    EASYPAISA_NUMBER: str = ""
    BANK_ACCOUNT_TITLE: str = "SkillsTree"
    BANK_ACCOUNT_NUMBER: str = ""
    BANK_NAME: str = ""

    STORAGE_BACKEND: str = "local"
    UPLOAD_DIR: str = "./uploads"
    S3_ENDPOINT_URL: str = ""
    S3_BUCKET: str = "sofskills"
    S3_ACCESS_KEY_ID: str = ""
    S3_SECRET_ACCESS_KEY: str = ""
    S3_REGION: str = "us-east-1"

    EMAILS_ENABLED: bool = False
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "no-reply@sofskills.local"

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.FRONTEND_ORIGIN.split(",") if origin.strip()]

    @property
    def login_window_seconds(self) -> int:
        return self.LOGIN_RATE_WINDOW_MINUTES * 60

    @property
    def login_lock_seconds(self) -> int:
        return self.LOGIN_LOCK_MINUTES * 60

    @property
    def min_payout_decimal(self):
        from decimal import Decimal

        return Decimal(str(self.MIN_PAYOUT)).quantize(Decimal("0.01"))

    @property
    def default_commission_rate_decimal(self):
        from decimal import Decimal

        return Decimal(str(self.DEFAULT_COMMISSION_RATE)).quantize(Decimal("0.01"))


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
