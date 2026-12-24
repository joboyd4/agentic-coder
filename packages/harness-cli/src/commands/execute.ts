// ============================================================================
// Execute Command - Execute waves of requirements
// ============================================================================

import chalk from 'chalk';
import ora from 'ora';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import {
  findProjectRoot,
  updateCurrentPhase,
  loadState,
  saveState,
  getAgentRunner,
  listRequirements,
  loadRequirement,
  updateRequirementStatus,
  getRequirementsByWave,
  listWaves,
  loadWave,
  updateWaveStatus,
  getNextPendingWave,
  loadConfig,
  PROMPT_TEMPLATES,
} from '@harness/core';
import type { Requirement, Wave } from '@harness/types';

interface ExecuteOptions {
  dryRun?: boolean;
  requirement?: string;
  all?: boolean;
}

export async function executeCommand(
  waveArg: string | undefined,
  options: ExecuteOptions
): Promise<void> {
  const projectRoot = findProjectRoot();

  if (!projectRoot) {
    console.log(chalk.red('Error: Not in a harness project.'));
    console.log(chalk.gray('Run'), chalk.white('harness init'), chalk.gray('to initialize.'));
    return;
  }

  // Update phase
  await updateCurrentPhase(projectRoot, 'execute');

  console.log();
  console.log(chalk.bold('⚡ Execution'));
  console.log();

  // Execute specific requirement
  if (options.requirement) {
    await executeRequirement(projectRoot, options.requirement, options.dryRun);
    return;
  }

  // Determine which wave to execute
  let targetWave: Wave | null = null;

  if (waveArg) {
    const waveNum = parseInt(waveArg, 10);
    targetWave = await loadWave(projectRoot, waveNum);
    if (!targetWave) {
      console.log(chalk.red(`Wave ${waveNum} not found.`));
      return;
    }
  } else {
    // Get next pending wave
    targetWave = await getNextPendingWave(projectRoot);
    if (!targetWave) {
      console.log(chalk.green('✓'), 'All waves completed!');
      console.log();
      console.log(chalk.bold('Next steps:'));
      console.log(chalk.cyan('   Run'), chalk.white('harness 09-quality'), chalk.cyan('for testing and security'));
      return;
    }
  }

  // Check dependencies
  if (targetWave.dependencies.length > 0) {
    const blockers: number[] = [];
    for (const depId of targetWave.dependencies) {
      const depWave = await loadWave(projectRoot, depId);
      if (depWave && depWave.status !== 'completed') {
        blockers.push(depId);
      }
    }

    if (blockers.length > 0) {
      console.log(chalk.yellow(`⚠️  Wave ${targetWave.id} is blocked by: Wave ${blockers.join(', ')}`));
      console.log(chalk.gray('   Complete dependent waves first.'));
      return;
    }
  }

  // Execute the wave
  if (options.dryRun) {
    await showWaveDryRun(projectRoot, targetWave);
  } else if (options.all) {
    await executeAllWaves(projectRoot);
  } else {
    await executeWave(projectRoot, targetWave);
  }
}

async function showWaveDryRun(projectRoot: string, wave: Wave): Promise<void> {
  console.log(chalk.cyan(`Wave ${wave.id}: ${wave.name}`));
  if (wave.description) {
    console.log(chalk.gray(`   ${wave.description}`));
  }
  console.log();

  const requirements = await getRequirementsByWave(projectRoot, wave.id);
  const pending = requirements.filter(r => r.status === 'pending' || r.status === 'draft');

  console.log(chalk.gray(`Requirements (${pending.length} pending of ${requirements.length} total):`));
  console.log();

  for (const req of pending) {
    console.log(chalk.white(`   ${req.id}: ${req.title}`));

    const priorityColor = req.priority === 'critical' ? chalk.red :
                          req.priority === 'high' ? chalk.yellow :
                          req.priority === 'medium' ? chalk.blue : chalk.gray;
    console.log(chalk.gray(`      Priority: `), priorityColor(req.priority));

    if (req.acceptanceCriteria.length > 0) {
      console.log(chalk.gray(`      Acceptance Criteria: ${req.acceptanceCriteria.length}`));
    }

    if (req.dependencies.length > 0) {
      console.log(chalk.gray(`      Dependencies: ${req.dependencies.join(', ')}`));
    }
    console.log();
  }

  console.log(chalk.gray('Use without --dry-run to execute'));
}

