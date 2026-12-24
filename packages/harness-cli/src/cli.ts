#!/usr/bin/env node
// ============================================================================
// Harness CLI - Main entry point
// ============================================================================

import { Command } from 'commander';
import chalk from 'chalk';

// Import commands
import { initCommand } from './commands/init.js';
import { statusCommand } from './commands/status.js';
import { startCommand, stopCommand, pauseCommand, resumeCommand } from './commands/lifecycle.js';
import { configCommand } from './commands/config.js';
import { discoverCommand } from './commands/discover.js';
import { analyzeCommand } from './commands/analyze.js';
import { prototypeCommand } from './commands/prototype.js';
import { planCommand } from './commands/plan.js';
import { stackCommand } from './commands/stack.js';
import { architectCommand } from './commands/architect.js';
import { executeCommand } from './commands/execute.js';
import { qualityCommand } from './commands/quality.js';
import { psCommand, recoverCommand, doctorCommand, logsCommand, budgetCommand } from './commands/utils.js';

const program = new Command();

program
  .name('harness')
  .description('Agentic coding harness for autonomous software development')
  .version('0.1.0');

// ============================================================================
// Workflow Commands (Ordered)
// ============================================================================

program
  .command('01-init')
  .alias('init')
  .description('Initialize harness in current directory')
  .option('-f, --force', 'Overwrite existing configuration')
  .action(initCommand);

program
  .command('02-discover')
  .alias('discover')
  .description('Start/resume discovery interview')
  .option('-r, --resume', 'Resume from previous session')
  .option('--non-interactive', 'Run AI-assisted discovery without prompts')
  .action(discoverCommand);

program
  .command('03-analyze')
  .alias('analyze')
  .description('Run market & competitive analysis')
  .option('-m, --market', 'Run market research only')
  .option('-c, --competitive', 'Run competitive analysis only')
  .option('--full', 'Run both analyses')
  .action(analyzeCommand);

program
  .command('04-prototype')
  .alias('prototype')
  .description('Generate/iterate HTML prototypes')
  .option('--serve', 'Serve prototypes on localhost for preview')
  .option('--port <port>', 'Port for preview server (default: 3000)')
  .option('--init-design-system', 'Initialize design system')
  .option('--screen <name>', 'Generate specific screen prototype')
  .action(prototypeCommand);

program
  .command('05-plan')
  .alias('plan')
  .description('Generate requirements from prototypes')
  .option('--regenerate', 'Regenerate all requirements')
  .action(planCommand);

program
  .command('06-stack')
  .alias('stack')
  .description('Tech stack recommendations')
  .option('--show', 'Show current tech stack')
  .action(stackCommand);

program
  .command('07-architect')
  .alias('architect')
  .description('Generate mono repo structure')
  .option('--show', 'Show current architecture')
  .option('--scaffold', 'Create directory structure')
  .action(architectCommand);

program
  .command('08-execute [wave]')
  .alias('execute')
  .description('Execute a wave of requirements')
  .option('--dry-run', 'Preview what would happen without making changes')
  .option('--requirement <id>', 'Execute specific requirement')
  .option('--all', 'Execute all remaining waves')
  .action(executeCommand);

program
  .command('09-quality')
  .alias('quality')
  .description('Run testing & security phase')
  .option('--tests', 'Run tests only')
  .option('--security', 'Run security analysis only')
  .option('--coverage', 'Run coverage analysis only')
  .option('--fix', 'Auto-fix issues where possible')
  .action(qualityCommand);

// ============================================================================
// Status Commands
// ============================================================================

program
  .command('status')
  .description('High-level progress summary')
  .option('-d, --detailed', 'Detailed status by wave with running tasks')
  .action(statusCommand);

// ============================================================================
// Lifecycle Commands
// ============================================================================

program
  .command('start')
  .description('Start orchestrator')
  .option('-b, --background', 'Start as background daemon')
  .option('--wave <number>', 'Start from specific wave')
  .option('--req <id>', 'Start from specific requirement')
  .action(startCommand);

program
  .command('stop')
  .description('Graceful shutdown')
  .option('--force', 'Immediate stop (saves state first)')
  .option('--after-wave', 'Stop after current wave completes')
  .option('--after-requirement', 'Stop after current requirement completes')
  .action(stopCommand);

program
  .command('pause')
  .description('Pause after current task')
  .action(pauseCommand);

program
  .command('resume')
  .description('Resume from paused state')
  .option('--session <id>', 'Resume specific session')
  .action(resumeCommand);

// ============================================================================
// Configuration Commands
// ============================================================================

program
  .command('config')
  .description('Configure harness settings')
  .option('--mode <mode>', 'Set automation mode (solo, team, hybrid)')
  .option('--show', 'Show current configuration')
  .action(configCommand);

// ============================================================================
// Utility Commands
// ============================================================================

program
  .command('ps')
  .description('Show running agents')
  .option('-w, --watch', 'Live updating status')
  .action(psCommand);

program
  .command('recover')
  .description('Interactive recovery wizard')
  .option('--auto', 'Auto-recover with recommended option')
  .option('--rollback', 'Rollback all in-progress work')
  .option('--status', 'Show what needs recovery')
  .action(recoverCommand);

program
  .command('doctor')
  .description('Run health checks')
  .option('--fix', 'Attempt to fix issues')
  .action(doctorCommand);

program
  .command('logs [reqId]')
  .description('View agent actions')
  .option('--session', 'View current session log')
  .option('--lines <n>', 'Number of lines to show')
  .action(logsCommand);

program
  .command('budget')
  .description('View cost tracking and budget')
  .option('--set <amount>', 'Set budget limit in dollars')
  .action(budgetCommand);

// ============================================================================
// Quick Reference
// ============================================================================

program
  .command('workflow')
  .description('Show the complete workflow')
  .action(() => {
    console.log();
    console.log(chalk.bold('📋 Harness Workflow'));
    console.log();
    console.log(chalk.cyan('Phase 1: Discovery'));
    console.log(chalk.gray('  01-init      '), 'Initialize harness in current directory');
    console.log(chalk.gray('  02-discover  '), 'Conduct discovery interview');
    console.log(chalk.gray('  03-analyze   '), 'Market & competitive analysis');
    console.log();
    console.log(chalk.cyan('Phase 2: Design'));
    console.log(chalk.gray('  04-prototype '), 'Create HTML prototypes');
    console.log(chalk.gray('  05-plan      '), 'Generate requirements');
    console.log(chalk.gray('  06-stack     '), 'Tech stack recommendations');
    console.log(chalk.gray('  07-architect '), 'Design architecture');
    console.log();
    console.log(chalk.cyan('Phase 3: Implementation'));
    console.log(chalk.gray('  08-execute   '), 'Execute requirements by wave');
    console.log(chalk.gray('  09-quality   '), 'Testing & security');
    console.log();
    console.log(chalk.cyan('Monitoring'));
    console.log(chalk.gray('  status       '), 'Progress summary');
    console.log(chalk.gray('  ps           '), 'Running agents');
    console.log(chalk.gray('  logs         '), 'Agent logs');
    console.log();
    console.log(chalk.cyan('Control'));
    console.log(chalk.gray('  start/stop   '), 'Control orchestrator');
    console.log(chalk.gray('  pause/resume '), 'Pause/resume execution');
    console.log(chalk.gray('  recover      '), 'Recovery wizard');
    console.log();
  });

// Parse arguments
program.parse();
