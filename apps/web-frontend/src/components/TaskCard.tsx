/**
 * Task Card Component
 * 
 * Individual task card displayed in the Kanban board.
 */

import { Play, Square, Trash2, Loader2 } from 'lucide-react';
import type { Task } from '../types';

interface TaskCardProps {
  task: Task;
  onClick: () => void;
  onStart: () => void;
  onStop: () => void;
  onDelete: () => void;
  loading: boolean;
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

const phaseLabels: Record<string, string> = {
  idle: 'Idle',
  planning: 'Planning',
  coding: 'Coding',
  qa_review: 'QA Review',
  qa_fixing: 'QA Fixing',
  complete: 'Complete',
  failed: 'Failed',
};

export function TaskCard({ task, onClick, onStart, onStop, onDelete, loading }: TaskCardProps) {
  const phase = task.executionProgress?.phase || 'idle';
  const progress = task.executionProgress?.overallProgress || 0;
  const isRunning = task.status === 'in_progress';

  const handleAction = (e: React.MouseEvent, action: () => void) => {
    e.stopPropagation();
    action();
  };

  return (
    <div
      onClick={onClick}
      className="task-card bg-dark-bg border border-dark-border rounded-lg p-4 cursor-pointer hover:border-primary-500/50"
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <h5 className="font-medium text-sm line-clamp-2">{task.title}</h5>
        <span className={`px-2 py-0.5 text-xs rounded-full text-white ${phaseColors[phase]}`}>
          {phaseLabels[phase]}
        </span>
      </div>

      {task.description && (
        <p className="text-xs text-dark-muted line-clamp-2 mb-3">
          {task.description}
        </p>
      )}

      {isRunning && (
        <div className="mb-3">
          <div className="flex items-center justify-between text-xs text-dark-muted mb-1">
            <span>{task.executionProgress?.message || 'Processing...'}</span>
            <span>{progress}%</span>
          </div>
          <div className="h-1.5 bg-dark-border rounded-full overflow-hidden">
            <div
              className="h-full bg-primary-500 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <span className="text-xs text-dark-muted">
          {task.specId}
        </span>

        <div className="flex items-center gap-1">
          {loading ? (
            <Loader2 size={16} className="animate-spin text-dark-muted" />
          ) : isRunning ? (
            <button
              onClick={(e) => handleAction(e, onStop)}
              className="p-1.5 text-red-400 hover:bg-red-400/20 rounded transition-colors"
              title="Stop task"
            >
              <Square size={14} />
            </button>
          ) : (
            <button
              onClick={(e) => handleAction(e, onStart)}
              className="p-1.5 text-green-400 hover:bg-green-400/20 rounded transition-colors"
              title="Start task"
            >
              <Play size={14} />
            </button>
          )}

          <button
            onClick={(e) => handleAction(e, onDelete)}
            className="p-1.5 text-dark-muted hover:text-red-400 hover:bg-red-400/20 rounded transition-colors"
            title="Delete task"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

export default TaskCard;
