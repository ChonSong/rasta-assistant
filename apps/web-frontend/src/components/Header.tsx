/**
 * Header Component
 * 
 * Top header bar with project name and view title.
 */

interface HeaderProps {
  projectName?: string;
  currentView: string;
}

const viewTitles: Record<string, string> = {
  kanban: 'Task Board',
  roadmap: 'Roadmap',
  ideation: 'Ideation',
  settings: 'Settings'
};

export function Header({ projectName, currentView }: HeaderProps) {
  return (
    <header className="h-14 bg-dark-card border-b border-dark-border flex items-center justify-between px-6">
      <div className="flex items-center gap-4">
        <h2 className="text-lg font-semibold">{viewTitles[currentView] || currentView}</h2>
        {projectName && (
          <>
            <span className="text-dark-muted">/</span>
            <span className="text-dark-muted">{projectName}</span>
          </>
        )}
      </div>

      <div className="flex items-center gap-4">
        <span className="text-xs text-dark-muted">
          {new Date().toLocaleDateString()}
        </span>
      </div>
    </header>
  );
}

export default Header;
