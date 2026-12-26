#!/usr/bin/env node
// ============================================================================
// Harness telemetry - records what a build spends time on, and finds waste
//
// Self-contained on purpose (Node 20+, no dependencies): it is copied to
// ~/.claude/harness/ next to the slash commands and runs in any project.
//
//   start <activity> [--flags]          begin timing, prints an id
//   end <id> [--flags]                  finish timing
//   run <activity> [--flags] -- <cmd>   time a command, keeps its exit code
//   note <id> [--flags]                 correct or add facts to an event
//   defect --found-by <who> [--flags]   a problem that got past the checks
//   check-unchanged <activity> [--flags]  has this check passed on this exact code?
//   analyze [--json]                    metrics and recommendations
//   decide <rec-id> approved|rejected [--reason "..."]
//
// Events are appended to .harness/analytics/events.jsonl. Commands are stored
// only as a hash, because command lines can contain secrets.
// ============================================================================

import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ACTIVITIES = ['requirement', 'wave', 'test', 'review', 'security', 'build', 'lint', 'deploy', 'ci', 'wait'];
const CHECKS = ['test', 'review', 'security', 'build', 'lint', 'deploy', 'ci'];
const NUMERIC = ['wave', 'findings', 'lines', 'files', 'attempts', 'tests', 'failed'];
const BOOLEAN = ['sensitive', 'flaky'];
const TEXT = ['req', 'stage', 'scope', 'name', 'result', 'kind', 'found-by', 'reason'];
const ENUMS = {
  stage: ['requirement', 'wave', 'deploy', 'quality'],
  scope: ['full', 'affected'],
  result: ['pass', 'fail', 'skipped'],
  kind: ['routine', 'guardrail', 'question'],
  'found-by': ['test', 'review', 'security', 'ci', 'user', 'production'],
};

/** Runs needed before a pattern counts as evidence. */
export const MIN_RUNS = 8;
/** Largest change that may ever be treated as small. */
export const MAX_SMALL_LINES = 200;
/** A check has to cost at least this share of build time to be worth changing. */
const MIN_SHARE = 0.05;
/** New runs needed before a rejected recommendation is raised again. */
const RUNS_BEFORE_ASKING_AGAIN = 20;

const GENERATED = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|poetry\.lock|uv\.lock|Cargo\.lock|go\.sum|composer\.lock|Gemfile\.lock)$|(^|\/)(dist|build|node_modules)\//;

// ----------------------------------------------------------------------------
// Input
// ----------------------------------------------------------------------------

export function parseFlags(args) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('--')) {
      positional.push(args[i]);
      continue;
    }
    const key = args[i].slice(2);
    if (BOOLEAN.includes(key) || key === 'json') {
      flags[key] = true;
      continue;
    }
    const value = args[++i];
    if (value === undefined || value.startsWith('--')) throw new Error(`--${key} needs a value`);
    if (NUMERIC.includes(key)) {
      const number = Number(value);
      if (!Number.isInteger(number) || number < 0) throw new Error(`--${key} must be a whole number, got "${value}"`);
      flags[key] = number;
    } else if (TEXT.includes(key)) {
      if (ENUMS[key] && !ENUMS[key].includes(value)) {
        throw new Error(`--${key} must be one of: ${ENUMS[key].join(', ')}`);
      }
      flags[key] = value;
    } else {
      throw new Error(`Unknown option --${key}`);
    }
  }
  return { flags, positional };
}

function findRoot(start = process.cwd()) {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.harness'))) return dir;
    if (dirname(dir) === dir) throw new Error('No .harness directory found. Run /harness-01-init first.');
  }
}

/**
 * Reads nested scalar settings from config.yaml. Lists are ignored: only the
 * `checks` and `automation` settings are needed, and they are plain values.
 */
