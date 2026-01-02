#!/bin/bash
# Auto Claude Container Test Script
#
# This script builds and tests the Auto Claude Docker container
# to verify that all components are working correctly.
#
# Usage:
#   ./test-container.sh [ZAI_API_KEY]
#
# If ZAI_API_KEY is not provided, a test key will be used for basic testing.

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
CONTAINER_NAME="auto-claude-test"
IMAGE_NAME="auto-claude:test"
PORT=3001
ZAI_API_KEY="${1:-test_key_for_container_testing}"

echo -e "${YELLOW}========================================${NC}"
echo -e "${YELLOW}Auto Claude Container Test${NC}"
echo -e "${YELLOW}========================================${NC}"
echo ""

# Cleanup function
cleanup() {
    echo -e "\n${YELLOW}Cleaning up...${NC}"
    docker stop "$CONTAINER_NAME" 2>/dev/null || true
    docker rm "$CONTAINER_NAME" 2>/dev/null || true
}

# Set trap for cleanup on exit
trap cleanup EXIT

# Step 1: Build the Docker image
echo -e "${YELLOW}Step 1: Building Docker image...${NC}"
docker build -t "$IMAGE_NAME" . || {
    echo -e "${RED}Failed to build Docker image${NC}"
    exit 1
}
echo -e "${GREEN}Docker image built successfully${NC}"
echo ""

# Step 2: Run the container
echo -e "${YELLOW}Step 2: Starting container...${NC}"
docker run -d \
    --name "$CONTAINER_NAME" \
    -p "$PORT:3000" \
    -e "ZAI_API_KEY=$ZAI_API_KEY" \
    -e "ANTHROPIC_BASE_URL=https://api.z.ai/api/anthropic" \
    "$IMAGE_NAME" || {
    echo -e "${RED}Failed to start container${NC}"
    exit 1
}
echo -e "${GREEN}Container started successfully${NC}"
echo ""

# Step 3: Wait for container to be ready
echo -e "${YELLOW}Step 3: Waiting for container to be ready...${NC}"
MAX_RETRIES=30
RETRY_COUNT=0
while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
    if curl -s "http://localhost:$PORT/health" > /dev/null 2>&1; then
        echo -e "${GREEN}Container is ready${NC}"
        break
    fi
    RETRY_COUNT=$((RETRY_COUNT + 1))
    echo "  Waiting... ($RETRY_COUNT/$MAX_RETRIES)"
    sleep 2
done

if [ $RETRY_COUNT -eq $MAX_RETRIES ]; then
    echo -e "${RED}Container failed to become ready${NC}"
    echo "Container logs:"
    docker logs "$CONTAINER_NAME"
    exit 1
fi
echo ""

# Step 4: Test health endpoint
echo -e "${YELLOW}Step 4: Testing health endpoint...${NC}"
HEALTH_RESPONSE=$(curl -s "http://localhost:$PORT/health")
if [ "$HEALTH_RESPONSE" = "OK" ]; then
    echo -e "${GREEN}Health check passed${NC}"
else
    echo -e "${RED}Health check failed: $HEALTH_RESPONSE${NC}"
    exit 1
fi
echo ""

# Step 5: Test API info endpoint
echo -e "${YELLOW}Step 5: Testing API info endpoint...${NC}"
API_INFO=$(curl -s "http://localhost:$PORT/api/info")
if echo "$API_INFO" | grep -q "Auto Claude"; then
    echo -e "${GREEN}API info endpoint working${NC}"
    echo "  Response: $API_INFO"
else
    echo -e "${RED}API info endpoint failed${NC}"
    exit 1
fi
echo ""

# Step 6: Test web interface
echo -e "${YELLOW}Step 6: Testing web interface...${NC}"
WEB_RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:$PORT/")
if [ "$WEB_RESPONSE" = "200" ]; then
    echo -e "${GREEN}Web interface accessible (HTTP $WEB_RESPONSE)${NC}"
else
    echo -e "${RED}Web interface not accessible (HTTP $WEB_RESPONSE)${NC}"
    exit 1
fi
echo ""

# Step 7: Test WebSocket connection (basic check)
echo -e "${YELLOW}Step 7: Testing WebSocket endpoint...${NC}"
WS_RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:$PORT/socket.io/?EIO=4&transport=polling")
if [ "$WS_RESPONSE" = "200" ]; then
    echo -e "${GREEN}WebSocket endpoint accessible (HTTP $WS_RESPONSE)${NC}"
else
    echo -e "${YELLOW}WebSocket endpoint returned HTTP $WS_RESPONSE (may still work with WebSocket transport)${NC}"
fi
echo ""

# Step 8: Show container logs
echo -e "${YELLOW}Step 8: Container logs:${NC}"
docker logs "$CONTAINER_NAME" 2>&1 | tail -20
echo ""

# Summary
echo -e "${YELLOW}========================================${NC}"
echo -e "${GREEN}All tests passed!${NC}"
echo -e "${YELLOW}========================================${NC}"
echo ""
echo "Container is running at: http://localhost:$PORT"
echo ""
echo "To stop the test container:"
echo "  docker stop $CONTAINER_NAME && docker rm $CONTAINER_NAME"
echo ""
echo "To run in production:"
echo "  docker-compose up -d"
echo ""
