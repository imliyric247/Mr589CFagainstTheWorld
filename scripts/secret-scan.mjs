#!/usr/bin/env node
// Secret scan (security layers 2026-12-14). Scans git-tracked files for
// credential patterns. Prints file:line, rule and the last 4 chars only.
// Exit 1 when a finding is not listed in .secret-scan-allow (one "file:rule" per line).
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, statSync } from "node:fs";

const RULES = [
  ["private-key", /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/g],
  ["aws-access-key", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g],
  ["github-token", /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/g],
  ["stripe-secret", /\b(?:sk|rk)_live_[A-Za-z0-9]{20,}\b/g],
  ["google-api-key", /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ["slack-token", /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g],
  ["openai-key", /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/g],
  ["anthropic-key", /\bsk-ant-[A-Za-z0-9_-]{30,}\b/g],
  ["xai-key", /\bxai-[A-Za-z0-9]{40,}\b/g],
  ["twilio-key", /\bSK[0-9a-f]{32}\b/g],
  ["jwt", /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\b/g],
  ["generic-assignment", /\b(?:api[_-]?key|secret|token|password|passwd|private[_-]?key)["']?\s*[:=]\s*["']([A-Za-z0-9_/+=-]{24,})["']/gi],
];
const SKIP = /(^|\/)(node_modules|\.vercel|dist|build)\/|package-lock\.json$|\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|woff2?|ttf|mp[34]|wav|bundle)$/i;
const root = process.argv[2] || ".";
const files = execFileSync("git", ["-C", root, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean);
const allowFile = root + "/.secret-scan-allow";
const allow = new Set(existsSync(allowFile) ? readFileSync(allowFile, "utf8").split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith("#")) : []);
let bad = 0, total = 0;
for (const f of files) {
  if (SKIP.test(f)) continue;
  const p = root + "/" + f;
  let txt;
  try { if (statSync(p).size > 2_000_000) continue; txt = readFileSync(p, "utf8"); } catch (err) { void err; continue; }
  if (txt.includes("\0")) continue;
  const lines = txt.split("\n");
  lines.forEach((line, i) => {
    for (const [rule, re] of RULES) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(line))) {
        const v = (m[1] || m[0]).trim();
        if (/^(x+|\*+|your|example|changeme|placeholder)/i.test(v) || /process\.env|import\.meta/.test(line)) continue;
        total++;
        const allowed = allow.has(f + ":" + rule);
        if (!allowed) bad++;
        console.log((allowed ? "ALLOWED " : "FINDING ") + f + ":" + (i + 1) + " " + rule + " ...." + v.slice(-4));
      }
    }
  });
}
console.log("secret-scan: " + files.length + " files, " + total + " findings, " + bad + " not allowed");
process.exit(bad ? 1 : 0);
