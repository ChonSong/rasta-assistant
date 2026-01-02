/**
 * Auto Claude Web Frontend
 * 
 * Main application component that provides the UI for task management,
 * roadmap, and ideation features.
 */

import { useEffect, useState } from 'react';
import { useWebSocket } from './hooks/useWebSocket';
import { useProjectStore } from './stores/projectStore';
import { useTaskStore } from './stores/taskStore';
import { Sidebar } from './components/Sidebar';
import { KanbanBoard } from './components/KanbanBoard';
import { TaskDetail } from './components/TaskDetail';
import { Header } from './components/Header';
import { ConnectionStatus } from './components/ConnectionStatus';
import type { Project, Task, ExecutionProgress, TaskStatus, IPCResult } from './types';

type View = 'kanban' | 'roadmap' | 'ideation' | 'settings';

function App() {
  const { connected, connecting, error, emit, on, off } = useWebSocket();
  const { 
    projects, 
    selectedProjectId, 
    setProjects, 
    addProject, 
    removeProject,
    selectProject 
  } = useProjectStore();
  const { 
    setTasks, 
    updateTaskStatus, 
    updateTaskProgress,
    selectedTaskId,
    selectTask,
    getTaskById
  } = useTaskStore();

  const [currentView, setCurrentView] = useState<View>('kanban');
  const [showTaskDetail, setShowTaskDetail] = useState(false);

  // Load projects on connection
  useEffect(() => {
    if (!connected) return;

    const loadProjects = async () => {
      try {
        const result = await emit<IPCResult<Project[]>>('project:list');
        if (result.success && result.data) {
          setProjects(result.data);
          if (result.data.length > 0 && !selectedProjectId) {
            selectProject(result.data[0].id);
          }
        }
      } catch (err) {
        console.error('Failed to load projects:', err);
      }
    };

    loadProjects();
  }, [connected, emit, setProjects, selectProject, selectedProjectId]);

  // Load tasks when project is selected
  useEffect(() => {
    if (!connected || !selectedProjectId) return;

    const loadTasks = async () => {
      try {
        const result = await emit<IPCResult<Task[]>>('task:list', selectedProjectId);
        if (result.success && result.data) {
          setTasks(selectedProjectId, result.data);
        }
      } catch (err) {
        console.error('Failed to load tasks:', err);
      }
    };

    loadTasks();
  }, [connected, selectedProjectId, emit, setTasks]);

  // Subscribe to real-time events
  useEffect(() => {
    if (!connected) return;

    const handleTaskStatusChange = (taskId: string, status: TaskStatus) => {
      updateTaskStatus(taskId, status);
    };

    const handleTaskProgress = (taskId: string, progress: ExecutionProgress) => {
      updateTaskProgress(taskId, progress);
    };

    const handleProjectAdded = (project: Project) => {
      addProject(project);
    };

    const handleProjectRemoved = (projectId: string) => {
      removeProject(projectId);
    };

    on('task:statusChange', handleTaskStatusChange as (...args: unknown[]) => void);
    on('task:executionProgress', handleTaskProgress as (...args: unknown[]) => void);
    on('project:added', handleProjectAdded as (...args: unknown[]) => void);
    on('project:removed', handleProjectRemoved as (...args: unknown[]) => void);

    return () => {
      off('task:statusChange', handleTaskStatusChange as (...args: unknown[]) => void);
      off('task:executionProgress', handleTaskProgress as (...args: unknown[]) => void);
      off('project:added', handleProjectAdded as (...args: unknown[]) => void);
      off('project:removed', handleProjectRemoved as (...args: unknown[]) => void);
    };
  }, [connected, on, off, updateTaskStatus, updateTaskProgress, addProject, removeProject]);

  const handleTaskSelect = (taskId: string) => {
    selectTask(taskId);
    setShowTaskDetail(true);
  };

  const handleCloseTaskDetail = () => {
    setShowTaskDetail(false);
    selectTask(null);
  };

  const selectedTask = selectedTaskId ? getTaskById(selectedTaskId) : undefined;

  return (
    <div className="flex h-screen bg-dark-bg">
      <Sidebar
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={selectProject}
        currentView={currentView}
        onChangeView={setCurrentView}
      />

      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          projectName={projects.find(p => p.id === selectedProjectId)?.name}
          currentView={currentView}
        />

        <ConnectionStatus 
          connected={connected} 
          connecting={connecting} 
          error={error} 
        />

        <main className="flex-1 overflow-auto p-6">
          {currentView === 'kanban' && selectedProjectId && (
            <KanbanBoard
              projectId={selectedProjectId}
              onTaskSelect={handleTaskSelect}
              emit={emit}
            />
          )}

          {currentView === 'roadmap' && (
            <div className="text-center py-12 text-dark-muted">
              <h2 className="text-xl font-semibold mb-2">Roadmap</h2>
              <p>Feature planning and competitor analysis</p>
              <p className="text-sm mt-4">Select a project to view its roadmap</p>
            </div>
          )}

          {currentView === 'ideation' && (
            <div className="text-center py-12 text-dark-muted">
              <h2 className="text-xl font-semibold mb-2">Ideation</h2>
              <p>Discover improvements, performance issues, and vulnerabilities</p>
              <p className="text-sm mt-4">Select a project to generate ideas</p>
            </div>
          )}

          {currentView === 'settings' && (
            <div className="max-w-2xl mx-auto">
              <h2 className="text-xl font-semibold mb-6">Settings</h2>
              <div className="bg-dark-card rounded-lg p-6 space-y-4">
                <div>
                  <h3 className="font-medium mb-2">Z.AI Configuration</h3>
                  <p className="text-sm text-dark-muted">
                    Configure your Z.AI API key and model settings in the environment variables.
                  </p>
                </div>
                <div>
                  <h3 className="font-medium mb-2">Connection Status</h3>
                  <p className="text-sm">
                    {connected ? (
                      <span className="text-green-400">Connected to WebSocket server</span>
                    ) : (
                      <span className="text-red-400">Disconnected</span>
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}

          {!selectedProjectId && currentView !== 'settings' && (
            <div className="text-center py-12 text-dark-muted">
              <h2 className="text-xl font-semibold mb-2">No Project Selected</h2>
              <p>Add a project using the sidebar to get started</p>
            </div>
          )}
        </main>
      </div>

      {showTaskDetail && selectedTask && (
        <TaskDetail
          task={selectedTask}
          onClose={handleCloseTaskDetail}
          emit={emit}
        />
      )}
    </div>
  );
}

export default App;
