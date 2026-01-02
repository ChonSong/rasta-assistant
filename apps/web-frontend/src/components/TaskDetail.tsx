/**
 * Task Detail Component
 * 
 * Slide-out panel showing task details and logs.
 */

import { X, Play, Square, CheckCircle, XCircle } from 'lucide-react';
import type { Task, IPCResult } from '../types';

interface TaskDetailProps {
  task: Task;
  onClose: () => void;
  emit: <T = unknown>(event: string, ...args: unknown[]) => Promise<T>;
}

const phaseColors: Record<string, string> = {
  idle: 'bg-gray-600',
  planning: 'bg-blue-600',
  coding: 'bg-purple-600',
  qa_review: 'bg-yellow-600',
  qa_fixing: 'bg-orange-600',
  complete: 'bg-green-600',
  failed: 'bg-red-600',
};

const statusColors: Record<string, string> = {
  backlog: 'bg-gray-500',
  in_progress: 'bg-blue-500',
  ai_review: 'bg-purple-500',
  human_review: 'bg-yellow-500',
  done: 'bg-green-500',
};

export function TaskDetail({ task, onClose, emit }: TaskDetailProps) {
  const phase = task.executionProgress?.phase || 'idle';
  const progress = task.executionProgress?.overallProgress || 0;
  const isRunning = task.status === 'in_progress';
  const isReview = task.status === 'human_review';

  const handleStart = async () => {
    try {
      await emit('task:start', task.id, {});
    } catch (err) {
      console.error('Failed to start task:', err);
    }
  };

  const handleStop = async () => {
    try {
      await emit('task:stop', task.id);
    } catch (err) {
      console.error('Failed to stop task:', err);
    }
  };

  const handleApprove = async () => {
    try {
      await emit<IPCResult>('task:review', task.id, true, '');
    } catch (err) {
      console.error('Failed to approve task:', err);
    }
  };

  const handleReject = async () => {
    const feedback = prompt('Enter feedback for rejection:');
    if (feedback === null) return;
    
    try {
      await emit<IPCResult>('task:review', task.id, false, feedback);
    } catch (err) {
      console.error('Failed to reject task:', err);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 w-96 bg-dark-card border-l border-dark-border shadow-xl flex flex-col z-40">
      <div className="flex items-center justify-between p-4 border-b border-dark-border">
        <h3 className="font-semibold truncate">{task.title}</h3>
        <button
          onClick={onClose}
          className="p-1 text-dark-muted hover:text-dark-text rounded transition-colors"
        >
          <X size={20} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className={`px-2 py-0.5 text-xs rounded-full text-white ${statusColors[task.status]}`}>
              {task.status.replace('_', ' ')}
            </span>
            <span className={`px-2 py-0.5 text-xs rounded-full text-white ${phaseColors[phase]}`}>
              {phase.replace('_', ' ')}
            </span>
          </div>
          <p className="text-xs text-dark-muted">Spec: {task.specId}</p>
        </div>

        {task.description && (
          <div>
            <h4 className="text-sm font-medium mb-2">Description</h4>
            <p className="text-sm text-dark-muted">{task.description}</p>
          </div>
        )}

        {isRunning && (
          <div>
            <h4 className="text-sm font-medium mb-2">Progress</h4>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-dark-muted">
                <span>{task.executionProgress?.message || 'Processing...'}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 bg-dark-border rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary-500 transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              {task.executionProgress?.currentSubtask && (
                <p className="text-xs text-dark-muted">
                  Current: {task.executionProgress.currentSubtask}
                </p>
              )}
            </div>
          </div>
        )}

        {task.subtasks.length > 0 && (
          <div>
            <h4 className="text-sm font-medium mb-2">Subtasks</h4>
            <div className="space-y-2">
              {task.subtasks.map((subtask) => (
                <div
                  key={subtask.id}
                  className="flex items-center gap-2 text-sm"
                >
                  <div className={`w-2 h-2 rounded-full ${
                    subtask.status === 'completed' ? 'bg-green-500' :
                    subtask.status === 'in_progress' ? 'bg-blue-500' :
                    subtask.status === 'failed' ? 'bg-red-500' :
                    'bg-gray-500'
                  }`} />
                  <span className={subtask.status === 'completed' ? 'text-dark-muted line-through' : ''}>
                    {subtask.title}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <h4 className="text-sm font-medium mb-2">Timestamps</h4>
          <div className="text-xs text-dark-muted space-y-1">
            <p>Created: {new Date(task.createdAt).toLocaleString()}</p>
            <p>Updated: {new Date(task.updatedAt).toLocaleString()}</p>
          </div>
        </div>
      </div>

      <div className="p-4 border-t border-dark-border space-y-2">
        {isReview && (
          <div className="flex gap-2">
            <button
              onClick={handleApprove}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors"
            >
              <CheckCircle size={18} />
              Approve
            </button>
            <button
              onClick={handleReject}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors"
            >
              <XCircle size={18} />
              Reject
            </button>
          </div>
        )}

        {!isReview && (
          isRunning ? (
            <button
              onClick={handleStop}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors"
            >
              <Square size={18} />
              Stop Task
            </button>
          ) : (
            <button
              onClick={handleStart}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors"
            >
              <Play size={18} />
              Start Task
            </button>
          )
        )}
      </div>
    </div>
  );
}

export default TaskDetail;
