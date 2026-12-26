// Writes src/version.ts from package.json, so the version a call names in its User-Agent is the one published.
import { readFileSync, writeFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
writeFileSync(
  new URL("../src/version.ts", import.meta.url),
  `// Written by scripts/write-version.mjs from package.json. Do not edit.\nexport const VERSION = ${JSON.stringify(version)};\n`,
);
