# 🚀 OpenClaw Project Launcher

**Deploy and test any project from anywhere, instantly!**

## ✨ Features

- 🎯 **One-Click Deployment** - Launch any project with a single click
- 📊 **Real-time Logs** - Watch your projects come to life
- 🌐 **Public URLs** - Instant access with ngrok tunneling
- 🔧 **Web Terminal** - Debug directly from your browser
- 📱 **Responsive UI** - Works on desktop, tablet, mobile
- 🎮 **Multi-Project Support** - Run multiple services simultaneously

## 🎮 Supported Projects

- **MechaPizza Village** - MMORPG social game
- **N8N Workflows** - Automation testing
- **Discord Bots** - Real-time bot deployment
- **Web Apps** - Any Node.js/Python/etc. project
- **Static Sites** - HTML/CSS/JS hosting

## 🚀 Quick Start

### Prerequisites
- **Node.js 18+**
- **ngrok account** (for public URLs)

### Installation
```bash
git clone https://github.com/VanLyxe/openclaw-launcher.git
cd openclaw-launcher
npm install
npm start
```

### Access
- 🎯 **Dashboard:** http://localhost:4000
- 🌐 **Public URL:** Auto-generated with ngrok

## 🛠 Tech Stack

- **Backend:** Node.js + Express + Socket.io
- **Frontend:** Vanilla HTML/CSS/JS (fast & lightweight)
- **Process Management:** child_process + PM2
- **Tunneling:** ngrok integration
- **Logs:** Real-time streaming with WebSockets

## 📁 Project Structure

```
openclaw-launcher/
├── server/           # Express server + Socket.io
├── public/          # Frontend (HTML/CSS/JS)
├── projects/        # Auto-discovered projects
├── scripts/         # Deployment utilities
└── config/          # Configuration files
```

## 🎯 How It Works

1. **Auto-Discovery** - Scans for projects in workspace
2. **Smart Detection** - Recognizes project types automatically  
3. **One-Click Deploy** - Starts services with proper configuration
4. **URL Generation** - Creates public ngrok tunnels
5. **Live Monitoring** - Real-time logs and process status

## 🔧 Configuration

Create `.env`:
```bash
PORT=4000
NGROK_AUTH_TOKEN=your_ngrok_token
WORKSPACE_PATH=/home/node/.openclaw/workspace
NODE_ENV=development
```

## 🎮 Usage Examples

### Launch MechaPizza Village
1. Click **"Launch"** next to MechaPizza Village
2. Wait for services to start (server + client)
3. Click generated public URL
4. Play with friends instantly!

### Deploy N8N Workflow
1. Select your workflow project
2. Configure environment variables
3. Launch with real-time logs
4. Test via public endpoint

## 🌟 Benefits

- **No Local Setup** - Test projects without installing dependencies
- **Instant Sharing** - Send public URLs to anyone  
- **Live Collaboration** - Multiple developers on same instance
- **Quick Demos** - Show projects in seconds
- **Remote Development** - Code from anywhere

## 🔧 Development

```bash
# Start in development mode
npm run dev

# Add new project type
npm run add-project-type

# Deploy to production
npm run deploy
```

## 📊 Monitoring

- **Process Status** - Running/Stopped/Error states
- **Resource Usage** - CPU/Memory monitoring  
- **Logs Archive** - Historical deployment logs
- **Analytics** - Usage statistics and metrics

---

*Built with 🔧 by OpenClaw Community*