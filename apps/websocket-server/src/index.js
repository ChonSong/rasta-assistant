/**
 * Auto Claude WebSocket Server
 * 
 * This server replaces Electron IPC communication with WebSocket-based communication
 * for containerized deployment. It spawns Python backend processes and broadcasts
 * events to connected WebSocket clients.
 */

import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

import { AgentProcessManager } from './utils/agent-process.js';
import { ProjectStore } from './utils/project-store.js';
import { registerTaskHandlers } from './handlers/task-handlers.js';
import { registerProjectHandlers } from './handlers/project-handlers.js';
import { registerRoadmapHandlers } from './handlers/roadmap-handlers.js';
import { registerIdeationHandlers } from './handlers/ideation-handlers.js';
import { registerSettingsHandlers } from './handlers/settings-handlers.js';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3000;
const BACKEND_PATH = process.env.BACKEND_PATH || path.resolve(__dirname, '../../backend');

// Initialize Express app
const app = express();
app.use(cors());
app.use(express.json());

// Serve static files from the web frontend build
const publicPath = path.join(__dirname, '../public');
app.use(express.static(publicPath));

// Create HTTP server
const httpServer = createServer(app);

// Initialize Socket.io
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST']
  },
  maxHttpBufferSize: 10 * 1024 * 1024 // 10MB for large payloads
});

// Initialize stores and managers
const projectStore = new ProjectStore();
const agentManager = new AgentProcessManager(BACKEND_PATH);

// Track connected clients
const connectedClients = new Map();

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`[WebSocket] Client connected: ${socket.id}`);
  connectedClients.set(socket.id, { connectedAt: new Date() });

  // Register all handlers
  registerTaskHandlers(socket, io, agentManager, projectStore);
  registerProjectHandlers(socket, io, projectStore);
  registerRoadmapHandlers(socket, io, agentManager, projectStore);
  registerIdeationHandlers(socket, io, agentManager, projectStore);
  registerSettingsHandlers(socket, io);

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`[WebSocket] Client disconnected: ${socket.id}`);
    connectedClients.delete(socket.id);
  });

  // Handle errors
  socket.on('error', (error) => {
    console.error(`[WebSocket] Socket error for ${socket.id}:`, error);
  });
});

// Forward agent events to all connected clients
agentManager.on('execution-progress', (taskId, progress) => {
  io.emit('task:executionProgress', taskId, progress);
});

agentManager.on('log', (taskId, log) => {
  io.emit('task:log', taskId, log);
});

agentManager.on('exit', (taskId, code, processType) => {
  io.emit('task:exit', taskId, code, processType);
});

agentManager.on('sdk-rate-limit', (rateLimitInfo) => {
  io.emit('claude:sdkRateLimit', rateLimitInfo);
});

agentManager.on('roadmap-progress', (projectId, status) => {
  io.emit('roadmap:progress', projectId, status);
});

agentManager.on('roadmap-complete', (projectId, roadmap) => {
  io.emit('roadmap:complete', projectId, roadmap);
});

agentManager.on('roadmap-error', (projectId, error) => {
  io.emit('roadmap:error', projectId, error);
});

agentManager.on('ideation-progress', (projectId, status) => {
  io.emit('ideation:progress', projectId, status);
});

agentManager.on('ideation-complete', (projectId, session) => {
  io.emit('ideation:complete', projectId, session);
});

agentManager.on('ideation-error', (projectId, error) => {
  io.emit('ideation:error', projectId, error);
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    connectedClients: connectedClients.size,
    timestamp: new Date().toISOString()
  });
});

// API info endpoint
app.get('/api/info', (req, res) => {
  res.json({
    name: 'Auto Claude WebSocket Server',
    version: '1.0.0',
    backendPath: BACKEND_PATH,
    features: ['tasks', 'roadmap', 'ideation', 'projects', 'settings']
  });
});

// Fallback to index.html for SPA routing
app.get('*', (req, res) => {
  res.sendFile(path.join(publicPath, 'index.html'));
});

// Start server
httpServer.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║           Auto Claude WebSocket Server                     ║
╠════════════════════════════════════════════════════════════╣
║  Server running on port ${PORT}                              ║
║  Backend path: ${BACKEND_PATH.substring(0, 40)}...          
║  WebSocket: ws://localhost:${PORT}                           ║
║  Health: http://localhost:${PORT}/health                     ║
╚════════════════════════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[Server] SIGTERM received, shutting down gracefully...');
  agentManager.killAllProcesses();
  httpServer.close(() => {
    console.log('[Server] HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('[Server] SIGINT received, shutting down gracefully...');
  agentManager.killAllProcesses();
  httpServer.close(() => {
    console.log('[Server] HTTP server closed');
    process.exit(0);
  });
});

export { io, agentManager, projectStore };
