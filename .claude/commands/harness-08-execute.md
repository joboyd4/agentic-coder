# Execute Requirements

Execute requirements wave by wave, implementing features and verifying acceptance criteria.

## Context
- Read `.harness/state.yaml` to check current state
- Read `.harness/config.yaml` for mode, automation settings and guardrails (REQUIRED, see Automation and Guardrails below)
- Read `.harness/waves/wave-*.yaml` to find current wave
- Read `.harness/requirements/*.yaml` for requirement details
- Read `.harness/research/architecture.yaml` for structure guidance
- Read `.harness/research/tech-stack.yaml` for technology choices

## Purpose
Systematically implement requirements:
- Execute one wave at a time (in order)
- Implement each requirement within the wave
- Verify acceptance criteria
- Track progress in state files
- Handle failures gracefully
- Commit, push and deploy according to the config

## Prerequisites
- Architecture should be designed (`.harness/waves/` exists)
- Requirements should be generated
- Tech stack should be defined

## Instructions

1. **Determine execution target**
   Check if user specified a requirement or wave:
   - If specific REQ-XXX: Execute only that requirement
   - If specific wave N: Execute all requirements in that wave
   - If neither: Find next pending wave and execute it

2. **Validate dependencies**
   Before executing a wave:
   - Check all dependent waves are complete
   - Check all requirement dependencies are satisfied
   - If not, inform user and suggest what to complete first

   Then prepare for automation:
   - Load `.harness/config.yaml` and state the active mode and automation settings in one line
   - Run the git preflight in the Automation section
   - Find the telemetry script (see Telemetry) and record the start of the wave

3. **Update wave status**
   When starting a wave, update `.harness/waves/wave-N.yaml`:
   ```yaml
   status: in_progress
   startedAt: "2024-01-01T00:00:00Z"
   ```

4. **Execute each requirement**
   For each requirement in the wave:

   a. **Start requirement**
      Record the start (see Telemetry).
      Update `.harness/requirements/REQ-XXX.yaml`:
      ```yaml
      status: in_progress
      startedAt: "2024-01-01T00:00:00Z"
      ```

   b. **Implement the requirement**
      - Read the full requirement details
      - Follow implementation notes
      - Create necessary files and code
      - Follow architecture conventions
      - Use specified tech stack

   c. **Verify acceptance criteria**
      For each criterion in the requirement:
      - Run appropriate verification (unit test, e2e, manual check)
      - Update criterion status:
        ```yaml
        acceptanceCriteria:
          - id: AC-1
            status: passed  # passed | failed | skipped
            verifiedAt: "2024-01-01T00:00:00Z"
            notes: "Verification details"
        ```
      Then run the regression tests and code review that the Checks section calls for.
      Fix the problems they find before continuing.

   d. **Complete requirement**
      If all criteria pass:
      ```yaml
      status: done
      completedAt: "2024-01-01T00:00:00Z"
      ```

      If any criteria fail:
      ```yaml
      status: failed
      failedAt: "2024-01-01T00:00:00Z"
      failureReason: "Description of what failed"
      ```
      Record the end, with the result and number of attempts (see Telemetry).

   e. **Commit and push**
      If the requirement is `done`, follow the Automation section.
      Never commit a failed requirement as if it were complete.

5. **Handle failures**
   If a requirement fails:
   - Document the failure reason
   - Ask user how to proceed:
     - Retry the requirement
     - Skip and continue
     - Stop execution
   - Log the decision in state

6. **Complete the wave**
   When all requirements in wave are done, run the end-of-wave checks in the Checks section
   and record the end of the wave. If they find problems, fix them first.
   Update `.harness/waves/wave-N.yaml`:
   ```yaml
   status: complete
   completedAt: "2024-01-01T00:00:00Z"
   summary:
     total: 5
     passed: 4
     failed: 1
     skipped: 0
   ```

   Then open the pull request and/or deploy, following the Automation section.

