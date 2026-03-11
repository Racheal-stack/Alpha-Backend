from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.briefing import Briefing


class BriefingMetric(Base):
    __tablename__ = "briefing_metrics"
    __table_args__ = (
        UniqueConstraint("briefing_id", "name", name="uq_briefing_metrics_briefing_id_name"),
        Index("ix_briefing_metrics_briefing_id", "briefing_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    briefing_id: Mapped[int] = mapped_column(ForeignKey("briefings.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    value: Mapped[str] = mapped_column(String(120), nullable=False)

    briefing: Mapped["Briefing"] = relationship(back_populates="metrics")