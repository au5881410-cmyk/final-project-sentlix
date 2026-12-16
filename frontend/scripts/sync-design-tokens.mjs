import { readFileSync, writeFileSync } from "node:fs";

const source = new URL("../../design-system/cybershield-ai/tokens.css", import.meta.url);
const output = new URL("../src/app/design-tokens.css", import.meta.url);
const tokens = readFileSync(source, "utf8").replaceAll(/:root\s*\{/g, "@theme static {");
const stylesheet = `/* Bundled from design-system/cybershield-ai/tokens.css by npm run tokens:sync. */\n${tokens}`;

if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8") !== stylesheet) {
    console.error("Frontend design tokens are out of date. Run npm run tokens:sync from frontend.");
    process.exitCode = 1;
  }
} else {
  writeFileSync(output, stylesheet);
}
