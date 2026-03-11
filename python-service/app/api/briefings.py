from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.briefing import BriefingCreate, BriefingGenerateResponse, BriefingRead
from app.services.briefing_service import (
    create_briefing,
    generate_briefing_report,
    get_briefing_or_none,
    to_briefing_read_model,
)
from app.services.report_formatter import ReportFormatter

router = APIRouter(prefix="/briefings", tags=["briefings"])


@router.post("", response_model=BriefingRead, status_code=status.HTTP_201_CREATED)
def create_briefing_endpoint(
    payload: BriefingCreate,
    db: Annotated[Session, Depends(get_db)],
) -> BriefingRead:
    briefing = create_briefing(db, payload)
    return to_briefing_read_model(briefing)


@router.get("/{briefing_id}", response_model=BriefingRead)
def get_briefing_endpoint(
    briefing_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> BriefingRead:
    briefing = get_briefing_or_none(db, briefing_id)
    if briefing is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Briefing not found")
    return to_briefing_read_model(briefing)


@router.post("/{briefing_id}/generate", response_model=BriefingGenerateResponse)
def generate_briefing_endpoint(
    briefing_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> BriefingGenerateResponse:
    briefing = get_briefing_or_none(db, briefing_id)
    if briefing is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Briefing not found")

    formatter = ReportFormatter()
    updated_briefing = generate_briefing_report(db, briefing, formatter)

    if updated_briefing.generated_at is None:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to generate report")

    return BriefingGenerateResponse(id=updated_briefing.id, generatedAt=updated_briefing.generated_at)


@router.get("/{briefing_id}/html", response_class=HTMLResponse)
def get_briefing_html_endpoint(
    briefing_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    briefing = get_briefing_or_none(db, briefing_id)
    if briefing is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Briefing not found")
    if not briefing.generated_html:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Briefing report not generated yet",
        )
    return HTMLResponse(content=briefing.generated_html)