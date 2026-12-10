#!/usr/bin/env node
// Computes the next release version from the squash-merged commit subjects since the last tag.
//
// Usage: next-version.mjs <current-version> < subjects.txt
// Prints one line, "<version>" or "none", and exits 2 when a breaking change needs a manual release.
//
// Rules (conventional commits, as enforced by the PR title lint):
//   breaking change (type! or BREAKING CHANGE)  -> no automatic release; release manually
//   feat                                        -> minor
//   fix, perf, revert, fix(deps)                -> patch
//   chore, ci, docs, test, build, refactor, style -> nothing
//   anything else (for example GitHub's "Merge commit from fork" for security advisories) -> patch,
//   so an unrecognized change is released rather than silently held back.

import { readFileSync } from 'node:fs';

const NO_RELEASE = new Set(['chore', 'ci', 'docs', 'test', 'build', 'refactor', 'style']);
const PATCH = new Set(['fix', 'perf', 'revert']);

export function classify(subject) {
  const m = /^(\w+)(\([^)]*\))?(!)?:\s/.exec(subject);
  if (!m) return 'patch';
  const [, type, , bang] = m;
  if (bang) return 'breaking';
  if (type === 'feat') return 'minor';
  if (PATCH.has(type)) return 'patch';
  if (NO_RELEASE.has(type)) return 'none';
  return 'patch';
}

export function nextVersion(current, subjects) {
  const levels = subjects.filter((s) => s.trim() !== '').map(classify);
  if (levels.includes('breaking')) return 'breaking';
  const [major, minor, patch] = current.replace(/^v/, '').split('.').map(Number);
  if (levels.includes('minor')) return `${major}.${minor + 1}.0`;
  if (levels.includes('patch')) return `${major}.${minor}.${patch + 1}`;
  return 'none';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const current = process.argv[2];
  if (!/^v?\d+\.\d+\.\d+$/.test(current ?? '')) {
    console.error(`usage: next-version.mjs <current-version> < subjects.txt (got ${current})`);
    process.exit(1);
  }
  const input = readFileSync(0, 'utf8');
  // Squash merges put BREAKING CHANGE in the body; the workflow passes full messages separated by NUL.
  // git log puts a newline between commits, so each message after the first starts with one.
  const messages = input
    .split('\0')
    .map((msg) => msg.replace(/^\n+/, ''))
    .filter((msg) => msg.trim() !== '');
  const breakingBody = messages.some((msg) => /^BREAKING[ -]CHANGE:/m.test(msg));
  const subjects = messages.map((msg) => msg.split('\n')[0]);
  const result = breakingBody ? 'breaking' : nextVersion(current, subjects);
  console.log(result);
  if (result === 'breaking') process.exit(2);
}
