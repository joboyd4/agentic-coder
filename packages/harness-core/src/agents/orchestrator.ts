// ============================================================================
// Orchestrator - Coordinates agent workflow and execution
// ============================================================================

import { EventEmitter } from 'events';
import type { AgentType, WorkflowPhase, Requirement } from '@harness/types';
import { AgentRunner, getAgentRunner } from './runner.js';
import { AgentResult, AgentSession, AGENT_REGISTRY } from './types.js';
import { SYSTEM_PROMPTS, PROMPT_TEMPLATES } from './prompts.js';
import {
  loadState,
  saveState,
  updateCurrentPhase,
  updateOrchestratorStatus,
} from '../state.js';
import { loadConfig } from '../config.js';
import { listRequirements, getRequirementsByWave, updateRequirementStatus } from '../requirements.js';
import { listWaves, getNextPendingWave, updateWaveStatus } from '../waves.js';

export interface OrchestratorOptions {
  projectRoot: string;
  autoAdvance?: boolean;
  maxParallelAgents?: number;
  onPhaseChange?: (phase: WorkflowPhase) => void;
  onAgentStart?: (agentType: AgentType, sessionId: string) => void;
  onAgentComplete?: (agentType: AgentType, result: AgentResult) => void;
  onProgress?: (message: string) => void;
  onError?: (error: Error) => void;
}

export interface OrchestratorEvents {
  'phase:change': (phase: WorkflowPhase) => void;
  'agent:start': (agentType: AgentType, sessionId: string) => void;
  'agent:complete': (agentType: AgentType, result: AgentResult) => void;
  'agent:error': (agentType: AgentType, error: Error) => void;
  'wave:start': (waveId: number) => void;
  'wave:complete': (waveId: number) => void;
  'requirement:start': (reqId: string) => void;
  'requirement:complete': (reqId: string, success: boolean) => void;
  'progress': (message: string) => void;
  'error': (error: Error) => void;
  'stopped': () => void;
}

export class Orchestrator extends EventEmitter {
  private projectRoot: string;
  private runner: AgentRunner;
  private isRunning = false;
  private isPaused = false;
  private shouldStop = false;
  private maxParallelAgents: number;
  private activeAgents: Map<string, AgentType> = new Map();

  constructor(options: OrchestratorOptions) {
    super();
    this.projectRoot = options.projectRoot;
    this.runner = getAgentRunner(options.projectRoot);
    this.maxParallelAgents = options.maxParallelAgents || 3;

    // Wire up callbacks to events
    if (options.onPhaseChange) {
      this.on('phase:change', options.onPhaseChange);
    }
    if (options.onAgentStart) {
      this.on('agent:start', options.onAgentStart);
    }
    if (options.onAgentComplete) {
      this.on('agent:complete', options.onAgentComplete);
    }
    if (options.onProgress) {
      this.on('progress', options.onProgress);
    }
    if (options.onError) {
      this.on('error', options.onError);
    }
  }

  /**
   * Start the orchestrator
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      throw new Error('Orchestrator is already running');
    }

    this.isRunning = true;
    this.shouldStop = false;
    this.isPaused = false;

    await updateOrchestratorStatus(this.projectRoot, 'running', process.pid);

    this.emit('progress', 'Orchestrator started');

    try {
      await this.runWorkflow();
    } catch (error) {
      this.emit('error', error as Error);
      await updateOrchestratorStatus(this.projectRoot, 'crashed');
    } finally {
      this.isRunning = false;
      if (!this.shouldStop) {
        await updateOrchestratorStatus(this.projectRoot, 'stopped');
      }
      this.emit('stopped');
    }
  }

  /**
   * Stop the orchestrator gracefully
   */
  async stop(): Promise<void> {
    this.shouldStop = true;
    this.emit('progress', 'Stopping orchestrator...');

    // Wait for active agents to complete
    while (this.activeAgents.size > 0) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    await updateOrchestratorStatus(this.projectRoot, 'stopped');
    this.isRunning = false;
  }

  /**
   * Force stop the orchestrator
   */
  async forceStop(): Promise<void> {
    this.shouldStop = true;

    // Kill all active agents
    await this.runner.stopAll(true);
    this.activeAgents.clear();

    await updateOrchestratorStatus(this.projectRoot, 'stopped');
    this.isRunning = false;
  }

