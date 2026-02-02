const fs = require('fs').promises;
const path = require('path');

/**
 * Discover all projects in the workspace
 * @param {string} workspacePath - Path to scan for projects
 * @returns {Array} Array of project objects
 */
async function discoverProjects(workspacePath) {
  console.log(`🔍 Discovering projects in: ${workspacePath}`);
  const projects = [];

  try {
    const entries = await fs.readdir(workspacePath, { withFileTypes: true });
    
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        const projectPath = path.join(workspacePath, entry.name);
        
        try {
          const project = await analyzeProject(projectPath, entry.name);
          if (project) {
            projects.push(project);
          }
        } catch (error) {
          console.warn(`⚠️ Could not analyze ${entry.name}:`, error.message);
        }
      }
    }
    
    console.log(`✅ Found ${projects.length} projects`);
    return projects;
    
  } catch (error) {
    console.error('❌ Error discovering projects:', error);
    return [];
  }
}

/**
 * Analyze a single project directory
 * @param {string} projectPath - Path to project
 * @param {string} projectName - Name of project directory
 * @returns {Object|null} Project object or null if not a valid project
 */
async function analyzeProject(projectPath, projectName) {
  const project = {
    id: projectName,
    name: formatProjectName(projectName),
    path: projectPath,
    type: 'unknown',
    description: '',
    tech: [],
    ports: [],
    scripts: {},
    hasReadme: false,
    packageJson: null
  };

  // Check for common files
  const files = await fs.readdir(projectPath);
  const hasPackageJson = files.includes('package.json');
  const hasDockerfile = files.includes('Dockerfile');
  const hasRequirementsTxt = files.includes('requirements.txt');
  const hasIndexHtml = files.includes('index.html');
  const hasReadme = files.some(f => f.toLowerCase().startsWith('readme'));

  project.hasReadme = hasReadme;

  // Read package.json if exists
  if (hasPackageJson) {
    try {
      const packageJsonContent = await fs.readFile(path.join(projectPath, 'package.json'), 'utf8');
      project.packageJson = JSON.parse(packageJsonContent);
      project.description = project.packageJson.description || '';
      project.scripts = project.packageJson.scripts || {};
      
      // Extract tech stack from dependencies
      if (project.packageJson.dependencies) {
        project.tech = extractTechStack(project.packageJson.dependencies);
      }
    } catch (error) {
      console.warn(`⚠️ Could not parse package.json for ${projectName}`);
    }
  }

  // Read README for description if no package.json description
  if (!project.description && hasReadme) {
    try {
      const readmeFile = files.find(f => f.toLowerCase().startsWith('readme'));
      const readmeContent = await fs.readFile(path.join(projectPath, readmeFile), 'utf8');
      project.description = extractDescriptionFromReadme(readmeContent);
    } catch (error) {
      // Ignore readme parsing errors
    }
  }

  // Determine project type
  project.type = determineProjectType(project, files, hasPackageJson, hasDockerfile, hasRequirementsTxt, hasIndexHtml);
  
  // Skip if not a valid project
  if (project.type === 'unknown' && !hasPackageJson && !hasDockerfile && !hasRequirementsTxt) {
    return null;
  }

  // Determine default ports based on project type and tech
  project.ports = getDefaultPorts(project);

  // Add special handling for known projects
  const enhancedProject = enhanceKnownProjects(project);

  return enhancedProject;
}

/**
 * Determine project type based on files and content
 */
function determineProjectType(project, files, hasPackageJson, hasDockerfile, hasRequirementsTxt, hasIndexHtml) {
  // Docker project
  if (hasDockerfile) {
    return 'docker';
  }

  // Python project
  if (hasRequirementsTxt || files.some(f => f.endsWith('.py'))) {
    return 'python';
  }

  // Node.js projects
  if (hasPackageJson) {
    const deps = project.packageJson.dependencies || {};
    const scripts = project.packageJson.scripts || {};

    // Check for multiple services (client + server)
    if (files.includes('client') && files.includes('server')) {
      return 'nodejs-multiple';
    }

    // Express/server project
    if (deps.express || deps['socket.io'] || scripts.dev || scripts.start) {
      return 'nodejs-express';
    }

    // Generic Node.js
    return 'nodejs';
  }

  // Static site
  if (hasIndexHtml || files.some(f => f.endsWith('.html'))) {
    return 'static-site';
  }

  return 'unknown';
}

