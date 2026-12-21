from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ORMModel


class LessonOut(ORMModel):
    id: UUID
    title: str
    video_url: str | None
    duration_sec: int
    position: int
    is_preview: bool


class CourseOut(ORMModel):
    id: UUID
    title: str
    slug: str
    description: str
    thumbnail_url: str | None
    category: str = "General"
    level: str = "beginner"
    instructor: str = "SkillsTree"
    sort_order: int = 0
    is_published: bool


class CourseDetailOut(CourseOut):
    lessons: list[LessonOut]


class PackageOut(ORMModel):
    id: UUID
    name: str
    slug: str
    description: str
    price: Decimal
    currency: str
    commission_rate: Decimal
    network_marketing: bool = False
    team_commission_rate: Decimal = Decimal("0.00")
    is_active: bool
    featured: bool = False
    sort_order: int
    course_count: int = 0


class PackageDetailOut(PackageOut):
    courses: list[CourseOut]


class CourseCreateIn(BaseModel):
    title: str = Field(min_length=2, max_length=180)
    slug: str = Field(min_length=2, max_length=200)
    description: str = ""
    thumbnail_url: str | None = None
    category: str = Field(default="General", max_length=80)
    level: str = Field(default="beginner", max_length=20)
    instructor: str = Field(default="SkillsTree", max_length=120)
    sort_order: int = 0
    is_published: bool = False


class CourseUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=180)
    slug: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = None
    thumbnail_url: str | None = None
    category: str | None = Field(default=None, max_length=80)
    level: str | None = Field(default=None, max_length=20)
    instructor: str | None = Field(default=None, max_length=120)
    sort_order: int | None = None
    is_published: bool | None = None


class LessonCreateIn(BaseModel):
    title: str = Field(min_length=2, max_length=180)
    video_url: str | None = None
    duration_sec: int = Field(default=0, ge=0)
    position: int = Field(ge=0)
    is_preview: bool = False


class LessonUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=180)
    video_url: str | None = None
    duration_sec: int | None = Field(default=None, ge=0)
    position: int | None = Field(default=None, ge=0)
    is_preview: bool | None = None


class PackageCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    slug: str = Field(min_length=2, max_length=200)
    description: str = ""
    price: Decimal = Field(gt=0)
    currency: str = Field(default="PKR", min_length=3, max_length=3)
    commission_rate: Decimal = Field(ge=0, le=100)
    network_marketing: bool = False
    team_commission_rate: Decimal = Field(default=Decimal("0.00"), ge=0, le=100)
    thumbnail_url: str | None = None
    is_active: bool = True
    featured: bool = False
    sort_order: int = 0
    course_ids: list[UUID] = Field(default_factory=list)

    @field_validator("price", "commission_rate", "team_commission_rate")
    @classmethod
    def two_decimals(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.01"))


class PackageUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=180)
    slug: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = None
    price: Decimal | None = Field(default=None, gt=0)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    commission_rate: Decimal | None = Field(default=None, ge=0, le=100)
    network_marketing: bool | None = None
    team_commission_rate: Decimal | None = Field(default=None, ge=0, le=100)
    thumbnail_url: str | None = None
    is_active: bool | None = None
    featured: bool | None = None
    sort_order: int | None = None
    course_ids: list[UUID] | None = None

    @field_validator("price", "commission_rate", "team_commission_rate")
    @classmethod
    def two_decimals(cls, value: Decimal | None) -> Decimal | None:
        return value.quantize(Decimal("0.01")) if value is not None else None
