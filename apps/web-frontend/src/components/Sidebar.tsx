/**
 * Sidebar Component
 * 
 * Navigation sidebar with project list and view selection.
 */

import { useState } from 'react';
import { 
  FolderKanban, 
  Map, 
  Lightbulb, 
  Settings, 
  Plus,
  FolderOpen,
  ChevronDown,
  ChevronRight
} from 'lucide-react';
import type { Project } from '../types';

type View = 'kanban' | 'roadmap' | 'ideation' | 'settings';

interface SidebarProps {
  projects: Project[];
  selectedProjectId: string | null;
  onSelectProject: (projectId: string) => void;
  currentView: View;
  onChangeView: (view: View) => void;
}

export function Sidebar({
  projects,
  selectedProjectId,
  onSelectProject,
  currentView,
  onChangeView
}: SidebarProps) {
  const [projectsExpanded, setProjectsExpanded] = useState(true);

  const navItems = [
    { id: 'kanban' as View, label: 'Tasks', icon: FolderKanban },
    { id: 'roadmap' as View, label: 'Roadmap', icon: Map },
    { id: 'ideation' as View, label: 'Ideation', icon: Lightbulb },
    { id: 'settings' as View, label: 'Settings', icon: Settings },
  ];

  return (
    <aside className="w-64 bg-dark-card border-r border-dark-border flex flex-col">
      <div className="p-4 border-b border-dark-border">
        <h1 className="text-xl font-bold text-primary-400">Auto Claude</h1>
        <p className="text-xs text-dark-muted mt-1">Containerized Edition</p>
      </div>

      <nav className="flex-1 overflow-y-auto p-2">
        <div className="space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onChangeView(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                currentView === item.id
                  ? 'bg-primary-600 text-white'
                  : 'text-dark-text hover:bg-dark-border'
              }`}
            >
              <item.icon size={18} />
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-6">
          <button
            onClick={() => setProjectsExpanded(!projectsExpanded)}
            className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium text-dark-muted hover:text-dark-text"
          >
            <span className="flex items-center gap-2">
              {projectsExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              Projects
            </span>
            <Plus size={16} className="hover:text-primary-400" />
          </button>

          {projectsExpanded && (
            <div className="mt-1 space-y-1">
              {projects.length === 0 ? (
                <p className="px-3 py-2 text-xs text-dark-muted">
                  No projects yet
                </p>
              ) : (
                projects.map((project) => (
                  <button
                    key={project.id}
                    onClick={() => onSelectProject(project.id)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
                      selectedProjectId === project.id
                        ? 'bg-dark-border text-white'
                        : 'text-dark-text hover:bg-dark-border/50'
                    }`}
                  >
                    <FolderOpen size={16} className="text-primary-400" />
                    <span className="truncate">{project.name}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </nav>

      <div className="p-4 border-t border-dark-border">
        <div className="text-xs text-dark-muted">
          <p>Z.AI Powered</p>
          <p className="mt-1">v1.0.0</p>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
