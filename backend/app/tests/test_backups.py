import asyncio
import io
import tarfile
from pathlib import Path

from sqlalchemy import select

from app.core.config import settings
from app.models.audit import AuditLog
from app.models.user import UserRole
from app.services import backup_service
from app.tests.conftest import auth_headers, create_user

URL = "/api/v1/compat/admin/backups"


async def test_only_a_super_admin_with_the_password_can_download(client, db_session, monkeypatch, tmp_path):
    boss = await create_user(db_session, "backup-boss@example.com", UserRole.ADMIN)
    staff = await create_user(db_session, "backup-staff@example.com", UserRole.ADMIN)
    staff.is_super_admin = False
    await db_session.commit()

    folders: list[Path] = []

    async def fake_dump(target: Path) -> None:
        folders.append(target.parent)
        await asyncio.to_thread(target.write_text, "-- dump")

    (tmp_path / "receipt.png").write_bytes(b"img")
    monkeypatch.setattr(backup_service, "dump_database", fake_dump)
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))
    body = {"password": "password123"}

    assert (await client.post(URL, json=body)).status_code == 401
    assert (await client.post(URL, json=body, headers=auth_headers(staff))).status_code == 403
    wrong = await client.post(URL, json={"password": "nope"}, headers=auth_headers(boss))
    assert wrong.status_code == 403
    assert folders == []

    response = await client.post(URL, json=body, headers=auth_headers(boss))
    assert response.status_code == 200, response.text
    assert "skilltree-backup-" in response.headers["content-disposition"]
    with tarfile.open(fileobj=io.BytesIO(response.content), mode="r:gz") as tar:
        assert {"database.sql", "uploads/receipt.png"} <= set(tar.getnames())
    # Nothing stays behind on the server.
    assert not folders[0].exists()
    log = await db_session.scalar(select(AuditLog).where(AuditLog.action == "backup.downloaded"))
    assert log is not None
