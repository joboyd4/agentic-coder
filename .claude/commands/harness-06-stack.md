# Tech Stack Recommendations

Analyze requirements and provide comprehensive tech stack recommendations.

## Context
- Read `.harness/research/discovery.yaml` for constraints
- Read `.harness/research/synthesis.yaml` for technical recommendations
- Read `.harness/requirements/*.yaml` for feature context
- Check `.harness/research/tech-stack.yaml` for existing stack

## Purpose
Recommend a complete tech stack covering:
- Frontend framework and tooling
- Backend runtime and framework
- Database and ORM
- Infrastructure and deployment
- Developer tools and testing

## Prerequisites
- Requirements should be generated (recommended)
- Discovery data should exist

## Instructions

1. **Check for existing tech stack**
   If `.harness/research/tech-stack.yaml` exists:
   - Display current stack summary
   - Ask if user wants to regenerate

2. **Analyze requirements and constraints**
   - Review requirement types and complexity
   - Check constraints from discovery
   - Consider prototype complexity

3. **Generate recommendations**
   Consider:
   - Project requirements and complexity
   - Developer experience and productivity
   - Performance and scalability needs
   - Community support and ecosystem
   - Learning curve

4. **Document the tech stack**
   Save to `.harness/research/tech-stack.yaml`:
   ```yaml
   tech_stack:
     frontend:
       framework: "Next.js"
       language: "TypeScript"
       styling: "Tailwind CSS"
       state_management: "React Context + hooks"
       rationale: |
         Next.js provides excellent DX with built-in routing,
         SSR/SSG support, and TypeScript integration.

     backend:
       runtime: "Node.js"
       framework: "Express or Fastify"
       api_style: "REST"
       rationale: |
         Node.js allows full-stack TypeScript, reducing
         context switching and enabling code sharing.

     database:
       primary: "PostgreSQL"
       orm: "Prisma"
       rationale: |
         PostgreSQL is robust and well-supported.
         Prisma provides excellent TypeScript integration.

     infrastructure:
       hosting: "Vercel / Railway"
       ci_cd: "GitHub Actions"
       monitoring: "Vercel Analytics"
       rationale: |
         Vercel integrates seamlessly with Next.js.
         GitHub Actions is free for public repos.

     dev_tools:
       package_manager: "pnpm"
       bundler: "Turbopack (via Next.js)"
       testing: "Vitest + Playwright"
       linting: "ESLint + Prettier"

     alternatives_considered:
       - option: "Remix"
         pros:
           - Better data loading patterns
           - Progressive enhancement
         cons:
           - Smaller ecosystem
         why_not: "Next.js has broader adoption"

     implementation_notes: |
       Start with a mono-repo structure using pnpm workspaces.
       Share types between frontend and backend packages.
   ```

## Outputs
- `.harness/research/tech-stack.yaml`

## State Update
Update `.harness/state.yaml`:
```yaml
currentPhase: stack
```

## Next Step
Review the recommendations, then run `/harness-07-architect` to design the project architecture.
