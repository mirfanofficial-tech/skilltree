from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.schemas.catalog import CourseOut
from app.schemas.common import ORMModel


class LessonProgressIn(BaseModel):
    completed: bool


class LessonProgressOut(ORMModel):
    lesson_id: UUID
    completed: bool
    completed_at: datetime | None


class MyCourseOut(CourseOut):
    order_id: UUID
    progress_percent: int
    completed_lessons: int
    total_lessons: int


class LessonWithProgressOut(CourseOut):
    pass


class LessonDetailOut(ORMModel):
    id: UUID
    title: str
    video_url: str | None
    duration_sec: int
    position: int
    is_preview: bool
    completed: bool
