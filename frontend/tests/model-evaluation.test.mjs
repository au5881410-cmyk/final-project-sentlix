import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

function loadSource(file) {
  const filename = path.resolve(import.meta.dirname, "../src", file);
  const component = new Module(filename);
  component.filename = filename;
  const resolve = Module.createRequire(filename);
  component.require = name => name === "@/lib/api" ? loadSource("lib/api.ts") : resolve(name);
  component._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, filename);
  return component.exports;
}

const { ModelEvaluation, readEvaluation } = loadSource("app/(dashboard)/threats/ModelEvaluation.tsx");
const detector = {
  model_name: "Random Forest Intrusion Detector", tree_count: 72, classes: ["Normal", "DoS"],
  features: [{ name: "duration", importance: 38.4, description: "Flow duration" }],
  source: "none", sample_count: 0, metrics: null, confusion_matrix: [],
};
const result = {
  ...detector, source: "uploaded_csv", sample_count: 2,
  metrics: {
    accuracy: 0, precision: 0, recall: 0, f1_score: 0, latency_ms: 0.0234, false_alarms: 0,
    benign_flows: 0, missed_attacks: 2, attack_flows: 2,
  },
  confusion_matrix: [
    { actual: "Normal", predicted: { Normal: 0, DoS: 0 } },
    { actual: "DoS", predicted: { Normal: 2, DoS: 0 } },
  ],
};

async function render(data) {
  const model = await readEvaluation(Response.json(data));
  return renderToStaticMarkup(React.createElement(ModelEvaluation, { model, error: "" }));
}

test("unmeasured detector shows actual model details, explanation and an evaluation action", async () => {
  const html = await render(detector);
  assert.match(html, /Random Forest Intrusion Detector[\s\S]*trained on generated flows[\s\S]*Accuracy hasn’t been measured[\s\S]*Evaluate CSV/);
  assert.match(html, />72</);
  assert.match(html, /38.4%/);
  assert.doesNotMatch(html, />100%|synthetic|Macro F1|Classification results|v1\.0\.4/);
});

test("a measured zero, missing class and missed attacks remain distinct", async () => {
  const html = await render(result);
  assert.match(html, /0 of 2 flows in the uploaded CSV/);
  assert.match(html, />0%<\/dd>/);
  assert.match(html, /No benign flows in this sample/);
  assert.match(html, /2 of 2 attack flows/);
  assert.match(html, /0\.0234 ms/);
  assert.match(html, /Clear upload results/);
  const local = await render({ ...result, source: "local_csv" });
  assert.match(local, /server CSV/);
  assert.doesNotMatch(local, /Clear upload results/);
});

test("inconsistent, generated and failed evaluations cannot populate the scores", async () => {
  for (const data of [
    { ...result, source: "synthetic" },
    { ...result, sample_count: 3 },
    { ...result, metrics: { ...result.metrics, accuracy: 100 } },
    { ...result, metrics: { ...result.metrics, missed_attacks: 0 } },
    { ...result, confusion_matrix: [] },
    { ...result, metrics: null },
  ]) await assert.rejects(readEvaluation(Response.json(data)));
  await assert.rejects(readEvaluation(Response.json({ detail: "Invalid CSV" }, { status: 422 })), /Invalid CSV/);
});