/**
 * Extract technology stack from package.json dependencies
 */
function extractTechStack(dependencies) {
  const tech = [];
  const depNames = Object.keys(dependencies);

  // Frontend frameworks
  if (depNames.includes('react')) tech.push('React');
  if (depNames.includes('vue')) tech.push('Vue');
  if (depNames.includes('angular')) tech.push('Angular');
  if (depNames.includes('phaser')) tech.push('Phaser');

  // Backend frameworks
  if (depNames.includes('express')) tech.push('Express');
  if (depNames.includes('fastify')) tech.push('Fastify');
  if (depNames.includes('koa')) tech.push('Koa');

  // Real-time
  if (depNames.includes('socket.io')) tech.push('Socket.io');
  if (depNames.includes('ws')) tech.push('WebSockets');

  // Databases
  if (depNames.includes('mongoose')) tech.push('MongoDB');
  if (depNames.includes('mysql2')) tech.push('MySQL');
  if (depNames.includes('pg')) tech.push('PostgreSQL');
  if (depNames.includes('sqlite3')) tech.push('SQLite');

  // Build tools
  if (depNames.includes('vite')) tech.push('Vite');
  if (depNames.includes('webpack')) tech.push('Webpack');

  // TypeScript
  if (depNames.includes('typescript') || depNames.includes('@types/node')) {
    tech.push('TypeScript');
  }

  return tech.slice(0, 5); // Limit to 5 most relevant
}

/**
 * Get default ports for project type
 */
function getDefaultPorts(project) {
  const ports = [];
  
  switch (project.type) {
    case 'nodejs-express':
      ports.push({ port: 3000, name: 'Server' });
      break;
    case 'nodejs-multiple':
      ports.push({ port: 3000, name: 'Server' });
      ports.push({ port: 5173, name: 'Client (Vite)' });
      break;
    case 'static-site':
      ports.push({ port: 8080, name: 'Static Server' });
      break;
    case 'python':
      ports.push({ port: 5000, name: 'Flask/Django' });
      break;
    case 'docker':
      ports.push({ port: 80, name: 'Docker Service' });
      break;
    default:
      ports.push({ port: 3000, name: 'Service' });
  }

  return ports;
}

/**
 * Format project name for display
 */
function formatProjectName(dirName) {
  return dirName
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, l => l.toUpperCase());
}

/**
 * Extract description from README content
 */
function extractDescriptionFromReadme(content) {
  // Look for first paragraph after title
  const lines = content.split('\n');
  let description = '';
  
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#') && !trimmed.startsWith('*') && !trimmed.startsWith('-')) {
      description = trimmed;
      break;
    }
  }
  
  return description.length > 200 ? description.substring(0, 200) + '...' : description;
}

/**
 * Enhance known projects with specific metadata
 */
function enhanceKnownProjects(project) {
  // MechaPizza Village
  if (project.id.toLowerCase().includes('village') || project.id.toLowerCase().includes('mechapizza')) {
    project.emoji = '🍕';
    project.category = 'Games';
    project.featured = true;
    project.description = project.description || 'Un MMORPG social et chill pour la communauté MechaPizzAI';
  }

  // N8N workflows
  if (project.id.toLowerCase().includes('n8n') || project.tech.includes('n8n')) {
    project.emoji = '🔄';
    project.category = 'Automation';
    project.description = project.description || 'Workflow automation with n8n';
  }

  // Discord bots
  if (project.tech.includes('discord.js') || project.description.toLowerCase().includes('discord')) {
    project.emoji = '🤖';
    project.category = 'Bots';
  }

  // Web apps
  if (project.tech.includes('Express') || project.tech.includes('React')) {
    project.emoji = project.emoji || '🌐';
    project.category = project.category || 'Web Apps';
  }

  return project;
}

module.exports = {
  discoverProjects
};