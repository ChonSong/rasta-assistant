# Auto Claude Containerized Deployment
# Multi-stage Dockerfile for building and running Auto Claude with Z.AI integration
#
# This Dockerfile creates a single container that includes:
# - Web frontend (React/Vite)
# - WebSocket server (Node.js/Socket.io)
# - Python backend (Claude Agent SDK with Z.AI support)

# =============================================================================
# Stage 1: Build Web Frontend
# =============================================================================
FROM node:20-alpine AS frontend-builder

WORKDIR /app/frontend

# Copy package files
COPY apps/web-frontend/package*.json ./

# Install dependencies
RUN npm install

# Copy source files
COPY apps/web-frontend/ ./

# Build the frontend
RUN npm run build

# =============================================================================
# Stage 2: Build WebSocket Server
# =============================================================================
FROM node:20-alpine AS websocket-builder

WORKDIR /app/websocket

# Copy package files
COPY apps/websocket-server/package*.json ./

# Install production dependencies only
RUN npm install --omit=dev

# Copy source files
COPY apps/websocket-server/ ./

# =============================================================================
# Stage 3: Final Runtime Image
# =============================================================================
FROM python:3.12-slim AS final

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    git \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y nodejs \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Create data directory for persistent storage
RUN mkdir -p /app/data /app/projects

# Copy Python backend
COPY apps/backend/ ./backend/

# Install Python dependencies
RUN pip install --no-cache-dir -r ./backend/requirements.txt || \
    pip install --no-cache-dir \
    anthropic \
    pydantic \
    python-dotenv \
    gitpython \
    aiohttp

# Copy WebSocket server from builder
COPY --from=websocket-builder /app/websocket ./websocket-server/

# Copy built frontend from builder
COPY --from=frontend-builder /app/frontend/dist ./websocket-server/public/

# Set environment variables
ENV NODE_ENV=production
ENV PYTHONUNBUFFERED=1
ENV PYTHONIOENCODING=utf-8
ENV PYTHONUTF8=1
ENV DATA_DIR=/app/data
ENV BACKEND_PATH=/app/backend
ENV PYTHON_PATH=python3

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3000/health || exit 1

# Start the WebSocket server
CMD ["node", "websocket-server/src/index.js"]
