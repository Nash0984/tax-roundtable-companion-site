from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Callable, Protocol

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from presidio_analyzer import AnalyzerEngine
from presidio_analyzer.nlp_engine import NlpEngineProvider
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

LOGGER = logging.getLogger("pii_detector")
SUPPORTED_LANGUAGES = ("en", "xx")
MAX_TEXTS_PER_REQUEST = 7
MAX_TOTAL_CHARACTERS = 9_000
PERSON_NAME_SCORE_THRESHOLD_ENV = "PRESIDIO_PERSON_SCORE_THRESHOLD"
NLP_CONFIGURATION = Path(__file__).resolve().parents[1] / "nlp.yaml"

DetectorText = Annotated[str, StringConstraints(min_length=1, max_length=1_500)]


class DetectionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    texts: list[DetectorText] = Field(min_length=1, max_length=MAX_TEXTS_PER_REQUEST)

    @model_validator(mode="after")
    def check_texts(self) -> DetectionRequest:
        if any(not text.strip() for text in self.texts):
            raise ValueError("texts must not be blank")
        if sum(len(text) for text in self.texts) > MAX_TOTAL_CHARACTERS:
            raise ValueError("texts exceed the request size limit")
        return self


class DetectionResponse(BaseModel):
    contains_person_name: bool


class NameAnalyzer(Protocol):
    def analyze(
        self,
        *,
        text: str,
        language: str,
        entities: list[str],
        score_threshold: float,
    ) -> list[object]: ...


def build_analyzer() -> AnalyzerEngine:
    provider = NlpEngineProvider(conf_file=str(NLP_CONFIGURATION))
    nlp_engine = provider.create_engine()
    return AnalyzerEngine(
        nlp_engine=nlp_engine,
        supported_languages=list(SUPPORTED_LANGUAGES),
    )


def load_score_threshold() -> float:
    raw_value = os.environ.get(PERSON_NAME_SCORE_THRESHOLD_ENV, "").strip()
    if not raw_value:
        raise RuntimeError(f"{PERSON_NAME_SCORE_THRESHOLD_ENV} is required")
    try:
        value = float(raw_value)
    except ValueError as error:
        raise RuntimeError(f"{PERSON_NAME_SCORE_THRESHOLD_ENV} must be between 0 and 1") from error
    if not 0 <= value <= 1:
        raise RuntimeError(f"{PERSON_NAME_SCORE_THRESHOLD_ENV} must be between 0 and 1")
    return value


def contains_person_name(
    analyzer: NameAnalyzer,
    texts: list[str],
    score_threshold: float,
) -> bool:
    combined_text = "\n\n".join(texts)
    return any(
        getattr(finding, "entity_type", None) == "PERSON"
        for language in SUPPORTED_LANGUAGES
        for finding in analyzer.analyze(
            text=combined_text,
            language=language,
            entities=["PERSON"],
            score_threshold=score_threshold,
        )
    )


def create_app(
    analyzer_factory: Callable[[], NameAnalyzer] = build_analyzer,
    score_threshold: float | None = None,
) -> FastAPI:
    threshold = load_score_threshold() if score_threshold is None else score_threshold
    if not 0 <= threshold <= 1:
        raise ValueError("score_threshold must be between 0 and 1")

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        application.state.analyzer = analyzer_factory()
        yield

    application = FastAPI(
        title="Tax Roundtable privacy detector",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
    )
    application.state.score_threshold = threshold

    @application.exception_handler(RequestValidationError)
    async def validation_error_handler(
        _request: Request,
        _error: RequestValidationError,
    ) -> JSONResponse:
        return JSONResponse(
            status_code=400,
            content={"error": "The privacy screening request was invalid."},
        )

    @application.get("/healthz")
    async def health(request: Request) -> dict[str, str]:
        if not hasattr(request.app.state, "analyzer"):
            return JSONResponse(
                status_code=503,
                content={"status": "unavailable"},
            )
        return {"status": "ok"}

    @application.post("/detect-person-name", response_model=DetectionResponse)
    async def detect_person_name(
        body: DetectionRequest,
        request: Request,
    ) -> DetectionResponse | JSONResponse:
        try:
            detected = contains_person_name(
                request.app.state.analyzer,
                body.texts,
                request.app.state.score_threshold,
            )
        except Exception:
            LOGGER.error("Presidio name analysis failed.")
            return JSONResponse(
                status_code=503,
                content={"error": "Privacy screening is unavailable."},
            )
        return DetectionResponse(contains_person_name=detected)

    return application


app = create_app()
