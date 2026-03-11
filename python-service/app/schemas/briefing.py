from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class BriefingMetricCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    value: str = Field(min_length=1, max_length=120)

    @field_validator("name", "value", mode="before")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class BriefingCreate(BaseModel):
    companyName: str = Field(min_length=1, max_length=200)
    ticker: str = Field(min_length=1, max_length=20)
    sector: str | None = Field(default=None, max_length=120)
    analystName: str | None = Field(default=None, max_length=120)
    summary: str = Field(min_length=1)
    recommendation: str = Field(min_length=1)
    keyPoints: list[str] = Field(min_length=2)
    risks: list[str] = Field(min_length=1)
    metrics: list[BriefingMetricCreate] = Field(default_factory=list)

    @field_validator(
        "companyName",
        "ticker",
        "sector",
        "analystName",
        "summary",
        "recommendation",
        mode="before",
    )
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip()

    @field_validator("ticker", mode="after")
    @classmethod
    def normalize_ticker_uppercase(cls, value: str) -> str:
        return value.upper()

    @field_validator("keyPoints", "risks", mode="after")
    @classmethod
    def ensure_non_empty_entries(cls, items: list[str]) -> list[str]:
        cleaned = [item.strip() for item in items]
        if any(not item for item in cleaned):
            raise ValueError("List items must not be empty")
        return cleaned

    @model_validator(mode="after")
    def validate_unique_metric_names(self) -> "BriefingCreate":
        metric_names = [metric.name.strip().lower() for metric in self.metrics]
        if len(metric_names) != len(set(metric_names)):
            raise ValueError("Metric names must be unique within the same briefing")
        return self


class BriefingMetricRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    value: str


class BriefingRead(BaseModel):
    id: int
    companyName: str
    ticker: str
    sector: str | None
    analystName: str | None
    summary: str
    recommendation: str
    keyPoints: list[str]
    risks: list[str]
    metrics: list[BriefingMetricRead]
    generatedAt: datetime | None
    createdAt: datetime


class BriefingGenerateResponse(BaseModel):
    id: int
    generatedAt: datetime
    status: str = "generated"