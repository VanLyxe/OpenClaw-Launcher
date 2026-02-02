#!/bin/bash
# OpenClaw Project Launcher - Start Script

echo "🚀 Starting OpenClaw Project Launcher..."

# Check if .env exists
if [ ! -f .env ]; then
    echo "📋 Creating .env from example..."
    cp .env.example .env
    echo "✅ Please edit .env with your configuration before running again"
    exit 1
fi

# Check if node_modules exists
if [ ! -d node_modules ]; then
    echo "📦 Installing dependencies..."
    npm install
fi

# Start the server
echo "🎯 Launching server on port ${PORT:-8080}..."
npm start