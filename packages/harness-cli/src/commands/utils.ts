// ============================================================================
// Utility Commands - ps, recover, doctor, logs, budget
// ============================================================================

import chalk from 'chalk';
import { readFile, readdir, stat, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import {
  findProjectRoot,
  loadState,
  loadConfig,
  saveConfig,
  getAgentRunner,
  listRequirements,
  updateRequirementStatus,
  listWaves,
  updateWaveStatus,
} from '@harness/core';

// ============================================================================
// PS Command - Show running agents
// ============================================================================

interface PsOptions {
  watch?: boolean;
}

export async function psCommand(options: PsOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    return;
  }

  const displayStatus = async () => {
    console.clear();
    console.log(chalk.bold('🔄 Active Processes'));
    console.log();

    const state = await loadState(projectRoot);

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
    if (state.orchestrator.pid) {
      console.log(chalk.gray('  PID:'), chalk.white(state.orchestrator.pid.toString()));
    }
    if (state.orchestrator.startedAt) {
      console.log(chalk.gray('  Started:'), chalk.white(new Date(state.orchestrator.startedAt).toLocaleString()));
    }

    console.log();

    // Current requirements in progress
    if (state.currentRequirements.length > 0) {
      console.log(chalk.gray('Currently Executing:'));
      for (const req of state.currentRequirements) {
        console.log(chalk.blue(`  ▶ ${req.id}`), chalk.gray(`(PID: ${req.agentPid || 'N/A'})`));
        if (req.partialProgress?.lastAction) {
          console.log(chalk.gray(`    Last: ${req.partialProgress.lastAction}`));
        }
      }
    } else {
      console.log(chalk.gray('No agents currently running.'));
    }

    // Queue
    if (state.queue.length > 0) {
      console.log();
      console.log(chalk.gray(`Queue: ${state.queue.length} pending`));
    }

    // Recent sessions
    const runner = getAgentRunner(projectRoot);
    const sessions = await runner.listSessions(5);

    if (sessions.length > 0) {
      console.log();
      console.log(chalk.gray('Recent Sessions:'));
      for (const session of sessions) {
        const statusIcon = session.status === 'completed' ? chalk.green('✓') :
                          session.status === 'failed' ? chalk.red('✗') :
                          session.status === 'running' ? chalk.blue('▶') : chalk.gray('○');
        console.log(`  ${statusIcon} ${session.agentType} (${session.id})`);
      }
    }

    if (options.watch) {
      console.log();
      console.log(chalk.gray('Refreshing every 2 seconds... Press Ctrl+C to stop.'));
    }
  };

  if (options.watch) {
    await displayStatus();
    setInterval(displayStatus, 2000);
    // Keep process alive
    await new Promise(() => {});
  } else {
    await displayStatus();
  }
}

// ============================================================================
// Recover Command - Recovery wizard
// ============================================================================

interface RecoverOptions {
  auto?: boolean;
  rollback?: boolean;
  status?: boolean;
}

