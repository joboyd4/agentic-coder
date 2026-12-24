# Harness Status

Display comprehensive status of the harness workflow and project progress.

## Context
- Read `.harness/state.yaml` for current phase
- Read `.harness/config.yaml` for configuration
- Read `.harness/requirements/*.yaml` for requirement status
- Read `.harness/waves/*.yaml` for wave progress
- Read `.harness/quality/*.yaml` for quality metrics

## Purpose
Provide a comprehensive overview of:
- Current workflow phase
- Requirement completion status
- Wave progress
- Quality metrics
- Next recommended actions

## Prerequisites
- Harness must be initialized (`.harness/` exists)

## Instructions

1. **Check initialization**
   If `.harness/` doesn't exist:
   - Display: "Harness not initialized. Run `/harness-01-init` to begin."
   - Stop execution

2. **Load current state**
   Read `.harness/state.yaml` and display current phase.

3. **Display phase-specific status**

   **If phase is `init`:**
   ```
   Phase: Initialized
   Next: Run /harness-02-discover to begin discovery interview
   ```

   **If phase is `discover`:**
   - Check if discovery.yaml exists and its status
   - Show: complete or in_progress with question count

   **If phase is `analyze`:**
   - Check for market-research.yaml, competitive-analysis.yaml, synthesis.yaml
   - Show which analyses are complete

   **If phase is `prototype`:**
   - List prototype files in prototypes/screens/
   - Check design system tokens

   **If phase is `plan` or later:**
   Display requirements summary:
   ```
   Requirements Summary
   ───────────────────────────────────────
   Total: 15 requirements

   By Status:
     Draft:       3
     Pending:     8
     In Progress: 2
     Done:        2
     Failed:      0

   By Priority:
     Critical:    2
     High:        5
     Medium:      6
     Low:         2

   By Wave:
     Wave 1:  4 requirements (2 done, 2 pending)
     Wave 2:  5 requirements (0 done, 5 pending)
     Wave 3:  4 requirements (0 done, 4 pending)
     Wave 4:  2 requirements (0 done, 2 pending)
   ```

4. **Display wave progress**
   If waves exist:
   ```
   Wave Progress
   ───────────────────────────────────────
   Wave 1: Foundation      ████████████░░░░ 75% (3/4)
   Wave 2: Core Features   ░░░░░░░░░░░░░░░░  0% (0/5)
   Wave 3: Nice-to-Have    ░░░░░░░░░░░░░░░░  0% (0/4)
   Wave 4: Polish          ░░░░░░░░░░░░░░░░  0% (0/2)

   Current: Wave 1 - REQ-004 (In Progress)
   ```

5. **Display quality metrics**
   If quality analysis exists:
   ```
   Quality Metrics
   ───────────────────────────────────────
   Test Coverage:    71% (32/45 criteria)
   Test Pass Rate:   94% (120/127 tests)
   Security Issues:  8 (1 critical, 2 high)
   ```

6. **Display orchestrator status**
   If orchestrator is active:
   ```
   Orchestrator Status
   ───────────────────────────────────────
   Status:    Running
   Mode:      Solo
   Current:   Executing REQ-004
   Progress:  33% complete (5/15 requirements)
   ```

7. **Recommend next action**
   Based on current state, suggest what to do next:
   ```
   Recommended Next Step
   ───────────────────────────────────────
   Run /harness-08-execute to continue with Wave 1
   ```

## Output Format

```
╔════════════════════════════════════════════════════════════╗
║                     HARNESS STATUS                        ║
╠════════════════════════════════════════════════════════════╣
║  Project: My Awesome App                                   ║
║  Phase:   execute                                          ║
║  Mode:    solo                                             ║
╚════════════════════════════════════════════════════════════╝

[Phase-specific details as described above]

───────────────────────────────────────
Next: /harness-08-execute
```

## Outputs
- None (read-only command)

## State Update
- None (read-only command)

## Notes
This is a read-only status command. It does not modify any state files.
Run this anytime to check progress and get recommendations.