7. **Update global state**
   Update `.harness/state.yaml`:
   ```yaml
   currentPhase: execute
   orchestrator:
     status: running
     currentWave: 2
     currentRequirement: REQ-005
     progress:
       waves:
         completed: 1
         total: 4
       requirements:
         completed: 5
         total: 15
   lastActivity: "2024-01-01T00:00:00Z"
   ```

8. **Display progress**
   After each requirement, show:
   - Requirement status (done/failed)
   - Wave progress (X of Y requirements)
   - Overall progress (X of Y total requirements)
   - Next steps

## Checks

`checks` in `.harness/config.yaml` decides how much checking each requirement gets.
`/harness-optimize` tunes it from the build history.

| Setting | Values |
|---------|--------|
| `regression.perRequirement` | `full`: full suite after every requirement. `affected`: only tests affected by the change, but the full suite if it is over `fullAboveLines` lines. `auto` or missing: use your judgement. |
| `codeReview.perRequirement` | `always`: review every requirement's diff. `risky`: only if it is over `alwaysAboveLines` lines. `auto` or missing: use your judgement. |
| `skipUnchanged` | `true`: skip a test, build, lint or review that already passed on exactly this code. Ask the script with `check-unchanged`; do not guess. |

If you cannot tell which tests are affected, run the full suite.

These always apply, whatever the settings say:
- **Sensitive changes** get the full suite and a code review: authentication, permissions,
  payments, personal data, secrets, database schema or migrations, public APIs, dependencies,
  and build or deploy configuration.
- **End of wave:** run the full suite. Review the combined diff of every requirement that was
  not reviewed on its own.
- **Before a deploy:** the full suite and build must pass on the code being deployed. Never use
  `skipUnchanged` here.

## Telemetry

Record what the build spends time on, so `/harness-optimize` can improve it. Use
`.claude/harness/telemetry.mjs` if the project has it, otherwise
`"$HOME/.claude/harness/telemetry.mjs"`. Shown as `telemetry` below; run it with `node`.
Telemetry never blocks the build: if the script is missing, say so once and carry on.

The script measures time and change size itself. Never make up or estimate a value.

**Requirements and waves**
```
telemetry start requirement --req REQ-001 --wave 1      # prints an id
telemetry end <id> --result pass --attempts 1           # 2 or more if it needed rework
telemetry start wave --wave 1
telemetry end <id> --result pass
```

**Tests, builds and lint:** wrap the command, which keeps its output and exit code
```
telemetry run test --scope full --req REQ-001 -- pnpm test
telemetry run test --scope affected --req REQ-001 -- pnpm test auth
telemetry run test --scope full --stage wave --wave 1 -- pnpm test
telemetry run build --stage deploy -- pnpm build
```
- Leave out `--req` for end-of-wave and deploy runs. Use `--stage deploy` before a deploy.
- Run checks before committing, so the size of the change can be measured.
- Add `--sensitive` for sensitive changes.
- A failed run counts as one real problem. Correct that when it is not true, using the id the run printed:
  `telemetry note <id> --findings 3`, or `telemetry note <id> --findings 0 --flaky` for a failure
  unrelated to the change.
- Tests written first and expected to fail are not regression runs. Do not record them.

**Reviews**
```
telemetry start review --req REQ-001
telemetry end <id> --result pass --findings 0
```
`--findings` is the number of real problems that led to a fix. Do not count style remarks,
false alarms or suggestions you did not act on.

**Waiting for the user:** record around every question, so their time is not counted as build time
```
telemetry start wait --kind routine --req REQ-001       # routine | guardrail | question
telemetry end <id> --result pass                        # fail if they said no
```

**Problems found late:** when the user, CI or production reports a bug in finished work
```
telemetry defect --found-by user --req REQ-001 --reason "login fails on Safari"
```

## Automation

Follow `automation` in `.harness/config.yaml`. The individual settings decide what
happens; `mode` only describes the usual combination. Treat a missing setting as `false`.

| Setting | When true | When false |
|---------|-----------|------------|
| `autoCommit` | Commit each completed requirement without asking | Ask before committing |
| `autoPush` | Push after each commit without asking | Ask once at the end of the wave |
| `autoDeploy` | Deploy after each completed wave without asking (`staging` = staging only) | Do not deploy; mention that it is available |
| `skipPrReview` | Work directly on the current branch, no pull request | Use a feature branch and pull request |
| `skipApprovalPrompts` | Skip routine "shall I continue?" prompts | Confirm before starting each wave |

