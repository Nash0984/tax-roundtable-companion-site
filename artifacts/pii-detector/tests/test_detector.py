from __future__ import annotations

from types import SimpleNamespace

from fastapi.testclient import TestClient

from app import build_analyzer, create_app


class FakeAnalyzer:
    def __init__(self, findings: dict[tuple[str, str], list[str]] | None = None) -> None:
        self.findings = findings or {}
        self.calls: list[tuple[str, str, list[str], float]] = []

    def analyze(
        self,
        *,
        text: str,
        language: str,
        entities: list[str],
        score_threshold: float,
    ) -> list[SimpleNamespace]:
        self.calls.append((text, language, entities, score_threshold))
        return [
            SimpleNamespace(entity_type=entity_type)
            for entity_type in self.findings.get((text, language), [])
        ]


def test_detects_person_entities_and_returns_only_a_boolean() -> None:
    combined_text = "Can Jane qualify?\n\nTax question history."
    analyzer = FakeAnalyzer({(combined_text, "en"): ["PERSON"]})

    with TestClient(create_app(lambda: analyzer, score_threshold=0.5)) as client:
        response = client.post(
            "/detect-person-name",
            json={"texts": ["Can Jane qualify?", "Tax question history."]},
        )

    assert response.status_code == 200
    assert response.json() == {"contains_person_name": True}
    assert [call[1] for call in analyzer.calls] == ["en"]
    assert analyzer.calls[0][2:] == (["PERSON"], 0.5)


def test_checks_english_and_multilingual_models_without_blocking_tax_phrases() -> None:
    analyzer = FakeAnalyzer()

    with TestClient(create_app(lambda: analyzer, score_threshold=0.5)) as client:
        response = client.post(
            "/detect-person-name",
            json={"texts": ["What is the qualifying relative gross income limit?"]},
        )

    assert response.status_code == 200
    assert response.json() == {"contains_person_name": False}
    assert [call[1] for call in analyzer.calls] == ["en", "xx"]


def test_detector_failures_do_not_echo_submitted_text() -> None:
    class FailingAnalyzer:
        def analyze(self, **_kwargs: object) -> list[object]:
            raise RuntimeError("The analyzer failed while reading Jane Example.")

    with TestClient(create_app(FailingAnalyzer, score_threshold=0.5)) as client:
        response = client.post(
            "/detect-person-name",
            json={"texts": ["Jane Example has a filing question."]},
        )

    assert response.status_code == 503
    assert response.json() == {"error": "Privacy screening is unavailable."}
    assert "Jane Example" not in response.text


def test_invalid_requests_do_not_echo_submitted_text() -> None:
    oversized_text = "Jane Example " + "x" * 1_500

    with TestClient(create_app(FakeAnalyzer, score_threshold=0.5)) as client:
        response = client.post(
            "/detect-person-name",
            json={"texts": [oversized_text]},
        )

    assert response.status_code == 400
    assert response.json() == {"error": "The privacy screening request was invalid."}
    assert "Jane Example" not in response.text


def test_live_models_detect_english_and_spanish_names_without_tax_false_positives() -> None:
    analyzer = build_analyzer()

    assert any(
        result.entity_type == "PERSON"
        for result in analyzer.analyze(
            text="Can Jane Doe qualify for the Earned Income Tax Credit?",
            language="en",
            entities=["PERSON"],
            score_threshold=0.5,
        )
    )
    assert any(
        result.entity_type == "PERSON"
        for result in analyzer.analyze(
            text="¿Puede María López calificar para el crédito?",
            language="xx",
            entities=["PERSON"],
            score_threshold=0.5,
        )
    )
    for tax_question in (
        "What is the qualifying relative gross income limit?",
        "What is the standard deduction for Married Filing Jointly?",
        "Can IRS publications explain the credit?",
    ):
        assert not any(
            result.entity_type == "PERSON"
            for language in ("en", "xx")
            for result in analyzer.analyze(
                text=tax_question,
                language=language,
                entities=["PERSON"],
                score_threshold=0.5,
            )
        ), tax_question
