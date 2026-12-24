# Harness Initialization

Initialize the agentic coding harness in the current project.

## Context
- Check if `.harness/` directory already exists
- No other prerequisites required

## Purpose
Create the harness directory structure and configuration files for autonomous software development workflow.

## Instructions

1. **Check for existing initialization**
   If `.harness/` exists, inform the user and ask if they want to reinitialize.

2. **Create directory structure**
   Create these directories:
   ```
   .harness/
     agents/
     analytics/
     audit/
     cache/prompts/
     checkpoints/
     fixtures/
     handoffs/
     learnings/
     logs/
     memory/
     mocks/
     plugins/
     profiles/
     quality/
     requirements/
     research/
     sessions/
     templates/
     waves/
   ```

3. **Choose the mode**
   Ask the user: "How are you working on this project: solo, team or hybrid?"
   Explain the options:
   - **solo:** you are the only one coding. Commits, pushes and deploys to production automatically, with no pull requests.
   - **team:** commits automatically, asks before pushing, and uses pull requests that a person merges. No automatic deploys.
   - **hybrid:** commits, pushes and deploys to staging automatically, and uses pull requests that a person merges.

   Use the matching values in the next step:

   | Setting | solo | team | hybrid |
   |---------|------|------|--------|
   | `autoCommit` | true | true | true |
   | `autoPush` | true | false | true |
   | `autoDeploy` | true | false | staging |
   | `skipPrReview` | true | false | false |
   | `skipApprovalPrompts` | true | false | false |

   If reinitializing, show the current settings and keep any the user does not want changed,
   including a saved `deploy` section.

4. **Create config.yaml**
   Write `.harness/config.yaml` with the values for the chosen mode (solo shown here):
   ```yaml
   mode: solo
   automation:
     autoCommit: true
     autoPush: true
     autoDeploy: true  # true = production | staging | false
     skipPrReview: true
     skipApprovalPrompts: true
   execution:
     maxParallelAgents: 3
     maxParallelPerRepo: 1
     queueOverflow: pause
   guardrails:
     maxFilesPerRequirement: 20
     maxLinesChanged: 500
     blockedOperations:
       - force_push
       - drop_table
       - rm_rf
     requireApprovalFor:
       - schema_changes
       - dependency_updates
   ```

5. **Create state.yaml**
   Write `.harness/state.yaml`:
   ```yaml
   orchestrator:
     status: idle
   currentPhase: init
   currentRequirements: []
   queue: []
   ```

6. **Create helper directories**
   Also create:
   - `prototypes/screens/`
   - `design-system/tokens/`
   - `design-system/components/`

7. **Update .gitignore**
   Add these entries if not present:
   ```
   # Harness
   .harness/cache/
   .harness/sessions/
   .harness/logs/
   .harness/analytics/
   .harness/checkpoints/
   ```

8. **Confirm the settings**
   Show the chosen mode and its automation settings, and say they can be changed at any
   time in `.harness/config.yaml`.

## Outputs
- `.harness/config.yaml`
- `.harness/state.yaml`
- Directory structure as listed above

## State Update
Set `currentPhase: init` in `.harness/state.yaml`

## Next Step
Run `/harness-02-discover` to start the discovery interview and define your project.
