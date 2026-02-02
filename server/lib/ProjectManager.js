const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;
const { discoverProjects } = require('./ProjectDiscovery');

class ProjectManager {
  constructor(io) {
    this.io = io;
    this.projects = new Map(); // projectId -> process info
    this.logs = new Map(); // projectId -> log history
  }

  async startProject(projectId, config = {}) {
    console.log(`🚀 Starting project: ${projectId}`);
    
    // Check if already running
    if (this.projects.has(projectId)) {
      throw new Error(`Project ${projectId} is already running`);
    }

    const workspacePath = process.env.WORKSPACE_PATH || path.join(__dirname, '../../../');
    const projects = await discoverProjects(workspacePath);
    const project = projects.find(p => p.id === projectId);
    
    if (!project) {
      throw new Error(`Project ${projectId} not found`);
    }

    return new Promise((resolve, reject) => {
      const startCommand = this.getStartCommand(project, config);
      console.log(`📋 Command: ${startCommand.command} ${startCommand.args.join(' ')}`);
      
      const childProcess = spawn(startCommand.command, startCommand.args, {
        cwd: project.path,
        env: { 
          ...process.env, 
          ...config.env,
          PORT: config.port || this.getDefaultPort(project),
          NODE_ENV: 'development'
        },
        stdio: ['pipe', 'pipe', 'pipe']
      });

      const projectInfo = {
        id: projectId,
        process: childProcess,
        pid: childProcess.pid,
        startTime: Date.now(),
        status: 'starting',
        port: config.port || this.getDefaultPort(project),
        config,
        project
      };

      this.projects.set(projectId, projectInfo);
      this.logs.set(projectId, []);

      // Handle process output
      childProcess.stdout.on('data', (data) => {
        const message = data.toString();
        this.addLog(projectId, 'stdout', message);
        this.io.to(`project-${projectId}`).emit('log', {
          type: 'stdout',
          message,
          timestamp: Date.now()
        });
      });

      childProcess.stderr.on('data', (data) => {
        const message = data.toString();
        this.addLog(projectId, 'stderr', message);
        this.io.to(`project-${projectId}`).emit('log', {
          type: 'stderr',
          message,
          timestamp: Date.now()
        });
      });

      // Handle process events
      childProcess.on('spawn', () => {
        console.log(`✅ Project ${projectId} spawned with PID ${childProcess.pid}`);
        projectInfo.status = 'running';
        this.io.to(`project-${projectId}`).emit('status', { status: 'running' });
        
        resolve({
          pid: childProcess.pid,
          port: projectInfo.port,
          status: 'running',
          startTime: projectInfo.startTime
        });
      });

      childProcess.on('error', (error) => {
        console.error(`❌ Project ${projectId} error:`, error);
        projectInfo.status = 'error';
        this.addLog(projectId, 'error', error.message);
        this.io.to(`project-${projectId}`).emit('status', { status: 'error', error: error.message });
        reject(error);
      });

      childProcess.on('exit', (code, signal) => {
        console.log(`🛑 Project ${projectId} exited with code ${code}, signal ${signal}`);
        projectInfo.status = code === 0 ? 'stopped' : 'error';
        this.io.to(`project-${projectId}`).emit('status', { 
          status: projectInfo.status, 
          exitCode: code,
          signal 
        });
        
        this.projects.delete(projectId);
      });

      // Timeout for startup
      setTimeout(() => {
        if (projectInfo.status === 'starting') {
          console.log(`⚡ Project ${projectId} assumed ready (timeout)`);
          projectInfo.status = 'running';
          this.io.to(`project-${projectId}`).emit('status', { status: 'running' });
        }
      }, 5000);
    });
  }

  async stopProject(projectId) {
    console.log(`🛑 Stopping project: ${projectId}`);
    
    const projectInfo = this.projects.get(projectId);
    if (!projectInfo) {
      throw new Error(`Project ${projectId} is not running`);
    }

    return new Promise((resolve) => {
      projectInfo.process.on('exit', () => {
        this.projects.delete(projectId);
        resolve({ status: 'stopped' });
      });

      // Try graceful shutdown first
      projectInfo.process.kill('SIGTERM');
      
      // Force kill after 5 seconds
      setTimeout(() => {
        if (this.projects.has(projectId)) {
          projectInfo.process.kill('SIGKILL');
        }
      }, 5000);
    });
  }

  async stopAllProjects() {
    console.log('🛑 Stopping all projects...');
    const stopPromises = Array.from(this.projects.keys()).map(projectId => {
      return this.stopProject(projectId).catch(console.error);
    });
    
    await Promise.allSettled(stopPromises);
    console.log('✅ All projects stopped');
  }

  getProjectStatus(projectId) {
    const projectInfo = this.projects.get(projectId);
    if (!projectInfo) {
      return { status: 'stopped' };
    }

    return {
      status: projectInfo.status,
      pid: projectInfo.pid,
      port: projectInfo.port,
      startTime: projectInfo.startTime,
      uptime: Date.now() - projectInfo.startTime
    };
  }

  getActiveProjectsCount() {
    return this.projects.size;
  }

  getProjectLogs(projectId, limit = 100) {
    const logs = this.logs.get(projectId) || [];
    return logs.slice(-limit);
  }

  addLog(projectId, type, message) {
    if (!this.logs.has(projectId)) {
      this.logs.set(projectId, []);
    }
    
    const logs = this.logs.get(projectId);
    logs.push({
      type,
      message: message.trim(),
      timestamp: Date.now()
    });
    
    // Keep only last 500 logs per project
    if (logs.length > 500) {
      this.logs.set(projectId, logs.slice(-500));
    }
  }

  getStartCommand(project, config) {
    // Detect project type and return appropriate start command
    switch (project.type) {
      case 'nodejs-express':
        if (project.packageJson?.scripts?.dev) {
          return { command: 'npm', args: ['run', 'dev'] };
        } else if (project.packageJson?.scripts?.start) {
          return { command: 'npm', args: ['start'] };
        } else {
          return { command: 'node', args: [project.packageJson?.main || 'index.js'] };
        }
      
      case 'nodejs-multiple':
        // For projects like MechaPizza Village with client + server
        return { command: 'npm', args: ['run', 'dev'] };
      
      case 'static-site':
        // For static sites, use a simple HTTP server
        return { command: 'npx', args: ['http-server', '.', '-p', config.port || '3000'] };
      
      case 'python':
        return { command: 'python', args: ['app.py'] };
      
      case 'docker':
        return { command: 'docker-compose', args: ['up'] };
      
      default:
        // Try npm start as fallback
        return { command: 'npm', args: ['start'] };
    }
  }

  getDefaultPort(project) {
    // Return default port based on project type
    switch (project.type) {
      case 'nodejs-express':
        return 3000;
      case 'nodejs-multiple':
        return 3000; // Server port, client will be on 5173 (Vite)
      case 'static-site':
        return 8080;
      case 'python':
        return 5000;
      default:
        return 3000;
    }
  }
}

module.exports = ProjectManager;