export function parseSettings(yaml) {
  const settings = {};
  const parents = [];
  for (const line of yaml.split(/\r?\n/)) {
    const match = /^(\s*)([\w-]+):\s*(.*)$/.exec(line);
    if (!match) continue;
    const indent = match[1].length;
    while (parents.length && parents[parents.length - 1].indent >= indent) parents.pop();
    const path = [...parents.map(p => p.key), match[2]].join('.');
    const raw = match[3].replace(/(^|\s)#.*$/, '').trim();
    if (raw === '') {
      parents.push({ indent, key: match[2] });
      continue;
    }
    const value = raw.replace(/^(['"])(.*)\1$/, '$2');
    settings[path] = value === 'true' ? true : value === 'false' ? false : /^\d+$/.test(value) ? Number(value) : value;
  }
  return settings;
}

function loadSettings(root) {
  const path = join(root, '.harness', 'config.yaml');
  return existsSync(path) ? parseSettings(readFileSync(path, 'utf8')) : {};
}

// ----------------------------------------------------------------------------
// Storage
// ----------------------------------------------------------------------------

const eventsPath = root => join(root, '.harness', 'analytics', 'events.jsonl');

function append(root, entry) {
  mkdirSync(join(root, '.harness', 'analytics'), { recursive: true });
  appendFileSync(eventsPath(root), JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
}

function readEntries(root) {
  if (!existsSync(eventsPath(root))) return { entries: [], unreadable: 0 };
  const entries = [];
  let unreadable = 0;
  for (const line of readFileSync(eventsPath(root), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      entries.push(JSON.parse(line));
    } catch {
      unreadable++; // e.g. a line cut short by a crash
    }
  }
  return { entries, unreadable };
}

/** Folds start / end / note entries into one record per activity. */
export function foldEvents(entries) {
  const byId = new Map();
  const defects = [];
  const decisions = [];
  for (const { type, at, id, ...data } of entries) {
    if (type === 'start') byId.set(id, { id, startedAt: at, ...data });
    else if (type === 'defect') defects.push({ at, ...data });
    else if (type === 'decision') decisions.push({ at, ...data });
    else if (byId.has(id)) {
      const event = byId.get(id);
      Object.assign(event, data);
      if (type === 'end') {
        event.endedAt = at;
        event.ms = data.ms ?? Date.parse(at) - Date.parse(event.startedAt);
      }
    }
  }
  const all = [...byId.values()];
  return { events: all.filter(e => e.endedAt), open: all.filter(e => !e.endedAt), defects, decisions };
}

// ----------------------------------------------------------------------------
// Measuring the change being checked
// ----------------------------------------------------------------------------

function git(root, args, input) {
  return execFileSync('git', ['-c', 'core.quotepath=off', ...args], {
    cwd: root, input, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['pipe', 'pipe', 'ignore'],
  });
}

const list = text => text.split('\0').filter(Boolean);
const isCode = path => !path.startsWith('.harness/') && !GENERATED.test(path);

/** Uncommitted files and lines, without harness state, lockfiles or build output. */
function measureChange(root) {
  try {
    let files = 0;
    let lines = 0;
    for (const row of list(git(root, ['diff', '--numstat', '--no-renames', '-z', '--relative', 'HEAD']))) {
      const [added, removed, path] = row.split('\t');
      if (!isCode(path)) continue;
      files++;
      lines += (Number(added) || 0) + (Number(removed) || 0); // "-" for binary files
    }
    for (const path of list(git(root, ['ls-files', '--others', '--exclude-standard', '-z']))) {
      if (!isCode(path)) continue;
      files++;
      const full = join(root, path);
      if (statSync(full).size > 1024 * 1024) continue;
      const content = readFileSync(full, 'utf8');
      if (!content.includes('\0')) lines += content.split('\n').length - (content.endsWith('\n') ? 1 : 0);
    }
    // Nothing uncommitted means the size is unknown (already committed), not zero.
    return files ? { files, lines } : {};
  } catch {
    return {};
  }
}

/**
 * Identifies the exact code in the working tree. It depends on content only, so
 * committing does not change it, and it writes nothing to the repository.
 */
export function fingerprint(root) {
  try {
    const tree = new Map();
    for (const row of list(git(root, ['ls-files', '-s', '-z']))) {
      const [meta, path] = row.split('\t');
      tree.set(path, meta.split(' ')[1]);
    }
    for (const path of list(git(root, ['ls-files', '--deleted', '-z']))) tree.delete(path);
    const changed = list(git(root, ['ls-files', '--modified', '--others', '--exclude-standard', '-z']))
      .filter(path => !path.startsWith('.harness/') && existsSync(join(root, path)) && statSync(join(root, path)).isFile());
    if (changed.length) {
      const hashes = git(root, ['hash-object', '--stdin-paths'], changed.join('\n') + '\n').trim().split('\n');
      changed.forEach((path, i) => tree.set(path, hashes[i]));
    }
    const rows = [...tree].filter(([path]) => !path.startsWith('.harness/')).map(([path, sha]) => `${path}\0${sha}`).sort();
    return createHash('sha256').update(rows.join('\n')).digest('hex').slice(0, 16);
  } catch {
    return undefined;
  }
}

const sameCheck = (a, b) => a.activity === b.activity && a.scope === b.scope && a.name === b.name;

function findPassedOnSameCode(events, wanted) {
  return events.find(e => sameCheck(e, wanted) && e.result === 'pass' && !e.flaky && e.code && e.code === wanted.code);
}

// ----------------------------------------------------------------------------
// Analysis
// ----------------------------------------------------------------------------

const sum = values => values.reduce((total, value) => total + value, 0);
const median = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** Real problems a check found. A failure nobody classified counts as one. */
export const caught = event => (event.flaky ? 0 : event.findings ?? (event.result === 'fail' ? 1 : 0));

/** Highest miss rate still consistent (95%) with seeing nothing in n runs. */
const worstCaseRate = runs => 1 - Math.pow(0.05, 1 / runs);

export function computeMetrics({ events, open = [], defects = [] }) {
  const requirements = events.filter(e => e.activity === 'requirement');
  const done = requirements.filter(e => e.result === 'pass');
  const waits = events.filter(e => e.activity === 'wait');
  const checks = events.filter(e => CHECKS.includes(e.activity) && e.result !== 'skipped');
  const waitByReq = req => sum(waits.filter(w => w.req === req.req && w.startedAt >= req.startedAt && w.endedAt <= req.endedAt).map(w => w.ms));
  const workTime = req => Math.max(0, req.ms - waitByReq(req));

  // Checks inside a timed requirement are already part of that requirement's time.
  const inside = check => requirements.some(r => r.req === check.req && check.startedAt >= r.startedAt && check.endedAt <= r.endedAt);
  const insideMs = sum(checks.filter(inside).map(c => c.ms));
  const requirementMs = sum(requirements.map(workTime));
  const buildMs = Math.max(requirementMs, insideMs) + sum(checks.filter(c => !inside(c)).map(c => c.ms));

  const byCheck = {};
  for (const check of checks) {
    const key = [check.activity, check.scope, check.stage].filter(Boolean).join(' / ');
    const row = (byCheck[key] ??= { runs: 0, ms: 0, problemsFound: 0, runsThatFoundSomething: 0 });
    row.runs++;
    row.ms += check.ms;
    row.problemsFound += caught(check);
    row.runsThatFoundSomething += caught(check) > 0 ? 1 : 0;
  }
  for (const row of Object.values(byCheck)) row.shareOfBuild = buildMs ? row.ms / buildMs : 0;

  const withAttempts = requirements.filter(r => r.attempts !== undefined);
  const days = new Set(done.map(r => r.endedAt.slice(0, 10))).size;
  const inOrder = [...done].sort((a, b) => a.endedAt.localeCompare(b.endedAt));
  return {
    requirementsDone: done.length,
    requirementsFailed: requirements.filter(r => r.result === 'fail').length,
    medianRequirementMs: median(done.map(workTime)),
    requirementsPerActiveDay: days ? done.length / days : null,
    trend: inOrder.length >= 10
      ? { previousMs: median(inOrder.slice(-10, -5).map(workTime)), recentMs: median(inOrder.slice(-5).map(workTime)) }
      : null,
    firstTryRate: withAttempts.length ? withAttempts.filter(r => r.attempts === 1 && r.result === 'pass').length / withAttempts.length : null,
    buildMs,
    writingMs: Math.max(0, requirementMs - insideMs),
    waitMs: sum(waits.map(w => w.ms)),
    waits: waits.length,
    byCheck,
    defects: defects.length,
    unfinishedEvents: open.length,
  };
}

const POLICIES = [
  {
    id: 'regression-small-changes',
    activity: 'test',
    label: 'full regression run',
    isCostly: e => e.scope === 'full',
    modeKey: 'checks.regression.perRequirement',
    linesKey: 'checks.regression.fullAboveLines',
    reduced: 'affected',
    thorough: 'full',
    action: 'run only the tests affected by the change',
    safety: 'The full suite still runs at the end of every wave, before every deploy, and for sensitive changes.',
    missedBy: ['test', 'ci', 'user', 'production'],
  },
  {
    id: 'review-small-changes',
    activity: 'review',
    label: 'code review',
    isCostly: () => true,
    modeKey: 'checks.codeReview.perRequirement',
    linesKey: 'checks.codeReview.alwaysAboveLines',
    reduced: 'risky',
    thorough: 'always',
    action: 'skip the separate review',
    safety: 'Skipped changes are still reviewed together at the end of the wave, and sensitive changes are always reviewed.',
    missedBy: ['review', 'user', 'production'],
  },
];

/** The setting that must be in config.yaml once a recommendation has been applied. */
const APPLIED = {
  'skip-unchanged': ['checks.skipUnchanged', true],
  'routine-prompts': ['automation.skipApprovalPrompts', true],
  ...Object.fromEntries(POLICIES.flatMap(p => [
    [p.id, [p.modeKey, p.reduced]],
    [`${p.id}-undo`, [p.modeKey, p.thorough]],
  ])),
};

export function recommend(folded, settings = {}) {
  const { events, defects = [], decisions = [] } = folded;
  const metrics = computeMetrics(folded);
  const found = [];
  const lastDecision = id => decisions.filter(d => d.rec === id).at(-1);
  const lastApproval = id => decisions.filter(d => d.rec === id && d.verdict === 'approved').at(-1)?.at ?? '';
  const perRequirement = events.filter(e => e.stage === 'requirement' && e.result !== 'skipped');

  for (const policy of POLICIES) {
    const reducedNow = settings[policy.modeKey] === policy.reduced;

    if (reducedNow) {
      // Was the lighter policy a mistake? Look at what the safety nets caught since.
      const since = lastApproval(policy.id);
      const lateCatches = events.filter(e => e.activity === policy.activity && ['wave', 'deploy', 'quality'].includes(e.stage)
        && e.startedAt > since && caught(e) > 0).length;
      const escaped = defects.filter(d => d.at > since && policy.missedBy.includes(d['found-by'])).length;
      if (lateCatches + escaped >= 2) {
        found.push({
          id: `${policy.id}-undo`,
          title: `Go back to a ${policy.label} for every requirement`,
          evidence: `Since this was reduced, ${lateCatches} end-of-wave or later runs found problems and ${escaped} defects were reported afterwards.`,
          changes: { [policy.modeKey]: policy.thorough },
          risk: 'None. This makes checking stricter, so requirements will take longer.',
          savesMs: null,
          relevantRuns: lateCatches + escaped,
        });
      }
      continue;
    }

    const costly = perRequirement.filter(e => e.activity === policy.activity && policy.isCostly(e) && !e.sensitive
      // After going back to thorough checks, the older evidence has been proven wrong.
      && e.startedAt > lastApproval(`${policy.id}-undo`));
    const sized = costly.filter(e => e.lines !== undefined);
    // Never call a change "small" if one that size, or smaller, has caught something.
    const smallestCatch = Math.min(...sized.filter(e => caught(e) > 0).map(e => e.lines));
    const wasted = sized.filter(e => e.lines <= MAX_SMALL_LINES && e.lines < smallestCatch);
    // Claim nothing about sizes that were never observed.
    const limit = Math.max(0, ...wasted.map(e => e.lines));
    const wastedMs = sum(wasted.map(e => e.ms));
    if (limit < 1 || wasted.length < MIN_RUNS || wastedMs < metrics.buildMs * MIN_SHARE) continue;

    const lighterRun = policy.activity === 'test'
      ? median(perRequirement.filter(e => e.activity === 'test' && e.scope === 'affected').map(e => e.ms))
      : 0;
    found.push({
      id: policy.id,
      title: `For changes up to ${limit} lines, ${policy.action}`,
      evidence: `${wasted.length} of ${costly.length} per-requirement ${policy.label}s were on changes up to ${limit} lines. None found a problem.`
        + (Number.isFinite(smallestCatch) ? ` The smallest change where one did was ${smallestCatch} lines.` : '')
        + (costly.length > sized.length ? ` ${costly.length - sized.length} runs had no recorded change size and were not counted as evidence.` : ''),
      changes: { [policy.modeKey]: policy.reduced, [policy.linesKey]: limit },
      risk: `With ${wasted.length} clean runs, up to ${Math.round(worstCaseRate(wasted.length) * 100)}% of such changes could still have a problem this check would catch. ${policy.safety}`,
      savesMs: Math.max(0, wastedMs - (lighterRun ?? 0) * wasted.length),
      savesNote: lighterRun === null ? 'before the cost of the affected tests, which has not been measured yet' : undefined,
      shareOfBuild: wastedMs / metrics.buildMs,
      relevantRuns: costly.length,
    });
  }

  // The same check, passing again on exactly the same code.
  if (settings['checks.skipUnchanged'] !== true) {
    const ordered = events.filter(e => ['test', 'build', 'lint', 'review'].includes(e.activity) && e.stage !== 'deploy' && e.code && e.result !== 'skipped')
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    const repeats = ordered.filter((e, i) => findPassedOnSameCode(ordered.slice(0, i), e));
    if (repeats.length >= 3 && repeats.every(e => caught(e) === 0)) {
      found.push({
        id: 'skip-unchanged',
        title: 'Do not repeat a check that already passed on the same code',
        evidence: `${repeats.length} runs repeated a check that had already passed on identical code. None found a problem.`,
        changes: { 'checks.skipUnchanged': true },
        risk: 'Low. Problems caused by something outside the code, such as a changed service, would be seen later. Deploys always re-check.',
        savesMs: sum(repeats.map(e => e.ms)),
        shareOfBuild: metrics.buildMs ? sum(repeats.map(e => e.ms)) / metrics.buildMs : 0,
        relevantRuns: repeats.length,
      });
    }
  }

  const routine = events.filter(e => e.activity === 'wait' && e.kind === 'routine');
  if (settings['automation.skipApprovalPrompts'] !== true && routine.length >= MIN_RUNS && routine.every(e => e.result === 'pass')) {
    found.push({
      id: 'routine-prompts',
      title: 'Stop asking for routine go-aheads',
      evidence: `All ${routine.length} routine "shall I continue?" prompts were approved.`,
      changes: { 'automation.skipApprovalPrompts': true },
      risk: 'You lose the chance to stop between waves. Guardrail approvals are still always asked.',
      savesMs: sum(routine.map(e => e.ms)),
      savesNote: 'waiting time, which includes any time you were away',
      relevantRuns: routine.length,
    });
  }

  const flaky = events.filter(e => e.flaky);
  if (flaky.length >= 3) {
    found.push({
      id: 'flaky-tests',
      title: 'Fix the flaky tests',
      evidence: `${flaky.length} runs failed for reasons unrelated to the change.`,
      changes: {},
      risk: 'Low. Find the unstable tests and fix them. Do not delete or skip them.',
      savesMs: sum(flaky.map(e => e.ms)),
      relevantRuns: flaky.length,
    });
  }

  const tried = events.filter(e => e.activity === 'requirement' && e.attempts !== undefined);
  if (tried.length >= MIN_RUNS && metrics.firstTryRate < 0.6) {
    found.push({
      id: 'rework',
      title: 'Reduce rework: too few requirements pass first time',
      evidence: `${Math.round(metrics.firstTryRate * 100)}% of ${tried.length} requirements passed on the first attempt.`,
      changes: {},
      risk: 'Needs a closer look at the failure reasons before changing anything.',
      savesMs: null,
      relevantRuns: tried.length,
    });
  }

  return found
    .filter(rec => {
      const decision = lastDecision(rec.id);
      // Evidence that a cut is letting problems through is raised again as soon as there is more of it.
      const needed = rec.id.endsWith('-undo') ? 1 : RUNS_BEFORE_ASKING_AGAIN;
      return !(decision?.verdict === 'rejected' && rec.relevantRuns - (decision.relevantRuns ?? 0) < needed);
    })
    // Quality problems first, then the largest saving.
    .sort((a, b) => b.id.endsWith('-undo') - a.id.endsWith('-undo') || (b.savesMs ?? 0) - (a.savesMs ?? 0));
}

// ----------------------------------------------------------------------------
// Output
// ----------------------------------------------------------------------------

function duration(ms) {
  if (ms === null || ms === undefined) return 'n/a';
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}m ${seconds % 60}s` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
const percent = value => (value === null ? 'n/a' : `${Math.round(value * 100)}%`);

function printReport(metrics, recommendations, unreadable) {
  const out = [];
  out.push('BUILD');
  out.push(`  Requirements done: ${metrics.requirementsDone}   failed: ${metrics.requirementsFailed}   passed first time: ${percent(metrics.firstTryRate)}`);
  out.push(`  Median time per requirement: ${duration(metrics.medianRequirementMs)}   per active day: ${metrics.requirementsPerActiveDay?.toFixed(1) ?? 'n/a'}`);
  if (metrics.trend) out.push(`  Last 5 requirements: ${duration(metrics.trend.recentMs)} median, previous 5: ${duration(metrics.trend.previousMs)}`);
  out.push(`  Build time: ${duration(metrics.buildMs)}, of which writing code and other work: ${duration(metrics.writingMs)}`);
  out.push(`  Waiting for you (not in build time): ${duration(metrics.waitMs)} over ${metrics.waits} prompts`);
  out.push(`  Defects that got past the checks: ${metrics.defects}`);
  out.push('', 'CHECKS (what / scope / when)');
  const rows = Object.entries(metrics.byCheck).sort((a, b) => b[1].ms - a[1].ms);
  if (!rows.length) out.push('  None recorded.');
  for (const [name, row] of rows) {
    out.push(`  ${name.padEnd(30)} ${String(row.runs).padStart(4)} runs  ${duration(row.ms).padStart(8)}  ${percent(row.shareOfBuild).padStart(4)} of build  ${row.problemsFound} problems found in ${row.runsThatFoundSomething} runs`);
  }
  if (metrics.unfinishedEvents) out.push('', `  ${metrics.unfinishedEvents} events were started but never finished, and are left out.`);
  if (unreadable) out.push('', `  ${unreadable} unreadable lines in events.jsonl were skipped.`);
  out.push('', 'RECOMMENDATIONS');
  if (!recommendations.length) out.push(`  None. A pattern needs at least ${MIN_RUNS} comparable runs in most cases before it counts as evidence.`);
  for (const rec of recommendations) {
    out.push(`  [${rec.id}] ${rec.title}`);
    out.push(`    Evidence: ${rec.evidence}`);
    if (rec.savesMs !== null) out.push(`    Would have saved: ${duration(rec.savesMs)}${rec.savesNote ? ` (${rec.savesNote})` : ''}`);
    out.push(`    Risk: ${rec.risk}`);
    for (const [key, value] of Object.entries(rec.changes)) out.push(`    Change: ${key}: ${value}`);
  }
  console.log(out.join('\n'));
}

// ----------------------------------------------------------------------------
// Commands
// ----------------------------------------------------------------------------

function begin(root, activity, flags, command) {
  if (!ACTIVITIES.includes(activity)) throw new Error(`Activity must be one of: ${ACTIVITIES.join(', ')}`);
  if (activity === 'test' && !flags.scope) throw new Error('test needs --scope full or --scope affected');
  if (activity === 'requirement' && !flags.req) throw new Error('requirement needs --req REQ-XXX');
  const id = `${activity}-${randomBytes(4).toString('hex')}`;
  const isCheck = CHECKS.includes(activity);
  append(root, {
    type: 'start', id, activity,
    ...(isCheck ? { stage: flags.req ? 'requirement' : 'wave', code: fingerprint(root), ...measureChange(root) } : {}),
    ...(command ? { name: createHash('sha256').update(command).digest('hex').slice(0, 8) } : {}),
    ...flags,
  });
  return id;
}

function requireEvent(root, id) {
  const { events, open } = foldEvents(readEntries(root).entries);
  const event = [...events, ...open].find(e => e.id === id);
  if (!event) throw new Error(`Unknown event id: ${id}`);
  return event;
}

/** Keeps characters such as > | & and spaces in an argument away from the shell. */
function quoteForShell(arg) {
  if (/^[\w./:=@+,\\-]+$/.test(arg)) return arg;
  return process.platform === 'win32' ? `"${arg.replace(/"/g, '\\"')}"` : `'${arg.replace(/'/g, `'\\''`)}'`;
}

function runCommand(root, activity, flags, commandArgs) {
  if (!commandArgs.length) throw new Error('run needs a command after --');
  const command = commandArgs.length === 1
    ? commandArgs[0]
    : commandArgs.map(quoteForShell).join(' ');
  const id = begin(root, activity, flags, command);
  const started = performance.now();
  const child = spawn(command, { shell: true, stdio: 'inherit' });
  child.on('error', error => {
    console.error(error.message);
    process.exitCode = 1;
  });
  child.on('close', code => {
    append(root, { type: 'end', id, ms: Math.round(performance.now() - started), result: code === 0 ? 'pass' : 'fail' });
    console.error(`[telemetry] ${id}`);
    process.exitCode = code ?? 1;
  });
}

function main(argv) {
  const [verb, ...rest] = argv;
  const split = verb === 'run' ? rest.indexOf('--') : -1;
  const { flags, positional } = parseFlags(split === -1 ? rest : rest.slice(0, split));
  const root = findRoot();

  switch (verb) {
    case 'start':
      console.log(begin(root, positional[0], flags));
      break;
    case 'run':
      runCommand(root, positional[0], flags, split === -1 ? [] : rest.slice(split + 1));
      break;
    case 'end': {
      const event = requireEvent(root, positional[0]);
      if (event.endedAt) throw new Error(`${event.id} is already finished. Use note to correct it.`);
      if (!flags.result) throw new Error('end needs --result pass, fail or skipped');
      if (['review', 'security'].includes(event.activity) && flags.result !== 'skipped' && flags.findings === undefined) {
        throw new Error(`${event.activity} needs --findings with the number of real problems found (0 if none)`);
      }
      append(root, { type: 'end', id: event.id, ...flags });
      break;
    }
    case 'note':
      append(root, { type: 'note', id: requireEvent(root, positional[0]).id, ...flags });
      break;
    case 'defect':
      if (!flags['found-by']) throw new Error('defect needs --found-by');
      append(root, { type: 'defect', ...flags });
      break;
    case 'check-unchanged': {
      const code = fingerprint(root);
      const match = code && foldEvents(readEntries(root).entries).events.find(e =>
        e.activity === positional[0] && e.result === 'pass' && !e.flaky && e.code === code
        && e.scope === flags.scope && (flags.name === undefined || e.name === flags.name));
      console.log(match ? `unchanged: passed at ${match.endedAt} (${match.id})` : 'changed: run the check');
      break;
    }
    case 'analyze': {
      const { entries, unreadable } = readEntries(root);
      const folded = foldEvents(entries);
      const metrics = computeMetrics(folded);
      const recommendations = recommend(folded, loadSettings(root));
      if (flags.json) console.log(JSON.stringify({ metrics, recommendations, decisions: folded.decisions, defects: folded.defects, unreadable }, null, 2));
      else printReport(metrics, recommendations, unreadable);
      break;
    }
    case 'decide': {
      const [rec, verdict] = positional;
      if (!['approved', 'rejected'].includes(verdict)) throw new Error('Usage: decide <rec-id> approved|rejected');
      const folded = foldEvents(readEntries(root).entries);
      const settings = loadSettings(root);
      const [key, value] = APPLIED[rec] ?? [];
      if (verdict === 'approved' && key && settings[key] !== value) {
        throw new Error(`Not applied yet: set ${key} to ${value} in .harness/config.yaml first`);
      }
      // An applied change is no longer recommended, so also look as if it were not set.
      const known = [...recommend(folded, settings), ...recommend(folded, {})].find(r => r.id === rec);
      if (!known && !key) console.error(`[telemetry] note: "${rec}" is not a built-in recommendation, recording it anyway`);
      append(root, { type: 'decision', rec, verdict, relevantRuns: known?.relevantRuns, reason: flags.reason });
      break;
    }
    default:
      throw new Error('Usage: telemetry.mjs start|end|run|note|defect|check-unchanged|analyze|decide');
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`[telemetry] ${error.message}`);
    process.exitCode = 1;
  }
}
