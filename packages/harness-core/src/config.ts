// ============================================================================
// Configuration Management - Manages harness configuration
// ============================================================================

import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import type { HarnessConfig, AutomationMode } from '@harness/types';

const CONFIG_FILE = '.harness/config.yaml';

export function getDefaultConfig(): HarnessConfig {
  return {
    mode: 'solo',
    automation: {
      autoCommit: true,
      autoPush: false,
      autoDeploy: false,
      skipPrReview: true,
      skipApprovalPrompts: false,
    },
    execution: {
      maxParallelAgents: 3,
      maxParallelPerRepo: 1,
      queueOverflow: 'pause',
    },
    modelRouting: {
      enabled: true,
      routingRules: {
        simple: {
          model: 'claude-3-haiku',
          tasks: ['lint_fixes', 'import_organization', 'simple_refactors', 'documentation_updates'],
        },
        standard: {
          model: 'claude-3-5-sonnet',
          tasks: ['feature_implementation', 'bug_fixes', 'api_integration'],
        },
        complex: {
          model: 'claude-3-opus',
          tasks: ['architecture_decisions', 'complex_debugging', 'security_analysis', 'performance_optimization'],
        },
      },
    },
    notifications: {
      enabled: false,
      channels: {},
    },
    guardrails: {
      maxFilesPerRequirement: 20,
      maxLinesChanged: 500,
      blockedOperations: ['force_push', 'drop_table', 'rm_rf'],
      requireApprovalFor: ['schema_changes', 'dependency_updates'],
    },
  };
}

export async function loadConfig(projectRoot: string): Promise<HarnessConfig> {
  const configPath = join(projectRoot, CONFIG_FILE);

  if (!existsSync(configPath)) {
    return getDefaultConfig();
  }

  try {
    const content = await readFile(configPath, 'utf-8');
    const config = parseYaml(content) as HarnessConfig;
    // Merge with defaults to ensure all fields exist
    return { ...getDefaultConfig(), ...config };
  } catch (error) {
    console.error('Error loading config:', error);
    return getDefaultConfig();
  }
}

export async function saveConfig(projectRoot: string, config: HarnessConfig): Promise<void> {
  const configPath = join(projectRoot, CONFIG_FILE);

  // Ensure directory exists
  await mkdir(dirname(configPath), { recursive: true });

  const content = stringifyYaml(config);
  await writeFile(configPath, content, 'utf-8');
}

export async function setMode(projectRoot: string, mode: AutomationMode): Promise<void> {
  const config = await loadConfig(projectRoot);

  config.mode = mode;

  // Apply mode-specific defaults
  switch (mode) {
    case 'solo':
      config.automation = {
        autoCommit: true,
        autoPush: true,
        autoDeploy: true,
        skipPrReview: true,
        skipApprovalPrompts: true,
      };
      break;
    case 'team':
      config.automation = {
        autoCommit: true,
        autoPush: false,
        autoDeploy: false,
        skipPrReview: false,
        skipApprovalPrompts: false,
      };
      break;
    case 'hybrid':
      config.automation = {
        autoCommit: true,
        autoPush: true,
        autoDeploy: 'staging',
        skipPrReview: false,
        skipApprovalPrompts: false,
      };
      break;
  }

  await saveConfig(projectRoot, config);
}

export function validateConfig(config: HarnessConfig): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!['solo', 'team', 'hybrid'].includes(config.mode)) {
    errors.push(`Invalid mode: ${config.mode}. Must be 'solo', 'team', or 'hybrid'.`);
  }

  if (config.execution.maxParallelAgents < 1 || config.execution.maxParallelAgents > 10) {
    errors.push('maxParallelAgents must be between 1 and 10.');
  }

  if (config.guardrails.maxFilesPerRequirement < 1) {
    errors.push('maxFilesPerRequirement must be at least 1.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
