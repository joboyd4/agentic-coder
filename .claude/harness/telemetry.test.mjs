// Run with: pnpm test:telemetry
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeMetrics, foldEvents, parseSettings, recommend } from './telemetry.mjs';

const SCRIPT = fileURLToPath(new URL('./telemetry.mjs', import.meta.url));
const MINUTE = 60_000;
const at = minutes => new Date(Date.UTC(2026, 0, 1) + minutes * MINUTE).toISOString();

let next = 0;
const event = (activity, extra = {}) => {
  const start = extra.start ?? next++ * 10;
  const ms = extra.ms ?? 5 * MINUTE;
  return { id: `e${next++}`, activity, stage: 'requirement', result: 'pass', startedAt: at(start), endedAt: at(start + ms / MINUTE), ...extra, ms };
};
const many = (count, make) => Array.from({ length: count }, (_, i) => make(i));
const fullRun = extra => event('test', { scope: 'full', lines: 20, ...extra });
const ids = (events, settings, extra = {}) => recommend({ events, ...extra }, settings).map(r => r.id);

test('recommends affected tests when full runs on small changes find nothing', () => {
  const [rec] = recommend({ events: many(10, i => fullRun({ lines: 10 + i })) });
  assert.equal(rec.id, 'regression-small-changes');
  assert.deepEqual(rec.changes, { 'checks.regression.perRequirement': 'affected', 'checks.regression.fullAboveLines': 19 });
});

test('needs enough evidence', () => {
  assert.deepEqual(ids(many(7, () => fullRun())), []);
  assert.deepEqual(ids(many(20, () => fullRun({ lines: undefined }))), [], 'unknown sizes are not evidence');
  assert.deepEqual(ids(many(20, () => fullRun({ stage: 'wave' }))), [], 'end-of-wave runs are the safety net');
  assert.deepEqual(ids(many(20, () => fullRun({ sensitive: true }))), [], 'sensitive changes are never cut');
});

test('the limit stays below the smallest change where a problem was caught', () => {
  const clean = many(10, () => fullRun({ lines: 30 }));
  const [rec] = recommend({ events: [...clean, fullRun({ lines: 50, result: 'fail' }), fullRun({ lines: 90 })] });
  assert.equal(rec.changes['checks.regression.fullAboveLines'], 30);
  assert.deepEqual(ids([...clean, fullRun({ lines: 5, result: 'fail' })]), [], 'a catch on a tiny change blocks it');
  assert.equal(ids([...clean, fullRun({ lines: 5, result: 'fail', findings: 0 })]).length, 1, 'classified as not a real problem');
});

test('ignores checks that cost almost nothing', () => {
  const requirement = event('requirement', { req: 'R', ms: 6000 * MINUTE, start: 90000 });
  assert.deepEqual(ids([requirement, ...many(10, () => fullRun({ ms: 1000 }))]), []);
});

test('recommends skipping small reviews that find nothing', () => {
  const [rec] = recommend({ events: many(9, () => event('review', { lines: 12, findings: 0 })) });
  assert.equal(rec.changes['checks.codeReview.perRequirement'], 'risky');
  assert.equal(rec.savesMs, 45 * MINUTE);
});

test('undoes a cut that lets problems through, and does not flip straight back', () => {
  const settings = { 'checks.regression.perRequirement': 'affected' };
  const old = many(10, i => fullRun({ start: i }));
  const late = many(2, i => fullRun({ stage: 'wave', result: 'fail', start: 200 + i }));
  const approved = { rec: 'regression-small-changes', verdict: 'approved', at: at(100) };
  assert.deepEqual(ids([...old, ...late], settings, { decisions: [approved] }), ['regression-small-changes-undo']);
  assert.deepEqual(ids([...old, ...late.slice(1)], settings, { decisions: [approved] }), []);

  const undone = { rec: 'regression-small-changes-undo', verdict: 'approved', at: at(300) };
  assert.deepEqual(ids([...old, ...late], { 'checks.regression.perRequirement': 'full' }, { decisions: [approved, undone] }), []);
});

test('rejected recommendations stay quiet, but new quality warnings do not', () => {
  const rejected = { rec: 'regression-small-changes', verdict: 'rejected', at: at(0), relevantRuns: 10 };
  assert.deepEqual(ids(many(12, () => fullRun()), {}, { decisions: [rejected] }), []);
  assert.equal(ids(many(30, () => fullRun()), {}, { decisions: [rejected] }).length, 1);

  const settings = { 'checks.codeReview.perRequirement': 'risky' };
  const late = many(3, () => event('review', { stage: 'wave', findings: 1 }));
  const noUndo = { rec: 'review-small-changes-undo', verdict: 'rejected', at: at(0), relevantRuns: 2 };
  assert.deepEqual(ids(late, settings, { decisions: [noUndo] }), ['review-small-changes-undo']);
});

