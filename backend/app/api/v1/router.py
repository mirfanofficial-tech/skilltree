from fastapi import APIRouter

from app.api.v1 import (
    admin,
    affiliate,
    auth,
    compat,
    compat_affiliate_shop,
    compat_avatars,
    compat_backups,
    compat_captcha,
    compat_content,
    compat_course_images,
    compat_discounts,
    compat_kyc,
    compat_leads,
    compat_product_reviews,
    compat_products,
    compat_roles,
    compat_safepay,
    compat_shop_orders,
    compat_shop_reports,
    files,
    orders,
    payments,
    public,
    seo,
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
router.include_router(compat_products.router)
router.include_router(seo.router)
router.include_router(compat_avatars.router)
router.include_router(compat_course_images.router)
router.include_router(compat_discounts.router)
router.include_router(compat_leads.router)
router.include_router(compat_product_reviews.router)
router.include_router(compat_shop_orders.router)
router.include_router(compat_safepay.router)
router.include_router(compat_affiliate_shop.router)
router.include_router(compat_shop_reports.router)
