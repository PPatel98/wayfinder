from datetime import datetime

from sqlalchemy import DateTime, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Kid(Base):
    __tablename__ = "kids"

    id: Mapped[int] = mapped_column(primary_key=True)  # unique ID, auto-assigned
    name: Mapped[str] = mapped_column(String(100))
    age: Mapped[int]
    grade: Mapped[str | None] = mapped_column(String(20))  # optional
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )