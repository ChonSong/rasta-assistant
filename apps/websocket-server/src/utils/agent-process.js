/**
 * Agent Process Manager
 * 
 * Manages Python backend process spawning and lifecycle.
 * Replicates the functionality of apps/frontend/src/main/agent/agent-process.ts
 */

import { spawn } from 'child_process';
import { EventEmitter } from 'events';
import path from 'path';
import fs from 'fs';

// Phase marker prefix for parsing Python stdout
const PHASE_MARKER_PREFIX = '__EXEC_PHASE__:';

/**
 * Parse phase event from a line of output
 */
function parsePhaseEvent(line) {
  const markerIndex = line.indexOf(PHASE_MARKER_PREFIX);
  if (markerIndex === -1) {
    return null;
  }

  const rawJsonStr = line.slice(markerIndex + PHASE_MARKER_PREFIX.length).trim();
  if (!rawJsonStr) {
    return null;
  }

  // Extract JSON object from string (may have trailing garbage)
  const jsonStr = extractJsonObject(rawJsonStr);
  if (!jsonStr) {
    return null;
  }

  try {
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

/**
 * Extract a JSON object from a string that may have trailing garbage
 */
function extractJsonObject(str) {
  const firstBrace = str.indexOf('{');
  if (firstBrace === -1) {
    return null;
  }

  let depth = 0;
  let inString = false;
  let isEscaped = false;

  for (let i = firstBrace; i < str.length; i++) {
    const char = str[i];

    if (isEscaped) {
      isEscaped = false;
      continue;
    }

    if (char === '\\' && inString) {
      isEscaped = true;
      continue;
    }

    if (char === '"') {
      inString = !inString;
      continue;
    }

    if (inString) {
      continue;
    }

    if (char === '{') {
      depth++;
    } else if (char === '}') {
      depth--;
      if (depth === 0) {
        return str.slice(firstBrace, i + 1);
      }
    }
  }

  return null;
}

/**
 * Calculate overall progress based on phase and phase progress
 */
function calculateOverallProgress(phase, phaseProgress) {
  const phaseWeights = {
    idle: 0,
    planning: 0.15,
    coding: 0.60,
    qa_review: 0.15,
    qa_fixing: 0.08,
    complete: 0.02,
    failed: 0
  };

  const phaseStarts = {
    idle: 0,
    planning: 0,
    coding: 15,
    qa_review: 75,
    qa_fixing: 90,
    complete: 98,
    failed: 0
  };

  const start = phaseStarts[phase] || 0;
  const weight = phaseWeights[phase] || 0;
  return Math.min(100, Math.round(start + (phaseProgress / 100) * (weight * 100)));
}

export class AgentProcessManager extends EventEmitter {
  constructor(backendPath) {
    super();
    this.backendPath = backendPath;
    this.processes = new Map();
    this.roadmapProcesses = new Map();
    this.ideationProcesses = new Map();
    this.pythonPath = process.env.PYTHON_PATH || 'python3';
  }

  /**
   * Get Python environment variables
   */
  getPythonEnv() {
    return {
      PYTHONUNBUFFERED: '1',
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1'
    };
  }

  /**
   * Get Z.AI environment variables if configured
   */
  getZaiEnv() {
    const env = {};
    
    if (process.env.ZAI_API_KEY) {
      env.ANTHROPIC_API_KEY = process.env.ZAI_API_KEY;
      env.ANTHROPIC_BASE_URL = process.env.ANTHROPIC_BASE_URL || 'https://api.z.ai/api/anthropic';
      env.API_TIMEOUT_MS = process.env.API_TIMEOUT_MS || '3000000';
      env.ANTHROPIC_DEFAULT_SONNET_MODEL = process.env.ANTHROPIC_DEFAULT_SONNET_MODEL || 'glm-4.7';
      env.ANTHROPIC_DEFAULT_OPUS_MODEL = process.env.ANTHROPIC_DEFAULT_OPUS_MODEL || 'glm-4.7';
      env.ANTHROPIC_DEFAULT_HAIKU_MODEL = process.env.ANTHROPIC_DEFAULT_HAIKU_MODEL || 'glm-4.5-air';
    }
    
    // Pass through Claude OAuth token if set
    if (process.env.CLAUDE_CODE_OAUTH_TOKEN) {
      env.CLAUDE_CODE_OAUTH_TOKEN = process.env.CLAUDE_CODE_OAUTH_TOKEN;
    }
    
    if (process.env.ANTHROPIC_AUTH_TOKEN) {
      env.ANTHROPIC_AUTH_TOKEN = process.env.ANTHROPIC_AUTH_TOKEN;
    }
    
    return env;
  }

  /**
   * Spawn a task execution process
   */
  startTaskExecution(taskId, projectPath, specId, options = {}) {
    this.killProcess(taskId);

    const args = [
      path.join(this.backendPath, 'run.py'),
      '--spec', specId,
      '--project', projectPath
    ];

    if (options.baseBranch) {
      args.push('--base-branch', options.baseBranch);
    }

    this.spawnProcess(taskId, projectPath, args, 'task-execution');
  }

  /**
   * Spawn a spec creation process
   */
  startSpecCreation(specId, projectPath, taskDescription, specDir, metadata, baseBranch) {
    const taskId = specId;
    this.killProcess(taskId);

    const args = [
      path.join(this.backendPath, 'runners', 'spec_runner.py'),
      '--task', taskDescription,
      '--project', projectPath,
      '--spec-dir', specDir
    ];

    if (baseBranch) {
      args.push('--base-branch', baseBranch);
    }

    this.spawnProcess(taskId, projectPath, args, 'spec-creation');
  }

  /**
   * Start QA process for a task
   */
  startQAProcess(taskId, projectPath, specId) {
    this.killProcess(taskId);

    const args = [
      path.join(this.backendPath, 'run.py'),
      '--spec', specId,
      '--project', projectPath,
      '--qa'
    ];

    this.spawnProcess(taskId, projectPath, args, 'qa-process');
  }

  /**
   * Start roadmap generation
   */
  startRoadmapGeneration(projectId, projectPath, refresh = false, enableCompetitor = false, refreshCompetitor = false, config = {}) {
    this.stopRoadmap(projectId);

    const args = [
      path.join(this.backendPath, 'runners', 'roadmap', 'roadmap_runner.py'),
      '--project', projectPath
    ];

    if (refresh) {
      args.push('--refresh');
    }

    if (enableCompetitor) {
      args.push('--competitor-analysis');
    }

    if (refreshCompetitor) {
      args.push('--refresh-competitor');
    }

    if (config.model) {
      args.push('--model', config.model);
    }

    this.spawnRoadmapProcess(projectId, projectPath, args);
  }

  /**
   * Start ideation generation
   */
  startIdeationGeneration(projectId, projectPath, config = {}) {
    this.stopIdeation(projectId);

    const args = [
      path.join(this.backendPath, 'runners', 'ideation', 'ideation_runner.py'),
      '--project', projectPath
    ];

    if (config.model) {
      args.push('--model', config.model);
    }

    if (config.types && config.types.length > 0) {
      args.push('--types', ...config.types);
    }

    this.spawnIdeationProcess(projectId, projectPath, args);
  }

  /**
   * Generic process spawning with output parsing
   */
  spawnProcess(taskId, cwd, args, processType = 'task-execution') {
    const env = {
      ...process.env,
      ...this.getPythonEnv(),
      ...this.getZaiEnv()
    };

    console.log(`[AgentProcess] Spawning ${processType} for ${taskId}`);
    console.log(`[AgentProcess] Command: ${this.pythonPath} ${args.join(' ')}`);

    const childProcess = spawn(this.pythonPath, args, { cwd, env });

    this.processes.set(taskId, {
      taskId,
      process: childProcess,
      startedAt: new Date(),
      processType
    });

    let currentPhase = 'planning';
    let phaseProgress = 0;
    let allOutput = '';
    let stdoutBuffer = '';
    let stderrBuffer = '';
    let sequenceNumber = 0;

    // Emit initial progress
    this.emit('execution-progress', taskId, {
      phase: currentPhase,
      phaseProgress: 0,
      overallProgress: calculateOverallProgress(currentPhase, 0),
      message: processType === 'spec-creation' ? 'Starting spec creation...' : 'Starting build process...',
      sequenceNumber: ++sequenceNumber
    });

    const processLog = (line) => {
      allOutput = (allOutput + line).slice(-10000);

      const phaseEvent = parsePhaseEvent(line);
      if (phaseEvent) {
        const phaseChanged = phaseEvent.phase !== currentPhase;
        currentPhase = phaseEvent.phase;

        if (phaseChanged) {
          phaseProgress = 10;
        } else {
          phaseProgress = Math.min(90, phaseProgress + 5);
        }

        if (phaseEvent.progress !== undefined) {
          phaseProgress = phaseEvent.progress;
        }

        const overallProgress = calculateOverallProgress(currentPhase, phaseProgress);

        this.emit('execution-progress', taskId, {
          phase: currentPhase,
          phaseProgress,
          overallProgress,
          currentSubtask: phaseEvent.subtask,
          message: phaseEvent.message,
          sequenceNumber: ++sequenceNumber
        });
      }
    };

    const processBufferedOutput = (buffer, newData) => {
      buffer += newData;
      const lines = buffer.split('\n');
      const remaining = lines.pop() || '';

      for (const line of lines) {
        if (line.trim()) {
          this.emit('log', taskId, line + '\n');
          processLog(line);
        }
      }

      return remaining;
    };

    childProcess.stdout?.on('data', (data) => {
      stdoutBuffer = processBufferedOutput(stdoutBuffer, data.toString('utf8'));
    });

    childProcess.stderr?.on('data', (data) => {
      stderrBuffer = processBufferedOutput(stderrBuffer, data.toString('utf8'));
    });

    childProcess.on('exit', (code) => {
      // Process remaining buffers
      if (stdoutBuffer.trim()) {
        this.emit('log', taskId, stdoutBuffer + '\n');
        processLog(stdoutBuffer);
      }
      if (stderrBuffer.trim()) {
        this.emit('log', taskId, stderrBuffer + '\n');
        processLog(stderrBuffer);
      }

      this.processes.delete(taskId);

      if (code !== 0 && currentPhase !== 'complete' && currentPhase !== 'failed') {
        this.emit('execution-progress', taskId, {
          phase: 'failed',
          phaseProgress: 0,
          overallProgress: calculateOverallProgress(currentPhase, phaseProgress),
          message: `Process exited with code ${code}`,
          sequenceNumber: ++sequenceNumber
        });
      }

      this.emit('exit', taskId, code, processType);
      console.log(`[AgentProcess] Process ${taskId} exited with code ${code}`);
    });

    childProcess.on('error', (error) => {
      console.error(`[AgentProcess] Process ${taskId} error:`, error);
      this.emit('error', taskId, error.message);
    });
  }

  /**
   * Spawn roadmap generation process
   */
  spawnRoadmapProcess(projectId, cwd, args) {
    const env = {
      ...process.env,
      ...this.getPythonEnv(),
      ...this.getZaiEnv()
    };

    console.log(`[AgentProcess] Spawning roadmap generation for ${projectId}`);

    const childProcess = spawn(this.pythonPath, args, { cwd, env });

    this.roadmapProcesses.set(projectId, {
      projectId,
      process: childProcess,
      startedAt: new Date()
    });

    let stdoutBuffer = '';
    let stderrBuffer = '';

    const processOutput = (buffer, newData) => {
      buffer += newData;
      const lines = buffer.split('\n');
      const remaining = lines.pop() || '';

      for (const line of lines) {
        if (line.trim()) {
          // Check for progress markers
          const phaseEvent = parsePhaseEvent(line);
          if (phaseEvent) {
            this.emit('roadmap-progress', projectId, {
              phase: phaseEvent.phase || 'generating',
              progress: phaseEvent.progress || 50,
              message: phaseEvent.message || 'Generating roadmap...'
            });
          }
        }
      }

      return remaining;
    };

    childProcess.stdout?.on('data', (data) => {
      stdoutBuffer = processOutput(stdoutBuffer, data.toString('utf8'));
    });

    childProcess.stderr?.on('data', (data) => {
      stderrBuffer = processOutput(stderrBuffer, data.toString('utf8'));
    });

    childProcess.on('exit', (code) => {
      this.roadmapProcesses.delete(projectId);

      if (code === 0) {
        this.emit('roadmap-complete', projectId);
      } else {
        this.emit('roadmap-error', projectId, `Roadmap generation failed with code ${code}`);
      }

      console.log(`[AgentProcess] Roadmap process ${projectId} exited with code ${code}`);
    });
  }

  /**
   * Spawn ideation generation process
   */
  spawnIdeationProcess(projectId, cwd, args) {
    const env = {
      ...process.env,
      ...this.getPythonEnv(),
      ...this.getZaiEnv()
    };

    console.log(`[AgentProcess] Spawning ideation generation for ${projectId}`);

    const childProcess = spawn(this.pythonPath, args, { cwd, env });

    this.ideationProcesses.set(projectId, {
      projectId,
      process: childProcess,
      startedAt: new Date()
    });

    let stdoutBuffer = '';
    let stderrBuffer = '';

    const processOutput = (buffer, newData) => {
      buffer += newData;
      const lines = buffer.split('\n');
      const remaining = lines.pop() || '';

      for (const line of lines) {
        if (line.trim()) {
          const phaseEvent = parsePhaseEvent(line);
          if (phaseEvent) {
            this.emit('ideation-progress', projectId, {
              phase: phaseEvent.phase || 'analyzing',
              progress: phaseEvent.progress || 50,
              message: phaseEvent.message || 'Generating ideas...'
            });
          }
        }
      }

      return remaining;
    };

    childProcess.stdout?.on('data', (data) => {
      stdoutBuffer = processOutput(stdoutBuffer, data.toString('utf8'));
    });

    childProcess.stderr?.on('data', (data) => {
      stderrBuffer = processOutput(stderrBuffer, data.toString('utf8'));
    });

    childProcess.on('exit', (code) => {
      this.ideationProcesses.delete(projectId);

      if (code === 0) {
        this.emit('ideation-complete', projectId);
      } else {
        this.emit('ideation-error', projectId, `Ideation generation failed with code ${code}`);
      }

      console.log(`[AgentProcess] Ideation process ${projectId} exited with code ${code}`);
    });
  }

  /**
   * Kill a task process
   */
  killProcess(taskId) {
    const processInfo = this.processes.get(taskId);
    if (processInfo) {
      console.log(`[AgentProcess] Killing process ${taskId}`);
      processInfo.process.kill('SIGTERM');
      this.processes.delete(taskId);
    }
  }

  /**
   * Stop roadmap generation
   */
  stopRoadmap(projectId) {
    const processInfo = this.roadmapProcesses.get(projectId);
    if (processInfo) {
      console.log(`[AgentProcess] Stopping roadmap ${projectId}`);
      processInfo.process.kill('SIGTERM');
      this.roadmapProcesses.delete(projectId);
      return true;
    }
    return false;
  }

  /**
   * Stop ideation generation
   */
  stopIdeation(projectId) {
    const processInfo = this.ideationProcesses.get(projectId);
    if (processInfo) {
      console.log(`[AgentProcess] Stopping ideation ${projectId}`);
      processInfo.process.kill('SIGTERM');
      this.ideationProcesses.delete(projectId);
      return true;
    }
    return false;
  }

  /**
   * Check if a task is running
   */
  isRunning(taskId) {
    return this.processes.has(taskId);
  }

  /**
   * Check if roadmap is running
   */
  isRoadmapRunning(projectId) {
    return this.roadmapProcesses.has(projectId);
  }

  /**
   * Check if ideation is running
   */
  isIdeationRunning(projectId) {
    return this.ideationProcesses.has(projectId);
  }

  /**
   * Kill all processes
   */
  killAllProcesses() {
    console.log('[AgentProcess] Killing all processes...');
    
    for (const [taskId, processInfo] of this.processes) {
      processInfo.process.kill('SIGTERM');
    }
    this.processes.clear();

    for (const [projectId, processInfo] of this.roadmapProcesses) {
      processInfo.process.kill('SIGTERM');
    }
    this.roadmapProcesses.clear();

    for (const [projectId, processInfo] of this.ideationProcesses) {
      processInfo.process.kill('SIGTERM');
    }
    this.ideationProcesses.clear();
  }
}
