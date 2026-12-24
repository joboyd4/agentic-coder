// ============================================================================
// Requirements Management - Manages requirements CRUD operations
// ============================================================================

import { readFile, writeFile, readdir, mkdir, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import type { Requirement, RequirementStatus, RequirementPriority, AcceptanceCriteria } from '@harness/types';

const REQUIREMENTS_DIR = '.harness/requirements';

export async function loadRequirement(projectRoot: string, id: string): Promise<Requirement | null> {
  const reqPath = join(projectRoot, REQUIREMENTS_DIR, `${id}.yaml`);

  if (!existsSync(reqPath)) {
    return null;
  }

  try {
    const content = await readFile(reqPath, 'utf-8');
    return parseYaml(content) as Requirement;
  } catch (error) {
    console.error(`Error loading requirement ${id}:`, error);
    return null;
  }
}

export async function saveRequirement(projectRoot: string, requirement: Requirement): Promise<void> {
  const reqDir = join(projectRoot, REQUIREMENTS_DIR);
  const reqPath = join(reqDir, `${requirement.id}.yaml`);

  await mkdir(reqDir, { recursive: true });

  requirement.updatedAt = new Date().toISOString();
  const content = stringifyYaml(requirement);
  await writeFile(reqPath, content, 'utf-8');
}

export async function listRequirements(projectRoot: string): Promise<Requirement[]> {
  const reqDir = join(projectRoot, REQUIREMENTS_DIR);

  if (!existsSync(reqDir)) {
    return [];
  }

  try {
    const files = await readdir(reqDir);
    const yamlFiles = files.filter(f => f.endsWith('.yaml'));

    const requirements: Requirement[] = [];
    for (const file of yamlFiles) {
      const id = file.replace('.yaml', '');
      const req = await loadRequirement(projectRoot, id);
      if (req) {
        requirements.push(req);
      }
    }

    return requirements;
  } catch (error) {
    console.error('Error listing requirements:', error);
    return [];
  }
}

export async function deleteRequirement(projectRoot: string, id: string): Promise<boolean> {
  const reqPath = join(projectRoot, REQUIREMENTS_DIR, `${id}.yaml`);

  if (!existsSync(reqPath)) {
    return false;
  }

  try {
    await unlink(reqPath);
    return true;
  } catch (error) {
    console.error(`Error deleting requirement ${id}:`, error);
    return false;
  }
}

export async function updateRequirementStatus(
  projectRoot: string,
  id: string,
  status: RequirementStatus
): Promise<boolean> {
  const req = await loadRequirement(projectRoot, id);
  if (!req) {
    return false;
  }

  req.status = status;
  if (status === 'done') {
    req.completedAt = new Date().toISOString();
  }

  await saveRequirement(projectRoot, req);
  return true;
}

export async function getRequirementsByStatus(
  projectRoot: string,
  status: RequirementStatus
): Promise<Requirement[]> {
  const all = await listRequirements(projectRoot);
  return all.filter(r => r.status === status);
}

export async function getRequirementsByWave(
  projectRoot: string,
  wave: number
): Promise<Requirement[]> {
  const all = await listRequirements(projectRoot);
  return all.filter(r => r.wave === wave);
}

export async function getRequirementStats(projectRoot: string): Promise<{
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
  failed: number;
  blocked: number;
}> {
  const all = await listRequirements(projectRoot);

  return {
    total: all.length,
    pending: all.filter(r => r.status === 'pending' || r.status === 'draft').length,
    inProgress: all.filter(r => r.status === 'in_progress' || r.status === 'validating').length,
    completed: all.filter(r => r.status === 'done').length,
    failed: all.filter(r => r.status === 'failed').length,
    blocked: all.filter(r => r.status === 'blocked' || r.status === 'contract_change').length,
  };
}

export function createRequirement(
  id: string,
  title: string,
  options: {
    description?: string;
    type?: Requirement['type'];
    priority?: RequirementPriority;
    wave?: number;
    repo?: string;
    acceptanceCriteria?: AcceptanceCriteria[];
    dependencies?: string[];
    implementationNotes?: string;
  } = {}
): Requirement {
  return {
    id,
    title,
    description: options.description,
    status: 'draft',
    type: options.type || 'feature',
    priority: options.priority || 'medium',
    wave: options.wave,
    repo: options.repo,
    acceptanceCriteria: options.acceptanceCriteria || [],
    dependencies: options.dependencies || [],
    implementationNotes: options.implementationNotes,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function generateRequirementId(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `REQ-${timestamp}${random}`;
}
