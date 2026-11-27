// Compile src/tower.ts (TypeScript, strict) and inline it into src/page_template.html -> index.html.
// Usage: npm install && npm run build
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const tsc = require.resolve("typescript/bin/tsc");

// type-check + emit build/tower.js using tsconfig.json
execFileSync(process.execPath, [tsc, "-p", "tsconfig.json"], { stdio: "inherit" });

const js = readFileSync("build/tower.js", "utf8");
const page = readFileSync("src/page_template.html", "utf8");
if (!page.includes("/*__TOWER_JS__*/")) throw new Error("page_template.html is missing the /*__TOWER_JS__*/ marker");
writeFileSync("index.html", page.replace("/*__TOWER_JS__*/", js));
console.log("index.html rebuilt (" + js.length + " bytes of script)");
