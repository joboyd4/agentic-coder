// ============================================================================
// Wave Management - Manages wave definitions and progress
// ============================================================================

import { readFile, writeFile, readdir, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import type { Wave, WaveStatus } from '@harness/types';
import { getRequirementsByWave, listRequirements } from './requirements.js';

const WAVES_DIR = '.harness/waves';

export async function loadWave(projectRoot: string, id: number): Promise<Wave | null> {
  const wavePath = join(projectRoot, WAVES_DIR, `wave-${id}.yaml`);

  if (!existsSync(wavePath)) {
    return null;
  }

  try {
    const content = await readFile(wavePath, 'utf-8');
    return parseYaml(content) as Wave;
  } catch (error) {
    console.error(`Error loading wave ${id}:`, error);
    return null;
  }
}

export async function saveWave(projectRoot: string, wave: Wave): Promise<void> {
  const wavesDir = join(projectRoot, WAVES_DIR);
  const wavePath = join(wavesDir, `wave-${wave.id}.yaml`);

  await mkdir(wavesDir, { recursive: true });

  const content = stringifyYaml(wave);
  await writeFile(wavePath, content, 'utf-8');
}

export async function listWaves(projectRoot: string): Promise<Wave[]> {
  const wavesDir = join(projectRoot, WAVES_DIR);

  if (!existsSync(wavesDir)) {
    return [];
  }

  try {
    const files = await readdir(wavesDir);
    const waveFiles = files.filter(f => f.startsWith('wave-') && f.endsWith('.yaml'));

    const waves: Wave[] = [];
    for (const file of waveFiles) {
      const id = parseInt(file.replace('wave-', '').replace('.yaml', ''), 10);
      const wave = await loadWave(projectRoot, id);
      if (wave) {
        waves.push(wave);
      }
    }

    // Sort by ID
    return waves.sort((a, b) => a.id - b.id);
  } catch (error) {
    console.error('Error listing waves:', error);
    return [];
  }
}

export async function getWaveStatus(projectRoot: string, waveId: number): Promise<{
  wave: Wave | null;
  total: number;
  completed: number;
  inProgress: number;
  pending: number;
  failed: number;
}> {
  const wave = await loadWave(projectRoot, waveId);
  const requirements = await getRequirementsByWave(projectRoot, waveId);

  return {
    wave,
    total: requirements.length,
    completed: requirements.filter(r => r.status === 'done').length,
    inProgress: requirements.filter(r => r.status === 'in_progress' || r.status === 'validating').length,
    pending: requirements.filter(r => r.status === 'pending' || r.status === 'draft').length,
    failed: requirements.filter(r => r.status === 'failed').length,
  };
}

export async function getDetailedWaveStatus(projectRoot: string): Promise<{
  waveId: number;
  name: string;
  status: WaveStatus;
  total: number;
  completed: number;
  inProgress: number;
  blockedBy?: number[];
}[]> {
  const waves = await listWaves(projectRoot);
  const results = [];

  for (const wave of waves) {
    const requirements = await getRequirementsByWave(projectRoot, wave.id);

    const completed = requirements.filter(r => r.status === 'done').length;
    const inProgress = requirements.filter(r => r.status === 'in_progress' || r.status === 'validating').length;
    const total = requirements.length;

    // Determine effective status
    let status: WaveStatus = wave.status;
    if (completed === total && total > 0) {
      status = 'completed';
    } else if (inProgress > 0) {
      status = 'in_progress';
    }

    // Check if blocked by dependencies
    const blockedBy: number[] = [];
    for (const depId of wave.dependencies) {
      const depStatus = await getWaveStatus(projectRoot, depId);
      if (depStatus.completed < depStatus.total) {
        blockedBy.push(depId);
      }
    }

    if (blockedBy.length > 0 && status !== 'completed') {
      status = 'blocked';
    }

    results.push({
      waveId: wave.id,
      name: wave.name,
      status,
      total,
      completed,
      inProgress,
      blockedBy: blockedBy.length > 0 ? blockedBy : undefined,
    });
  }

  return results;
}

export function createWave(
  id: number,
  name: string,
  options: {
    description?: string;
    requirements?: string[];
    dependencies?: number[];
  } = {}
): Wave {
  return {
    id,
    name,
    description: options.description,
    status: 'pending',
    requirements: options.requirements || [],
    dependencies: options.dependencies || [],
  };
}

export async function updateWaveStatus(
  projectRoot: string,
  waveId: number,
  status: WaveStatus
): Promise<boolean> {
  const wave = await loadWave(projectRoot, waveId);
  if (!wave) {
    return false;
  }

  wave.status = status;
  if (status === 'in_progress' && !wave.startedAt) {
    wave.startedAt = new Date().toISOString();
  }
  if (status === 'completed') {
    wave.completedAt = new Date().toISOString();
  }

  await saveWave(projectRoot, wave);
  return true;
}

export async function getNextPendingWave(projectRoot: string): Promise<Wave | null> {
  const waves = await listWaves(projectRoot);

  for (const wave of waves) {
    if (wave.status === 'pending') {
      // Check if all dependencies are completed
      let blocked = false;
      for (const depId of wave.dependencies) {
        const depWave = await loadWave(projectRoot, depId);
        if (depWave && depWave.status !== 'completed') {
          blocked = true;
          break;
        }
      }

      if (!blocked) {
        return wave;
      }
    }
  }

  return null;
}
