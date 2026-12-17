const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const test = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

function loadSource(source) {
  const filename = path.resolve(__dirname, "../src", source);
  const component = new Module(filename, module);
  component.filename = filename;
  component.paths = Module._nodeModulePaths(path.dirname(filename));
  component._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, filename);
  return component.exports;
}

const { searchDestinations, destinations, initials } = loadSource("components/layout/navigation.ts");
const { SecuritySummary, ActivityDetails } = loadSource("app/(dashboard)/overview/SecuritySummary.tsx");

test("workspace search includes every destination once and accepts everyday language", () => {
  assert.equal(searchDestinations("  ").length, new Set(destinations.map(item => item.href)).size);
  for (const [query, href] of [
    ["  ProFile ", "/settings"],
    ["cloud settings", "/settings?section=integrations"],
    ["webhook", "/settings?section=api"],
    ["AI provider", "/settings?section=ai"],
    ["history", "/audit-logs"],
    ["CSPM", "/cspm"],
    ["DevSecOps", "/devsecops"],
  ]) {
    assert.ok(searchDestinations(query).some(item => item.href === href), query);
  }
  assert.deepEqual(searchDestinations("definitely-missing"), []);
});

test("account initials use the first and last name or a single name", () => {
  assert.equal(initials(" Alex  M.   Morgan "), "AM");
  assert.equal(initials("alex"), "AL");
  assert.equal(initials(""), "");
});

const data = {
  stats: { threats: 27, critical: 9, open_critical: 3, risk_score: 54, cloud_security_score: 78 },
  threat_distribution: [],
  risk_trend: [{ date: "2026-12-01", score: 50 }],
};

function render(component, overrides = {}) {
  return renderToStaticMarkup(React.createElement(component, { data: { ...data, ...overrides } }));
}

test("overview distinguishes missing activity from zero counts and links critical threats to their filter", () => {
  const html = render(SecuritySummary);
  assert.match(html, /3 still open/);
  assert.match(html, /href="\/threats\?severity=CRITICAL#detected-threats"/);
  assert.match(html, /Daily activity is unavailable/);
  const empty = render(SecuritySummary, { timeline: [{ total: 0 }] });
  assert.match(empty, /No threats recorded during this period/);
  assert.doesNotMatch(empty, /Daily activity is unavailable/);
});

test("system details show unavailable values without sample measurements and preserve zero readings", () => {
  const html = render(ActivityDetails);
  assert.match(html, /Unavailable/);
  assert.doesNotMatch(html, /18\.4%|42\.1%|12\.3 ms/);
  const measured = render(ActivityDetails, { system: { cpu_usage: 0, memory_usage: 27, api_latency: 37 } });
  assert.match(measured, />0%</);
  assert.match(measured, />27%</);
  assert.match(measured, />37 ms</);
});

test("cloud score distinguishes an empty complete scan from missing coverage", () => {
  const complete = {
    last_scan: "2026-12-16", total: 0, open: 0, resolved: 0, scan_status: "complete",
  };
  const stats = { ...data.stats, cloud_security_score: 100 };
  assert.match(render(SecuritySummary, { stats, cspm: complete }), /100%/);
  assert.match(render(SecuritySummary, { stats, cspm: { ...complete, scan_status: "partial" } }), /Last complete scan/);
  const unscanned = render(SecuritySummary, { stats: { ...stats, cloud_security_score: null } });
  assert.match(unscanned, /No complete scan/);
  assert.doesNotMatch(unscanned, /null%/);
});
