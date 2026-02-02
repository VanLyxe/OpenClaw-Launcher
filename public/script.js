// OpenClaw Project Launcher Frontend
class ProjectLauncher {
    constructor() {
        this.socket = null;
        this.projects = [];
        this.currentProject = null;
        this.terminal = null;
        this.terminalFit = null;
        
        this.init();
    }

    init() {
        this.setupSocket();
        this.setupEventListeners();
        this.setupTerminal();
    }

    // Socket.io setup
    setupSocket() {
        this.socket = io();
        
        this.socket.on('connect', () => {
            console.log('Connected to server');
            this.updateConnectionStatus(true);
            this.loadProjects();
            this.loadNgrokStatus();
        });

        this.socket.on('disconnect', () => {
            console.log('Disconnected from server');
            this.updateConnectionStatus(false);
        });

        this.socket.on('projects', (projects) => {
            console.log('Received projects:', projects);
            this.projects = projects;
            this.renderProjects();
        });

        this.socket.on('project-status', (data) => {
            console.log('Project status update:', data);
            this.updateProjectStatus(data.projectId, data.status);
        });

        this.socket.on('ngrok-status', (status) => {
            console.log('Ngrok status:', status);
            this.updateNgrokStatus(status);
        });

        // Terminal events
        this.socket.on('terminal-ready', (data) => {
            console.log('Terminal ready:', data);
            if (this.terminal) {
                this.terminal.write('\\r\\n\\x1b[32mTerminal ready! Current directory: ' + data.cwd + '\\x1b[0m\\r\\n');
            }
        });

        this.socket.on('terminal-output', (data) => {
            if (this.terminal) {
                this.terminal.write(data);
            }
        });

        this.socket.on('terminal-exit', (data) => {
            console.log('Terminal exited:', data);
            if (this.terminal) {
                this.terminal.write('\\r\\n\\x1b[33mTerminal session ended.\\x1b[0m\\r\\n');
            }
        });

        // Project logs
        this.socket.on('log', (data) => {
            if (data.projectId === this.currentProject?.id) {
                this.addProjectLog(data.type, data.message);
            }
        });
    }

