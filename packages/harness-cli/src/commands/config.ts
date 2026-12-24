// ============================================================================
// Config Command - Configure harness settings
// ============================================================================

import chalk from 'chalk';
import {
  findProjectRoot,
  loadConfig,
  saveConfig,
  setMode,
  validateConfig,
} from '@harness/core';
import type { AutomationMode } from '@harness/types';

interface ConfigOptions {
  mode?: string;
  show?: boolean;
}

export async function configCommand(options: ConfigOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    console.log(chalk.gray('Run'), chalk.white('harness init'), chalk.gray('to initialize.'));
    return;
  }

  const config = await loadConfig(projectRoot);

  if (options.show || (!options.mode)) {
    // Show current configuration
    console.log();
    console.log(chalk.bold('⚙️  Harness Configuration'));
    console.log();

    console.log(chalk.gray('Mode:'), chalk.cyan(config.mode));
    console.log();

    console.log(chalk.gray('Automation:'));
    console.log(chalk.gray('  Auto Commit:'), formatBool(config.automation.autoCommit));
    console.log(chalk.gray('  Auto Push:'), formatBool(config.automation.autoPush));
    console.log(chalk.gray('  Auto Deploy:'), formatBool(config.automation.autoDeploy));
    console.log(chalk.gray('  Skip PR Review:'), formatBool(config.automation.skipPrReview));
    console.log(chalk.gray('  Skip Approval Prompts:'), formatBool(config.automation.skipApprovalPrompts));
    console.log();

    console.log(chalk.gray('Execution:'));
    console.log(chalk.gray('  Max Parallel Agents:'), chalk.white(config.execution.maxParallelAgents.toString()));
    console.log(chalk.gray('  Max Parallel Per Repo:'), chalk.white(config.execution.maxParallelPerRepo.toString()));
    console.log(chalk.gray('  Queue Overflow:'), chalk.white(config.execution.queueOverflow));
    console.log();

    console.log(chalk.gray('Model Routing:'), formatBool(config.modelRouting.enabled));
    if (config.modelRouting.enabled) {
      console.log(chalk.gray('  Simple Tasks:'), chalk.white(config.modelRouting.routingRules.simple.model));
      console.log(chalk.gray('  Standard Tasks:'), chalk.white(config.modelRouting.routingRules.standard.model));
      console.log(chalk.gray('  Complex Tasks:'), chalk.white(config.modelRouting.routingRules.complex.model));
    }
    console.log();

    console.log(chalk.gray('Guardrails:'));
    console.log(chalk.gray('  Max Files Per Requirement:'), chalk.white(config.guardrails.maxFilesPerRequirement.toString()));
    console.log(chalk.gray('  Max Lines Changed:'), chalk.white(config.guardrails.maxLinesChanged.toString()));
    console.log(chalk.gray('  Blocked Operations:'), chalk.white(config.guardrails.blockedOperations.join(', ')));
    console.log();

    return;
  }

  if (options.mode) {
    const validModes: AutomationMode[] = ['solo', 'team', 'hybrid'];
    const mode = options.mode.toLowerCase() as AutomationMode;

    if (!validModes.includes(mode)) {
      console.log(chalk.red(`Error: Invalid mode "${options.mode}".`));
      console.log(chalk.gray('Valid modes:'), chalk.white('solo, team, hybrid'));
      return;
    }

    await setMode(projectRoot, mode);

    console.log();
    console.log(chalk.green(`✓ Mode set to: ${chalk.bold(mode)}`));
    console.log();

    switch (mode) {
      case 'solo':
        console.log(chalk.gray('  Solo mode: Full automation enabled'));
        console.log(chalk.gray('  - Auto commit, push, and deploy'));
        console.log(chalk.gray('  - Skip PR reviews and approvals'));
        break;
      case 'team':
        console.log(chalk.gray('  Team mode: Review-focused'));
        console.log(chalk.gray('  - Auto commit only'));
        console.log(chalk.gray('  - Requires PR review and approvals'));
        break;
      case 'hybrid':
        console.log(chalk.gray('  Hybrid mode: Balanced automation'));
        console.log(chalk.gray('  - Auto commit and push'));
        console.log(chalk.gray('  - Deploy to staging only'));
        console.log(chalk.gray('  - Requires PR review'));
        break;
    }

    console.log();
    console.log(chalk.gray('Use'), chalk.white('harness config --show'), chalk.gray('to see all settings.'));
    console.log();
  }
}

function formatBool(value: boolean | string): string {
  if (typeof value === 'string') {
    return chalk.yellow(value);
  }
  return value ? chalk.green('Yes') : chalk.red('No');
}
