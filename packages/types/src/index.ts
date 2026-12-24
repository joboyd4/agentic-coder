// ============================================================================
// Harness Types - Core type definitions for the agentic coding harness
// ============================================================================

// ----------------------------------------------------------------------------
// Workflow & Phase Types
// ----------------------------------------------------------------------------

export type WorkflowPhase =
  | 'init'
  | 'discover'
  | 'analyze'
  | 'prototype'
  | 'plan'
  | 'stack'
  | 'architect'
  | 'execute'
  | 'quality';

export type OrchestratorStatus = 'idle' | 'running' | 'paused' | 'stopped' | 'crashed';

export interface WorkflowState {
  orchestrator: {
    status: OrchestratorStatus;
    pid?: number;
    startedAt?: string;
    lastCheckpoint?: string;
  };
  currentPhase: WorkflowPhase;
  currentWave?: number;
  totalWaves?: number;
  currentRequirements: RequirementProgress[];
  queue: string[];
}

// ----------------------------------------------------------------------------
// Requirement Types
// ----------------------------------------------------------------------------

export type RequirementStatus =
  | 'draft'
  | 'pending'
  | 'in_progress'
  | 'validating'
  | 'done'
  | 'failed'
  | 'blocked'
  | 'contract_change';

export type RequirementPriority = 'low' | 'medium' | 'high' | 'critical';

export type RequirementType = 'feature' | 'bug' | 'enhancement' | 'security' | 'hotfix';

export interface AcceptanceCriteria {
  id: string;
  description: string;
  verificationType: 'ui' | 'e2e' | 'api' | 'unit' | 'manual';
  verification: Record<string, unknown>;
  status: 'pending' | 'passed' | 'failed';
}

