// ============================================================================
// Agent Types - Type definitions for the agent system
// ============================================================================

import type { AgentType } from '@harness/types';

export interface AgentConfig {
  type: AgentType;
  name: string;
  description: string;
  model?: 'haiku' | 'sonnet' | 'opus';
  maxTokens?: number;
  systemPrompt?: string;
  tools?: string[];
  timeout?: number;
  retries?: number;
}

export interface AgentRunOptions {
  projectRoot: string;
  workingDir?: string;
  prompt: string;
  context?: Record<string, unknown>;
  onOutput?: (chunk: string) => void;
  onComplete?: (result: AgentResult) => void;
  onError?: (error: Error) => void;
  signal?: AbortSignal;
}

export interface AgentResult {
  success: boolean;
  output: string;
  exitCode: number;
  duration: number;
  tokensUsed?: {
    input: number;
    output: number;
  };
  error?: string;
  artifacts?: AgentArtifact[];
}

export interface AgentArtifact {
  type: 'file' | 'requirement' | 'wave' | 'prototype' | 'research' | 'decision';
  path?: string;
  content?: string;
  metadata?: Record<string, unknown>;
}

export interface AgentSession {
  id: string;
  agentType: AgentType;
  startedAt: string;
  endedAt?: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  pid?: number;
  prompt: string;
  result?: AgentResult;
}

export interface AgentQueue {
  pending: QueuedAgent[];
  running: AgentSession[];
  completed: AgentSession[];
}

export interface QueuedAgent {
  id: string;
  agentType: AgentType;
  prompt: string;
  priority: number;
  addedAt: string;
  context?: Record<string, unknown>;
}

// Agent registry for available agents
export const AGENT_REGISTRY: Record<AgentType, AgentConfig> = {
  orchestrator: {
    type: 'orchestrator',
    name: 'Orchestrator',
    description: 'Central workflow controller that delegates to other agents',
    model: 'opus',
    timeout: 600000,
  },
  interview: {
    type: 'interview',
    name: 'Interview Agent',
    description: 'Conducts structured discovery interviews to understand project goals',
    model: 'opus',
    timeout: 300000,
  },
  research: {
    type: 'research',
    name: 'Research Agent',
    description: 'Performs market research and competitive analysis',
    model: 'sonnet',
    timeout: 300000,
  },
  synthesis: {
    type: 'synthesis',
    name: 'Synthesis Agent',
    description: 'Synthesizes research and interview data into actionable insights',
    model: 'opus',
    timeout: 300000,
  },
  prototype: {
    type: 'prototype',
    name: 'Prototype Agent',
    description: 'Creates and iterates on HTML/CSS prototypes',
    model: 'sonnet',
    timeout: 300000,
  },
  requirements: {
    type: 'requirements',
    name: 'Requirements Agent',
    description: 'Documents and manages requirements in YAML format',
    model: 'sonnet',
    timeout: 180000,
  },
  tech_stack: {
    type: 'tech_stack',
    name: 'Tech Stack Agent',
    description: 'Recommends technology choices based on requirements',
    model: 'opus',
    timeout: 180000,
  },
  architect: {
    type: 'architect',
    name: 'Architect Agent',
    description: 'Designs mono repo structure and module boundaries',
    model: 'opus',
    timeout: 300000,
  },
  wave_planner: {
    type: 'wave_planner',
    name: 'Wave Planner Agent',
    description: 'Groups requirements into parallelizable waves',
    model: 'sonnet',
    timeout: 180000,
  },
  implementation: {
    type: 'implementation',
    name: 'Implementation Agent',
    description: 'Executes requirements by writing code',
    model: 'sonnet',
    timeout: 600000,
    retries: 2,
  },
  quality: {
    type: 'quality',
    name: 'Quality Agent',
    description: 'Performs testing, security analysis, and code quality checks',
    model: 'sonnet',
    timeout: 300000,
  },
};
