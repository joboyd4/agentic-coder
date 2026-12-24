// ============================================================================
// Architect Command - Design and generate mono repo structure
// ============================================================================

import chalk from 'chalk';
import ora from 'ora';
import { readFile, writeFile, mkdir, readdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import {
  findProjectRoot,
  updateCurrentPhase,
  getAgentRunner,
  listRequirements,
  createWave,
  saveWave,
} from '@harness/core';

interface ArchitectOptions {
  show?: boolean;
  scaffold?: boolean;
}

export async function architectCommand(options: ArchitectOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    console.log(chalk.gray('Run'), chalk.white('harness init'), chalk.gray('to initialize.'));
    return;
  }

  const archPath = join(projectRoot, '.harness/research/architecture.yaml');

  // Show existing architecture
  if (options.show) {
    if (existsSync(archPath)) {
      const content = await readFile(archPath, 'utf-8');
      console.log();
      console.log(chalk.bold('🏗️  Architecture'));
      console.log();
      console.log(content);
    } else {
      console.log(chalk.yellow('No architecture defined yet.'));
      console.log(chalk.gray('Run'), chalk.white('harness architect'), chalk.gray('to generate.'));
    }
    return;
  }

  // Scaffold existing architecture
  if (options.scaffold) {
    await scaffoldArchitecture(projectRoot);
    return;
  }

  // Update phase
  await updateCurrentPhase(projectRoot, 'architect');

  console.log();
  console.log(chalk.bold('🏗️  Architecture Design'));
  console.log();

  // Gather context
  const context = await gatherContext(projectRoot);

  const spinner = ora('Designing architecture...').start();

  const runner = getAgentRunner(projectRoot);

  const prompt = `Based on the following project context and tech stack, design a mono repo architecture:

${context}

Design considerations:
1. Clear module boundaries
2. Shared code reuse
3. Independent deployability where appropriate
4. API contracts between modules
5. Testing strategy
6. Build performance

Provide the architecture in YAML format:
\`\`\`yaml
architecture:
  type: monorepo
  package_manager: pnpm

  structure:
    apps:
      - name: "web"
        type: "frontend"
        framework: "..."
        port: 3000
        depends_on:
          - "@repo/ui"
          - "@repo/api-client"

      - name: "api"
        type: "backend"
        framework: "..."
        port: 4000
        depends_on:
          - "@repo/db"
          - "@repo/types"

    packages:
      - name: "ui"
        type: "component-library"
        exports: ["components", "hooks"]

      - name: "db"
        type: "database"
        exports: ["client", "schema"]

      - name: "types"
        type: "shared-types"
        exports: ["types"]

      - name: "api-client"
        type: "sdk"
        exports: ["client"]

  contracts:
    - name: "user-api"
      path: "packages/contracts/api/user.ts"
      producers: ["apps/api"]
      consumers: ["apps/web", "packages/api-client"]

  build:
    order:
      - "packages/types"
      - "packages/db"
      - "packages/ui"
      - "packages/api-client"
      - "apps/*"
    parallel: true

  testing:
    unit:
      framework: "vitest"
      location: "alongside"
    e2e:
      framework: "playwright"
      location: "apps/web/e2e"

  waves:
    - id: 1
      name: "Foundation"
      description: "Project setup and core infrastructure"
      requirements: []

    - id: 2
      name: "Core Features"
      description: "Essential functionality"
      requirements: []
      dependencies: [1]

    - id: 3
      name: "Extended Features"
      description: "Additional features"
      requirements: []
      dependencies: [2]

  scaffold_commands:
    - "mkdir -p apps/web apps/api"
    - "mkdir -p packages/ui packages/db packages/types packages/api-client"
\`\`\``;

  try {
    const result = await runner.runPrint('architect', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      const yamlMatch = result.output.match(/```yaml\n([\s\S]*?)\n```/);

      if (yamlMatch) {
        await mkdir(join(projectRoot, '.harness/research'), { recursive: true });
        await writeFile(archPath, yamlMatch[1], 'utf-8');

        console.log(chalk.green('✓'), 'Architecture designed');
        console.log();

        // Parse and display summary
        displayArchitectureSummary(yamlMatch[1]);

        // Create wave definitions
        await createWavesFromArchitecture(projectRoot, yamlMatch[1]);

        console.log();
        console.log(chalk.bold('Next steps:'));
        console.log(chalk.cyan('   Run'), chalk.white('harness architect --scaffold'), chalk.cyan('to create the directory structure'));
        console.log(chalk.cyan('   Run'), chalk.white('harness 08-execute'), chalk.cyan('to start implementing requirements'));
      } else {
        console.log(chalk.yellow('⚠️'), 'No YAML block found, saving raw output');
        await mkdir(join(projectRoot, '.harness/research'), { recursive: true });
        await writeFile(
          join(projectRoot, '.harness/research/architecture.md'),
          result.output,
          'utf-8'
        );
        console.log(result.output);
      }
    } else {
      console.log(chalk.red('✗'), 'Architecture design failed');
      console.log(chalk.gray(result.error));
    }
  } catch (error) {
    spinner.fail('Architecture design failed');
    throw error;
  }
}

