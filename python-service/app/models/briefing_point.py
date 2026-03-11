from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.briefing import Briefing


class BriefingPoint(Base):
    __tablename__ = "briefing_points"
    __table_args__ = (
        CheckConstraint("type IN ('key_point', 'risk')", name="ck_briefing_points_type"),
        Index("ix_briefing_points_briefing_id", "briefing_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    briefing_id: Mapped[int] = mapped_column(ForeignKey("briefings.id", ondelete="CASCADE"), nullable=False)
    type: Mapped[str] = mapped_column(String(20), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    briefing: Mapped["Briefing"] = relationship(back_populates="points")