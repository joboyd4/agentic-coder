# Requirements Planning

Generate detailed, actionable requirements from prototypes and research data.

## Context
- Read `.harness/research/discovery.yaml`
- Read `.harness/research/synthesis.yaml` (if exists)
- List `prototypes/screens/*.html` for reference
- Check `.harness/requirements/` for existing requirements

## Purpose
Create comprehensive requirements with:
- Clear, actionable titles
- Detailed descriptions
- Testable acceptance criteria
- Priority and type classification
- Wave grouping for phased execution
- Dependency mapping

## Prerequisites
- Discovery data should exist
- Prototypes are recommended but not required

## Instructions

1. **Check for existing requirements**
   If `.harness/requirements/` has files:
   - Count and list them
   - Ask user if they want to regenerate (destructive action)

2. **Gather all context**
   - Load discovery.yaml
   - Load synthesis.yaml if available
   - List prototype screens if available

3. **Generate requirements**
   Create 10-20 requirements covering:
   - **Wave 1:** Foundation and core infrastructure
   - **Wave 2:** Essential features
   - **Wave 3:** Nice-to-have features
   - **Wave 4:** Polish and optimization

4. **Create requirement files**
   For each requirement, create `.harness/requirements/REQ-XXX.yaml`:
   ```yaml
   id: REQ-001
   title: "Clear, actionable title"
   description: |
     Detailed description of what needs to be built.
     Include context and expected behavior.
   type: feature  # feature | enhancement | bug | security
   priority: high  # critical | high | medium | low
   wave: 1
   status: draft
   acceptanceCriteria:
     - id: AC-1
       description: "Specific, testable criterion"
       verificationType: unit  # unit | e2e | ui | manual
       status: pending
     - id: AC-2
       description: "Another criterion"
       verificationType: e2e
       status: pending
   dependencies: []  # List REQ-XXX IDs this depends on
   implementationNotes: |
     Technical guidance for implementation.
   createdAt: "2024-01-01T00:00:00Z"
   updatedAt: "2024-01-01T00:00:00Z"
   ```

5. **Display summary**
   Show:
   - Requirements by wave
   - Requirements by priority
   - Total acceptance criteria count

## Outputs
- `.harness/requirements/REQ-001.yaml` through `REQ-XXX.yaml`

## State Update
Update `.harness/state.yaml`:
```yaml
currentPhase: plan
```

## Next Step
- Run `/harness-status` to see all requirements
- Run `/harness-06-stack` for tech stack recommendations
