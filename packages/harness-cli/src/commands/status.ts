// ============================================================================
// Status Command - Show progress summary
// ============================================================================

import chalk from 'chalk';
import {
  loadState,
  loadConfig,
  getPhaseNumber,
  getPhaseDisplayName,
  findProjectRoot,
  getRequirementStats,
  getDetailedWaveStatus,
  listRequirements,
} from '@harness/core';

interface StatusOptions {
  detailed?: boolean;
}

export async function statusCommand(options: StatusOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    console.log(chalk.gray('Run'), chalk.white('harness init'), chalk.gray('to initialize.'));
    return;
  }

  const state = await loadState(projectRoot);
  const config = await loadConfig(projectRoot);
  const stats = await getRequirementStats(projectRoot);

  console.log();

  // Header
  const projectName = projectRoot.split(/[/\\]/).pop() || 'Unknown';
  console.log(chalk.bold(`Project: ${projectName}`));

  // Current command/phase
  const phaseNum = getPhaseNumber(state.currentPhase);
  const phaseName = getPhaseDisplayName(state.currentPhase);

  if (state.currentWave && state.totalWaves) {
    console.log(
      chalk.gray('Current Command:'),
      chalk.cyan(`${phaseNum}-${state.currentPhase}`),
      chalk.gray(`(Wave ${state.currentWave} of ${state.totalWaves})`)
    );
  } else {
    console.log(chalk.gray('Current Phase:'), chalk.cyan(`${phaseNum}-${state.currentPhase}`), chalk.gray(`(${phaseName})`));
  }

  // Mode
  console.log(chalk.gray('Mode:'), chalk.yellow(config.mode));

  // Orchestrator status
  const statusColors: Record<string, (text: string) => string> = {
    idle: chalk.gray,
    running: chalk.green,
    paused: chalk.yellow,
    stopped: chalk.red,
    crashed: chalk.red,
  };
  const statusColor = statusColors[state.orchestrator.status] || chalk.white;
  console.log(chalk.gray('Orchestrator:'), statusColor(state.orchestrator.status.toUpperCase()));

  console.log();

  // Requirements Summary
  console.log(chalk.bold('Requirements Summary:'));
  console.log(chalk.gray('  Total:      '), chalk.white(stats.total.toString().padStart(4)));
  console.log(chalk.gray('  Pending:    '), chalk.yellow(stats.pending.toString().padStart(4)));
  console.log(chalk.gray('  In Progress:'), chalk.blue(stats.inProgress.toString().padStart(4)));
  console.log(chalk.gray('  Completed:  '), chalk.green(stats.completed.toString().padStart(4)));
  console.log(chalk.gray('  Failed:     '), chalk.red(stats.failed.toString().padStart(4)));

  if (stats.blocked > 0) {
    console.log(chalk.gray('  Blocked:    '), chalk.magenta(stats.blocked.toString().padStart(4)));
  }

  // Detailed view
  if (options.detailed) {
    console.log();
    await showDetailedStatus(projectRoot, state);
  }

  console.log();
}

async function showDetailedStatus(projectRoot: string, state: any): Promise<void> {
  const waveStatuses = await getDetailedWaveStatus(projectRoot);

  if (waveStatuses.length === 0) {
    console.log(chalk.gray('No waves defined yet.'));
    return;
  }

  console.log(chalk.bold('Wave Summary:'));

  for (const wave of waveStatuses) {
    let statusIndicator: string;
    let statusText: string;

    switch (wave.status) {
      case 'completed':
        statusIndicator = chalk.green('✓');
        statusText = chalk.green(`[${wave.completed}/${wave.total} DONE]`);
        break;
      case 'in_progress':
        statusIndicator = chalk.blue('▶');
        statusText = chalk.blue(`[${wave.completed}/${wave.total} DONE, ${wave.inProgress} RUNNING]`);
        break;
      case 'blocked':
        statusIndicator = chalk.yellow('⏸');
        statusText = chalk.yellow(`[${wave.completed}/${wave.total} BLOCKED by Wave ${wave.blockedBy?.join(', ')}]`);
        break;
      default:
        statusIndicator = chalk.gray('○');
        statusText = chalk.gray(`[${wave.completed}/${wave.total} PENDING]`);
    }

    console.log(`  ${statusIndicator} Wave ${wave.waveId}: ${wave.name.padEnd(20)} ${statusText}`);
  }

  // Currently running requirements
  if (state.currentRequirements && state.currentRequirements.length > 0) {
    console.log();
    console.log(chalk.bold(`Currently Running (${state.currentRequirements.length}):`));

    const requirements = await listRequirements(projectRoot);

    for (const progress of state.currentRequirements) {
      const req = requirements.find(r => r.id === progress.id);
      const title = req?.title || 'Unknown';
      const repo = req?.repo || 'unknown';

      console.log(chalk.gray(`  - ${progress.id}:`), chalk.white(title), chalk.gray(`(${repo})`));

      if (progress.partialProgress?.lastAction) {
        console.log(chalk.gray(`    Last action: ${progress.partialProgress.lastAction}`));
      }
    }
  }

  // Queue
  if (state.queue && state.queue.length > 0) {
    console.log();
    console.log(chalk.gray(`Queue: ${state.queue.length} requirements pending`));
  }
}
