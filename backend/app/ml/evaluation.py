"""Offline evaluation of the loaded detector. Only aggregate results leave this module."""

import csv
import os
from functools import lru_cache
from pathlib import Path
from time import perf_counter

import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support

from app.ml import predict
from app.ml.train import generate_synthetic_data

FEATURES = {
    "bytes_sent": "Total bytes sent during the flow",
    "packet_size": "Packet size in bytes",
    "failed_logins": "Failed login count",
    "unique_ports_accessed": "Number of distinct ports accessed",
    "duration": "Flow duration in seconds",
}


class EvaluationDataError(ValueError):
    """A configured dataset could not be evaluated safely."""


def _read_flows(path: Path, labels: list[str]) -> pd.DataFrame:
    # Only open a local file. Avoid URL and compression inference from filenames.
    if not path.is_file() or path.stat().st_size > 16 * 1024 * 1024:
        raise EvaluationDataError("Use a local evaluation CSV of at most 16 MiB.")
    with path.open(encoding="utf-8-sig", newline="") as handle:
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
            "accuracy": round(100 * accuracy_score(actual, predicted), 2),
            "precision": round(100 * precision, 2),
            "recall": round(100 * recall, 2),
            "f1_score": round(100 * f1, 2),
            "false_alarms": normal["predicted_attack"],
            "benign_flows": total_benign,
            "missed_attacks": sum(row["predicted_normal"] for row in rows if row["actual"] != "Normal"),
            "attack_flows": len(actual) - total_benign,
        },
        "confusion_matrix": rows,
    }


@lru_cache(maxsize=1)
def _evaluate(classifier, encoder, source: tuple[Path, int, int] | None) -> dict:
    labels = encoder.classes_.tolist()
    if source:
        flows = _read_flows(source[0], labels)
        dataset = f"{len(flows):,} labeled flows from the configured local CSV. Results apply to this sample."
    else:
        # The training generator uses seed 42. Keep this evaluation independent.
        flows = generate_synthetic_data(samples=2000, seed=2026)
        dataset = f"{len(flows):,} synthetic flows from the training generator with a separate seed. Production accuracy is unknown."
    data = flows.loc[:, classifier.feature_names_in_]
    start = perf_counter()
    predictions = classifier.predict(data)
    elapsed_ms = (perf_counter() - start) * 1000
    result = classification_metrics(flows["label"], encoder.inverse_transform(predictions), labels)
    result["metrics"]["latency_ms"] = round(elapsed_ms / len(flows), 4)
    features = [
        {"name": name, "importance": round(float(weight) * 100, 2), "description": FEATURES[name]}
        for name, weight in zip(classifier.feature_names_in_, classifier.feature_importances_, strict=True)
    ]
    return {
        **result,
        "model_name": "Random Forest Intrusion Detector (RF-IDS)",
        "version": "1.0.4",
        "status": "ACTIVE",
        "algorithm": str(classifier),
        "features": sorted(features, key=lambda item: item["importance"], reverse=True),
        "dataset": dataset,
        "source": "local_csv" if source else "synthetic",
    }


def model_evaluation() -> dict | None:
    if (predict.clf is None or predict.le is None) and not predict.load_model():
        return None
    configured = os.getenv("SENTINELX_EVALUATION_CSV", "").strip()
    try:
        source = None
        if configured:
            path = Path(configured)
            stat = path.stat()
            source = (path, stat.st_mtime_ns, stat.st_size)
        return _evaluate(predict.clf, predict.le, source)
    except EvaluationDataError:
        raise
    except (OSError, ValueError, KeyError, csv.Error) as exc:
        raise EvaluationDataError("Check the detector and the configured evaluation data.") from exc
