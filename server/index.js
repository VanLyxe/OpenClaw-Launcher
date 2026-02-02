const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs').promises;
require('dotenv').config();

// Import modules
const ProjectManager = require('./lib/ProjectManager');
const NgrokManager = require('./lib/NgrokManager');
const TerminalManager = require('./lib/TerminalManager');
const { discoverProjects } = require('./lib/ProjectDiscovery');

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Configuration
const PORT = process.env.PORT || 4000;
const WORKSPACE_PATH = process.env.WORKSPACE_PATH || path.join(__dirname, '../../');

// Middleware
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files
app.use(express.static(path.join(__dirname, '../public')));

// Initialize managers
const projectManager = new ProjectManager(io);
const ngrokManager = new NgrokManager();
const terminalManager = new TerminalManager(io);

// Routes
app.get('/api/projects', async (req, res) => {
  try {
    const projects = await discoverProjects(WORKSPACE_PATH);
    res.json({
      success: true,
      projects,
      workspace: WORKSPACE_PATH
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.get('/api/projects/:id/status', async (req, res) => {
  const { id } = req.params;
  try {
    const status = await projectManager.getProjectStatus(id);
    res.json({
      success: true,
      status
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.post('/api/projects/:id/start', async (req, res) => {
  const { id } = req.params;
  const { config = {} } = req.body;
  
  try {
    const result = await projectManager.startProject(id, config);
    res.json({
      success: true,
      result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.post('/api/projects/:id/stop', async (req, res) => {
  const { id } = req.params;
  
  try {
    const result = await projectManager.stopProject(id);
    res.json({
      success: true,
      result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.get('/api/ngrok/tunnels', async (req, res) => {
  try {
    const tunnels = await ngrokManager.getAllTunnels();
    res.json({
      success: true,
      tunnels
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.post('/api/ngrok/create', async (req, res) => {
  const { port, name } = req.body;
  
  try {
    const tunnel = await ngrokManager.createTunnel(port, name);
    res.json({
      success: true,
      tunnel
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    projects: projectManager.getActiveProjectsCount()
  });
});

// Socket.io connection handling
io.on('connection', async (socket) => {
  console.log(`👤 Client connected: ${socket.id}`);

  // Send current projects on connection
  try {
    const projects = await discoverProjects(WORKSPACE_PATH);
    socket.emit('projects', projects);
  } catch (error) {
    console.error('Error discovering projects:', error);
    socket.emit('projects', []);
  }

  // Send ngrok status
  socket.emit('ngrok-status', await ngrokManager.getStatus());

  // Project management
  socket.on('get-projects', async () => {
    try {
      const projects = await discoverProjects(WORKSPACE_PATH);
      socket.emit('projects', projects);
    } catch (error) {
      console.error('Error getting projects:', error);
      socket.emit('projects', []);
    }
  });

  socket.on('start-project', async (data) => {
    try {
      const result = await projectManager.startProject(data.projectId, data.config);
      socket.emit('project-status', {
        projectId: data.projectId,
        status: result
      });

      // Auto-create tunnel if ngrok is configured
      if (ngrokManager.isInitialized()) {
        try {
          const tunnel = await ngrokManager.autoCreateTunnel(data.projectId, result.port);
          socket.emit('project-status', {
            projectId: data.projectId,
            status: { ...result, publicUrl: tunnel.url }
          });
        } catch (tunnelError) {
          console.warn('Failed to create tunnel:', tunnelError.message);
        }
      }
    } catch (error) {
      console.error('Failed to start project:', error);
      socket.emit('project-status', {
        projectId: data.projectId,
        status: { status: 'error', error: error.message }
      });
    }
  });

  socket.on('stop-project', async (data) => {
    try {
      const result = await projectManager.stopProject(data.projectId);
      socket.emit('project-status', {
        projectId: data.projectId,
        status: result
      });

      // Close tunnel if exists
      const project = projectManager.getProjectStatus(data.projectId);
      if (project.port) {
        try {
          await ngrokManager.closeTunnel(project.port);
        } catch (error) {
          console.warn('Failed to close tunnel:', error.message);
        }
      }
    } catch (error) {
      console.error('Failed to stop project:', error);
      socket.emit('project-status', {
        projectId: data.projectId,
        status: { status: 'error', error: error.message }
      });
    }
  });

  socket.on('create-tunnel', async (data) => {
    try {
      const tunnel = await ngrokManager.createTunnel(data.port, data.projectId);
      socket.emit('project-status', {
        projectId: data.projectId,
        status: { status: 'running', publicUrl: tunnel.url }
      });
    } catch (error) {
      console.error('Failed to create tunnel:', error);
      socket.emit('error', { message: error.message });
    }
  });

  socket.on('get-ngrok-status', async () => {
    socket.emit('ngrok-status', await ngrokManager.getStatus());
  });

  socket.on('get-project-logs', (data) => {
    const logs = projectManager.getProjectLogs(data.projectId);
    logs.forEach(log => {
      socket.emit('log', {
        projectId: data.projectId,
        type: log.type,
        message: log.message,
        timestamp: log.timestamp
      });
    });
  });

  // Terminal management
  socket.on('create-terminal', (data) => {
    terminalManager.createTerminal(socket, data.projectId);
  });

  socket.on('terminal-input', (data) => {
    terminalManager.handleInput(socket, data);
  });

  socket.on('terminal-resize', (data) => {
    terminalManager.resizeTerminal(socket, data);
  });
  
  socket.on('disconnect', () => {
    console.log(`👤 Client disconnected: ${socket.id}`);
    terminalManager.cleanup(socket);
  });
});

// Error handling
process.on('uncaughtException', (err) => {
  console.error('💥 Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('🛑 SIGTERM received, shutting down gracefully...');
  
  // Stop all projects
  await projectManager.stopAllProjects();
  
  // Close ngrok tunnels
  await ngrokManager.closeAllTunnels();
  
  // Close server
  server.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
});

// Start server
async function startServer() {
  try {
    // Initialize ngrok if token provided
    if (process.env.NGROK_AUTH_TOKEN) {
      await ngrokManager.initialize(process.env.NGROK_AUTH_TOKEN);
      console.log('🌐 Ngrok initialized');
    }

    server.listen(PORT, () => {
      console.log('🚀 OpenClaw Project Launcher');
      console.log('================================');
      console.log(`📱 Dashboard: http://localhost:${PORT}`);
      console.log(`📁 Workspace: ${WORKSPACE_PATH}`);
      console.log(`🔧 Environment: ${process.env.NODE_ENV || 'development'}`);
      
      if (process.env.NGROK_AUTH_TOKEN) {
        console.log('🌐 Ngrok: Enabled');
      } else {
        console.log('🌐 Ngrok: Disabled (set NGROK_AUTH_TOKEN to enable)');
      }
      
      console.log('================================');
    });
    
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

startServer();