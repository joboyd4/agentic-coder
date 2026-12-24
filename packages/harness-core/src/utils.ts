// ============================================================================
// Utilities - Shared utility functions
// ============================================================================

import { existsSync } from 'fs';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { stringify as stringifyYaml } from 'yaml';

/**
 * Check if a directory is a harness project
 */
export function isHarnessProject(dir: string): boolean {
  return existsSync(join(dir, '.harness'));
}

/**
 * Find the project root by looking for .harness directory
 */
export function findProjectRoot(startDir: string = process.cwd()): string | null {
  let current = startDir;
  const root = process.platform === 'win32' ? current.split(':')[0] + ':\\' : '/';

  while (current !== root) {
    if (isHarnessProject(current)) {
      return current;
    }
    const parent = join(current, '..');
    if (parent === current) {
      break;
    }
    current = parent;
  }

  return null;
}

/**
 * Initialize harness directory structure
 */
export async function initializeHarnessStructure(projectRoot: string): Promise<void> {
  const dirs = [
    '.harness/agents',
    '.harness/requirements',
    '.harness/waves',
    '.harness/research',
    '.harness/memory',
    '.harness/logs',
    '.harness/checkpoints',
    '.harness/sessions',
    '.harness/learnings',
    '.harness/analytics',
    '.harness/audit',
    '.harness/cache/prompts',
    '.harness/handoffs',
    '.harness/fixtures',
    '.harness/mocks',
    '.harness/templates',
    '.harness/plugins',
    '.harness/profiles',
    'prototypes/screens',
    'prototypes/styles',
    'design-system/tokens',
    'design-system/components',
    'design-system/patterns',
    'design-system/generated',
    'design-system/docs',
  ];

  for (const dir of dirs) {
    await mkdir(join(projectRoot, dir), { recursive: true });
  }
}

/**
 * Format a date for display
 */
export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleString();
}

/**
 * Format duration in milliseconds to human readable
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  if (ms < 60000) {
    return `${(ms / 1000).toFixed(1)}s`;
  }
  if (ms < 3600000) {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  }
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  return `${hours}h ${minutes}m`;
}

/**
 * Slugify a string for use in filenames/urls
 */
export function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Generate a random ID
 */
export function generateId(prefix: string = ''): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return prefix ? `${prefix}-${timestamp}${random}` : `${timestamp}${random}`;
}

/**
 * Write YAML file
 */
export async function writeYamlFile(path: string, data: unknown): Promise<void> {
  const content = stringifyYaml(data);
  await writeFile(path, content, 'utf-8');
}

/**
 * Truncate string with ellipsis
 */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) {
    return str;
  }
  return str.substring(0, maxLength - 3) + '...';
}

/**
 * Pad string to fixed width
 */
export function padRight(str: string, width: number): string {
  if (str.length >= width) {
    return str.substring(0, width);
  }
  return str + ' '.repeat(width - str.length);
}

/**
 * Pad string to fixed width (left)
 */
export function padLeft(str: string, width: number): string {
  if (str.length >= width) {
    return str.substring(0, width);
  }
  return ' '.repeat(width - str.length) + str;
}

/**
 * Calculate percentage
 */
export function percentage(value: number, total: number): string {
  if (total === 0) return '0%';
  return `${Math.round((value / total) * 100)}%`;
}