  /**
   * Pause the orchestrator
   */
  async pause(): Promise<void> {
    this.isPaused = true;
    await updateOrchestratorStatus(this.projectRoot, 'paused');
    this.emit('progress', 'Orchestrator paused');
  }

  /**
   * Resume the orchestrator
   */
  async resume(): Promise<void> {
    this.isPaused = false;
    await updateOrchestratorStatus(this.projectRoot, 'running');
    this.emit('progress', 'Orchestrator resumed');
  }

  /**
   * Run a specific phase
   */
  async runPhase(phase: WorkflowPhase): Promise<AgentResult> {
    await updateCurrentPhase(this.projectRoot, phase);
    this.emit('phase:change', phase);

    switch (phase) {
      case 'discover':
        return this.runDiscovery();
      case 'analyze':
        return this.runAnalysis();
      case 'prototype':
        return this.runPrototyping();
      case 'plan':
        return this.runPlanning();
      case 'stack':
        return this.runTechStack();
      case 'architect':
        return this.runArchitecture();
      case 'execute':
        return this.runExecution();
      case 'quality':
        return this.runQuality();
      default:
        throw new Error(`Unknown phase: ${phase}`);
    }
  }

  /**
   * Run a single agent
   */
  async runAgent(
    agentType: AgentType,
    prompt: string,
    context?: Record<string, unknown>
  ): Promise<AgentResult> {
    const sessionId = `${agentType}-${Date.now()}`;
    this.activeAgents.set(sessionId, agentType);
    this.emit('agent:start', agentType, sessionId);

    try {
      const result = await this.runner.run(agentType, {
        projectRoot: this.projectRoot,
        prompt,
        context,
        onOutput: (chunk) => {
          // Could emit progress events here
        },
      });

      this.emit('agent:complete', agentType, result);
      return result;
    } catch (error) {
      this.emit('agent:error', agentType, error as Error);
      throw error;
    } finally {
      this.activeAgents.delete(sessionId);
    }
  }

  // Phase implementations

  private async runDiscovery(): Promise<AgentResult> {
    this.emit('progress', 'Starting discovery interview...');

    return this.runAgent(
      'interview',
      PROMPT_TEMPLATES.interview_start
    );
  }

  private async runAnalysis(): Promise<AgentResult> {
    this.emit('progress', 'Starting market and competitive analysis...');

    // Load discovery data for context
    const state = await loadState(this.projectRoot);

    // Run market research
    const marketResult = await this.runAgent(
      'research',
      PROMPT_TEMPLATES.research_market('the product being built'),
      { discovery: state }
    );

    if (!marketResult.success) {
      return marketResult;
    }

    // Run competitive analysis
    const competitiveResult = await this.runAgent(
      'research',
      PROMPT_TEMPLATES.research_competitive('the product being built'),
      { discovery: state, marketResearch: marketResult.output }
    );

    return competitiveResult;
  }

  private async runPrototyping(): Promise<AgentResult> {
    this.emit('progress', 'Starting prototyping phase...');

    return this.runAgent(
      'prototype',
      `Review the discovery and analysis data, then create HTML prototypes for the key screens.
       Focus on the most important user flows first.
       Create 3-5 prototype screens to validate the concept.`,
    );
  }

  private async runPlanning(): Promise<AgentResult> {
    this.emit('progress', 'Generating requirements from prototypes...');

    // Run synthesis first
    const synthesisResult = await this.runAgent(
      'synthesis',
      `Review all discovery data, research findings, and prototypes.
       Synthesize this into a prioritized list of requirements.`
    );

    if (!synthesisResult.success) {
      return synthesisResult;
    }

    // Then create requirements
    return this.runAgent(
      'requirements',
      `Based on the synthesis, create detailed requirement documents.
       Each requirement should have clear acceptance criteria.
       Save requirements to .harness/requirements/`
    );
  }

  private async runTechStack(): Promise<AgentResult> {
    this.emit('progress', 'Analyzing tech stack options...');

    const requirements = await listRequirements(this.projectRoot);

    return this.runAgent(
      'tech_stack',
      `Analyze the requirements and recommend a tech stack.
       Consider the project's needs and provide clear rationale.`,
      { requirements }
    );
  }

