import { useRef, useState, type FormEvent } from "react";
import { Activity, ChevronDown, Cpu, Download, FileUp, RefreshCw, X } from "lucide-react";
import { API_URL, apiFetch } from "@/lib/api";

interface Metrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  latency_ms: number;
  false_alarms: number;
  benign_flows: number;
  missed_attacks: number;
  attack_flows: number;
}

export interface ThreatModelTelemetry {
  model_name: string;
  tree_count: number;
  source: "none" | "local_csv" | "uploaded_csv";
  metrics: Metrics | null;
  features: { name: string; importance: number; description: string }[];
  sample_count: number;
  classes: string[];
  confusion_matrix: { actual: string; predicted: Record<string, number> }[];
}

const csvHeader = "packet_size,duration,failed_logins,unique_ports_accessed,bytes_sent,label";

export function flowCount(count: number, kind = "") {
  return `${count.toLocaleString()} ${kind ? kind + " " : ""}${count === 1 ? "flow" : "flows"}`;
}

export async function readEvaluation(response: Response): Promise<ThreatModelTelemetry> {
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(typeof data?.detail === "string" ? data.detail : "Could not load the model evaluation.");
  }
  const model: ThreatModelTelemetry = data;
  if (!model?.model_name || !Array.isArray(model.classes) || !model.classes.length ||
      !Array.isArray(model.features) || !model.features.length || !Number.isInteger(model.tree_count) ||
      model.tree_count <= 0 || !Array.isArray(model.confusion_matrix) ||
      !model.features.every(f => f?.name && Number.isFinite(f.importance) && f.importance >= 0 && f.importance <= 100)) {
    throw new Error("Model information is incomplete. Check the backend version.");
  }
  if (model.source === "none" && model.metrics === null && model.sample_count === 0 && !model.confusion_matrix.length) return model;

  const m = model.metrics;
  if (!["local_csv", "uploaded_csv"].includes(model.source) || !m ||
      !Number.isInteger(model.sample_count) || model.sample_count < 1 ||
      ![m.accuracy, m.precision, m.recall, m.f1_score].every(v => Number.isFinite(v) && v >= 0 && v <= 100) ||
      !Number.isFinite(m.latency_ms) || m.latency_ms < 0 ||
      ![m.false_alarms, m.benign_flows, m.missed_attacks, m.attack_flows].every(v => Number.isInteger(v) && v >= 0) ||
      m.benign_flows + m.attack_flows !== model.sample_count || m.false_alarms > m.benign_flows || m.missed_attacks > m.attack_flows ||
      model.confusion_matrix.length !== model.classes.length ||
      !model.confusion_matrix.every((row, i) => row?.actual === model.classes[i] &&
        model.classes.every(label => Number.isInteger(row.predicted?.[label]) && row.predicted[label] >= 0))) {
    throw new Error("The detector returned incomplete evaluation results.");
  }
  const classTotals = model.confusion_matrix.map(row =>
    model.classes.reduce((count, label) => count + row.predicted[label], 0));
  const total = classTotals.reduce((sum, count) => sum + count, 0);
  const normal = model.classes.indexOf("Normal");
  const missed = model.confusion_matrix.reduce((sum, row) =>
    row.actual === "Normal" ? sum : sum + row.predicted.Normal, 0);
  if (total !== model.sample_count || Math.abs(correctPredictions(model) / total * 100 - m.accuracy) > 0.00501 ||
      classTotals[normal] !== m.benign_flows || missed !== m.missed_attacks ||
      m.benign_flows - model.confusion_matrix[normal].predicted.Normal !== m.false_alarms) {
    throw new Error("The evaluation scores do not match the classification counts.");
  }
  return model;
}

function correctPredictions(model: ThreatModelTelemetry) {
  return model.confusion_matrix.reduce((sum, row) => sum + row.predicted[row.actual], 0);
}