export async function recoverCommand(options: RecoverOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    return;
  }

  console.log();
  console.log(chalk.bold('🔧 Recovery'));
  console.log();

  const state = await loadState(projectRoot);
  const requirements = await listRequirements(projectRoot);

  // Find issues
  const issues: { type: string; id: string; description: string }[] = [];

  // Crashed orchestrator
  if (state.orchestrator.status === 'crashed') {
    issues.push({
      type: 'orchestrator',
      id: 'orch-crash',
      description: 'Orchestrator crashed',
    });
  }

  // Stuck requirements (in_progress for too long)
  for (const req of requirements) {
    if (req.status === 'in_progress') {
      issues.push({
        type: 'requirement',
        id: req.id,
        description: `Requirement stuck in progress: ${req.title}`,
      });
    }
  }

  // Failed requirements
  const failed = requirements.filter(r => r.status === 'failed');
  if (failed.length > 0) {
    issues.push({
      type: 'failed_batch',
      id: 'failed-reqs',
      description: `${failed.length} failed requirements`,
    });
  }

  if (options.status || issues.length === 0) {
    if (issues.length === 0) {
      console.log(chalk.green('✓'), 'No issues detected. System healthy.');
    } else {
      console.log(chalk.yellow(`Found ${issues.length} issues:`));
      console.log();
      for (const issue of issues) {
        console.log(chalk.yellow('  ⚠️'), issue.description);
      }
    }
    return;
  }

  // Show issues
  console.log(chalk.yellow(`Found ${issues.length} issues:`));
  console.log();
  for (const issue of issues) {
    console.log(chalk.yellow('  ⚠️'), issue.description);
  }
  console.log();

  if (options.rollback) {
    console.log(chalk.cyan('Rolling back in-progress work...'));

    // Reset orchestrator
    state.orchestrator.status = 'stopped';
    state.orchestrator.pid = undefined;
    state.currentRequirements = [];

    // Reset stuck requirements to pending
    for (const req of requirements) {
      if (req.status === 'in_progress') {
        await updateRequirementStatus(projectRoot, req.id, 'pending');
        console.log(chalk.gray(`  Reset ${req.id} to pending`));
      }
    }

    console.log(chalk.green('✓'), 'Rollback complete');
    return;
  }

  if (options.auto) {
    console.log(chalk.cyan('Auto-recovering...'));

    // Reset orchestrator status
    if (state.orchestrator.status === 'crashed') {
      state.orchestrator.status = 'stopped';
      state.orchestrator.pid = undefined;
      console.log(chalk.gray('  Reset orchestrator status'));
    }

    // Clear stuck current requirements
    if (state.currentRequirements.length > 0) {
      for (const prog of state.currentRequirements) {
        await updateRequirementStatus(projectRoot, prog.id, 'pending');
        console.log(chalk.gray(`  Reset ${prog.id} to pending`));
      }
      state.currentRequirements = [];
    }

    const { saveState } = await import('@harness/core');
    await saveState(projectRoot, state);

    console.log(chalk.green('✓'), 'Auto-recovery complete');
    console.log();
    console.log(chalk.gray('Run'), chalk.white('harness start'), chalk.gray('to resume execution'));
    return;
  }

  // Interactive mode
  console.log(chalk.gray('Options:'));
  console.log(chalk.white('  --auto'), chalk.gray('     Attempt automatic recovery'));
  console.log(chalk.white('  --rollback'), chalk.gray('  Reset all in-progress work'));
  console.log(chalk.white('  --status'), chalk.gray('    Show issues without fixing'));
}

// ============================================================================
// Doctor Command - Health checks
// ============================================================================

interface DoctorOptions {
  fix?: boolean;
}

