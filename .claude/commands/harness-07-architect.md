# Architecture Design

Design the project architecture based on requirements and tech stack recommendations.

## Context
- Read `.harness/research/tech-stack.yaml` for technology choices
- Read `.harness/research/synthesis.yaml` for feature priorities
- Read `.harness/requirements/*.yaml` for all requirements
- Check `.harness/research/architecture.yaml` for existing architecture

## Purpose
Create a comprehensive architecture design:
- Project structure (mono-repo layout)
- Module organization
- Dependency mapping
- Wave-based execution plan
- Optional: Scaffold the directory structure

## Prerequisites
- Tech stack should be defined (recommended)
- Requirements should be generated (recommended)
- If neither exists, can still create basic architecture

## Instructions

1. **Check for existing architecture**
   If `.harness/research/architecture.yaml` exists:
   - Display current architecture summary
   - Ask if user wants to regenerate

2. **Analyze requirements and tech stack**
   - Group requirements by domain/feature area
   - Identify shared components
   - Map dependencies between modules

3. **Design the architecture**
   Create `.harness/research/architecture.yaml`:
   ```yaml
   architecture:
     type: monorepo  # monorepo | polyrepo | monolith
     structure:
       root:
         - apps/           # Deployable applications
         - packages/       # Shared libraries
         - tools/          # Build and dev tools
         - docs/           # Documentation

       apps:
         web:
           description: "Main web application"
           framework: "Next.js"
           dependencies:
             - "@project/ui"
             - "@project/api-client"
           ports: [3000]

         api:
           description: "Backend API server"
           framework: "Fastify"
           dependencies:
             - "@project/db"
             - "@project/shared"
           ports: [4000]

       packages:
         ui:
           description: "Shared UI components"
           exports:
             - components
             - hooks
           dependencies: []

         db:
           description: "Database layer with Prisma"
           exports:
             - client
             - models
           dependencies: []

         shared:
           description: "Shared utilities and types"
           exports:
             - types
             - utils
             - constants
           dependencies: []

         api-client:
           description: "Type-safe API client"
           exports:
             - client
             - types
           dependencies:
             - "@project/shared"

     module_dependencies:
       # Dependency graph for build order
       - module: "@project/shared"
         depends_on: []
       - module: "@project/db"
         depends_on: ["@project/shared"]
       - module: "@project/ui"
         depends_on: ["@project/shared"]
       - module: "@project/api-client"
         depends_on: ["@project/shared"]
       - module: "apps/api"
         depends_on: ["@project/db", "@project/shared"]
       - module: "apps/web"
         depends_on: ["@project/ui", "@project/api-client"]

     data_flow:
       - from: "apps/web"
         to: "apps/api"
         protocol: "REST/HTTP"
         description: "Frontend to backend API calls"
       - from: "apps/api"
         to: "database"
         protocol: "Prisma"
         description: "API to database queries"

     deployment:
       web:
         platform: "Vercel"
         build_command: "pnpm build"
         output_directory: ".next"
       api:
         platform: "Railway"
         build_command: "pnpm build"
         start_command: "pnpm start"

     conventions:
       naming:
         files: "kebab-case"
         components: "PascalCase"
         functions: "camelCase"
         constants: "SCREAMING_SNAKE_CASE"
       imports:
         style: "absolute with @/ alias"
         order: "external, internal, relative"
       testing:
         unit: "*.test.ts alongside source"
         e2e: "e2e/ directory"
   ```

4. **Create wave execution plan**
   For each wave, create `.harness/waves/wave-N.yaml`:
   ```yaml
   wave: 1
   name: "Foundation"
   description: "Core infrastructure and shared packages"
   status: pending  # pending | in_progress | complete
   requirements:
     - id: REQ-001
       status: pending
     - id: REQ-002
       status: pending
   estimated_modules:
     - packages/shared
     - packages/db
   dependencies: []  # No prior waves
   ```

   ```yaml
   wave: 2
   name: "Core Features"
   description: "Essential application features"
   status: pending
   requirements:
     - id: REQ-003
       status: pending
     - id: REQ-004
       status: pending
   estimated_modules:
     - apps/api
     - packages/api-client
   dependencies: [1]  # Depends on wave 1
   ```

5. **Optionally scaffold directories**
   Ask user if they want to create the directory structure:
   - Create all directories from architecture
   - Create placeholder README.md files
   - Create package.json for each package
   - Create root pnpm-workspace.yaml

6. **Display summary**
   Show:
   - Architecture type and structure
   - Module count and dependencies
   - Wave breakdown with requirement counts

## Outputs
- `.harness/research/architecture.yaml`
- `.harness/waves/wave-1.yaml` through `wave-N.yaml`
- Optionally: Directory structure scaffolding

## State Update
Update `.harness/state.yaml`:
```yaml
currentPhase: architect
```

## Next Step
Run `/harness-08-execute` to begin implementing requirements wave by wave.
