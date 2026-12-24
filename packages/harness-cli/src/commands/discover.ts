// ============================================================================
// Discover Command - Interactive discovery interview
// ============================================================================

import chalk from 'chalk';
import ora from 'ora';
import { createInterface } from 'readline';
import { writeFile, readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import {
  findProjectRoot,
  loadState,
  updateCurrentPhase,
  getAgentRunner,
  PROMPT_TEMPLATES,
} from '@harness/core';

const DISCOVERY_DIR = '.harness/research';
const DISCOVERY_FILE = 'discovery.yaml';

interface DiscoverOptions {
  resume?: boolean;
  nonInteractive?: boolean;
}

export async function discoverCommand(options: DiscoverOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    console.log(chalk.gray('Run'), chalk.white('harness init'), chalk.gray('to initialize.'));
    return;
  }

  // Update phase
  await updateCurrentPhase(projectRoot, 'discover');

  console.log();
  console.log(chalk.bold('🔍 Discovery Interview'));
  console.log(chalk.gray('   Let\'s understand what you want to build.'));
  console.log();

  // Check for existing discovery
  const discoveryPath = join(projectRoot, DISCOVERY_DIR, DISCOVERY_FILE);
  let existingDiscovery = '';

  if (existsSync(discoveryPath) && options.resume) {
    existingDiscovery = await readFile(discoveryPath, 'utf-8');
    console.log(chalk.yellow('📋 Resuming from previous discovery session...'));
    console.log();
  }

  if (options.nonInteractive) {
    await runNonInteractiveDiscovery(projectRoot, existingDiscovery);
  } else {
    await runInteractiveDiscovery(projectRoot, existingDiscovery);
  }
}

