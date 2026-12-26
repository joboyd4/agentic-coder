# Harness Optimize

Find where the build process wastes time, recommend changes backed by its own history, and apply the ones the user approves.

## Context
- Read `.harness/config.yaml` for the current `checks`, `automation` and `guardrails`
- Read `.harness/requirements/*.yaml` and `.harness/waves/*.yaml` for outcomes and failure reasons
- Read `.harness/quality/*.yaml` for test and security results
- Telemetry in `.harness/analytics/events.jsonl` is read through the script below

## Purpose
Answer three questions with evidence:
- Where does build time go?
- Which checks cost time without finding problems, and which ones earn their cost?
- Did earlier optimizations work, or did they let problems through?

## Prerequisites
- Some requirements built with `/harness-08-execute`, which records telemetry

## Instructions

1. **Analyze**
   Use `.claude/harness/telemetry.mjs` if the project has it, otherwise
   `"$HOME/.claude/harness/telemetry.mjs"`:
   ```
   node "$HOME/.claude/harness/telemetry.mjs" analyze --json
   ```
   If the script is missing, say so and stop. Do not estimate the numbers yourself.

2. **Handle missing history**
   If little or nothing was recorded, say that plainly and do not invent recommendations.
   You may still report velocity from `startedAt` / `completedAt` in requirement files and
   from `git log`, labelled as approximate. That history cannot show whether a test run or
   review was worthwhile, so never use it to recommend fewer checks.

3. **Look further**
   The script covers the measurable patterns. Look for causes it cannot see:
   - Low first-try rate: read the `failureReason` fields. Are requirements vague, too large, or missing context?
   - Slower recent requirements: is the test suite growing, or the work getting harder?
   - One check dominating build time: can it be made faster, for example by running in parallel or fixing the slowest tests?
   - Time mostly in writing code: say so. Cutting checks will not help much.

   Label these as your judgement and cite the records behind them. Leave out anything you
   cannot support.

4. **Report**
   Keep it short:
   - Velocity: requirements done, median time, trend, first-try rate
   - Where time goes, largest first, with problems found per check
   - Checks that are earning their cost and should stay
   - Result of earlier approved changes (`decisions` in the output)
   - Recommendations, numbered: what changes, evidence, time it would have saved, risk

   Report the risk as given by the script. "Found nothing" does not mean "can find nothing".

5. **Ask for approval**
   Ask which recommendations to apply, letting the user choose several or none. Always ask,
   even when `skipApprovalPrompts` is true. Change nothing before the answer.

6. **Apply what was approved**
   For each approved recommendation:
   - With `changes`: edit exactly those keys in `.harness/config.yaml`, keeping everything else and its comments
   - Without `changes` (such as flaky tests): describe the specific edits, then make them. If the work is
     large, offer to add it as a new requirement instead.
   - Then record it. This fails if the config change is missing:
     ```
     node "$HOME/.claude/harness/telemetry.mjs" decide <id> approved
     ```
   For each one the user turned down:
   ```
   node "$HOME/.claude/harness/telemetry.mjs" decide <id> rejected --reason "their reason"
   ```
   If they did not decide, record nothing.

   Commit following `automation.autoCommit`, with the message `Optimize build process: <summary>`.

7. **Confirm**
   Show the settings that changed, how to reverse them, and suggest running this again after
   the next wave or two to see whether it helped.

## Limits
Never recommend or apply any of these, whatever the numbers say:
- Dropping the full test suite at the end of a wave or before a deploy
- Reducing checks on sensitive changes (defined in `/harness-08-execute`)
- Dropping security analysis, or loosening `blockedOperations` or `requireApprovalFor`
- Deleting, skipping or weakening tests to save time

## Outputs
- Updated `.harness/config.yaml` (approved changes only)
- Decisions recorded in `.harness/analytics/events.jsonl`

## State Update
- None. This can be run at any point and does not change the current phase.

## Next Step
Continue with `/harness-08-execute`, which follows the new settings.
