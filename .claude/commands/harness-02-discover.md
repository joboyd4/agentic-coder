# Discovery Interview

Conduct an interactive discovery interview to understand the project vision, requirements, and constraints.

## Context
- Read `.harness/state.yaml` to verify harness is initialized
- Read `.harness/research/discovery.yaml` if resuming a previous session

## Purpose
Gather comprehensive project information through structured questions:
- Project vision and problem statement
- Target users and their needs
- Key features (must-have and nice-to-have)
- Technical constraints and preferences
- Success criteria and timeline

## Prerequisites
- Harness must be initialized (`.harness/` directory exists)
- If not initialized, instruct user to run `/harness-01-init` first

## Instructions

1. **Check for existing discovery**
   If `.harness/research/discovery.yaml` exists with status: in_progress, offer to resume.

2. **Conduct the interview**
   Ask these questions one at a time, saving after each answer:

   **Q1 - Vision:** "What are you building? Describe your project in a few sentences."

   **Q2 - Problem:** "What problem does this solve? Who has this problem?"

   **Q3 - Target Users:** "Who will use this? Describe your primary users."

   **Q4 - Key Features:** "What are the must-have features? List each one."

   **Q5 - Nice-to-Have:** "What features would be nice but aren't critical?"

   **Q6 - Constraints:** "Any technical requirements or constraints? (e.g., must use React, needs offline support)"

   **Q7 - Existing Solutions:** "What do people currently use to solve this problem?"

   **Q8 - Success Criteria:** "How will you know if this project is successful?"

   **Q9 - Timeline:** "Any timeline constraints? (e.g., MVP in 2 weeks)"

   **Q10 - Additional Notes:** "Anything else important to know?"

3. **Save progress incrementally**
   After each answer, update `.harness/research/discovery.yaml`

## Outputs
Create/update `.harness/research/discovery.yaml`:
```yaml
status: in_progress | complete
createdAt: "2024-01-01T00:00:00Z"
completedAt: "2024-01-01T00:00:00Z"  # when complete
vision: |
  User's response about what they're building
problem: |
  User's response about the problem
targetUsers:
  - User type 1
  - User type 2
keyFeatures:
  - Feature 1
  - Feature 2
niceToHave:
  - Feature 1
  - Feature 2
constraints:
  - Constraint 1
  - Constraint 2
existingSolutions: |
  User's response about competitors/alternatives
successCriteria: |
  User's response about success metrics
timeline: User's response about timeline
additionalNotes: |
  Any additional context
```

## State Update
Update `.harness/state.yaml`:
```yaml
currentPhase: discover
```

## Next Step
When complete, suggest:
- Run `/harness-03-analyze` for market and competitive analysis
- Or skip to `/harness-04-prototype` to start prototyping immediately