export interface Requirement {
  id: string;
  title: string;
  description?: string;
  status: RequirementStatus;
  type: RequirementType;
  priority: RequirementPriority;
  wave?: number;
  repo?: string;
  acceptanceCriteria: AcceptanceCriteria[];
  dependencies: string[];
  implementationNotes?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface RequirementProgress {
  id: string;
  status: RequirementStatus;
  agentPid?: number;
  startedAt?: string;
  partialProgress?: {
    filesModified: string[];
    lastAction: string;
  };
}

// ----------------------------------------------------------------------------
// Wave Types
// ----------------------------------------------------------------------------

export type WaveStatus = 'pending' | 'in_progress' | 'completed' | 'blocked';

export interface Wave {
  id: number;
  name: string;
  description?: string;
  status: WaveStatus;
  requirements: string[];
  dependencies: number[];
  startedAt?: string;
  completedAt?: string;
}

// ----------------------------------------------------------------------------
// Agent Types
// ----------------------------------------------------------------------------

export type AgentType =
  | 'orchestrator'
  | 'interview'
  | 'research'
  | 'synthesis'
  | 'prototype'
  | 'requirements'
  | 'tech_stack'
  | 'architect'
  | 'wave_planner'
  | 'implementation'
  | 'quality';

export interface AgentMessage {
  from: AgentType;
  to: AgentType;
  action: string;
  payload: Record<string, unknown>;
  timestamp: string;
}

export interface AgentHandoff {
  fromAgent: AgentType;
  toAgent: AgentType;
  timestamp: string;
  handoffData: Record<string, unknown>;
  contextSummary: string;
  verification: {
    receivingAgentConfirmed: boolean;
    dataSchemaValid: boolean;
  };
}

// ----------------------------------------------------------------------------
// Configuration Types
// ----------------------------------------------------------------------------

export type AutomationMode = 'solo' | 'team' | 'hybrid';

export interface HarnessConfig {
  mode: AutomationMode;
  automation: {
    autoCommit: boolean;
    autoPush: boolean;
    autoDeploy: boolean | 'staging';
    skipPrReview: boolean;
    skipApprovalPrompts: boolean;
  };
  execution: {
    maxParallelAgents: number;
    maxParallelPerRepo: number;
    queueOverflow: 'pause' | 'reject' | 'warn';
  };
  modelRouting: {
    enabled: boolean;
    routingRules: {
      simple: { model: string; tasks: string[] };
      standard: { model: string; tasks: string[] };
      complex: { model: string; tasks: string[] };
    };
  };
  notifications: {
    enabled: boolean;
    channels: Record<string, NotificationChannelConfig>;
  };
  guardrails: {
    maxFilesPerRequirement: number;
    maxLinesChanged: number;
    blockedOperations: string[];
    requireApprovalFor: string[];
  };
}

export interface NotificationChannelConfig {
  enabled?: boolean;
  webhookUrl?: string;
  notifyOn: string[];
}

// ----------------------------------------------------------------------------
// Research & Discovery Types
// ----------------------------------------------------------------------------

export interface MarketResearch {
  marketSize?: string;
  trends: string[];
  targetAudiences: string[];
  opportunities: string[];
  gaps: string[];
  sources: string[];
  createdAt: string;
}

export interface CompetitiveAnalysis {
  competitors: Competitor[];
  differentiators: string[];
  createdAt: string;
}

export interface Competitor {
  name: string;
  website?: string;
  description: string;
  features: string[];
  pricing?: string;
  strengths: string[];
  weaknesses: string[];
}

// ----------------------------------------------------------------------------
// Prototype & Design System Types
// ----------------------------------------------------------------------------

export interface PrototypeScreen {
  id: string;
  name: string;
  path: string;
  description?: string;
  status: 'draft' | 'review' | 'approved';
}

export interface DesignTokens {
  colors: Record<string, Record<string, string>>;
  typography: {
    fontFamily: Record<string, string>;
    fontSize: Record<string, string>;
    lineHeight: Record<string, number>;
  };
  spacing: Record<string, string>;
  shadows?: Record<string, string>;
  borders?: Record<string, string>;
  breakpoints?: Record<string, string>;
}

// ----------------------------------------------------------------------------
// Analytics & Metrics Types
// ----------------------------------------------------------------------------

export interface VelocityMetrics {
  requirementsCompleted: number;
  averageTimePerRequirement: number;
  successRateFirstTry: number;
  successRateWithRetries: number;
  humanInterventions: number;
  totalCost: number;
  costPerRequirement: number;
}

export interface SessionAnalytics {
  sessionId: string;
  startedAt: string;
  endedAt?: string;
  tokensUsed: {
    input: number;
    output: number;
  };
  estimatedCost: number;
  requirementsCompleted: number;
}

// ----------------------------------------------------------------------------
// Learning Types
// ----------------------------------------------------------------------------

export interface Learning {
  id: string;
  trigger: string;
  category: 'lint_error' | 'runtime_error' | 'build_error' | 'test_failure' | 'other';
  solution: string;
  successRate: number;
  timesApplied: number;
  lastApplied: string;
  createdAt: string;
}

// ----------------------------------------------------------------------------
// Checkpoint Types
// ----------------------------------------------------------------------------

export interface Checkpoint {
  requirementId: string;
  checkpointNumber: number;
  timestamp: string;
  acceptanceCriteriaProgress: {
    criteria: string;
    status: 'pending' | 'in_progress' | 'completed';
  }[];
  filesAtCheckpoint: {
    path: string;
    hash: string;
  }[];
  agentContextSummary: string;
}

// ----------------------------------------------------------------------------
// Audit Types
// ----------------------------------------------------------------------------

export type AuditEventType =
  | 'requirement_started'
  | 'requirement_completed'
  | 'requirement_failed'
  | 'file_modified'
  | 'file_created'
  | 'file_deleted'
  | 'build_failed'
  | 'build_succeeded'
  | 'test_failed'
  | 'test_succeeded'
  | 'auto_fix_applied'
  | 'human_intervention'
  | 'config_changed'
  | 'deployment'
  | 'checkpoint_created';

export interface AuditEvent {
  timestamp: string;
  event: AuditEventType;
  requirement?: string;
  agent?: AgentType;
  details: Record<string, unknown>;
}

// ----------------------------------------------------------------------------
// Contract Types
// ----------------------------------------------------------------------------

export interface ContractInfo {
  name: string;
  version: string;
  path: string;
  dependents: string[];
}

export interface ContractChange {
  contract: string;
  fromVersion: string;
  toVersion: string;
  changeType: 'patch' | 'minor' | 'major';
  affectedRequirements: string[];
}
