// Creates labels + issues on GitHub. Usage: node scripts/create-issues.mjs <owner/repo>
// Requires the GitHub CLI (`gh auth login`).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const repo = process.argv[2];
if (!repo) { console.error('Usage: node scripts/create-issues.mjs <owner/repo>'); process.exit(1); }
const issues = JSON.parse(readFileSync(new URL('./issues.json', import.meta.url)));
const gh = (...args) => execFileSync('gh', args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();

for (const label of new Set(issues.flatMap((i) => i.labels))) {
  try { gh('label', 'create', label, '--repo', repo, '--force'); } catch { /* ignore */ }
}
for (const i of issues) {
  const args = ['issue', 'create', '--repo', repo, '--title', i.title, '--body', i.body];
  i.labels.forEach((l) => args.push('--label', l));
  console.log(gh(...args));
}