test('finds repeats on identical code', () => {
  const repeat = () => event('build', { code: 'same', stage: 'wave' });
  assert.deepEqual(ids(many(4, repeat)), ['skip-unchanged']);
  assert.deepEqual(ids(many(4, repeat), { 'checks.skipUnchanged': true }), []);
  assert.deepEqual(ids(many(4, i => event('build', { code: `c${i}`, stage: 'wave' }))), []);
});

test('checks inside a requirement and waiting are not counted twice', () => {
  const metrics = computeMetrics({ events: [
    event('requirement', { req: 'R1', start: 0, ms: 60 * MINUTE, attempts: 1 }),
    fullRun({ req: 'R1', start: 10, ms: 20 * MINUTE }),
    event('wait', { req: 'R1', start: 40, ms: 10 * MINUTE }),
    fullRun({ stage: 'wave', start: 70, ms: 5 * MINUTE }),
  ] });
  assert.equal(metrics.buildMs, 55 * MINUTE);
  assert.equal(metrics.writingMs, 30 * MINUTE);
  assert.equal(metrics.medianRequirementMs, 50 * MINUTE);
});

test('unfinished events are left out', () => {
  const folded = foldEvents([{ type: 'start', id: 'a', at: at(0), activity: 'build' }]);
  assert.equal(folded.events.length, 0);
  assert.equal(folded.open.length, 1);
});

test('reads settings from yaml', () => {
  const settings = parseSettings('mode: solo\nautomation:\n  autoDeploy: true  # true = production\nchecks:\n  regression:\n    perRequirement: "affected"\n    fullAboveLines: 40\n  skipUnchanged: false\n');
  assert.equal(settings['automation.autoDeploy'], true);
  assert.equal(settings['checks.regression.perRequirement'], 'affected');
  assert.equal(settings['checks.regression.fullAboveLines'], 40);
  assert.equal(settings['checks.skipUnchanged'], false);
});

test('records a real build from the command line', t => {
  const root = mkdtempSync(join(tmpdir(), 'harness telemetry '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: root, stdio: 'ignore' });
  const cli = (...args) => {
    const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8' });
    return { ...result, out: result.stdout.trim() };
  };
  const log = () => readFileSync(join(root, '.harness/analytics/events.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));

  mkdirSync(join(root, '.harness'));
  writeFileSync(join(root, '.harness/config.yaml'), 'mode: solo\n');
  writeFileSync(join(root, 'a file.js'), 'one\n');
  git('init');
  git('add', '.');
  git('commit', '-m', 'first');
  writeFileSync(join(root, 'a file.js'), 'one\ntwo\n');
  writeFileSync(join(root, 'new.js'), '1\n2\n3\n');
  writeFileSync(join(root, 'pnpm-lock.yaml'), 'x\n'.repeat(500));

  const failing = cli('run', 'test', '--scope', 'full', '--req', 'REQ-1', '--', 'node', '-e', 'process.exit(3) // s3cret');
  assert.equal(failing.status, 3, 'keeps the exit code of the command');
  const [start, end] = log();
  assert.equal(start.lines, 4, 'counts new and changed lines, not lockfiles');
  assert.equal(start.files, 2);
  assert.equal(start.stage, 'requirement');
  assert.equal(end.result, 'fail');
  assert.ok(!JSON.stringify(log()).includes('s3cret'), 'does not store the command');

  assert.equal(cli('run', 'lint', '--', 'node', '-e', 'console.log([1].map(x=>x), process.argv[1])', 'a|b & c').out, '[ 1 ] a|b & c');
  assert.equal(cli('run', 'test', '--scope', 'full', '--', 'node --version').status, 0);
  assert.match(cli('check-unchanged', 'test', '--scope', 'full').out, /^unchanged/);
  git('add', '.');
  git('commit', '-m', 'second');
  assert.match(cli('check-unchanged', 'test', '--scope', 'full').out, /^unchanged/, 'committing does not change the code');
  assert.match(cli('check-unchanged', 'test', '--scope', 'affected').out, /^changed/);
  writeFileSync(join(root, 'new.js'), 'different\n');
  assert.match(cli('check-unchanged', 'test', '--scope', 'full').out, /^changed/);

  const review = cli('start', 'review', '--req', 'REQ-1').out;
  assert.match(cli('end', review, '--result', 'pass').stderr, /--findings/);
  assert.equal(cli('end', review, '--result', 'pass', '--findings', '0').status, 0);
  assert.equal(cli('start', 'test').status, 1, 'scope is required');

  assert.match(cli('decide', 'skip-unchanged', 'approved').stderr, /Not applied yet/);
  writeFileSync(join(root, '.harness/config.yaml'), 'mode: solo\nchecks:\n  skipUnchanged: true\n');
  assert.equal(cli('decide', 'skip-unchanged', 'approved').status, 0);

  const report = JSON.parse(cli('analyze', '--json').out);
  assert.equal(report.metrics.byCheck['test / full / requirement'].problemsFound, 1);
  assert.equal(report.decisions.length, 1);
  assert.match(cli('analyze').out, /CHECKS/);
});
