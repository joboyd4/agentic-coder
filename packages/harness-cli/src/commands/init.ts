// ============================================================================
// Init Command - Initialize harness in current directory
// ============================================================================

import chalk from 'chalk';
import ora from 'ora';
import { existsSync } from 'fs';
import { join } from 'path';
import {
  initializeHarnessStructure,
  isHarnessProject,
} from '@harness/core';
import { saveConfig, getDefaultConfig } from '@harness/core';
import { saveState, getDefaultState } from '@harness/core';

interface InitOptions {
  force?: boolean;
}

export async function initCommand(options: InitOptions): Promise<void> {
  const projectRoot = process.cwd();

  console.log();
  console.log(chalk.bold('🚀 Initializing Agentic Coding Harness'));
  console.log();

  // Check if already initialized
  if (isHarnessProject(projectRoot) && !options.force) {
    console.log(chalk.yellow('⚠️  Harness already initialized in this directory.'));
    console.log(chalk.gray('   Use --force to reinitialize.'));
    console.log();
    return;
  }

  const spinner = ora('Creating directory structure...').start();

  try {
    // Create directory structure
    await initializeHarnessStructure(projectRoot);
    spinner.succeed('Directory structure created');

    // Create default config
    spinner.start('Creating default configuration...');
    const config = getDefaultConfig();
    await saveConfig(projectRoot, config);
    spinner.succeed('Configuration created');

    // Create initial state
    spinner.start('Initializing workflow state...');
    const state = getDefaultState();
    await saveState(projectRoot, state);
    spinner.succeed('Workflow state initialized');

    // Create .gitignore entries
    spinner.start('Updating .gitignore...');
    await updateGitignore(projectRoot);
    spinner.succeed('.gitignore updated');

    console.log();
    console.log(chalk.green('✅ Harness initialized successfully!'));
    console.log();
    console.log(chalk.bold('Directory structure created:'));
    console.log(chalk.gray('  .harness/           - Harness configuration and state'));
    console.log(chalk.gray('  prototypes/         - HTML/CSS prototypes'));
    console.log(chalk.gray('  design-system/      - Design tokens and components'));
    console.log();
    console.log(chalk.bold('Next steps:'));
    console.log(chalk.cyan('  1. Run'), chalk.white('harness config --mode solo'), chalk.cyan('to enable full automation'));
    console.log(chalk.cyan('  2. Run'), chalk.white('harness 02-discover'), chalk.cyan('to start the discovery interview'));
    console.log();
    console.log(chalk.gray('Run'), chalk.white('harness --help'), chalk.gray('to see all available commands.'));
    console.log();
  } catch (error) {
    spinner.fail('Initialization failed');
    console.error(chalk.red('Error:'), error);
    process.exit(1);
  }
}

async function updateGitignore(projectRoot: string): Promise<void> {
  const gitignorePath = join(projectRoot, '.gitignore');
  const { readFile, writeFile } = await import('fs/promises');

  const entriesToAdd = [
    '# Harness',
    '.harness/cache/',
    '.harness/sessions/',
    '.harness/logs/',
    '.harness/analytics/',
    '.harness/checkpoints/',
    '',
  ];

  let content = '';
  if (existsSync(gitignorePath)) {
    content = await readFile(gitignorePath, 'utf-8');
  }

  // Check if already has harness entries
  if (content.includes('# Harness')) {
    return;
  }

  content += '\n' + entriesToAdd.join('\n');
  await writeFile(gitignorePath, content, 'utf-8');
}