async function gatherContext(projectRoot: string): Promise<string> {
  let context = '';

  // Load tech stack
  const stackPath = join(projectRoot, '.harness/research/tech-stack.yaml');
  if (existsSync(stackPath)) {
    context += '## Tech Stack\n```yaml\n';
    context += await readFile(stackPath, 'utf-8');
    context += '\n```\n\n';
  }

  // Load requirements summary
  const requirements = await listRequirements(projectRoot);
  if (requirements.length > 0) {
    context += '## Requirements Summary\n';
    context += `Total: ${requirements.length} requirements\n\n`;

    // Group by wave
    const byWave = new Map<number, typeof requirements>();
    for (const req of requirements) {
      const wave = req.wave || 0;
      if (!byWave.has(wave)) byWave.set(wave, []);
      byWave.get(wave)!.push(req);
    }

    for (const [wave, reqs] of Array.from(byWave.entries()).sort((a, b) => a[0] - b[0])) {
      context += `Wave ${wave}:\n`;
      for (const req of reqs) {
        context += `- ${req.id}: ${req.title}\n`;
      }
      context += '\n';
    }
  }

  // Load discovery/synthesis
  const researchDir = join(projectRoot, '.harness/research');
  for (const file of ['synthesis.yaml', 'discovery.yaml']) {
    const path = join(researchDir, file);
    if (existsSync(path)) {
      context += `## ${file}\n\`\`\`yaml\n`;
      context += await readFile(path, 'utf-8');
      context += '\n```\n\n';
      break; // Only include one
    }
  }

  return context;
}

function displayArchitectureSummary(yaml: string): void {
  console.log(chalk.gray('Structure:'));

  // Count apps
  const appMatches = yaml.match(/apps:[\s\S]*?(?=packages:|contracts:|$)/);
  if (appMatches) {
    const appCount = (appMatches[0].match(/- name:/g) || []).length;
    console.log(chalk.white(`  ${appCount} apps`));
  }

  // Count packages
  const pkgMatches = yaml.match(/packages:[\s\S]*?(?=contracts:|build:|$)/);
  if (pkgMatches) {
    const pkgCount = (pkgMatches[0].match(/- name:/g) || []).length;
    console.log(chalk.white(`  ${pkgCount} packages`));
  }

  // Count waves
  const waveMatches = yaml.match(/waves:[\s\S]*?(?=scaffold_commands:|$)/);
  if (waveMatches) {
    const waveCount = (waveMatches[0].match(/- id:/g) || []).length;
    console.log(chalk.white(`  ${waveCount} waves`));
  }

  // Testing
  const testMatch = yaml.match(/testing:[\s\S]*?unit:[\s\S]*?framework:\s*"?([^"\n]+)"?/);
  if (testMatch) {
    console.log(chalk.white(`  Testing: ${testMatch[1]}`));
  }
}

