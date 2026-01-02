/**
 * Connection Status Component
 * 
 * Shows WebSocket connection status.
 */

import { Wifi, WifiOff, Loader2 } from 'lucide-react';

interface ConnectionStatusProps {
  connected: boolean;
  connecting: boolean;
  error: string | null;
}

export function ConnectionStatus({ connected, connecting, error }: ConnectionStatusProps) {
  if (connected) {
    return null; // Don't show anything when connected
  }

  return (
    <div className={`px-4 py-2 text-sm flex items-center gap-2 ${
      error ? 'bg-red-900/50 text-red-200' : 'bg-yellow-900/50 text-yellow-200'
    }`}>
      {connecting ? (
        <>
          <Loader2 size={16} className="animate-spin" />
          <span>Connecting to server...</span>
        </>
      ) : error ? (
        <>
          <WifiOff size={16} />
          <span>Connection error: {error}</span>
        </>
      ) : (
        <>
          <WifiOff size={16} />
          <span>Disconnected from server</span>
        </>
      )}
    </div>
  );
}

export default ConnectionStatus;