async function runInteractiveDiscovery(projectRoot: string, existingDiscovery: string): Promise<void> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (prompt: string): Promise<string> => {
    return new Promise((resolve) => {
      rl.question(prompt, resolve);
    });
  };

  const discovery: DiscoveryData = existingDiscovery
    ? parseDiscovery(existingDiscovery)
    : createEmptyDiscovery();

  try {
    // Vision
    if (!discovery.vision) {
      console.log(chalk.cyan('1. Project Vision'));
      console.log(chalk.gray('   What are you building? Describe your project in a few sentences.'));
      console.log();
      discovery.vision = await question(chalk.white('   > '));
      console.log();
      await saveDiscovery(projectRoot, discovery);
    } else {
      console.log(chalk.green('✓ Vision:'), chalk.gray(truncate(discovery.vision, 60)));
    }

    // Problem
    if (!discovery.problem) {
      console.log(chalk.cyan('2. Problem Statement'));
      console.log(chalk.gray('   What problem does this solve? Who has this problem?'));
      console.log();
      discovery.problem = await question(chalk.white('   > '));
      console.log();
      await saveDiscovery(projectRoot, discovery);
    } else {
      console.log(chalk.green('✓ Problem:'), chalk.gray(truncate(discovery.problem, 60)));
    }

    // Target Users
    if (!discovery.targetUsers || discovery.targetUsers.length === 0) {
      console.log(chalk.cyan('3. Target Users'));
      console.log(chalk.gray('   Who will use this? Describe your primary users.'));
      console.log(chalk.gray('   (Enter one per line, empty line when done)'));
      console.log();

      const users: string[] = [];
      let input: string;
      while ((input = await question(chalk.white('   > '))) !== '') {
        users.push(input);
      }
      discovery.targetUsers = users;
      console.log();
      await saveDiscovery(projectRoot, discovery);
    } else {
      console.log(chalk.green('✓ Target Users:'), chalk.gray(discovery.targetUsers.join(', ')));
    }

    // Key Features
    if (!discovery.keyFeatures || discovery.keyFeatures.length === 0) {
      console.log(chalk.cyan('4. Key Features'));
      console.log(chalk.gray('   What are the must-have features?'));
      console.log(chalk.gray('   (Enter one per line, empty line when done)'));
      console.log();

      const features: string[] = [];
      let input: string;
      while ((input = await question(chalk.white('   > '))) !== '') {
        features.push(input);
      }
      discovery.keyFeatures = features;
      console.log();
      await saveDiscovery(projectRoot, discovery);
    } else {
      console.log(chalk.green('✓ Key Features:'), chalk.gray(`${discovery.keyFeatures.length} features`));
    }

    // Nice-to-Have Features
    if (!discovery.niceToHave || discovery.niceToHave.length === 0) {
      console.log(chalk.cyan('5. Nice-to-Have Features'));
      console.log(chalk.gray('   What features would be nice but aren\'t critical?'));
      console.log(chalk.gray('   (Enter one per line, empty line when done)'));
      console.log();

      const niceToHave: string[] = [];
      let input: string;
      while ((input = await question(chalk.white('   > '))) !== '') {
        niceToHave.push(input);
      }
      discovery.niceToHave = niceToHave;
      console.log();
      await saveDiscovery(projectRoot, discovery);
    } else {
      console.log(chalk.green('✓ Nice-to-Have:'), chalk.gray(`${discovery.niceToHave.length} features`));
    }

    // Technical Constraints
    if (!discovery.constraints || discovery.constraints.length === 0) {
      console.log(chalk.cyan('6. Technical Constraints'));
      console.log(chalk.gray('   Any technical requirements or constraints?'));
      console.log(chalk.gray('   (e.g., must use React, needs to work offline, etc.)'));
      console.log(chalk.gray('   (Enter one per line, empty line when done)'));
      console.log();

      const constraints: string[] = [];
      let input: string;
      while ((input = await question(chalk.white('   > '))) !== '') {
        constraints.push(input);
      }
      discovery.constraints = constraints;
      console.log();
      await saveDiscovery(projectRoot, discovery);
    } else {
      console.log(chalk.green('✓ Constraints:'), chalk.gray(`${discovery.constraints.length} constraints`));
    }

    // Existing Solutions
    if (!discovery.existingSolutions) {
      console.log(chalk.cyan('7. Existing Solutions'));
      console.log(chalk.gray('   What do people currently use to solve this problem?'));
      console.log(chalk.gray('   (Competitors, workarounds, etc.)'));
      console.log();
      discovery.existingSolutions = await question(chalk.white('   > '));
      console.log();
      await saveDiscovery(projectRoot, discovery);
    } else {
      console.log(chalk.green('✓ Existing Solutions:'), chalk.gray(truncate(discovery.existingSolutions, 60)));
    }

    // Success Criteria
    if (!discovery.successCriteria) {
      console.log(chalk.cyan('8. Success Criteria'));
      console.log(chalk.gray('   How will you know if this project is successful?'));
      console.log();
      discovery.successCriteria = await question(chalk.white('   > '));
      console.log();
      await saveDiscovery(projectRoot, discovery);
    } else {
      console.log(chalk.green('✓ Success Criteria:'), chalk.gray(truncate(discovery.successCriteria, 60)));
    }

    // Timeline
    if (!discovery.timeline) {
      console.log(chalk.cyan('9. Timeline'));
      console.log(chalk.gray('   Any timeline constraints? (e.g., MVP in 2 weeks)'));
      console.log();
      discovery.timeline = await question(chalk.white('   > '));
      console.log();
      await saveDiscovery(projectRoot, discovery);
    } else {
      console.log(chalk.green('✓ Timeline:'), chalk.gray(discovery.timeline));
    }

    // Additional Notes
    if (!discovery.additionalNotes) {
      console.log(chalk.cyan('10. Additional Notes'));
      console.log(chalk.gray('    Anything else important to know?'));
      console.log();
      discovery.additionalNotes = await question(chalk.white('    > '));
      console.log();
      await saveDiscovery(projectRoot, discovery);
    }

    // Mark as complete
    discovery.status = 'complete';
    discovery.completedAt = new Date().toISOString();
    await saveDiscovery(projectRoot, discovery);

    console.log();
    console.log(chalk.green('✅ Discovery interview complete!'));
    console.log();
    console.log(chalk.bold('Summary:'));
    console.log(chalk.gray(`   Vision: ${truncate(discovery.vision || '', 50)}`));
    console.log(chalk.gray(`   Features: ${discovery.keyFeatures?.length || 0} must-have, ${discovery.niceToHave?.length || 0} nice-to-have`));
    console.log(chalk.gray(`   Constraints: ${discovery.constraints?.length || 0}`));
    console.log();
    console.log(chalk.bold('Next steps:'));
    console.log(chalk.cyan('   Run'), chalk.white('harness 03-analyze'), chalk.cyan('for market analysis'));
    console.log(chalk.cyan('   Or run'), chalk.white('harness 04-prototype'), chalk.cyan('to start prototyping'));
    console.log();

  } finally {
    rl.close();
  }
}