  private async runArchitecture(): Promise<AgentResult> {
    this.emit('progress', 'Designing architecture...');

    const requirements = await listRequirements(this.projectRoot);

    return this.runAgent(
      'architect',
      `Design the mono repo structure based on requirements.
       Define module boundaries and API contracts.
       Create the initial project scaffolding.`,
      { requirements }
    );
  }

  private async runExecution(): Promise<AgentResult> {
    this.emit('progress', 'Starting execution phase...');

    const config = await loadConfig(this.projectRoot);
    const maxParallel = config.execution.maxParallelAgents;

    // Find next wave to execute
    const nextWave = await getNextPendingWave(this.projectRoot);
    if (!nextWave) {
      return {
        success: true,
        output: 'No pending waves to execute',
        exitCode: 0,
        duration: 0,
      };
    }

    this.emit('wave:start', nextWave.id);
    await updateWaveStatus(this.projectRoot, nextWave.id, 'in_progress');

    // Get requirements for this wave
    const requirements = await getRequirementsByWave(this.projectRoot, nextWave.id);
    const pendingReqs = requirements.filter(r => r.status === 'pending');

    // Execute requirements (respecting parallelism limits)
    const results: AgentResult[] = [];

    for (let i = 0; i < pendingReqs.length; i += maxParallel) {
      if (this.shouldStop || this.isPaused) {
        break;
      }

      const batch = pendingReqs.slice(i, i + maxParallel);
      const batchResults = await Promise.all(
        batch.map(req => this.executeRequirement(req))
      );
      results.push(...batchResults);
    }

    // Check if wave is complete
    const updatedReqs = await getRequirementsByWave(this.projectRoot, nextWave.id);
    const allDone = updatedReqs.every(r => r.status === 'done');

    if (allDone) {
      await updateWaveStatus(this.projectRoot, nextWave.id, 'completed');
      this.emit('wave:complete', nextWave.id);
    }

    return {
      success: results.every(r => r.success),
      output: `Executed ${results.length} requirements`,
      exitCode: results.every(r => r.success) ? 0 : 1,
      duration: results.reduce((sum, r) => sum + r.duration, 0),
    };
  }

  private async executeRequirement(req: Requirement): Promise<AgentResult> {
    this.emit('requirement:start', req.id);
    await updateRequirementStatus(this.projectRoot, req.id, 'in_progress');

    try {
      const result = await this.runAgent(
        'implementation',
        PROMPT_TEMPLATES.implement_requirement(req.id, JSON.stringify(req, null, 2)),
        { requirement: req }
      );

      const newStatus = result.success ? 'done' : 'failed';
      await updateRequirementStatus(this.projectRoot, req.id, newStatus);
      this.emit('requirement:complete', req.id, result.success);

      return result;
    } catch (error) {
      await updateRequirementStatus(this.projectRoot, req.id, 'failed');
      this.emit('requirement:complete', req.id, false);
      throw error;
    }
  }

  private async runQuality(): Promise<AgentResult> {
    this.emit('progress', 'Starting quality phase...');

    return this.runAgent(
      'quality',
      PROMPT_TEMPLATES.quality_check('the entire codebase')
    );
  }

  // Main workflow loop

  private async runWorkflow(): Promise<void> {
    const state = await loadState(this.projectRoot);
    let currentPhase = state.currentPhase;

    // Phase order
    const phases: WorkflowPhase[] = [
      'discover',
      'analyze',
      'prototype',
      'plan',
      'stack',
      'architect',
      'execute',
      'quality',
    ];

    // Find starting index
    let startIndex = phases.indexOf(currentPhase);
    if (startIndex === -1) {
      startIndex = 0;
    }

    // Run phases in order
    for (let i = startIndex; i < phases.length; i++) {
      if (this.shouldStop) {
        break;
      }

      while (this.isPaused) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        if (this.shouldStop) {
          return;
        }
      }

      const phase = phases[i];
      this.emit('progress', `Running phase: ${phase}`);

      try {
        const result = await this.runPhase(phase);

        if (!result.success) {
          this.emit('error', new Error(`Phase ${phase} failed: ${result.error}`));
          // Don't auto-advance on failure
          break;
        }
      } catch (error) {
        this.emit('error', error as Error);
        break;
      }
    }
  }
}

// Factory function
export function createOrchestrator(options: OrchestratorOptions): Orchestrator {
  return new Orchestrator(options);
}
