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

3. **Create config.yaml**
   Write `.harness/config.yaml`:
   ```yaml
   mode: solo
   automation:
     autoCommit: true
     autoPush: false
     autoDeploy: false
     skipPrReview: true
     skipApprovalPrompts: false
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

4. **Create state.yaml**
   Write `.harness/state.yaml`:
   ```yaml
   orchestrator:
     status: idle
   currentPhase: init
   currentRequirements: []
   queue: []
   ```

5. **Create helper directories**
   Also create:
   - `prototypes/screens/`
   - `design-system/tokens/`
   - `design-system/components/`

6. **Update .gitignore**
   Add these entries if not present:
   ```
   # Harness
   .harness/cache/
   .harness/sessions/
   .harness/logs/
   .harness/analytics/
   .harness/checkpoints/
   ```

## Outputs
- `.harness/config.yaml`
- `.harness/state.yaml`
- Directory structure as listed above

## State Update
Set `currentPhase: init` in `.harness/state.yaml`

## Next Step
Run `/harness-02-discover` to start the discovery interview and define your project.
