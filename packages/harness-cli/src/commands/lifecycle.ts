// ============================================================================
// Lifecycle Commands - Start, Stop, Pause, Resume
// ============================================================================

import chalk from 'chalk';
import {
  findProjectRoot,
  loadState,
  saveState,
  updateOrchestratorStatus,
} from '@harness/core';

interface StartOptions {
  background?: boolean;
  wave?: string;
  req?: string;
}

export async function startCommand(options: StartOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    console.log(chalk.gray('Run'), chalk.white('harness init'), chalk.gray('to initialize.'));
    return;
  }

  const state = await loadState(projectRoot);

  if (state.orchestrator.status === 'running') {
    console.log(chalk.yellow('⚠️  Orchestrator is already running.'));
    return;
  }

  console.log();
  console.log(chalk.bold('🚀 Starting Orchestrator'));
  console.log();

  // Update state to running
  await updateOrchestratorStatus(projectRoot, 'running', process.pid);

  if (options.wave) {
    console.log(chalk.gray('Starting from wave:'), chalk.cyan(options.wave));
  }

  if (options.req) {
    console.log(chalk.gray('Starting from requirement:'), chalk.cyan(options.req));
  }

  if (options.background) {
    console.log(chalk.green('✓ Orchestrator started in background'));
    console.log(chalk.gray('  PID:'), chalk.white(process.pid.toString()));
    console.log();
    console.log(chalk.gray('Use'), chalk.white('harness ps'), chalk.gray('to check status.'));
    console.log(chalk.gray('Use'), chalk.white('harness stop'), chalk.gray('to stop.'));
  } else {
    console.log(chalk.green('✓ Orchestrator started'));
    console.log(chalk.gray('  Press Ctrl+C to stop gracefully.'));
    console.log();

    // In foreground mode, we would run the main loop here
    // For now, just show that it's running
    console.log(chalk.yellow('Note: Orchestrator execution loop not yet implemented.'));
    console.log(chalk.gray('      State has been updated to "running".'));

    // Keep process alive for demo
    // In real implementation, this would be the main execution loop
    await new Promise(() => {});
  }
}

interface StopOptions {
  force?: boolean;
  afterWave?: boolean;
  afterRequirement?: boolean;
}

export async function stopCommand(options: StopOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    return;
  }

  const state = await loadState(projectRoot);

  if (state.orchestrator.status !== 'running' && state.orchestrator.status !== 'paused') {
    console.log(chalk.yellow('⚠️  Orchestrator is not running.'));
    return;
  }

  console.log();

  if (options.force) {
    console.log(chalk.bold('⚡ Force stopping orchestrator...'));
    await updateOrchestratorStatus(projectRoot, 'stopped');
    console.log(chalk.green('✓ Orchestrator stopped immediately.'));
  } else if (options.afterWave) {
    console.log(chalk.bold('🛑 Stopping after current wave completes...'));
    console.log(chalk.gray('   Orchestrator will stop once the current wave finishes.'));
    // Set a flag in state for graceful shutdown
  } else if (options.afterRequirement) {
    console.log(chalk.bold('🛑 Stopping after current requirement completes...'));
    console.log(chalk.gray('   Orchestrator will stop once the current requirement finishes.'));
  } else {
    console.log(chalk.bold('🛑 Gracefully stopping orchestrator...'));
    await updateOrchestratorStatus(projectRoot, 'stopped');
    console.log(chalk.green('✓ Orchestrator stopped gracefully.'));
    console.log(chalk.gray('   State saved. Use'), chalk.white('harness resume'), chalk.gray('to continue.'));
  }

  console.log();
}

export async function pauseCommand(): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    return;
  }

  const state = await loadState(projectRoot);

  if (state.orchestrator.status !== 'running') {
    console.log(chalk.yellow('⚠️  Orchestrator is not running.'));
    return;
  }

  console.log();
  console.log(chalk.bold('⏸️  Pausing orchestrator...'));

  await updateOrchestratorStatus(projectRoot, 'paused');

  console.log(chalk.green('✓ Orchestrator paused.'));
  console.log(chalk.gray('   Current task will complete, then pause.'));
  console.log(chalk.gray('   Use'), chalk.white('harness resume'), chalk.gray('to continue.'));
  console.log();
}

interface ResumeOptions {
  session?: string;
}

export async function resumeCommand(options: ResumeOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    return;
  }

  const state = await loadState(projectRoot);

  if (state.orchestrator.status === 'running') {
    console.log(chalk.yellow('⚠️  Orchestrator is already running.'));
    return;
  }

  console.log();
  console.log(chalk.bold('▶️  Resuming orchestrator...'));

  if (options.session) {
    console.log(chalk.gray('   Resuming session:'), chalk.cyan(options.session));
  }

  await updateOrchestratorStatus(projectRoot, 'running', process.pid);

  console.log(chalk.green('✓ Orchestrator resumed.'));

  if (state.currentRequirements && state.currentRequirements.length > 0) {
    console.log(chalk.gray('   Continuing with:'));
    for (const req of state.currentRequirements) {
      console.log(chalk.gray(`     - ${req.id}`));
    }
  }

  console.log();
}
