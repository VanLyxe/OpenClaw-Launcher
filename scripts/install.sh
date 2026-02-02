#!/bin/bash
# OpenClaw Project Launcher - Installation Script

echo "🔧 OpenClaw Project Launcher Setup"
echo "=================================="

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js not found. Please install Node.js 16+ first."
    exit 1
fi

# Check npm
if ! command -v npm &> /dev/null; then
    echo "❌ npm not found. Please install npm first."
    exit 1
fi

echo "✅ Node.js $(node --version) detected"
echo "✅ npm $(npm --version) detected"

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Copy environment config
if [ ! -f .env ]; then
    echo "📋 Creating .env configuration..."
    cp .env.example .env
    echo "⚠️  Please edit .env with your settings"
else
    echo "✅ .env already exists"
fi

# Make scripts executable
chmod +x scripts/*.sh

echo ""
echo "🎉 Installation complete!"
echo ""
echo "Next steps:"
echo "1. Edit .env with your configuration"
echo "2. Run: npm start"
echo "3. Open: http://localhost:8080"
echo ""
echo "For ngrok tunnels, get auth token from:"
echo "https://dashboard.ngrok.com/get-started/your-authtoken"