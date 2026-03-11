from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.exceptions import DuplicateBriefingError
from app.models.briefing import Briefing
from app.models.briefing_metric import BriefingMetric
from app.models.briefing_point import BriefingPoint
from app.schemas.briefing import BriefingCreate, BriefingMetricRead, BriefingRead
from app.services.report_formatter import ReportFormatter


def _briefing_exists(db: Session, ticker: str, analyst_name: str | None) -> bool:
    """Check if a briefing already exists for this ticker+analyst combination."""
    query = select(Briefing).where(
        Briefing.ticker == ticker,
        Briefing.analyst_name == analyst_name,
    )
    existing = db.scalar(query)
    return existing is not None


def create_briefing(db: Session, payload: BriefingCreate) -> Briefing:
    if _briefing_exists(db, payload.ticker, payload.analystName):
        raise DuplicateBriefingError(payload.ticker, payload.analystName)

    briefing = Briefing(
        company_name=payload.companyName,
        ticker=payload.ticker,
        sector=payload.sector,
        analyst_name=payload.analystName,
        summary=payload.summary,
        recommendation=payload.recommendation,
    )

    for idx, point in enumerate(payload.keyPoints, start=1):
        briefing.points.append(
            BriefingPoint(
                type="key_point",
                content=point,
                display_order=idx,
            )
        )

    for idx, risk in enumerate(payload.risks, start=1):
        briefing.points.append(
            BriefingPoint(
                type="risk",
                content=risk,
                display_order=idx,
            )
        )

    for metric in payload.metrics:
        briefing.metrics.append(BriefingMetric(name=metric.name, value=metric.value))

    db.add(briefing)
    db.commit()
    db.refresh(briefing)
    return get_briefing_or_none(db, briefing.id) or briefing


def get_briefing_or_none(db: Session, briefing_id: int) -> Briefing | None:
    query = (
        select(Briefing)
        .options(
            selectinload(Briefing.points),
            selectinload(Briefing.metrics),
        )
        .where(Briefing.id == briefing_id)
    )
    return db.scalar(query)


def to_briefing_read_model(briefing: Briefing) -> BriefingRead:
    key_points = sorted(
        [point for point in briefing.points if point.type == "key_point"],
        key=lambda p: (p.display_order, p.id),
    )
    risks = sorted(
        [point for point in briefing.points if point.type == "risk"],
        key=lambda p: (p.display_order, p.id),
    )
    metrics = sorted(briefing.metrics, key=lambda metric: metric.name.lower())

    return BriefingRead(
        id=briefing.id,
        companyName=briefing.company_name,
        ticker=briefing.ticker,
        sector=briefing.sector,
        analystName=briefing.analyst_name,
        summary=briefing.summary,
        recommendation=briefing.recommendation,
        keyPoints=[point.content for point in key_points],
        risks=[point.content for point in risks],
        metrics=[BriefingMetricRead.model_validate(metric) for metric in metrics],
        generatedAt=briefing.generated_at,
        createdAt=briefing.created_at,
    )


def generate_briefing_report(db: Session, briefing: Briefing, formatter: ReportFormatter) -> Briefing:
    generated_at = datetime.now(timezone.utc)

    view_model = _build_report_view_model(briefing, generated_at)
    rendered_html = formatter.render_briefing_report(view_model)

    briefing.generated_html = rendered_html
    briefing.generated_at = generated_at

    db.add(briefing)
    db.commit()
    db.refresh(briefing)
    return briefing


def _build_report_view_model(briefing: Briefing, generated_at: datetime) -> dict:
    key_points = sorted(
        [point for point in briefing.points if point.type == "key_point"],
        key=lambda p: (p.display_order, p.id),
    )
    risks = sorted(
        [point for point in briefing.points if point.type == "risk"],
        key=lambda p: (p.display_order, p.id),
    )
    metrics = sorted(briefing.metrics, key=lambda metric: metric.name.lower())

    return {
        "title": f"Briefing Report — {briefing.company_name} ({briefing.ticker})",
        "company_name": briefing.company_name,
        "ticker": briefing.ticker,
        "sector": briefing.sector,
        "analyst_name": briefing.analyst_name,
        "summary": briefing.summary,
        "recommendation": briefing.recommendation,
        "key_points": [point.content for point in key_points],
        "risks": [point.content for point in risks],
        "metrics": [{"name": metric.name, "value": metric.value} for metric in metrics],
        "generated_at": generated_at.strftime("%Y-%m-%d %H:%M:%S UTC"),
    }