async function executeWave(projectRoot: string, wave: Wave): Promise<void> {
  const config = await loadConfig(projectRoot);
  const maxParallel = config.execution.maxParallelAgents;

  console.log(chalk.cyan(`Executing Wave ${wave.id}: ${wave.name}`));
  console.log();

  await updateWaveStatus(projectRoot, wave.id, 'in_progress');

  const requirements = await getRequirementsByWave(projectRoot, wave.id);
  const pending = requirements.filter(r =>
    r.status === 'pending' || r.status === 'draft' || r.status === 'failed'
  );

  if (pending.length === 0) {
    console.log(chalk.green('✓'), 'All requirements in this wave are complete');
    await updateWaveStatus(projectRoot, wave.id, 'completed');
    return;
  }

  console.log(chalk.gray(`Executing ${pending.length} requirements (max ${maxParallel} parallel)...`));
  console.log();

  const results: { req: Requirement; success: boolean; error?: string }[] = [];

  // Execute in batches
  for (let i = 0; i < pending.length; i += maxParallel) {
    const batch = pending.slice(i, i + maxParallel);

    console.log(chalk.gray(`Batch ${Math.floor(i / maxParallel) + 1}/${Math.ceil(pending.length / maxParallel)}:`));

    // Execute batch in parallel
    const batchPromises = batch.map(async (req) => {
      const result = await executeRequirement(projectRoot, req.id, false);
      return { req, success: result.success, error: result.error };
    });

    const batchResults = await Promise.all(batchPromises);
    results.push(...batchResults);

    console.log();
  }

  // Summary
  const successful = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;

  console.log(chalk.bold('Wave Summary:'));
  console.log(chalk.green(`   Completed: ${successful}`));
  if (failed > 0) {
    console.log(chalk.red(`   Failed: ${failed}`));
  }

  // Update wave status
  if (failed === 0) {
    await updateWaveStatus(projectRoot, wave.id, 'completed');
    console.log();
    console.log(chalk.green('✓'), `Wave ${wave.id} completed`);
  } else {
    console.log();
    console.log(chalk.yellow('⚠️'), `Wave ${wave.id} has ${failed} failed requirements`);
    console.log(chalk.gray('   Run'), chalk.white('harness execute'), chalk.gray('to retry failed requirements'));
  }
}

async function executeAllWaves(projectRoot: string): Promise<void> {
  const waves = await listWaves(projectRoot);
  const pendingWaves = waves.filter(w => w.status !== 'completed');

  if (pendingWaves.length === 0) {
    console.log(chalk.green('✓'), 'All waves completed!');
    return;
  }

  console.log(chalk.gray(`Executing ${pendingWaves.length} remaining waves...`));
  console.log();

  for (const wave of pendingWaves) {
    // Check dependencies
    const blockers: number[] = [];
    for (const depId of wave.dependencies) {
      const depWave = await loadWave(projectRoot, depId);
      if (depWave && depWave.status !== 'completed') {
        blockers.push(depId);
      }
    }

    if (blockers.length > 0) {
      console.log(chalk.yellow(`⚠️  Wave ${wave.id} blocked by Wave ${blockers.join(', ')}`));
      continue;
    }

    await executeWave(projectRoot, wave);
    console.log();
  }
}

interface ExecutionResult {
  success: boolean;
  error?: string;
}

