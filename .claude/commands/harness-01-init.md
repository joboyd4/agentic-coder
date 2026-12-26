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

   Use the matching values when creating `config.yaml`:

   | Setting | solo | team | hybrid |
   |---------|------|------|--------|
   | `autoCommit` | true | true | true |
   | `autoPush` | true | false | true |
   | `autoDeploy` | true | false | staging |
   | `skipPrReview` | true | false | false |
   | `skipApprovalPrompts` | true | false | false |

   If reinitializing, show the current settings and keep any the user does not want changed,
   including a saved `deploy` section.

4. **Choose the repository**
   Check for an existing git repository and remote. If a remote is already set, show it and
   skip this question. Otherwise ask: "Where should this project's repository live?"
   - **New GitHub repository:** ask for the owner and name (default: the folder name) and
     whether it is private (default) or public.
   - **Existing remote:** ask for the URL.
   - **Local only:** git history on this computer, no remote. Set `autoPush: false` and
     `autoDeploy: false` in `config.yaml`, and tell the user.

   If the project is inside a synced folder (OneDrive, Dropbox, iCloud), warn that syncing can
   lock or corrupt files in `.git`, and suggest moving it first.

5. **Create config.yaml**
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
   checks:  # tuned by /harness-optimize
     regression:
       perRequirement: auto  # auto | full | affected
     codeReview:
       perRequirement: auto  # auto | always | risky
     skipUnchanged: false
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

6. **Create state.yaml**
   Write `.harness/state.yaml`:
   ```yaml
   orchestrator:
     status: idle
   currentPhase: init
   currentRequirements: []
   queue: []
   ```

7. **Create helper directories**
   Also create:
   - `prototypes/screens/`
   - `design-system/tokens/`
   - `design-system/components/`

8. **Update .gitignore**
   Add these entries if not present:
   ```
   # Harness
   .harness/cache/
   .harness/sessions/
   .harness/logs/
   .harness/analytics/
   .harness/checkpoints/
   ```

9. **Set up the repository**
   Do this after `.gitignore` is written:
   - Run `git init -b main` if this is not already a git repository.
   - Commit only the harness files created here. Do not use `git add -A`. List any other
     uncommitted files and leave them alone. Never commit secrets.
   - **New GitHub repository:** run `gh repo create <owner>/<name> --private --source . --remote origin`
     (or `--public` if chosen). If the name is taken, ask for another.
   - **Existing remote:** run `git remote add origin <url>`. If it already has commits,
     fetch and ask how to integrate them. Never force push.
   - Push with `git push -u origin HEAD`. In team mode, ask before pushing.
   - If signing in is required, give the user the exact login command and continue once
     they have signed in.

10. **Confirm the settings**
    Show the chosen mode, its automation settings and the repository location, and say the
    settings can be changed at any time in `.harness/config.yaml`.

## Outputs
- `.harness/config.yaml`
- `.harness/state.yaml`
- Directory structure as listed above
- Git repository with a first commit, plus a remote unless local only

## State Update
Set `currentPhase: init` in `.harness/state.yaml`

## Next Step
Run `/harness-02-discover` to start the discovery interview and define your project.
