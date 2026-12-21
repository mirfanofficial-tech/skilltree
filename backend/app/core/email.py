from collections.abc import Iterable

from app.core.config import settings
from app.core.logging import logger


class EmailService:
    """SMTP abstraction. Falls back to structured logs when email is disabled."""

    async def send(self, to: str, subject: str, body: str, html: str | None = None) -> None:
        if not settings.EMAILS_ENABLED or not settings.SMTP_HOST:
            logger.info("Email skipped (EMAILS_ENABLED=false)", extra={"to": to, "subject": subject})
            return

        from email.message import EmailMessage

        import aiosmtplib

        message = EmailMessage()
        message["From"] = settings.SMTP_FROM
        message["To"] = to
        message["Subject"] = subject
        message.set_content(body)
        if html:
            message.add_alternative(html, subtype="html")

        await aiosmtplib.send(
            message,
            hostname=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            username=settings.SMTP_USER or None,
            password=settings.SMTP_PASSWORD or None,
            start_tls=bool(settings.SMTP_USER),
        )

    async def send_verification(self, to: str, link: str) -> None:
        await self.send(to, "Verify your SkillsTree email", f"Verify your email: {link}")

    async def send_password_reset(self, to: str, link: str) -> None:
        await self.send(to, "Reset your SkillsTree password", f"Reset your password: {link}")

    async def send_receipt(self, to: str, order_id: str, amount: str) -> None:
        await self.send(to, "Your SkillsTree purchase", f"Order {order_id} confirmed. Amount: {amount}.")

    async def send_payout_update(self, to: str, status: str, amount: str) -> None:
        await self.send(to, "SkillsTree payout update", f"Your payout ({amount}) is now {status}.")

    async def send_many(self, recipients: Iterable[str], subject: str, body: str) -> None:
        for recipient in recipients:
            await self.send(recipient, subject, body)


email_service = EmailService()
