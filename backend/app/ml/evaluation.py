"""Offline evaluation of the loaded detector. Only aggregate results leave this module."""

import csv
import os
from functools import lru_cache
from io import BytesIO, TextIOWrapper
from pathlib import Path
from time import perf_counter
from typing import TextIO

import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support

from app.ml import predict

MAX_CSV_BYTES = 16 * 1024 * 1024
FEATURES = {
    "bytes_sent": "Total bytes sent during the flow",
    "packet_size": "Packet size in bytes",
    "failed_logins": "Failed login count",
    "unique_ports_accessed": "Number of distinct ports accessed",
    "duration": "Flow duration in seconds",
}


class EvaluationDataError(ValueError):
    """A configured dataset could not be evaluated safely."""


def _read_flows(handle: TextIO, labels: list[str]) -> pd.DataFrame:
    reader = csv.reader(handle, strict=True)
    columns = next(reader, [])
    if len(columns) != len(FEATURES) + 1 or set(columns) != set(FEATURES) | {"label"}:
        raise EvaluationDataError("The evaluation CSV must have five model features and a label column.")
    records = []
    for row in reader:
        if len(row) != len(columns) or len(records) >= 100_000:
            raise EvaluationDataError("Check the evaluation CSV row widths and the 100,000 row limit.")
        records.append(row)
    flows = pd.DataFrame(records, columns=columns)
    if flows.empty or not flows["label"].isin(labels).all():
        raise EvaluationDataError("The evaluation CSV needs labeled flows from the supported classes.")
    data = flows[list(FEATURES)].apply(pd.to_numeric, errors="coerce")
    if not np.isfinite(data.to_numpy()).all() or (data < 0).any().any():
        raise EvaluationDataError("Evaluation features must be finite, nonnegative numbers.")
    if (data[["failed_logins", "unique_ports_accessed"]] % 1 != 0).any().any():
        raise EvaluationDataError("Login and port counts must be whole numbers.")
    return data.assign(label=flows["label"])


def _score_percent(ratio: float) -> float:
    # With up to 100,000 flows, two decimals can hide a single error or correct prediction.
    percent = float(ratio) * 100
    return round(percent, 4 if round(percent, 2) in (0, 100) else 2)


def classification_metrics(actual, predicted, labels: list[str]) -> dict:
    """Measure exact class matches, including confusion between attack classes."""
    matrix = confusion_matrix(actual, predicted, labels=labels)
    # Classes absent from both actual and predicted flows do not enter macro averages.
    precision, recall, f1, _ = precision_recall_fscore_support(
        actual, predicted, average="macro", zero_division=0,
    )
    normal_index = labels.index("Normal")
    rows = []
    for label, counts in zip(labels, matrix.tolist(), strict=True):
        rows.append({
            "actual": label,
            "predicted_normal": counts[normal_index],
            "predicted_attack": sum(counts) - counts[normal_index],
            "predicted": dict(zip(labels, counts, strict=True)),
        })
    normal = rows[normal_index]
    total_benign = normal["predicted_normal"] + normal["predicted_attack"]
    return {
        "classes": labels,
        "sample_count": len(actual),
        "metrics": {
            "accuracy": _score_percent(accuracy_score(actual, predicted)),
            "precision": _score_percent(precision),
            "recall": _score_percent(recall),
            "f1_score": _score_percent(f1),
            "false_alarms": normal["predicted_attack"],
            "benign_flows": total_benign,
            "missed_attacks": sum(row["predicted_normal"] for row in rows if row["actual"] != "Normal"),
            "attack_flows": len(actual) - total_benign,
        },
        "confusion_matrix": rows,
    }


def _model_details(classifier, encoder) -> dict:
    features = [
        {"name": name, "importance": round(float(weight) * 100, 2), "description": FEATURES[name]}
        for name, weight in zip(classifier.feature_names_in_, classifier.feature_importances_, strict=True)
    ]
    return {
        "model_name": "Random Forest Intrusion Detector (RF-IDS)",
        "algorithm": str(classifier),
        "tree_count": len(classifier.estimators_),
        "classes": encoder.classes_.tolist(),
        "features": sorted(features, key=lambda item: item["importance"], reverse=True),
        "source": "none",
        "sample_count": 0,
        "metrics": None,
        "confusion_matrix": [],
        "dataset": "No labeled flows supplied.",
    }


def _evaluate(classifier, encoder, handle: TextIO, source: str) -> dict:
    details = _model_details(classifier, encoder)
    flows = _read_flows(handle, details["classes"])
    data = flows.loc[:, classifier.feature_names_in_]
    start = perf_counter()
    predictions = classifier.predict(data)
    elapsed_ms = (perf_counter() - start) * 1000
    result = classification_metrics(flows["label"], encoder.inverse_transform(predictions), details["classes"])
    result["metrics"]["latency_ms"] = round(elapsed_ms / len(flows), 4)
    return {
        **details,
        **result,
        "dataset": f"{len(flows):,} labeled flows from the {'uploaded' if source == 'uploaded_csv' else 'configured'} CSV.",
        "source": source,
    }


@lru_cache(maxsize=1)
def _evaluate_file(classifier, encoder, path: Path, modified_ns: int, size: int) -> dict:
    # Cache only server-configured data. File size and modification time invalidate the entry.
    if not path.is_file() or size > MAX_CSV_BYTES:
        raise EvaluationDataError("Use a local evaluation CSV of at most 16 MiB.")
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return _evaluate(classifier, encoder, handle, "local_csv")


def model_evaluation(upload: bytes | None = None) -> dict | None:
    if (predict.clf is None or predict.le is None) and not predict.load_model():
        return None
    configured = os.getenv("SENTINELX_EVALUATION_CSV", "").strip()
    try:
        if upload is not None:
            with TextIOWrapper(BytesIO(upload), encoding="utf-8-sig", newline="") as handle:
                return _evaluate(predict.clf, predict.le, handle, "uploaded_csv")
        if configured:
            path = Path(configured)
            stat = path.stat()
            return _evaluate_file(predict.clf, predict.le, path, stat.st_mtime_ns, stat.st_size)
        return _model_details(predict.clf, predict.le)
    except EvaluationDataError:
        raise
    except (OSError, ValueError, KeyError, csv.Error) as exc:
        raise EvaluationDataError("Check the model and the UTF-8 evaluation CSV.") from exc
