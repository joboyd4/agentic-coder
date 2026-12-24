// ============================================================================
// Agent Runner - Spawns and manages Claude Code processes
// ============================================================================

import { spawn, ChildProcess } from 'child_process';
import { join } from 'path';
import { writeFile, mkdir, readFile } from 'fs/promises';
import { existsSync } from 'fs';
import type { AgentType } from '@harness/types';
import {
  AgentConfig,
  AgentRunOptions,
  AgentResult,
  AgentSession,
  AGENT_REGISTRY
} from './types.js';
import { generateId } from '../utils.js';

const SESSIONS_DIR = '.harness/sessions';
const LOGS_DIR = '.harness/logs';

export class AgentRunner {
  private projectRoot: string;
  private activeSessions: Map<string, { process: ChildProcess; session: AgentSession }> = new Map();

  constructor(projectRoot: string) {
    this.projectRoot = projectRoot;
  }

  /**
   * Run an agent with the given prompt
   */
  async run(
    agentType: AgentType,
    options: AgentRunOptions
  ): Promise<AgentResult> {
    const config = AGENT_REGISTRY[agentType];
    if (!config) {
      throw new Error(`Unknown agent type: ${agentType}`);
    }

    const sessionId = generateId('SES');
    const startTime = Date.now();

    // Create session record
    const session: AgentSession = {
      id: sessionId,
      agentType,
      startedAt: new Date().toISOString(),
      status: 'running',
      prompt: options.prompt,
    };

    // Ensure directories exist
    await mkdir(join(this.projectRoot, SESSIONS_DIR), { recursive: true });
    await mkdir(join(this.projectRoot, LOGS_DIR), { recursive: true });

    // Build the full prompt with context
    const fullPrompt = this.buildPrompt(config, options);

    // Write prompt to temp file for large prompts
    const promptFile = join(this.projectRoot, SESSIONS_DIR, `${sessionId}-prompt.txt`);
    await writeFile(promptFile, fullPrompt, 'utf-8');

    // Log file for this session
    const logFile = join(this.projectRoot, LOGS_DIR, `${sessionId}.log`);

    return new Promise((resolve, reject) => {
      // Build claude command arguments
      const args = this.buildClaudeArgs(config, promptFile, options);

      // Spawn Claude Code process
      const proc = spawn('claude', args, {
        cwd: options.workingDir || this.projectRoot,
        shell: true,
        env: {
          ...process.env,
          CLAUDE_CODE_ENTRYPOINT: 'harness',
        },
      });

      session.pid = proc.pid;
      this.activeSessions.set(sessionId, { process: proc, session });

      let output = '';
      let errorOutput = '';

      proc.stdout?.on('data', (data: Buffer) => {
        const chunk = data.toString();
        output += chunk;
        options.onOutput?.(chunk);

        // Append to log file
        writeFile(logFile, output, 'utf-8').catch(() => {});
      });

      proc.stderr?.on('data', (data: Buffer) => {
        errorOutput += data.toString();
      });

      proc.on('close', async (code) => {
        const duration = Date.now() - startTime;

        session.endedAt = new Date().toISOString();
        session.status = code === 0 ? 'completed' : 'failed';

        const result: AgentResult = {
          success: code === 0,
          output,
          exitCode: code || 0,
          duration,
          error: code !== 0 ? errorOutput : undefined,
          artifacts: this.parseArtifacts(output),
        };

        session.result = result;

        // Save session record
        await this.saveSession(session);

        // Clean up
        this.activeSessions.delete(sessionId);

        options.onComplete?.(result);
        resolve(result);
      });

      proc.on('error', (error) => {
        session.status = 'failed';
        session.endedAt = new Date().toISOString();

        this.activeSessions.delete(sessionId);
        options.onError?.(error);
        reject(error);
      });

      // Handle abort signal
      if (options.signal) {
        options.signal.addEventListener('abort', () => {
          proc.kill('SIGTERM');
          session.status = 'cancelled';
        });
      }

      // Set timeout
      if (config.timeout) {
        setTimeout(() => {
          if (this.activeSessions.has(sessionId)) {
            proc.kill('SIGTERM');
            session.status = 'failed';
            reject(new Error(`Agent timed out after ${config.timeout}ms`));
          }
        }, config.timeout);
      }
    });
  }

  /**
   * Run agent with print mode (non-interactive, single response)
   */
  async runPrint(
    agentType: AgentType,
    prompt: string,
    options: Partial<AgentRunOptions> = {}
  ): Promise<AgentResult> {
    const config = AGENT_REGISTRY[agentType];
    if (!config) {
      throw new Error(`Unknown agent type: ${agentType}`);
    }

    const startTime = Date.now();
    const sessionId = generateId('SES');

    // Build model flag
    const modelFlag = config.model === 'opus' ? '--model opus' :
                      config.model === 'haiku' ? '--model haiku' : '';

    return new Promise((resolve, reject) => {
      const proc = spawn('claude', ['-p', prompt, modelFlag].filter(Boolean), {
        cwd: options.projectRoot || this.projectRoot,
        shell: true,
      });

      let output = '';
      let errorOutput = '';

      proc.stdout?.on('data', (data: Buffer) => {
        const chunk = data.toString();
        output += chunk;
        options.onOutput?.(chunk);
      });

      proc.stderr?.on('data', (data: Buffer) => {
        errorOutput += data.toString();
      });

      proc.on('close', (code) => {
        const duration = Date.now() - startTime;

        resolve({
          success: code === 0,
          output: output.trim(),
          exitCode: code || 0,
          duration,
          error: code !== 0 ? errorOutput : undefined,
        });
      });

      proc.on('error', reject);
    });
  }