export async function doctorCommand(options: DoctorOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    return;
  }

  console.log();
  console.log(chalk.bold('🩺 Health Check'));
  console.log();

  const checks: { name: string; status: 'ok' | 'warn' | 'error'; message: string; fix?: () => Promise<void> }[] = [];

  // Check harness directory structure
  const requiredDirs = [
    '.harness/requirements',
    '.harness/waves',
    '.harness/research',
    '.harness/logs',
    '.harness/sessions',
  ];

  for (const dir of requiredDirs) {
    const fullPath = join(projectRoot, dir);
    if (existsSync(fullPath)) {
      checks.push({ name: dir, status: 'ok', message: 'Exists' });
    } else {
      checks.push({
        name: dir,
        status: 'warn',
        message: 'Missing',
        fix: async () => {
          await mkdir(fullPath, { recursive: true });
        },
      });
    }
  }

  // Check config file
  const configPath = join(projectRoot, '.harness/config.yaml');
  if (existsSync(configPath)) {
    checks.push({ name: 'config.yaml', status: 'ok', message: 'Valid' });
  } else {
    checks.push({
      name: 'config.yaml',
      status: 'error',
      message: 'Missing',
      fix: async () => {
        const { getDefaultConfig, saveConfig } = await import('@harness/core');
        await saveConfig(projectRoot, getDefaultConfig());
      },
    });
  }

  // Check state file
  const statePath = join(projectRoot, '.harness/state.yaml');
  if (existsSync(statePath)) {
    checks.push({ name: 'state.yaml', status: 'ok', message: 'Valid' });
  } else {
    checks.push({
      name: 'state.yaml',
      status: 'error',
      message: 'Missing',
      fix: async () => {
        const { getDefaultState, saveState } = await import('@harness/core');
        await saveState(projectRoot, getDefaultState());
      },
    });
  }

  // Check Claude CLI availability
  try {
    const { execSync } = await import('child_process');
    execSync('claude --version', { stdio: 'pipe' });
    checks.push({ name: 'claude CLI', status: 'ok', message: 'Available' });
  } catch {
    checks.push({
      name: 'claude CLI',
      status: 'error',
      message: 'Not found (required for agent execution)',
    });
  }

  // Check Node.js version
  const nodeVersion = process.version;
  const major = parseInt(nodeVersion.slice(1).split('.')[0], 10);
  if (major >= 18) {
    checks.push({ name: 'Node.js', status: 'ok', message: nodeVersion });
  } else {
    checks.push({ name: 'Node.js', status: 'warn', message: `${nodeVersion} (recommend 18+)` });
  }

  // Display results
  for (const check of checks) {
    const icon = check.status === 'ok' ? chalk.green('✓') :
                 check.status === 'warn' ? chalk.yellow('⚠️') :
                 chalk.red('✗');
    console.log(`${icon} ${check.name}: ${check.message}`);
  }

  // Auto-fix if requested
  const fixable = checks.filter(c => c.status !== 'ok' && c.fix);
  if (fixable.length > 0 && options.fix) {
    console.log();
    console.log(chalk.cyan('Fixing issues...'));

    for (const check of fixable) {
      if (check.fix) {
        await check.fix();
        console.log(chalk.green('✓'), `Fixed: ${check.name}`);
      }
    }
  } else if (fixable.length > 0) {
    console.log();
    console.log(chalk.gray(`${fixable.length} fixable issues. Run with --fix to repair.`));
  }

  // Summary
  const errors = checks.filter(c => c.status === 'error').length;
  const warns = checks.filter(c => c.status === 'warn').length;

  console.log();
  if (errors === 0 && warns === 0) {
    console.log(chalk.green('✓'), 'All checks passed');
  } else if (errors === 0) {
    console.log(chalk.yellow('⚠️'), `${warns} warnings`);
  } else {
    console.log(chalk.red('✗'), `${errors} errors, ${warns} warnings`);
  }
}

// ============================================================================
// Logs Command - View agent logs
// ============================================================================

interface LogsOptions {
  session?: boolean;
  lines?: string;
}

export async function logsCommand(reqId: string | undefined, options: LogsOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    return;
  }

  const logsDir = join(projectRoot, '.harness/logs');

  if (!existsSync(logsDir)) {
    console.log(chalk.yellow('No logs found.'));
    return;
  }

  const files = await readdir(logsDir);
  const logFiles = files.filter(f => f.endsWith('.log')).sort().reverse();

  if (logFiles.length === 0) {
    console.log(chalk.yellow('No log files found.'));
    return;
  }

  // Show specific requirement log
  if (reqId) {
    const matchingLogs = logFiles.filter(f => f.includes(reqId));
    if (matchingLogs.length === 0) {
      console.log(chalk.yellow(`No logs found for ${reqId}`));
      return;
    }

    const content = await readFile(join(logsDir, matchingLogs[0]), 'utf-8');
    const lines = parseInt(options.lines || '50', 10);
    const logLines = content.split('\n').slice(-lines);
    console.log(logLines.join('\n'));
    return;
  }

  // Show current session log or list logs
  if (options.session) {
    const content = await readFile(join(logsDir, logFiles[0]), 'utf-8');
    const lines = parseInt(options.lines || '100', 10);
    const logLines = content.split('\n').slice(-lines);
    console.log(logLines.join('\n'));
    return;
  }

  // List recent logs
  console.log(chalk.bold('Recent Logs:'));
  console.log();

  for (const file of logFiles.slice(0, 10)) {
    const stats = await stat(join(logsDir, file));
    const size = (stats.size / 1024).toFixed(1);
    console.log(chalk.gray(`  ${file}`), chalk.gray(`(${size}KB)`));
  }

  if (logFiles.length > 10) {
    console.log(chalk.gray(`  ... and ${logFiles.length - 10} more`));
  }

  console.log();
  console.log(chalk.gray('Use'), chalk.white('harness logs --session'), chalk.gray('to view latest'));
  console.log(chalk.gray('Use'), chalk.white('harness logs REQ-XXX'), chalk.gray('to view specific requirement'));
}

