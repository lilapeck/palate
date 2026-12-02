'use strict';
// Which code produced a result file: the git commit and whether uncommitted changes were present.
// Saved in every new live result so each result can be tied back to a commit. Never includes keys.
const { execFileSync } = require('child_process');

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim();
}

function provenance() {
  try {
    return { commit: git(['rev-parse', '--short', 'HEAD']), dirty: git(['status', '--porcelain', '--', '.', ':!results']).length > 0 };
  } catch {
    return { commit: 'unknown', dirty: null };
  }
}

module.exports = { provenance };
