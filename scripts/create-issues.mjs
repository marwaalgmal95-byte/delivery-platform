// Creates labels + issues on GitHub via the REST API. Usage: node scripts/create-issues.mjs <owner/repo>
// Requires the GitHub CLI (`gh auth login`).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const repo = process.argv[2];
if (!repo) { console.error('Usage: node scripts/create-issues.mjs <owner/repo>'); process.exit(1); }
const issues = JSON.parse(readFileSync(new URL('./issues.json', import.meta.url)));
const api = (path, payload) => JSON.parse(execFileSync('gh', ['api', '-X', 'POST', path, '--input', '-'], {
  input: JSON.stringify(payload), stdio: ['pipe', 'pipe', 'pipe'],
}).toString());

const colors = ['0e8a16', '1d76db', 'd93f0b', '5319e7', 'fbca04', 'b60205', '006b75', 'c5def5', 'bfd4f2', 'f9d0c4'];
[...new Set(issues.flatMap((i) => i.labels))].forEach((name, n) => {
  try { api(`repos/${repo}/labels`, { name, color: colors[n % colors.length] }); } catch { /* exists */ }
});
for (const i of issues) {
  const r = api(`repos/${repo}/issues`, { title: i.title, body: i.body, labels: i.labels });
  console.log(`#${r.number} ${r.title}`);
}