// ============================================================================
// Budget Command - Cost tracking
// ============================================================================

interface BudgetOptions {
  set?: string;
}

export async function budgetCommand(options: BudgetOptions): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    return;
  }

  const config = await loadConfig(projectRoot);
  const analyticsDir = join(projectRoot, '.harness/analytics');
  const budgetPath = join(analyticsDir, 'budget.yaml');

  // Set budget
  if (options.set) {
    const amount = parseFloat(options.set);
    if (isNaN(amount)) {
      console.log(chalk.red('Invalid budget amount'));
      return;
    }

    await mkdir(analyticsDir, { recursive: true });

    let budget = { limit: amount, spent: 0, sessions: [] as any[] };
    if (existsSync(budgetPath)) {
      const content = await readFile(budgetPath, 'utf-8');
      // Simple parse
      const spentMatch = content.match(/spent:\s*([\d.]+)/);
      if (spentMatch) {
        budget.spent = parseFloat(spentMatch[1]);
      }
    }

    budget.limit = amount;

    const yaml = `limit: ${budget.limit}\nspent: ${budget.spent}\nremaining: ${(budget.limit - budget.spent).toFixed(2)}`;
    await writeFile(budgetPath, yaml, 'utf-8');

    console.log(chalk.green('✓'), `Budget set to $${amount.toFixed(2)}`);
    console.log(chalk.gray(`   Remaining: $${(budget.limit - budget.spent).toFixed(2)}`));
    return;
  }

  // Show budget
  console.log();
  console.log(chalk.bold('💰 Budget & Cost Tracking'));
  console.log();

  if (existsSync(budgetPath)) {
    const content = await readFile(budgetPath, 'utf-8');
    const limitMatch = content.match(/limit:\s*([\d.]+)/);
    const spentMatch = content.match(/spent:\s*([\d.]+)/);

    const limit = limitMatch ? parseFloat(limitMatch[1]) : 0;
    const spent = spentMatch ? parseFloat(spentMatch[1]) : 0;
    const remaining = limit - spent;
    const percentage = limit > 0 ? (spent / limit) * 100 : 0;

    console.log(chalk.gray('Budget:'), chalk.white(`$${limit.toFixed(2)}`));
    console.log(chalk.gray('Spent:'), chalk.white(`$${spent.toFixed(2)}`), chalk.gray(`(${percentage.toFixed(1)}%)`));

    const remainingColor = remaining < limit * 0.1 ? chalk.red :
                           remaining < limit * 0.25 ? chalk.yellow : chalk.green;
    console.log(chalk.gray('Remaining:'), remainingColor(`$${remaining.toFixed(2)}`));

    // Progress bar
    const barWidth = 30;
    const filled = Math.round((percentage / 100) * barWidth);
    const bar = '█'.repeat(filled) + '░'.repeat(barWidth - filled);
    console.log();
    console.log(`[${bar}] ${percentage.toFixed(1)}%`);
  } else {
    console.log(chalk.gray('No budget set.'));
    console.log(chalk.gray('Use'), chalk.white('harness budget --set 50'), chalk.gray('to set a $50 budget'));
  }

  // Session costs (estimated)
  const sessionsDir = join(projectRoot, '.harness/sessions');
  if (existsSync(sessionsDir)) {
    const files = await readdir(sessionsDir);
    const sessionFiles = files.filter(f => f.endsWith('.json'));

    if (sessionFiles.length > 0) {
      console.log();
      console.log(chalk.gray(`${sessionFiles.length} sessions tracked`));
    }
  }
}
