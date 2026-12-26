# Harness Workflow Overview

Display the complete harness workflow with all phases and commands.

## Context
- Read `.harness/state.yaml` to highlight current phase

## Purpose
Show users the complete workflow from start to finish, highlighting where they are in the process.

## Instructions

Display the following workflow overview, marking the current phase:

```
╔══════════════════════════════════════════════════════════════════════════════╗
║                           HARNESS WORKFLOW                                   ║
╠══════════════════════════════════════════════════════════════════════════════╣
║                                                                              ║
║  The harness guides you through a structured development process:            ║
║                                                                              ║
║  ┌─────────────────────────────────────────────────────────────────────────┐ ║
║  │  PHASE 1: DISCOVERY & RESEARCH                                          │ ║
║  ├─────────────────────────────────────────────────────────────────────────┤ ║
║  │                                                                         │ ║
║  │  /harness-01-init      Initialize harness directory structure           │ ║
║  │         ↓                                                               │ ║
║  │  /harness-02-discover  Interactive discovery interview (10 questions)   │ ║
║  │         ↓                                                               │ ║
║  │  /harness-03-analyze   Market research & competitive analysis           │ ║
║  │                                                                         │ ║
║  └─────────────────────────────────────────────────────────────────────────┘ ║
║                                    ↓                                         ║
║  ┌─────────────────────────────────────────────────────────────────────────┐ ║
║  │  PHASE 2: DESIGN & PLANNING                                             │ ║
║  ├─────────────────────────────────────────────────────────────────────────┤ ║
║  │                                                                         │ ║
║  │  /harness-04-prototype Create HTML prototypes & design system           │ ║
║  │         ↓                                                               │ ║
║  │  /harness-05-plan      Generate detailed requirements                   │ ║
║  │         ↓                                                               │ ║
║  │  /harness-06-stack     Tech stack recommendations                       │ ║
║  │         ↓                                                               │ ║
║  │  /harness-07-architect Design architecture & wave plan                  │ ║
║  │                                                                         │ ║
║  └─────────────────────────────────────────────────────────────────────────┘ ║
║                                    ↓                                         ║
║  ┌─────────────────────────────────────────────────────────────────────────┐ ║
║  │  PHASE 3: EXECUTION                                                     │ ║
║  ├─────────────────────────────────────────────────────────────────────────┤ ║
║  │                                                                         │ ║
║  │  /harness-08-execute   Execute requirements wave by wave                │ ║
║  │         ↓              (repeat for each wave)                           │ ║
║  │  /harness-09-quality   Test coverage & security analysis                │ ║
║  │                                                                         │ ║
║  └─────────────────────────────────────────────────────────────────────────┘ ║
║                                                                              ║
║  ┌─────────────────────────────────────────────────────────────────────────┐ ║
║  │  UTILITY COMMANDS                                                       │ ║
║  ├─────────────────────────────────────────────────────────────────────────┤ ║
║  │                                                                         │ ║
║  │  /harness-status       View current progress & status                   │ ║
║  │  /harness-optimize     Find and cut wasted build time                   │ ║
║  │  /harness-workflow     Display this workflow overview                   │ ║
║  │                                                                         │ ║
║  └─────────────────────────────────────────────────────────────────────────┘ ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

## Command Summary

| Command | Purpose | Outputs |
|---------|---------|---------|
| `/harness-01-init` | Initialize harness | `.harness/` directory, config.yaml, state.yaml |
| `/harness-02-discover` | Discovery interview | `.harness/research/discovery.yaml` |
| `/harness-03-analyze` | Market & competitive analysis | market-research.yaml, competitive-analysis.yaml, synthesis.yaml |
| `/harness-04-prototype` | Create prototypes | `prototypes/screens/*.html`, design tokens |
| `/harness-05-plan` | Generate requirements | `.harness/requirements/REQ-*.yaml` |
| `/harness-06-stack` | Tech stack recommendations | `.harness/research/tech-stack.yaml` |
| `/harness-07-architect` | Design architecture | architecture.yaml, wave-*.yaml |
| `/harness-08-execute` | Execute requirements | Implemented code, updated status |
| `/harness-09-quality` | Quality analysis | coverage-analysis.yaml, test-results.yaml, security-analysis.yaml |
| `/harness-status` | View progress | (read-only) |
| `/harness-optimize` | Improve the build process from its history | Approved changes to config.yaml |
| `/harness-workflow` | Show workflow | (read-only) |

## Flexible Execution

While the numbered order is recommended, you can:

- **Skip phases:** Jump to prototyping without analysis
- **Repeat phases:** Re-run discovery or regenerate requirements
- **Execute partially:** Run specific requirements or waves
- **Check status anytime:** Use `/harness-status` at any point

## Directory Structure

```
.harness/
├── config.yaml              # Configuration settings
├── state.yaml               # Current workflow state
├── research/
│   ├── discovery.yaml       # Discovery interview answers
│   ├── market-research.yaml # Market analysis
│   ├── competitive-analysis.yaml
│   ├── synthesis.yaml       # Synthesized insights
│   ├── tech-stack.yaml      # Technology choices
│   └── architecture.yaml    # Architecture design
├── requirements/
│   └── REQ-XXX.yaml         # Individual requirements
├── waves/
│   └── wave-N.yaml          # Wave definitions
├── analytics/
│   └── events.jsonl         # Build telemetry, used by /harness-optimize
└── quality/
    ├── coverage-analysis.yaml
    ├── test-results.yaml
    └── security-analysis.yaml

prototypes/
└── screens/
    └── *.html               # HTML prototypes

design-system/
└── tokens/
    ├── tokens.json
    └── tokens.css
```

## Getting Started

1. Run `/harness-01-init` to initialize
2. Run `/harness-02-discover` to describe your project
3. Follow the recommended next steps from each command
4. Use `/harness-status` to check progress anytime

## Outputs
- None (read-only command)

## State Update
- None (read-only command)