  /**
   * Stop a running agent session
   */
  async stop(sessionId: string, force = false): Promise<boolean> {
    const entry = this.activeSessions.get(sessionId);
    if (!entry) {
      return false;
    }

    entry.process.kill(force ? 'SIGKILL' : 'SIGTERM');
    entry.session.status = 'cancelled';
    entry.session.endedAt = new Date().toISOString();

    await this.saveSession(entry.session);
    this.activeSessions.delete(sessionId);

    return true;
  }

  /**
   * Stop all running agents
   */
  async stopAll(force = false): Promise<number> {
    let stopped = 0;
    for (const sessionId of this.activeSessions.keys()) {
      if (await this.stop(sessionId, force)) {
        stopped++;
      }
    }
    return stopped;
  }

  /**
   * Get all active sessions
   */
  getActiveSessions(): AgentSession[] {
    return Array.from(this.activeSessions.values()).map(e => e.session);
  }

  /**
   * Load a session by ID
   */
  async loadSession(sessionId: string): Promise<AgentSession | null> {
    const sessionFile = join(this.projectRoot, SESSIONS_DIR, `${sessionId}.json`);
    if (!existsSync(sessionFile)) {
      return null;
    }

    try {
      const content = await readFile(sessionFile, 'utf-8');
      return JSON.parse(content) as AgentSession;
    } catch {
      return null;
    }
  }

  /**
   * List recent sessions
   */
  async listSessions(limit = 20): Promise<AgentSession[]> {
    const sessionsDir = join(this.projectRoot, SESSIONS_DIR);
    if (!existsSync(sessionsDir)) {
      return [];
    }

    const { readdir } = await import('fs/promises');
    const files = await readdir(sessionsDir);
    const sessionFiles = files.filter(f => f.endsWith('.json'));

    const sessions: AgentSession[] = [];
    for (const file of sessionFiles.slice(-limit)) {
      const content = await readFile(join(sessionsDir, file), 'utf-8');
      try {
        sessions.push(JSON.parse(content));
      } catch {
        // Skip invalid files
      }
    }

    return sessions.sort((a, b) =>
      new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  }

  // Private methods

  private buildPrompt(config: AgentConfig, options: AgentRunOptions): string {
    const parts: string[] = [];

    // Add system prompt if configured
    if (config.systemPrompt) {
      parts.push(config.systemPrompt);
      parts.push('---');
    }

    // Add context if provided
    if (options.context && Object.keys(options.context).length > 0) {
      parts.push('## Context');
      parts.push('```json');
      parts.push(JSON.stringify(options.context, null, 2));
      parts.push('```');
      parts.push('');
    }

    // Add the main prompt
    parts.push(options.prompt);

    return parts.join('\n');
  }

  private buildClaudeArgs(
    config: AgentConfig,
    promptFile: string,
    options: AgentRunOptions
  ): string[] {
    const args: string[] = [];

    // Use print mode for non-interactive execution
    args.push('-p');

    // Add prompt from file using shell redirection
    // We'll handle this differently - read file content instead

    // Model selection
    if (config.model === 'opus') {
      args.push('--model', 'opus');
    } else if (config.model === 'haiku') {
      args.push('--model', 'haiku');
    }

    // Max tokens if specified
    if (config.maxTokens) {
      args.push('--max-tokens', config.maxTokens.toString());
    }

    return args;
  }

  private async saveSession(session: AgentSession): Promise<void> {
    const sessionFile = join(this.projectRoot, SESSIONS_DIR, `${session.id}.json`);
    await writeFile(sessionFile, JSON.stringify(session, null, 2), 'utf-8');
  }

  private parseArtifacts(output: string): AgentResult['artifacts'] {
    const artifacts: AgentResult['artifacts'] = [];

    // Parse file artifacts (files created/modified)
    const fileMatches = output.matchAll(/(?:Created|Modified|Wrote to):\s*(.+)/g);
    for (const match of fileMatches) {
      artifacts.push({
        type: 'file',
        path: match[1].trim(),
      });
    }

    // Parse requirement artifacts
    const reqMatches = output.matchAll(/REQ-[A-Z0-9]+/g);
    const seenReqs = new Set<string>();
    for (const match of reqMatches) {
      if (!seenReqs.has(match[0])) {
        seenReqs.add(match[0]);
        artifacts.push({
          type: 'requirement',
          metadata: { id: match[0] },
        });
      }
    }

    return artifacts;
  }
}

// Singleton instance for the current project
let runnerInstance: AgentRunner | null = null;

export function getAgentRunner(projectRoot: string): AgentRunner {
  if (!runnerInstance || (runnerInstance as any).projectRoot !== projectRoot) {
    runnerInstance = new AgentRunner(projectRoot);
  }
  return runnerInstance;
}
