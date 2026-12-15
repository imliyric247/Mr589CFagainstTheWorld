#!/usr/bin/env node
// Supply-chain guard (Chōji scout, act-now 2026-12-14). Local and offline: reads files only.
// Checks: (1) lockfile vs known Shai-Hulud compromised packages, (2) .npmrc hardening,
// (3) AI-agent config / editor task / workflow files for hooks, (4) GitHub Actions pinned to SHAs,
// (5) Vite dev server exposure and patched version (CVE-2026-140097).
// Usage: node scripts/supply-chain-check.mjs   (exit 1 on any finding)
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = process.cwd();
const here = dirname(fileURLToPath(import.meta.url));
const findings = [];
const notes = [];
// Reviewed and accepted items live in security/supply-chain-allow.json: {"allow":[{"match":"<substring>","reason":"..."}]}
const allow = existsSync(join(root, "security/supply-chain-allow.json")) ? JSON.parse(readFileSync(join(root, "security/supply-chain-allow.json"), "utf8")).allow || [] : [];
const accepted = new Map();
const flag = (m) => {
  const a = allow.find((x) => m.includes(x.match));
  if (a) accepted.set(a.reason, (accepted.get(a.reason) || 0) + 1);
  else findings.push(m);
};
const read = (p) => readFileSync(join(root, p), "utf8");
const SKIP = new Set(["node_modules", ".git", "dist", "build"]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p.slice(root.length + 1));
  }
  return out;
}

// 1. Compromised packages (Shai-Hulud lists: Wiz + Datadog IOC repos)
const listPath = [join(here, "shai-hulud-compromised.json"), join(root, "security/shai-hulud-compromised.json")].find(existsSync);
const bad = listPath ? JSON.parse(readFileSync(listPath, "utf8")).packages : {};
const locks = existsSync(join(root, "package-lock.json")) ? ["package-lock.json"] : [];
if (existsSync(join(root, "package.json")) && !locks.length) flag("package.json has no committed package-lock.json (use npm ci with a lockfile)");
for (const lf of locks) {
  const lock = JSON.parse(read(lf));
  let n = 0;
  for (const [k, v] of Object.entries(lock.packages || {})) {
    const m = k.match(/node_modules\/((?:@[^/]+\/)?[^/]+)$/);
    if (!m || !v.version) continue;
    n++;
    if (bad[m[1]] && bad[m[1]].includes(v.version)) flag("COMPROMISED package in " + lf + ": " + m[1] + "@" + v.version);
  }
  notes.push(lf + ": " + n + " packages checked against " + Object.keys(bad).length + " known-bad names");
}

// 2. .npmrc hardening
if (existsSync(join(root, "package.json"))) {
  const npmrc = existsSync(join(root, ".npmrc")) ? read(".npmrc") : "";
  if (!/^\s*ignore-scripts\s*=\s*true/m.test(npmrc)) flag(".npmrc missing ignore-scripts=true");
  if (!/^\s*min-release-age\s*=\s*\d+/m.test(npmrc)) flag(".npmrc missing min-release-age cool-down");
}

// 3 + 4. Agent config, editor tasks, workflows
const files = walk(root);
for (const f of files) {
  if (/(^|\/)\.(claude|cursor|gemini|codex|windsurf|grok)\//.test(f) || /(^|\/)\.cursorrules$/.test(f) || /(^|\/)\.mcp\.json$/.test(f)) {
    flag("agent config present, review before opening with an agent: " + f);
  }
  if (/(^|\/)\.vscode\/tasks\.json$/.test(f)) {
    const t = read(f);
    if (/folderOpen/.test(t)) flag("VS Code task runs on folder open: " + f);
    else flag("VS Code tasks file present, review: " + f);
  }
  if (/(^|\/)\.vscode\/(settings|extensions)\.json$/.test(f)) notes.push("review " + f);
  if (/(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/.test(f)) {
    const t = read(f);
    t.split("\n").forEach((line, i) => {
      const m = line.match(/^\s*-?\s*uses:\s*([^\s#]+)/);
      if (m && !m[1].startsWith("./") && !m[1].startsWith("docker://") && !/@[0-9a-f]{40}$/.test(m[1])) flag(f + ":" + (i + 1) + " action not pinned to a full commit SHA: " + m[1]);
    });
    if (/pull_request_target/.test(t)) flag(f + " uses pull_request_target, review");
  }
}

// 5. Vite exposure + version
const FIX = { "6.4": 6, "7.3": 8, "8.1": 7, "8.2": 5, "8.3": 7 };
const MIN_MINOR = { 6: 4, 7: 3, 8: 1 };
function viteVulnerable(v) {
  const [a, b, c] = v.split(".").map((x) => parseInt(x, 10));
  const line = a + "." + b;
  if (line in FIX) return c < FIX[line];
  return b < (MIN_MINOR[a] ?? 0) || a < 6;
}
for (const f of files.filter((x) => /(^|\/)(package\.json|vite\.config\.[cm]?[jt]s)$/.test(x))) {
  read(f).split("\n").forEach((line, i) => {
    if (/--host\b|0\.0\.0\.0|host:\s*true/.test(line) && !/^\s*(\/\/|\*)/.test(line)) flag(f + ":" + (i + 1) + " Vite bound beyond localhost: " + line.trim().slice(0, 100));
  });
}
for (const lf of locks) {
  const lock = JSON.parse(read(lf));
  for (const [k, v] of Object.entries(lock.packages || {})) {
    if (/(^|\/)node_modules\/vite$/.test(k) && viteVulnerable(v.version)) flag(lf + ": vite@" + v.version + " is below the patched version (CVE-2026-140097)");
  }
}

for (const [r, n] of accepted) notes.push("ACCEPTED x" + n + ": " + r);
console.log(notes.map((n) => "  ok  " + n).join("\n"));
if (findings.length) {
  console.error("\nFINDINGS (" + findings.length + "):\n" + findings.map((f) => " - " + f).join("\n"));
  process.exit(1);
}
console.log("supply-chain check: no findings");
