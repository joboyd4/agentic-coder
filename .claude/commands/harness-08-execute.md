# Execute Requirements

Execute requirements wave by wave, implementing features and verifying acceptance criteria.

## Context
- Read `.harness/state.yaml` to check current state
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

3. **Update wave status**
   When starting a wave, update `.harness/waves/wave-N.yaml`:
   ```yaml
   status: in_progress
   startedAt: "2024-01-01T00:00:00Z"
   ```

4. **Execute each requirement**
   For each requirement in the wave:

   a. **Start requirement**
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

5. **Handle failures**
   If a requirement fails:
   - Document the failure reason
   - Ask user how to proceed:
     - Retry the requirement
     - Skip and continue
     - Stop execution
   - Log the decision in state

6. **Complete the wave**
   When all requirements in wave are done:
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
- When all waves complete, run `/harness-09-quality` for testing and security analysis
