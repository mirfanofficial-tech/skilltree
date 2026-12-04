from fastapi import APIRouter

from app.api.v1 import (
    admin,
    affiliate,
    auth,
    compat,
    compat_backups,
    compat_captcha,
    compat_content,
    compat_kyc,
    compat_roles,
    files,
    orders,
    payments,
    public,
    student,
)

router = APIRouter()
router.include_router(auth.router)
router.include_router(public.router)
router.include_router(files.router)
router.include_router(student.router)
router.include_router(orders.router)
router.include_router(payments.router)
router.include_router(affiliate.router)
router.include_router(admin.router)
router.include_router(compat.router)
router.include_router(compat_content.router)
router.include_router(compat_kyc.router)
router.include_router(compat_roles.router)
router.include_router(compat_backups.router)
router.include_router(compat_captcha.router)