    // Event listeners
    setupEventListeners() {
        // Refresh projects
        document.getElementById('refreshBtn').addEventListener('click', () => {
            this.loadProjects();
        });

        // Terminal toggle
        document.getElementById('terminalToggle').addEventListener('click', () => {
            this.toggleTerminal();
        });

        document.getElementById('terminalClose').addEventListener('click', () => {
            this.closeTerminal();
        });

        // Modal events
        document.getElementById('modalClose').addEventListener('click', () => {
            this.closeModal();
        });

        document.getElementById('projectModal').addEventListener('click', (e) => {
            if (e.target.id === 'projectModal') {
                this.closeModal();
            }
        });

        // Project actions
        document.getElementById('startBtn').addEventListener('click', () => {
            this.startProject();
        });

        document.getElementById('stopBtn').addEventListener('click', () => {
            this.stopProject();
        });

        document.getElementById('tunnelBtn').addEventListener('click', () => {
            this.createTunnel();
        });

        document.getElementById('terminalProjectBtn').addEventListener('click', () => {
            this.openProjectTerminal();
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeModal();
                this.closeTerminal();
            }
        });
    }

    // Terminal setup
    setupTerminal() {
        // Load xterm.js
        this.terminal = new Terminal({
            theme: {
                background: '#1f2937',
                foreground: '#f9fafb',
                cursor: '#10b981',
                selection: '#374151'
            },
            fontSize: 14,
            fontFamily: 'Monaco, Consolas, monospace'
        });

        this.terminalFit = new FitAddon.FitAddon();
        this.terminal.loadAddon(this.terminalFit);

        // Handle input
        this.terminal.onData((data) => {
            if (this.socket && this.socket.connected) {
                this.socket.emit('terminal-input', data);
            }
        });
    }

    // Connection status
    updateConnectionStatus(connected) {
        const status = document.getElementById('connectionStatus');
        if (connected) {
            status.className = 'status connected';
            status.innerHTML = '<i class=\"fas fa-circle\"></i> Connected';
        } else {
            status.className = 'status disconnected';
            status.innerHTML = '<i class=\"fas fa-circle\"></i> Disconnected';
        }
    }

    // Ngrok status
    updateNgrokStatus(status) {
        const ngrokText = document.getElementById('ngrokText');
        if (status.initialized) {
            ngrokText.textContent = `Ngrok: ${status.tunnels} tunnel(s)`;
        } else {
            ngrokText.textContent = 'Ngrok: Not configured';
        }
    }

    // Load projects
    loadProjects() {
        if (this.socket && this.socket.connected) {
            this.socket.emit('get-projects');
        }
    }

    loadNgrokStatus() {
        if (this.socket && this.socket.connected) {
            this.socket.emit('get-ngrok-status');
        }
    }

    // Render projects
    renderProjects() {
        const grid = document.getElementById('projectsGrid');
        
        if (this.projects.length === 0) {
            grid.innerHTML = `
                <div class="loading-card">
                    <i class="fas fa-folder-open"></i>
                    <p>No projects found in workspace</p>
                    <p style="font-size: 0.9rem; color: var(--text-light); margin-top: 10px;">
                        Add some Node.js, Python, or web projects to get started!
                    </p>
                </div>
            `;
            return;
        }

        const cards = this.projects.map(project => this.createProjectCard(project)).join('');
        grid.innerHTML = cards;

        // Add click listeners
        document.querySelectorAll('.project-card').forEach((card, index) => {
            card.addEventListener('click', () => {
                this.openProjectModal(this.projects[index]);
            });
        });
    }

    // Create project card HTML
    createProjectCard(project) {
        const statusClass = project.status === 'running' ? 'running' : 
                           project.status === 'error' ? 'error' : 'stopped';
        
        const emoji = project.emoji || this.getProjectEmoji(project.type);
        const techTags = (project.tech || []).map(tech => 
            `<span class="tech-tag">${tech}</span>`
        ).join('');

        return `
            <div class="project-card" data-project-id="${project.id}">
                <div class="project-header">
                    <div class="project-title">
                        <div class="project-emoji">${emoji}</div>
                        <div>
                            <div class="project-name">${project.name}</div>
                            <div class="project-type">${project.type}</div>
                        </div>
                    </div>
                </div>
                
                <div class="project-description">
                    ${project.description || 'No description available'}
                </div>
                
                <div class="project-tech">
                    ${techTags}
                </div>
                
                <div class="project-status">
                    <span class="status-badge ${statusClass}">
                        <i class="fas fa-circle"></i>
                        ${project.status || 'stopped'}
                    </span>
                    <span style="font-size: 0.8rem; color: var(--text-light)">
                        Port ${project.ports?.[0]?.port || 3000}
                    </span>
                </div>
            </div>
        `;
    }

    getProjectEmoji(type) {
        const emojis = {
            'nodejs-express': '🟢',
            'nodejs-multiple': '⚡',
            'static-site': '🌐',
            'python': '🐍',
            'docker': '🐳',
            'nodejs': '📦'
        };
        return emojis[type] || '📁';
    }

    // Project modal
    openProjectModal(project) {
        this.currentProject = project;
        
        document.getElementById('modalTitle').textContent = project.name;
        document.getElementById('modalStatus').textContent = project.status || 'stopped';
        document.getElementById('modalStatus').className = `status-badge ${project.status === 'running' ? 'running' : 'stopped'}`;
        document.getElementById('modalPort').textContent = project.ports?.[0]?.port || 3000;
        document.getElementById('modalPath').textContent = project.path;
        
        // Update URL
        const urlElement = document.getElementById('modalUrl');
        if (project.publicUrl) {
            urlElement.href = project.publicUrl;
            urlElement.textContent = project.publicUrl;
            urlElement.style.display = 'inline';
        } else {
            urlElement.textContent = 'Not available';
            urlElement.removeAttribute('href');
        }

        // Clear previous logs
        document.getElementById('projectLogs').innerHTML = '<div class="log-empty">No logs yet. Start the project to see output.</div>';
        
        // Show/hide buttons based on status
        this.updateModalButtons(project.status);
        
        // Show modal
        document.getElementById('projectModal').classList.remove('hidden');
        
        // Load existing logs
        this.loadProjectLogs(project.id);
    }

    updateModalButtons(status) {
        const startBtn = document.getElementById('startBtn');
        const stopBtn = document.getElementById('stopBtn');
        
        if (status === 'running') {
            startBtn.style.display = 'none';
            stopBtn.style.display = 'inline-flex';
        } else {
            startBtn.style.display = 'inline-flex';
            stopBtn.style.display = 'none';
        }
    }

    closeModal() {
        document.getElementById('projectModal').classList.add('hidden');
        this.currentProject = null;
    }

    // Project actions
    startProject() {
        if (!this.currentProject) return;
        
        console.log('Starting project:', this.currentProject.id);
        this.socket.emit('start-project', {
            projectId: this.currentProject.id,
            config: {} // Could add custom config here
        });
        
        // Update UI immediately
        this.updateModalButtons('running');
        document.getElementById('modalStatus').textContent = 'starting...';
        document.getElementById('modalStatus').className = 'status-badge running';
    }

    stopProject() {
        if (!this.currentProject) return;
        
        console.log('Stopping project:', this.currentProject.id);
        this.socket.emit('stop-project', { projectId: this.currentProject.id });
        
        // Update UI immediately
        this.updateModalButtons('stopped');
        document.getElementById('modalStatus').textContent = 'stopping...';
        document.getElementById('modalStatus').className = 'status-badge stopped';
    }

    createTunnel() {
        if (!this.currentProject) return;
        
        console.log('Creating tunnel for:', this.currentProject.id);
        this.socket.emit('create-tunnel', {
            projectId: this.currentProject.id,
            port: this.currentProject.ports?.[0]?.port || 3000
        });
    }

    openProjectTerminal() {
        if (!this.currentProject) return;
        
        this.openTerminal(this.currentProject.id);
        this.closeModal();
    }

    // Terminal management
    toggleTerminal() {
        const container = document.getElementById('terminalContainer');
        const btn = document.getElementById('terminalToggle');
        
        if (container.classList.contains('hidden')) {
            this.openTerminal();
        } else {
            this.closeTerminal();
        }
    }

    openTerminal(projectId = null) {
        const container = document.getElementById('terminalContainer');
        const btn = document.getElementById('terminalToggle');
        
        container.classList.remove('hidden');
        btn.innerHTML = '<i class="fas fa-compress"></i> Close Terminal';
        
        // Initialize terminal if not already done
        if (!document.getElementById('terminal').hasChildNodes()) {
            this.terminal.open(document.getElementById('terminal'));
            this.terminalFit.fit();
        }
        
        // Request terminal session
        this.socket.emit('create-terminal', { projectId });
        
        // Handle resize
        window.addEventListener('resize', () => {
            if (this.terminalFit) {
                this.terminalFit.fit();
            }
        });
    }

    closeTerminal() {
        const container = document.getElementById('terminalContainer');
        const btn = document.getElementById('terminalToggle');
        
        container.classList.add('hidden');
        btn.innerHTML = '<i class="fas fa-expand"></i> Open Terminal';
    }

    // Project logs
    loadProjectLogs(projectId) {
        this.socket.emit('get-project-logs', { projectId });
    }

    addProjectLog(type, message) {
        const logsContainer = document.getElementById('projectLogs');
        
        // Remove empty message if exists
        const emptyMsg = logsContainer.querySelector('.log-empty');
        if (emptyMsg) {
            emptyMsg.remove();
        }
        
        // Create log entry
        const logEntry = document.createElement('div');
        logEntry.className = `log-entry log-${type}`;
        logEntry.textContent = message.trim();
        
        logsContainer.appendChild(logEntry);
        
        // Keep only last 100 logs
        const logs = logsContainer.querySelectorAll('.log-entry');
        if (logs.length > 100) {
            logs[0].remove();
        }
        
        // Auto-scroll to bottom
        logsContainer.scrollTop = logsContainer.scrollHeight;
    }

    // Update project status in grid
    updateProjectStatus(projectId, status) {
        const project = this.projects.find(p => p.id === projectId);
        if (project) {
            project.status = status.status;
            if (status.publicUrl) {
                project.publicUrl = status.publicUrl;
            }
            
            // Update modal if current project
            if (this.currentProject && this.currentProject.id === projectId) {
                document.getElementById('modalStatus').textContent = status.status;
                document.getElementById('modalStatus').className = `status-badge ${status.status === 'running' ? 'running' : 'stopped'}`;
                
                if (status.publicUrl) {
                    const urlElement = document.getElementById('modalUrl');
                    urlElement.href = status.publicUrl;
                    urlElement.textContent = status.publicUrl;
                }
                
                this.updateModalButtons(status.status);
            }
            
            // Re-render projects to update status
            this.renderProjects();
        }
    }
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', () => {
    window.launcher = new ProjectLauncher();
});