async function executeRequirement(
  projectRoot: string,
  reqId: string,
  dryRun: boolean = false
): Promise<ExecutionResult> {
  const req = await loadRequirement(projectRoot, reqId);

  if (!req) {
    console.log(chalk.red(`Requirement ${reqId} not found.`));
    return { success: false, error: 'Not found' };
  }

  if (dryRun) {
    console.log(chalk.cyan(`Would execute: ${req.id}`));
    console.log(chalk.gray(`   Title: ${req.title}`));
    console.log(chalk.gray(`   Type: ${req.type}`));
    console.log(chalk.gray(`   Priority: ${req.priority}`));
    console.log(chalk.gray(`   Acceptance Criteria: ${req.acceptanceCriteria.length}`));
    return { success: true };
  }

  const spinner = ora(`Executing ${req.id}: ${req.title}`).start();

  try {
    await updateRequirementStatus(projectRoot, reqId, 'in_progress');

    const runner = getAgentRunner(projectRoot);

    // Build context for the requirement
    const context = await buildRequirementContext(projectRoot, req);

    const prompt = `Implement the following requirement:

## Requirement: ${req.id}
**Title:** ${req.title}

**Description:**
${req.description || 'No description provided'}

**Type:** ${req.type}
**Priority:** ${req.priority}
**Target Repo/Path:** ${req.repo || 'Not specified'}

## Acceptance Criteria
${req.acceptanceCriteria.map((ac, i) => `${i + 1}. [${ac.id}] ${ac.description} (verify via: ${ac.verificationType})`).join('\n')}

## Implementation Notes
${req.implementationNotes || 'None'}

## Context
${context}

## Instructions
1. Implement the requirement following existing code patterns
2. Verify each acceptance criterion after implementation
3. Report which criteria pass or fail
4. If any criteria fail, attempt to fix and re-verify

After implementation, provide a summary:
\`\`\`yaml
implementation_result:
  requirement_id: "${req.id}"
  status: "completed" | "partial" | "failed"
  acceptance_criteria:
    - id: "AC-1"
      status: "passed" | "failed"
      notes: "..."
  files_changed:
    - "..."
  summary: "..."
\`\`\``;

    const result = await runner.runPrint('implementation', prompt, { projectRoot });

    spinner.stop();

    if (result.success) {
      // Parse result to check acceptance criteria
      const yamlMatch = result.output.match(/```yaml\n([\s\S]*?)\n```/);
      let allPassed = true;
      let summary = '';

      if (yamlMatch) {
        const statusMatch = yamlMatch[1].match(/status:\s*"?([^"\n]+)"?/);
        allPassed = statusMatch?.[1] === 'completed';

        const summaryMatch = yamlMatch[1].match(/summary:\s*"?([^"\n]+)"?/);
        summary = summaryMatch?.[1] || '';
      }

      if (allPassed) {
        await updateRequirementStatus(projectRoot, reqId, 'done');
        console.log(chalk.green('✓'), `${req.id}: ${req.title}`);
        if (summary) {
          console.log(chalk.gray(`   ${summary}`));
        }
        return { success: true };
      } else {
        await updateRequirementStatus(projectRoot, reqId, 'failed');
        console.log(chalk.red('✗'), `${req.id}: ${req.title}`);
        console.log(chalk.gray(`   Some acceptance criteria failed`));
        return { success: false, error: 'Acceptance criteria not met' };
      }
    } else {
      await updateRequirementStatus(projectRoot, reqId, 'failed');
      console.log(chalk.red('✗'), `${req.id}: ${req.title}`);
      console.log(chalk.gray(`   ${result.error}`));
      return { success: false, error: result.error };
    }
  } catch (error) {
    spinner.fail(`${req.id} failed`);
    await updateRequirementStatus(projectRoot, reqId, 'failed');
    return { success: false, error: (error as Error).message };
  }
}

async function buildRequirementContext(projectRoot: string, req: Requirement): Promise<string> {
  let context = '';

  // Load architecture
  const archPath = join(projectRoot, '.harness/research/architecture.yaml');
  if (existsSync(archPath)) {
    context += '## Project Architecture\n';
    context += await readFile(archPath, 'utf-8');
    context += '\n\n';
  }

  // Load tech stack
  const stackPath = join(projectRoot, '.harness/research/tech-stack.yaml');
  if (existsSync(stackPath)) {
    context += '## Tech Stack\n';
    context += await readFile(stackPath, 'utf-8');
    context += '\n\n';
  }

  // Check for dependencies
  if (req.dependencies.length > 0) {
    context += '## Dependencies (completed requirements)\n';
    for (const depId of req.dependencies) {
      const depReq = await loadRequirement(projectRoot, depId);
      if (depReq) {
        context += `- ${depReq.id}: ${depReq.title} [${depReq.status}]\n`;
      }
    }
    context += '\n';
  }

  return context;
}