function CsvEvaluation({ onEvaluated }: { onEvaluated: (result: ThreatModelTelemetry) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("flows");
    if (!(file instanceof File) || !file.size || file.size > 16 * 1024 * 1024) {
      setError("Choose a nonempty CSV file up to 16 MiB.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await apiFetch(`${API_URL}/api/threats/model/evaluate`, {
        method: "POST", headers: { "Content-Type": "text/csv" }, body: file,
      });
      const result = await readEvaluation(response);
      if (result.source !== "uploaded_csv") throw new Error("No evaluation returned for this file.");
      onEvaluated(result);
      dialog.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not evaluate the file.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" className="ds-button ds-button-primary" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        <FileUp className="size-4" aria-hidden="true" />Evaluate CSV
      </button>
      <dialog ref={dialog} className="ds-modal w-[min(100%-2rem,36rem)] p-5 sm:p-6" aria-labelledby="csv-title"
        onCancel={event => { if (pending) event.preventDefault(); }}
        onClose={() => { dialog.current?.querySelector("form")?.reset(); setError(""); }}>
        <form onSubmit={submit} className="space-y-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <h3 id="csv-title" className="text-xl font-bold">Evaluate labeled flows</h3>
            <button type="button" aria-label="Close evaluation" disabled={pending} onClick={() => dialog.current?.close()}
              className="grid size-10 place-items-center rounded-lg hover:bg-muted">
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <p className="leading-6 text-muted-foreground">
            Use independently labeled flows. The server compares each prediction with the label you provide.
            It processes the file in memory and returns only aggregate results.
          </p>
          <div className="space-y-2 rounded-lg border border-border bg-background p-3 text-xs leading-5">
            <code className="wrap-anywhere">{csvHeader.split(",").map((column, i) => (
              <span key={column}>{i > 0 && <>,<wbr /></>}{column}</span>
            ))}</code>
            <p>Use bytes, seconds and whole counts. Labels can be Normal, Port Scan, Brute Force or DoS.</p>
            <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvHeader + "\n")}`}
              download="detector-flows.csv" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
              <Download className="size-4" aria-hidden="true" />Download CSV header
            </a>
          </div>
          <label className="block font-semibold">
            Labeled CSV
            <input required type="file" name="flows" accept=".csv,text/csv" aria-describedby="csv-limits" disabled={pending}
              onChange={() => setError("")}
              className="mt-2 block w-full rounded-lg border border-border p-2 font-normal file:mr-3 file:cursor-pointer file:rounded-md file:bg-muted file:px-3 file:py-2 file:font-semibold" />
          </label>
          <p id="csv-limits" className="text-xs text-muted-foreground">UTF-8, up to 16 MiB and 100,000 rows. Results last until you leave this page.</p>
          {error && <p role="alert" className="text-critical-foreground">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={pending} onClick={() => dialog.current?.close()} className="ds-button ds-button-quiet">Cancel</button>
            <button type="submit" disabled={pending} className="ds-button ds-button-primary">
              {pending ? "Evaluating…" : "Run evaluation"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function ModelEvaluation({ model, error, onEvaluated, onClear, onRetry }: {
  model: ThreatModelTelemetry | null;
  error: string;
  onEvaluated: (result: ThreatModelTelemetry) => void;
  onClear: () => void;
  onRetry: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const metrics = model?.metrics;
  const sample = model?.source === "uploaded_csv" ? "uploaded CSV" : "server CSV";

  return (
    <section aria-labelledby="threat-model-name" className="ds-panel @container flex flex-col gap-5 p-4 sm:p-6">
      <header className="flex flex-col items-start gap-3">
        <h2 id="threat-model-name" className="flex items-center gap-3 text-xl font-extrabold tracking-tight text-balance @min-[36rem]:text-2xl">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Cpu className="size-5" aria-hidden="true" />
          </span>
          {model?.model_name ?? "Intrusion detector"}
        </h2>
        {error ? (
          <p role="alert" className="text-sm text-critical-foreground">{error}</p>
        ) : (
          <p role="status" className="max-w-[80ch] text-sm leading-6 text-muted-foreground">
            {!model ? "Loading detector…" : metrics
              ? `The detector correctly classified ${correctPredictions(model).toLocaleString()} of ${flowCount(model.sample_count)} in the ${sample}. These scores apply to this sample only.`
              : "The bundled detector was trained on generated flows. Accuracy hasn’t been measured on your traffic. Evaluate a labeled CSV to check for false alarms and missed attacks."}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {(model || error) && <CsvEvaluation onEvaluated={result => { onEvaluated(result); setExpanded(true); }} />}
          {model && (
            <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded}
              aria-controls="threat-model-details" className="ds-button ds-button-quiet">
              {expanded ? "Hide details" : "Show details"}
              <ChevronDown aria-hidden="true" className={`size-4 ${expanded ? "rotate-180" : ""}`} />
            </button>
          )}
          {model?.source === "uploaded_csv" && (
            <button type="button" onClick={onClear} className="ds-button ds-button-quiet">Clear upload results</button>
          )}
          {error && <button type="button" onClick={onRetry} className="ds-button ds-button-quiet">
            <RefreshCw aria-hidden="true" className="size-4" />Retry
          </button>}
        </div>
      </header>
      {metrics && (
        <dl className="grid divide-y divide-border rounded-lg border border-border bg-background @min-[40rem]:grid-cols-5 @min-[40rem]:divide-x @min-[40rem]:divide-y-0">
          {[
            { label: "Accuracy", value: `${metrics.accuracy}%` },
            { label: "Macro precision", value: `${metrics.precision}%` },
            { label: "Macro recall", value: `${metrics.recall}%` },
            { label: "Macro F1", value: `${metrics.f1_score}%` },
            { label: "Avg. per flow", value: `${metrics.latency_ms} ms` },
          ].map(({ label, value }) => (
            <div key={label} className="flex items-center justify-between gap-1 px-3 py-2 @min-[40rem]:flex-col @min-[40rem]:items-start @min-[40rem]:py-3 @min-[52rem]:px-4">
              <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
              <dd className="text-sm font-bold text-foreground tabular-nums @min-[40rem]:text-base">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {model && (
        <div id="threat-model-details" className={expanded ? "grid min-w-0 grid-cols-1 gap-6 border-t border-border pt-5 @min-[52rem]:grid-cols-2" : "hidden"}>
          <div className="min-w-0 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-indigo-600" />
              Feature importance
            </h3>
            <div className="space-y-2.5">
              {model.features.map((feat) => (
                <div key={feat.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-foreground wrap-anywhere">{feat.name}</span>
                    <span className="font-mono font-bold text-indigo-700">{feat.importance}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-200"
                      style={{ width: `${Math.min(100, feat.importance)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">{feat.description}</p>
                </div>
              ))}
            </div>
          </div>

          {metrics ? (
            <div className="min-w-0 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Classification results · {flowCount(model.sample_count)}
              </h3>
              <dl className="grid gap-2 text-xs sm:grid-cols-2">
                <div className="rounded-lg bg-muted p-3">
                  <dt className="font-semibold">False alarms</dt>
                  <dd className="mt-1 text-muted-foreground tabular-nums">
                    {metrics.benign_flows
                      ? `${metrics.false_alarms.toLocaleString()} of ${flowCount(metrics.benign_flows, "benign")}`
                      : "No benign flows in this sample"}
                  </dd>
                </div>
                <div className="rounded-lg bg-muted p-3">
                  <dt className="font-semibold">Missed attacks</dt>
                  <dd className="mt-1 text-muted-foreground tabular-nums">
                    {metrics.attack_flows
                      ? `${metrics.missed_attacks.toLocaleString()} of ${flowCount(metrics.attack_flows, "attack")}`
                      : "No attack flows in this sample"}
                  </dd>
                </div>
              </dl>
              <div className="overflow-x-auto border border-border rounded-xl bg-card">
                <table className="w-full text-xs text-left" aria-label="Actual classes by row and predicted classes by column">
                  <thead className="bg-background text-[11px] uppercase text-muted-foreground border-b border-border">
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">Actual / predicted</th>
                      {model.classes.map((label) => (
                        <th key={label} scope="col" className="px-3.5 py-2.5 font-semibold text-right">{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {model.confusion_matrix.map((row) => (
                      <tr key={row.actual} className="hover:bg-background/70">
                        <th scope="row" className="px-3.5 py-2.5 font-semibold text-foreground">{row.actual}</th>
                        {model.classes.map((label) => (
                          <td key={label} className={`px-3.5 py-2.5 font-mono text-right tabular-nums ${
                            label === row.actual ? "bg-success/5 text-success-foreground font-bold"
                              : row.predicted[label] ? "text-critical-foreground font-bold" : "text-muted-foreground"
                          }`}>
                            {row.predicted[label]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="min-w-0 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Model details</h3>
              <dl className="divide-y divide-border text-sm">
                <div className="flex justify-between gap-2 pb-3">
                  <dt>Decision trees</dt>
                  <dd className="font-bold tabular-nums">{model.tree_count.toLocaleString()}</dd>
                </div>
                <div className="flex justify-between gap-2 py-3">
                  <dt>Input features</dt>
                  <dd className="font-bold tabular-nums">{model.features.length}</dd>
                </div>
                <div className="space-y-2 pt-3">
                  <dt>Prediction classes</dt>
                  <dd className="flex flex-wrap gap-2">
                    {model.classes.map(label => <span key={label} className="rounded-md bg-muted px-2.5 py-1 text-xs font-semibold">{label}</span>)}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
