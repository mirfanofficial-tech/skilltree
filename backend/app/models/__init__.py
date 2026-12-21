"""SQLAlchemy models. Importing this package registers every table in Base.metadata."""

from app.models.admin_role import AdminRole
from app.models.affiliate import Affiliate, AffiliateStatus, affiliate_status_enum
from app.models.audit import AuditLog
from app.models.commission import Commission, CommissionStatus, commission_status_enum
from app.models.content import CommunityLink, Faq, Review, TeamMember
from app.models.course import Course, Lesson, LessonProgress
from app.models.discount import DiscountCode
from app.models.enrollment import Enrollment
from app.models.kyc import KycSubmission
from app.models.lead import Lead
from app.models.order import Order, OrderStatus, order_status_enum
from app.models.package import Package, PackageCourse
from app.models.payment import Payment, PaymentStatus, payment_status_enum
from app.models.payout import PayoutRequest, PayoutStatus, payout_status_enum
from app.models.product import Product, ProductCategory
from app.models.product_order import ProductOrder, ProductOrderItem, ProductReview
from app.models.rank import RankTier
from app.models.referral_click import ReferralClick
from app.models.setting import Setting
from app.models.user import User, UserRole, user_role_enum

__all__ = [
    "Affiliate",
    "AffiliateStatus",
    "affiliate_status_enum",
    "AuditLog",
    "Commission",
    "CommissionStatus",
    "commission_status_enum",
    "Course",
    "DiscountCode",
    "Lead",
    "Lesson",
    "LessonProgress",
    "Enrollment",
    "Order",
    "OrderStatus",
    "order_status_enum",
    "Package",
    "PackageCourse",
    "Payment",
    "PaymentStatus",
    "payment_status_enum",
    "PayoutRequest",
    "PayoutStatus",
    "payout_status_enum",
    "Product",
    "ProductCategory",
    "ProductOrder",
    "ProductOrderItem",
    "ProductReview",
    "RankTier",
    "ReferralClick",
    "Setting",
    "User",
    "UserRole",
    "CommunityLink",
    "AdminRole",
    "Faq",
    "KycSubmission",
    "Review",
    "TeamMember",
    "user_role_enum",
]


def load_models() -> None:
    """Touch the registry so Alembic autogenerate sees all models."""
    for model in __all__:
        globals()[model]
