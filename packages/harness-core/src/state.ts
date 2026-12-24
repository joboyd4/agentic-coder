// ============================================================================
// State Management - Manages workflow state persistence
// ============================================================================

import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import type { WorkflowState, WorkflowPhase, OrchestratorStatus, RequirementProgress } from '@harness/types';

const STATE_FILE = '.harness/state.yaml';

export function getDefaultState(): WorkflowState {
  return {
    orchestrator: {
      status: 'idle',
    },
    currentPhase: 'init',
    currentRequirements: [],
    queue: [],
  };
}

export async function loadState(projectRoot: string): Promise<WorkflowState> {
  const statePath = join(projectRoot, STATE_FILE);

  if (!existsSync(statePath)) {
    return getDefaultState();
  }

  try {
    const content = await readFile(statePath, 'utf-8');
    const state = parseYaml(content) as WorkflowState;
    return state;
  } catch (error) {
    console.error('Error loading state:', error);
    return getDefaultState();
  }
}

export async function saveState(projectRoot: string, state: WorkflowState): Promise<void> {
  const statePath = join(projectRoot, STATE_FILE);

  // Ensure directory exists
  await mkdir(dirname(statePath), { recursive: true });

  const content = stringifyYaml(state);
  await writeFile(statePath, content, 'utf-8');
}

export async function updateOrchestratorStatus(
  projectRoot: string,
  status: OrchestratorStatus,
  pid?: number
): Promise<void> {
  const state = await loadState(projectRoot);

  state.orchestrator.status = status;
  if (pid !== undefined) {
    state.orchestrator.pid = pid;
  }
  if (status === 'running') {
    state.orchestrator.startedAt = new Date().toISOString();
  }
  state.orchestrator.lastCheckpoint = new Date().toISOString();

  await saveState(projectRoot, state);
}

export async function updateCurrentPhase(
  projectRoot: string,
  phase: WorkflowPhase
): Promise<void> {
  const state = await loadState(projectRoot);
  state.currentPhase = phase;
  state.orchestrator.lastCheckpoint = new Date().toISOString();
  await saveState(projectRoot, state);
}

export async function updateWaveProgress(
  projectRoot: string,
  currentWave: number,
  totalWaves: number
): Promise<void> {
  const state = await loadState(projectRoot);
  state.currentWave = currentWave;
  state.totalWaves = totalWaves;
  state.orchestrator.lastCheckpoint = new Date().toISOString();
  await saveState(projectRoot, state);
}

export async function addRequirementToProgress(
  projectRoot: string,
  progress: RequirementProgress
): Promise<void> {
  const state = await loadState(projectRoot);

  // Remove if already exists
  state.currentRequirements = state.currentRequirements.filter(r => r.id !== progress.id);

  // Add new progress
  state.currentRequirements.push(progress);
  state.orchestrator.lastCheckpoint = new Date().toISOString();

  await saveState(projectRoot, state);
}

export async function removeRequirementFromProgress(
  projectRoot: string,
  requirementId: string
): Promise<void> {
  const state = await loadState(projectRoot);
  state.currentRequirements = state.currentRequirements.filter(r => r.id !== requirementId);
  state.orchestrator.lastCheckpoint = new Date().toISOString();
  await saveState(projectRoot, state);
}

export async function updateQueue(
  projectRoot: string,
  queue: string[]
): Promise<void> {
  const state = await loadState(projectRoot);
  state.queue = queue;
  state.orchestrator.lastCheckpoint = new Date().toISOString();
  await saveState(projectRoot, state);
}

export function isHarnessInitialized(projectRoot: string): boolean {
  return existsSync(join(projectRoot, '.harness'));
}

export function getPhaseNumber(phase: WorkflowPhase): string {
  const phaseMap: Record<WorkflowPhase, string> = {
    init: '01',
    discover: '02',
    analyze: '03',
    prototype: '04',
    plan: '05',
    stack: '06',
    architect: '07',
    execute: '08',
    quality: '09',
  };
  return phaseMap[phase];
}

export function getPhaseDisplayName(phase: WorkflowPhase): string {
  const displayMap: Record<WorkflowPhase, string> = {
    init: 'Initialization',
    discover: 'Discovery',
    analyze: 'Analysis',
    prototype: 'Prototyping',
    plan: 'Planning',
    stack: 'Tech Stack',
    architect: 'Architecture',
    execute: 'Execution',
    quality: 'Quality',
  };
  return displayMap[phase];
}
