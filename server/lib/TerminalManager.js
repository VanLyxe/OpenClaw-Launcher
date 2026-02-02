const pty = require('node-pty');
const path = require('path');

class TerminalManager {
  constructor(io) {
    this.io = io;
    this.terminals = new Map(); // socketId -> terminal info
  }

  createTerminal(socket, projectId = null) {
    console.log(`🖥️ Creating terminal for socket ${socket.id}, project: ${projectId}`);

    // Clean up any existing terminal for this socket
    this.cleanup(socket);

    try {
      // Determine working directory
      let cwd = process.cwd();
      if (projectId) {
        const workspacePath = process.env.WORKSPACE_PATH || path.join(__dirname, '../../../');
        cwd = path.join(workspacePath, projectId);
      }

      // Create pseudo-terminal
      const terminal = pty.spawn(process.platform === 'win32' ? 'powershell.exe' : 'bash', [], {
        name: 'xterm-color',
        cols: 80,
        rows: 24,
        cwd: cwd,
        env: {
          ...process.env,
          TERM: 'xterm-256color',
          COLORTERM: 'truecolor'
        }
      });

      const terminalInfo = {
        terminal,
        projectId,
        created: Date.now(),
        cwd,
        lastActivity: Date.now()
      };

      this.terminals.set(socket.id, terminalInfo);

      // Handle terminal output
      terminal.onData((data) => {
        terminalInfo.lastActivity = Date.now();
        socket.emit('terminal-output', data);
      });

      // Handle terminal exit
      terminal.onExit(({ exitCode, signal }) => {
        console.log(`🖥️ Terminal exited for socket ${socket.id}, code: ${exitCode}, signal: ${signal}`);
        socket.emit('terminal-exit', { exitCode, signal });
        this.terminals.delete(socket.id);
      });

      // Send initial prompt
      socket.emit('terminal-ready', {
        cwd,
        projectId,
        shell: process.platform === 'win32' ? 'powershell' : 'bash'
      });

      console.log(`✅ Terminal created for socket ${socket.id} in ${cwd}`);
      
    } catch (error) {
      console.error(`❌ Failed to create terminal for socket ${socket.id}:`, error);
      socket.emit('terminal-error', {
        error: error.message,
        code: 'TERMINAL_CREATE_FAILED'
      });
    }
  }

  handleInput(socket, data) {
    const terminalInfo = this.terminals.get(socket.id);
    if (!terminalInfo) {
      socket.emit('terminal-error', {
        error: 'No terminal session found',
        code: 'NO_TERMINAL'
      });
      return;
    }

    try {
      terminalInfo.terminal.write(data);
      terminalInfo.lastActivity = Date.now();
    } catch (error) {
      console.error(`❌ Terminal input error for socket ${socket.id}:`, error);
      socket.emit('terminal-error', {
        error: error.message,
        code: 'TERMINAL_INPUT_FAILED'
      });
    }
  }

  resizeTerminal(socket, { cols, rows }) {
    const terminalInfo = this.terminals.get(socket.id);
    if (!terminalInfo) {
      return;
    }

    try {
      terminalInfo.terminal.resize(cols, rows);
      console.log(`📏 Terminal resized for socket ${socket.id}: ${cols}x${rows}`);
    } catch (error) {
      console.error(`❌ Terminal resize error for socket ${socket.id}:`, error);
    }
  }

  cleanup(socket) {
    const terminalInfo = this.terminals.get(socket.id);
    if (terminalInfo) {
      try {
        terminalInfo.terminal.kill();
        this.terminals.delete(socket.id);
        console.log(`🧹 Terminal cleaned up for socket ${socket.id}`);
      } catch (error) {
        console.error(`❌ Terminal cleanup error for socket ${socket.id}:`, error);
      }
    }
  }

  // Clean up inactive terminals periodically
  cleanupInactive(maxIdleTime = 30 * 60 * 1000) { // 30 minutes
    const now = Date.now();
    const toCleanup = [];

    for (const [socketId, terminalInfo] of this.terminals.entries()) {
      if (now - terminalInfo.lastActivity > maxIdleTime) {
        toCleanup.push(socketId);
      }
    }

    toCleanup.forEach(socketId => {
      console.log(`🧹 Cleaning up inactive terminal for socket ${socketId}`);
      const terminalInfo = this.terminals.get(socketId);
      if (terminalInfo) {
        try {
          terminalInfo.terminal.kill();
        } catch (error) {
          console.error(`Error killing terminal for ${socketId}:`, error);
        }
        this.terminals.delete(socketId);
      }
    });

    if (toCleanup.length > 0) {
      console.log(`🧹 Cleaned up ${toCleanup.length} inactive terminals`);
    }
  }

  getActiveTerminals() {
    return Array.from(this.terminals.entries()).map(([socketId, info]) => ({
      socketId,
      projectId: info.projectId,
      created: info.created,
      lastActivity: info.lastActivity,
      cwd: info.cwd
    }));
  }

  // Send command to specific terminal (for automation)
  sendCommand(socketId, command) {
    const terminalInfo = this.terminals.get(socketId);
    if (!terminalInfo) {
      throw new Error(`No terminal found for socket ${socketId}`);
    }

    terminalInfo.terminal.write(command + '\r');
    terminalInfo.lastActivity = Date.now();
  }

  // Get terminal status
  getStatus() {
    return {
      activeTerminals: this.terminals.size,
      terminals: this.getActiveTerminals()
    };
  }
}

module.exports = TerminalManager;