async function createWavesFromArchitecture(projectRoot: string, yaml: string): Promise<void> {
  // Extract waves from architecture
  const waveSection = yaml.match(/waves:([\s\S]*?)(?=scaffold_commands:|$)/);
  if (!waveSection) return;

  const waveMatches = waveSection[1].matchAll(/-\s+id:\s*(\d+)\s*\n\s+name:\s*"?([^"\n]+)"?\s*\n(?:\s+description:\s*"?([^"\n]+)"?)?\s*\n(?:\s+requirements:\s*\[([^\]]*)\])?\s*\n?(?:\s+dependencies:\s*\[([^\]]*)\])?/g);

  for (const match of waveMatches) {
    const id = parseInt(match[1], 10);
    const name = match[2].trim();
    const description = match[3]?.trim() || '';
    const reqList = match[4]?.split(',').map(r => r.trim()).filter(Boolean) || [];
    const deps = match[5]?.split(',').map(d => parseInt(d.trim(), 10)).filter(n => !isNaN(n)) || [];

    const wave = createWave(id, name, {
      description,
      requirements: reqList,
      dependencies: deps,
    });

    await saveWave(projectRoot, wave);
  }

  console.log(chalk.green('✓'), 'Wave definitions created');
}

async function scaffoldArchitecture(projectRoot: string): Promise<void> {
  const archPath = join(projectRoot, '.harness/research/architecture.yaml');

  if (!existsSync(archPath)) {
    console.log(chalk.red('No architecture found.'));
    console.log(chalk.gray('Run'), chalk.white('harness architect'), chalk.gray('first.'));
    return;
  }

  const spinner = ora('Scaffolding project structure...').start();

  const yaml = await readFile(archPath, 'utf-8');

  try {
    // Extract apps
    const appsSection = yaml.match(/apps:([\s\S]*?)(?=packages:|$)/);
    if (appsSection) {
      const appNames = appsSection[1].match(/- name:\s*"?([^"\n]+)"?/g) || [];
      for (const match of appNames) {
        const name = match.replace(/- name:\s*"?/, '').replace(/"$/, '').trim();
        const appDir = join(projectRoot, 'apps', name);
        await mkdir(join(appDir, 'src'), { recursive: true });

        // Create basic package.json
        await writeFile(
          join(appDir, 'package.json'),
          JSON.stringify({
            name: `@apps/${name}`,
            version: '0.1.0',
            private: true,
            scripts: {
              dev: 'echo "Add dev script"',
              build: 'echo "Add build script"',
              test: 'echo "Add test script"',
            },
          }, null, 2),
          'utf-8'
        );
      }
    }

    // Extract packages
    const pkgsSection = yaml.match(/packages:([\s\S]*?)(?=contracts:|build:|testing:|waves:|scaffold_commands:|$)/);
    if (pkgsSection) {
      const pkgNames = pkgsSection[1].match(/- name:\s*"?([^"\n]+)"?/g) || [];
      for (const match of pkgNames) {
        const name = match.replace(/- name:\s*"?/, '').replace(/"$/, '').trim();
        const pkgDir = join(projectRoot, 'packages', name);
        await mkdir(join(pkgDir, 'src'), { recursive: true });

        await writeFile(
          join(pkgDir, 'package.json'),
          JSON.stringify({
            name: `@repo/${name}`,
            version: '0.1.0',
            main: './dist/index.js',
            types: './dist/index.d.ts',
            scripts: {
              build: 'tsc',
              dev: 'tsc --watch',
            },
          }, null, 2),
          'utf-8'
        );

        await writeFile(
          join(pkgDir, 'src', 'index.ts'),
          `// ${name} package\nexport {};\n`,
          'utf-8'
        );
      }
    }

    spinner.succeed('Project structure scaffolded');

    // List created directories
    console.log();
    console.log(chalk.gray('Created:'));

    const appsDir = join(projectRoot, 'apps');
    if (existsSync(appsDir)) {
      const apps = await readdir(appsDir);
      for (const app of apps) {
        console.log(chalk.gray(`  apps/${app}/`));
      }
    }

    const pkgsDir = join(projectRoot, 'packages');
    if (existsSync(pkgsDir)) {
      const pkgs = await readdir(pkgsDir);
      for (const pkg of pkgs) {
        // Skip harness packages
        if (pkg.startsWith('harness-') || pkg === 'types' || pkg === 'contracts') continue;
        console.log(chalk.gray(`  packages/${pkg}/`));
      }
    }

    console.log();
    console.log(chalk.bold('Next steps:'));
    console.log(chalk.cyan('   Run'), chalk.white('pnpm install'), chalk.cyan('to install dependencies'));
    console.log(chalk.cyan('   Run'), chalk.white('harness 08-execute'), chalk.cyan('to start implementing'));

  } catch (error) {
    spinner.fail('Scaffolding failed');
    throw error;
  }
}