Usual combinations:
- **solo:** commits go straight to the current branch
- **team:** feature branch, pull request, passing CI and human review before merge
- **hybrid:** pull request flow, with automatic push and staging deploys

`skipApprovalPrompts` never bypasses the Guardrails section.

### Git preflight
Before the first change:
1. If this is not a git repository, offer to run `git init`. If declined, skip all git steps.
2. If there are uncommitted changes that are not from the harness, list them and keep them out of harness commits.
3. If pushing is needed and there is no remote, ask for one. Do not create a remote repository without asking.
4. If `skipPrReview` is false, create or switch to the branch `harness/wave-N` (or `harness/REQ-XXX` for a single requirement).

### Commit
- Only after acceptance criteria pass
- Stage only the files changed for this requirement, plus its `.harness/` updates. Do not use `git add -A`.
- Never commit secrets (`.env`, credentials, keys). Stop and tell the user if one is staged.
- Message: `REQ-XXX: <requirement title>`

### Push
- Push the current branch, setting the upstream the first time
- If the push is rejected, fetch and integrate the remote changes, re-run tests, then push again. Never force push.
- If signing in is required, stop and give the user the exact login command. Continue once they have signed in.

### Pull request (when `skipPrReview` is false)
- After the wave completes and the branch is pushed, open one pull request listing its requirements and test results
- If `autoPush` is false, ask before pushing and opening it
- Report the CI result and fix failures caused by this work
- Never merge or approve it. A person does that.

### Deploy
Deploy only when all of these are true:
- Every requirement in the wave is `done` and the full test suite and build pass
- The code being deployed is committed and pushed
- For production with `skipPrReview: false`, the pull request has been merged by a person

Find the deploy command in this order:
1. `deploy.staging` or `deploy.production` in `.harness/config.yaml`
2. The project's existing deploy script or CI workflow. If pushing already triggers a deploy, do not deploy again; watch that one.
3. Otherwise ask the user once, then save the answer:
   ```yaml
   deploy:
     staging: "command"
     production: "command"
   ```

`autoDeploy: true` means production; `autoDeploy: staging` means staging only and never production.
After deploying, check that the app responds and report the URL. If it fails, stop and
report the error. Ask before rolling back.

## Guardrails

Follow `guardrails` in `.harness/config.yaml` in every mode:
- **`maxFilesPerRequirement` / `maxLinesChanged`:** check with git before committing, counting new files and excluding lockfiles and generated files. If over the limit, stop and ask whether to split the requirement or allow it.
- **`blockedOperations`:** never run these, even when automation is on. If one seems necessary, explain why and let the user do it.
- **`requireApprovalFor`:** ask before making these changes, even when `skipApprovalPrompts` is true.

## Execution Modes

### Single Requirement
```
/harness-08-execute REQ-005
```
Execute only REQ-005, checking dependencies first.

### Single Wave
```
/harness-08-execute wave-2
```
Execute all requirements in wave 2.

### Auto (Default)
```
/harness-08-execute
```
Find next pending wave and execute it.

### Full Run
```
/harness-08-execute --all
```
Execute all remaining waves in sequence.

## Outputs
- Updated `.harness/requirements/REQ-XXX.yaml` files
- Updated `.harness/waves/wave-N.yaml` files
- Updated `.harness/state.yaml`
- Implemented code and features
- Commits, pushes, pull requests and deploys, as configured
- Telemetry in `.harness/analytics/events.jsonl`

## State Update
Update `.harness/state.yaml`:
```yaml
currentPhase: execute
orchestrator:
  status: running  # idle | running | paused | complete
```

## Next Step
- Run `/harness-status` to see progress
- Run `/harness-08-execute` again for next wave
- Run `/harness-optimize` after a wave or two to cut wasted time
- When all waves complete, run `/harness-09-quality` for testing and security analysis
