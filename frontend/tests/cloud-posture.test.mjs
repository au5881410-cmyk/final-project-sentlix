import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

function loadSource(file) {
  const base = path.resolve(import.meta.dirname, "../src", file);
  const filename = fs.existsSync(base + ".ts") ? base + ".ts" : base + ".tsx";
  const component = new Module(filename);
  component.filename = filename;
  const resolve = Module.createRequire(filename);
  component.require = (name) => name.startsWith("@/") ? loadSource(name.slice(2)) : resolve(name);
  // Next.js reserves page exports. Expose the helpers only in this test module.
  const source = fs.readFileSync(filename, "utf8") + (file.endsWith("/page") ? "\nexport { ScanResults, filterFindings };" : "");
  component._compile(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, filename);
  return component.exports;
}

const { ScanResults, filterFindings } = loadSource("app/(dashboard)/cspm/page");
const counts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
const scan = {
  status: "complete", time: "2026-12-10T10:00:00Z", region: "us-west-2",
  checked: { "Bucket versioning": 3 }, errors: [], partial_findings: [],
  last_complete_at: "2026-12-10T10:00:00Z", last_complete_region: "us-west-2",
};
const finding = {
  rule_id: "S3_VERSIONING", finding: "Versioning disabled", resource: "example-bucket",
  severity: "LOW", evidence: "Status <Suspended>", recommendation: "Enable versioning.",
};

function render(overrides) {
  const data = { counts, findings: [], scan: null, score: null, ...overrides };
  return renderToStaticMarkup(React.createElement(ScanResults, {
    data, actions: { busy: false, resolving: null, onResolve() {} },
  }));
}

test("no scan and unavailable checks are distinct from a complete scan with zero findings", () => {
  assert.match(render({}), /Run an AWS scan/);
  const unavailable = render({ scan: {
    ...scan, status: "unavailable", last_complete_at: null, last_complete_region: null,
    errors: ["No credentials available."], checked: {},
  } });
  assert.match(unavailable, /Scan unavailable/);
  assert.match(unavailable, /No credentials available/);
  assert.doesNotMatch(unavailable, /\/100|recorded no policy findings|Scan complete/);
  const clean = render({ scan, score: 100 });
  assert.match(clean, /Scan complete/);
  assert.match(clean, /Bucket versioning/);
  assert.match(clean, />100<span/);
  assert.match(clean, /recorded no policy findings/);
  assert.doesNotMatch(clean, /Compliant|Auto-fix/);
});

test("partial evidence remains separate from the previous scan's score, region and resolution controls", () => {
  const html = render({
    scan: {
      ...scan, status: "partial", time: "2026-12-11T10:00:00Z", region: "eu-west-1",
      errors: ["Access denied for IAM"], partial_findings: [finding],
    },
    score: 98, counts: { ...counts, LOW: 1 },
    findings: [{ ...finding, resource: "previous-bucket", id: "1", status: "Open" }],
  });
  for (const text of [
    "Partial scan", "eu-west-1", "Access denied for IAM", "Partial scan findings", "example-bucket",
    "last complete scan", "us-west-2", "previous-bucket", "Enable versioning.", "Status &lt;Suspended&gt;",
    "Mark resolved in SentinelX for S3_VERSIONING on previous-bucket",
  ]) assert.ok(html.includes(text), text);
  assert.match(html, />98<span/);
  assert.doesNotMatch(html, /<Suspended>|Mark resolved in SentinelX for S3_VERSIONING on example-bucket/);
});

test("unverified records are read-only and receive no score", () => {
  const html = render({ findings: [{ ...finding, id: "legacy", status: "Open" }] });
  assert.match(html, /Unverified legacy records/);
  assert.doesNotMatch(html, /Mark resolved|\/100/);
});

test("a partial run with no findings and no previous complete scan cannot earn a score", () => {
  const html = render({ scan: {
    ...scan, status: "partial", last_complete_at: null, last_complete_region: null, errors: ["Access denied for IAM"],
  } });
  assert.match(html, /checks that finished recorded no findings/);
  assert.match(html, /No complete scan yet/);
  assert.doesNotMatch(html, /\/100|Scan complete|Mark resolved/);
});

test("the search covers evidence and recommendations and combines with status", () => {
  const open = { ...finding, id: "1", status: "Open" };
  const resolved = { ...finding, id: "2", status: "Resolved" };
  assert.deepEqual(filterFindings([open, resolved], " Suspended ", "Open"), [open]);
  assert.deepEqual(filterFindings([open, resolved], "ENABLE", "Resolved"), [resolved]);
  assert.deepEqual(filterFindings([finding], "versioning", "ALL"), [finding]);
  assert.deepEqual(filterFindings([open], "nonexistent rule", "ALL"), []);
});

test("findings are paginated and resolved records have no update button", () => {
  const findings = Array.from({ length: 11 }, (_, index) => ({
    ...finding, resource: `bucket-${index}`, id: String(index), status: "Resolved",
  }));
  const html = render({ scan, score: 100, findings });
  assert.match(html, /Page 1 of 2/);
  assert.match(html, /bucket-9/);
  assert.match(html, /Filter policy findings by status/);
  assert.doesNotMatch(html, /bucket-10|Mark resolved/);
});
