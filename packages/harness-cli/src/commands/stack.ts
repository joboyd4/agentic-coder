// ============================================================================
// Stack Command - Tech stack recommendations
// ============================================================================

import chalk from 'chalk';
import ora from 'ora';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import {
  findProjectRoot,
  updateCurrentPhase,
  getAgentRunner,
  listRequirements,
} from '@harness/core';

interface StackOptions {
  show?: boolean;
}

export async function stackCommand(options: StackOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    console.log(chalk.gray('Run'), chalk.white('harness init'), chalk.gray('to initialize.'));
    return;
  }

  const stackPath = join(projectRoot, '.harness/research/tech-stack.yaml');

  // Show existing stack
  if (options.show || existsSync(stackPath)) {
    if (existsSync(stackPath)) {
      const content = await readFile(stackPath, 'utf-8');
      console.log();
      console.log(chalk.bold('🔧 Tech Stack'));
      console.log();
      console.log(formatStackDisplay(content));

      if (!options.show) {
        console.log();
        console.log(chalk.gray('Use --show to only view, or run without flags to regenerate.'));
      }
      return;
    } else {
      console.log(chalk.yellow('No tech stack defined yet.'));
    }
  }

  // Update phase
  await updateCurrentPhase(projectRoot, 'stack');

  console.log();
  console.log(chalk.bold('🔧 Tech Stack Recommendation'));
  console.log();

  // Gather context
  const context = await gatherContext(projectRoot);

  const spinner = ora('Analyzing requirements and generating recommendations...').start();

  const runner = getAgentRunner(projectRoot);

  const prompt = `Based on the following project context, recommend a tech stack:

${context}

Consider:
1. The project requirements and complexity
2. Developer experience and productivity
3. Performance and scalability needs
4. Community support and ecosystem
5. Learning curve and team expertise

Provide recommendations in YAML format:
\`\`\`yaml
tech_stack:
  frontend:
    framework: "..."
    language: "..."
    styling: "..."
    state_management: "..."
    rationale: |
      ...

  backend:
    runtime: "..."
    framework: "..."
    api_style: "..."
    rationale: |
      ...

  database:
    primary: "..."
    orm: "..."
    rationale: |
      ...

  infrastructure:
    hosting: "..."
    ci_cd: "..."
    monitoring: "..."
    rationale: |
      ...

  dev_tools:
    package_manager: "..."
    bundler: "..."
    testing: "..."
    linting: "..."

  alternatives_considered:
    - option: "..."
      pros:
        - "..."
      cons:
        - "..."
      why_not: "..."

  implementation_notes: |
    ...
\`\`\``;

  try {
    const result = await runner.runPrint('tech_stack', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      const yamlMatch = result.output.match(/```yaml\n([\s\S]*?)\n```/);

      if (yamlMatch) {
        await mkdir(join(projectRoot, '.harness/research'), { recursive: true });
        await writeFile(stackPath, yamlMatch[1], 'utf-8');

        console.log(chalk.green('✓'), 'Tech stack recommendation generated');
        console.log();
        console.log(formatStackDisplay(yamlMatch[1]));
      } else {
        console.log(chalk.yellow('⚠️'), 'No YAML block found, saving raw output');
        await mkdir(join(projectRoot, '.harness/research'), { recursive: true });
        await writeFile(
          join(projectRoot, '.harness/research/tech-stack.md'),
          result.output,
          'utf-8'
        );
        console.log(result.output);
      }

      console.log();
      console.log(chalk.bold('Next steps:'));
      console.log(chalk.cyan('   Review the recommendations above'));
      console.log(chalk.cyan('   Run'), chalk.white('harness 07-architect'), chalk.cyan('to design the architecture'));
    } else {
      console.log(chalk.red('✗'), 'Tech stack analysis failed');
      console.log(chalk.gray(result.error));
    }
  } catch (error) {
    spinner.fail('Tech stack analysis failed');
    throw error;
  }
}

async function gatherContext(projectRoot: string): Promise<string> {
  let context = '';

  // Load requirements
  const requirements = await listRequirements(projectRoot);
  if (requirements.length > 0) {
    context += '## Requirements Summary\n';
    context += `Total: ${requirements.length} requirements\n\n`;

    // Group by type
    const byType = new Map<string, number>();
    for (const req of requirements) {
      byType.set(req.type, (byType.get(req.type) || 0) + 1);
    }
    context += 'By type:\n';
    for (const [type, count] of byType) {
      context += `- ${type}: ${count}\n`;
    }
    context += '\n';

    // Key requirements
    const critical = requirements.filter(r => r.priority === 'critical' || r.priority === 'high');
    if (critical.length > 0) {
      context += 'Key requirements:\n';
      for (const req of critical.slice(0, 10)) {
        context += `- ${req.title}\n`;
      }
      context += '\n';
    }
  }

  // Load discovery data
  const researchDir = join(projectRoot, '.harness/research');
  for (const file of ['discovery.yaml', 'synthesis.yaml']) {
    const path = join(researchDir, file);
    if (existsSync(path)) {
      context += `## ${file}\n\`\`\`yaml\n`;
      context += await readFile(path, 'utf-8');
      context += '\n```\n\n';
    }
  }

  // Check for prototypes
  const prototypesDir = join(projectRoot, 'prototypes/screens');
  if (existsSync(prototypesDir)) {
    const { readdir } = await import('fs/promises');
    const files = await readdir(prototypesDir);
    const htmlFiles = files.filter(f => f.endsWith('.html'));
    if (htmlFiles.length > 0) {
      context += `## Prototypes\n${htmlFiles.length} UI prototypes exist\n\n`;
    }
  }

  return context;
}

function formatStackDisplay(yaml: string): string {
  const lines: string[] = [];

  // Extract key info from YAML
  const frontendMatch = yaml.match(/frontend:[\s\S]*?framework:\s*"?([^"\n]+)"?/);
  const backendMatch = yaml.match(/backend:[\s\S]*?framework:\s*"?([^"\n]+)"?/);
  const runtimeMatch = yaml.match(/runtime:\s*"?([^"\n]+)"?/);
  const databaseMatch = yaml.match(/primary:\s*"?([^"\n]+)"?/);
  const hostingMatch = yaml.match(/hosting:\s*"?([^"\n]+)"?/);

  lines.push(chalk.gray('Frontend:'));
  if (frontendMatch) {
    lines.push(chalk.white(`  Framework: ${frontendMatch[1]}`));
  }

  lines.push('');
  lines.push(chalk.gray('Backend:'));
  if (runtimeMatch) {
    lines.push(chalk.white(`  Runtime: ${runtimeMatch[1]}`));
  }
  if (backendMatch) {
    lines.push(chalk.white(`  Framework: ${backendMatch[1]}`));
  }

  lines.push('');
  lines.push(chalk.gray('Database:'));
  if (databaseMatch) {
    lines.push(chalk.white(`  Primary: ${databaseMatch[1]}`));
  }

  lines.push('');
  lines.push(chalk.gray('Infrastructure:'));
  if (hostingMatch) {
    lines.push(chalk.white(`  Hosting: ${hostingMatch[1]}`));
  }

  lines.push('');
  lines.push(chalk.gray('Full details: .harness/research/tech-stack.yaml'));

  return lines.join('\n');
}
