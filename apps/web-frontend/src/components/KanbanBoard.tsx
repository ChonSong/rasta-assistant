/**
 * Kanban Board Component
 * 
 * Task management board with columns for different task statuses.
 */

import { useState } from 'react';
import { Plus, Play, Square, RotateCcw } from 'lucide-react';
import { useTaskStore } from '../stores/taskStore';
import { TaskCard } from './TaskCard';
import { CreateTaskModal } from './CreateTaskModal';
import type { Task, TaskStatus, IPCResult } from '../types';

interface KanbanBoardProps {
  projectId: string;
  onTaskSelect: (taskId: string) => void;
  emit: <T = unknown>(event: string, ...args: unknown[]) => Promise<T>;
}

const columns: { id: TaskStatus; title: string; color: string }[] = [
  { id: 'backlog', title: 'Backlog', color: 'bg-gray-500' },
  { id: 'in_progress', title: 'In Progress', color: 'bg-blue-500' },
  { id: 'human_review', title: 'Review', color: 'bg-yellow-500' },
  { id: 'done', title: 'Done', color: 'bg-green-500' },
];

export function KanbanBoard({ projectId, onTaskSelect, emit }: KanbanBoardProps) {
  const { getTasksForProject, addTask, removeTask, setTasks } = useTaskStore();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);

  const tasks = getTasksForProject(projectId);

  const getTasksByStatus = (status: TaskStatus): Task[] => {
    return tasks.filter(task => task.status === status);
  };

  const handleCreateTask = async (title: string, description: string) => {
    try {
      const result = await emit<IPCResult<Task>>('task:create', projectId, title, description, {});
      if (result.success && result.data) {
        addTask(projectId, result.data);
      }
    } catch (err) {
      console.error('Failed to create task:', err);
    }
    setShowCreateModal(false);
  };

  const handleStartTask = async (taskId: string) => {
    setLoading(taskId);
    try {
      await emit('task:start', taskId, {});
    } catch (err) {
      console.error('Failed to start task:', err);
    }
    setLoading(null);
  };

  const handleStopTask = async (taskId: string) => {
    setLoading(taskId);
    try {
      await emit('task:stop', taskId);
    } catch (err) {
      console.error('Failed to stop task:', err);
    }
    setLoading(null);
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!confirm('Are you sure you want to delete this task?')) return;
    
    try {
      const result = await emit<IPCResult>('task:delete', taskId);
      if (result.success) {
        removeTask(projectId, taskId);
      }
    } catch (err) {
      console.error('Failed to delete task:', err);
    }
  };

  const refreshTasks = async () => {
    try {
      const result = await emit<IPCResult<Task[]>>('task:list', projectId);
      if (result.success && result.data) {
        setTasks(projectId, result.data);
      }
    } catch (err) {
      console.error('Failed to refresh tasks:', err);
    }
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold">Tasks ({tasks.length})</h3>
        <div className="flex items-center gap-2">
          <button
            onClick={refreshTasks}
            className="p-2 text-dark-muted hover:text-dark-text hover:bg-dark-border rounded-lg transition-colors"
            title="Refresh tasks"
          >
            <RotateCcw size={18} />
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors"
          >
            <Plus size={18} />
            New Task
          </button>
        </div>
      </div>

      <div className="flex-1 flex gap-4 overflow-x-auto pb-4">
        {columns.map((column) => (
          <div
            key={column.id}
            className="flex-shrink-0 w-80 bg-dark-card rounded-lg flex flex-col"
          >
            <div className="p-4 border-b border-dark-border flex items-center gap-2">
              <div className={`w-3 h-3 rounded-full ${column.color}`} />
              <h4 className="font-medium">{column.title}</h4>
              <span className="ml-auto text-sm text-dark-muted">
                {getTasksByStatus(column.id).length}
              </span>
            </div>

            <div className="flex-1 p-2 space-y-2 overflow-y-auto">
              {getTasksByStatus(column.id).map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onClick={() => onTaskSelect(task.id)}
                  onStart={() => handleStartTask(task.id)}
                  onStop={() => handleStopTask(task.id)}
                  onDelete={() => handleDeleteTask(task.id)}
                  loading={loading === task.id}
                />
              ))}

              {getTasksByStatus(column.id).length === 0 && (
                <div className="text-center py-8 text-dark-muted text-sm">
                  No tasks
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {showCreateModal && (
        <CreateTaskModal
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateTask}
        />
      )}
    </div>
  );
}

export default KanbanBoard;