async function runNonInteractiveDiscovery(projectRoot: string, existingDiscovery: string): Promise<void> {
  const spinner = ora('Running AI-assisted discovery...').start();

  try {
    const runner = getAgentRunner(projectRoot);
    const result = await runner.runPrint(
      'interview',
      existingDiscovery
        ? PROMPT_TEMPLATES.interview_continue(existingDiscovery)
        : PROMPT_TEMPLATES.interview_start,
      { projectRoot }
    );

    spinner.stop();

    if (result.success) {
      console.log(result.output);

      // Extract and save any YAML blocks
      const yamlMatch = result.output.match(/```yaml\n([\s\S]*?)\n```/);
      if (yamlMatch) {
        const discoveryDir = join(projectRoot, DISCOVERY_DIR);
        await mkdir(discoveryDir, { recursive: true });
        await writeFile(join(discoveryDir, DISCOVERY_FILE), yamlMatch[1], 'utf-8');
        console.log();
        console.log(chalk.green('✓ Discovery data saved'));
      }
    } else {
      console.log(chalk.red('Discovery failed:'), result.error);
    }
  } catch (error) {
    spinner.fail('Discovery failed');
    console.error(chalk.red('Error:'), error);
  }
}

// Types and helpers

interface DiscoveryData {
  status: 'in_progress' | 'complete';
  createdAt: string;
  completedAt?: string;
  vision?: string;
  problem?: string;
  targetUsers?: string[];
  keyFeatures?: string[];
  niceToHave?: string[];
  constraints?: string[];
  existingSolutions?: string;
  successCriteria?: string;
  timeline?: string;
  additionalNotes?: string;
}

function createEmptyDiscovery(): DiscoveryData {
  return {
    status: 'in_progress',
    createdAt: new Date().toISOString(),
  };
}

function parseDiscovery(yaml: string): DiscoveryData {
  // Simple YAML parsing for our structure
  const data: DiscoveryData = createEmptyDiscovery();

  const lines = yaml.split('\n');
  let currentKey = '';
  let currentList: string[] = [];
  let inList = false;

  for (const line of lines) {
    const keyMatch = line.match(/^(\w+):\s*(.*)$/);
    const listItemMatch = line.match(/^\s+-\s*(.+)$/);

    if (keyMatch) {
      // Save previous list if any
      if (inList && currentKey) {
        (data as any)[currentKey] = currentList;
        currentList = [];
        inList = false;
      }

      currentKey = keyMatch[1];
      const value = keyMatch[2].trim();

      if (value && !value.startsWith('|')) {
        (data as any)[currentKey] = value;
      } else if (value === '') {
        inList = true;
      }
    } else if (listItemMatch && inList) {
      currentList.push(listItemMatch[1]);
    }
  }

  // Save final list
  if (inList && currentKey) {
    (data as any)[currentKey] = currentList;
  }

  return data;
}

async function saveDiscovery(projectRoot: string, data: DiscoveryData): Promise<void> {
  const discoveryDir = join(projectRoot, DISCOVERY_DIR);
  await mkdir(discoveryDir, { recursive: true });

  const yaml = formatDiscoveryYaml(data);
  await writeFile(join(discoveryDir, DISCOVERY_FILE), yaml, 'utf-8');
}

function formatDiscoveryYaml(data: DiscoveryData): string {
  const lines: string[] = [
    `status: ${data.status}`,
    `createdAt: ${data.createdAt}`,
  ];

  if (data.completedAt) {
    lines.push(`completedAt: ${data.completedAt}`);
  }

  if (data.vision) {
    lines.push(`vision: |`);
    lines.push(`  ${data.vision.replace(/\n/g, '\n  ')}`);
  }

  if (data.problem) {
    lines.push(`problem: |`);
    lines.push(`  ${data.problem.replace(/\n/g, '\n  ')}`);
  }

  if (data.targetUsers?.length) {
    lines.push(`targetUsers:`);
    for (const user of data.targetUsers) {
      lines.push(`  - ${user}`);
    }
  }

  if (data.keyFeatures?.length) {
    lines.push(`keyFeatures:`);
    for (const feature of data.keyFeatures) {
      lines.push(`  - ${feature}`);
    }
  }

  if (data.niceToHave?.length) {
    lines.push(`niceToHave:`);
    for (const feature of data.niceToHave) {
      lines.push(`  - ${feature}`);
    }
  }

  if (data.constraints?.length) {
    lines.push(`constraints:`);
    for (const constraint of data.constraints) {
      lines.push(`  - ${constraint}`);
    }
  }

  if (data.existingSolutions) {
    lines.push(`existingSolutions: |`);
    lines.push(`  ${data.existingSolutions.replace(/\n/g, '\n  ')}`);
  }

  if (data.successCriteria) {
    lines.push(`successCriteria: |`);
    lines.push(`  ${data.successCriteria.replace(/\n/g, '\n  ')}`);
  }

  if (data.timeline) {
    lines.push(`timeline: ${data.timeline}`);
  }

  if (data.additionalNotes) {
    lines.push(`additionalNotes: |`);
    lines.push(`  ${data.additionalNotes.replace(/\n/g, '\n  ')}`);
  }

  return lines.join('\n');
}

function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) {
    return str;
  }
  return str.substring(0, maxLength - 3) + '...';
}
