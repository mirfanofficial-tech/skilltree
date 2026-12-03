from typing import Any, Generic, TypeVar

from fastapi import Query
from pydantic import BaseModel, ConfigDict

T = TypeVar("T", bound=BaseModel)


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class PageInfo(BaseModel):
    total: int
    page: int
    page_size: int
    pages: int


class Paginated(BaseModel, Generic[T]):
    items: list[T]
    pagination: PageInfo


class MessageOut(BaseModel):
    message: str


def from_orm_with(model: type[T], obj: Any, **extra: Any) -> T:
    """Build a response model from an ORM row plus computed fields.

    Unlike ``model_validate(obj).model_copy(update=...)``, this does not reject
    the row before the computed fields are attached.
    """
    data = {
        name: getattr(obj, name)
        for name in model.model_fields
        if name not in extra and hasattr(obj, name)
    }
    data.update(extra)
    return model.model_construct(**data)


class PaginationParams:
    def __init__(
        self,
        page: int = Query(1, ge=1),
        page_size: int = Query(20, ge=1, le=100),
    ) -> None:
        self.page = page
        self.page_size = page_size

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size


def page_info(total: int, page: int, page_size: int) -> PageInfo:
    pages = (total + page_size - 1) // page_size if total else 0
    return PageInfo(total=total, page=page, page_size=page_size, pages=pages)


def paginate(items: list[Any], total: int, params: PaginationParams) -> dict[str, Any]:
    return {"items": items, "pagination": page_info(total, params.page, params.page_size)}
