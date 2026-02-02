const ngrok = require('ngrok');

class NgrokManager {
  constructor() {
    this.tunnels = new Map(); // port -> tunnel info
    this.initialized = false;
  }

  async initialize(authToken) {
    try {
      await ngrok.authtoken(authToken);
      this.initialized = true;
      console.log('✅ Ngrok authenticated');
    } catch (error) {
      console.error('❌ Ngrok authentication failed:', error.message);
      throw error;
    }
  }

  async createTunnel(port, name = 'service') {
    if (!this.initialized) {
      throw new Error('Ngrok not initialized. Please provide NGROK_AUTH_TOKEN in environment variables.');
    }

    // Check if tunnel already exists for this port
    if (this.tunnels.has(port)) {
      return this.tunnels.get(port);
    }

    try {
      console.log(`🌐 Creating ngrok tunnel for port ${port}...`);
      
      const url = await ngrok.connect({
        port: port,
        region: 'eu', // Use European region for better performance in France
        name: `openclaw-${name}-${port}`,
        bind_tls: true // Force HTTPS
      });

      const tunnelInfo = {
        port,
        url,
        name,
        created: Date.now(),
        status: 'active'
      };

      this.tunnels.set(port, tunnelInfo);
      
      console.log(`✅ Ngrok tunnel created: ${url} -> localhost:${port}`);
      return tunnelInfo;
      
    } catch (error) {
      console.error(`❌ Failed to create ngrok tunnel for port ${port}:`, error.message);
      throw error;
    }
  }

  async closeTunnel(port) {
    const tunnelInfo = this.tunnels.get(port);
    if (!tunnelInfo) {
      throw new Error(`No tunnel found for port ${port}`);
    }

    try {
      await ngrok.disconnect(tunnelInfo.url);
      this.tunnels.delete(port);
      console.log(`🔒 Closed ngrok tunnel for port ${port}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to close tunnel for port ${port}:`, error.message);
      throw error;
    }
  }

  async closeAllTunnels() {
    console.log('🔒 Closing all ngrok tunnels...');
    
    const closePromises = Array.from(this.tunnels.keys()).map(port => {
      return this.closeTunnel(port).catch(error => {
        console.error(`Failed to close tunnel for port ${port}:`, error.message);
      });
    });

    await Promise.allSettled(closePromises);
    
    try {
      await ngrok.kill();
      console.log('✅ All ngrok tunnels closed');
    } catch (error) {
      console.error('Warning: Error killing ngrok process:', error.message);
    }
  }

  getAllTunnels() {
    return Array.from(this.tunnels.values());
  }

  getTunnelForPort(port) {
    return this.tunnels.get(port);
  }

  isInitialized() {
    return this.initialized;
  }

  // Get ngrok status info
  async getStatus() {
    if (!this.initialized) {
      return {
        initialized: false,
        tunnels: 0,
        error: 'Not initialized - NGROK_AUTH_TOKEN required'
      };
    }

    try {
      return {
        initialized: true,
        tunnels: this.tunnels.size,
        activeUrls: Array.from(this.tunnels.values()).map(t => ({
          port: t.port,
          url: t.url,
          name: t.name
        }))
      };
    } catch (error) {
      return {
        initialized: true,
        tunnels: this.tunnels.size,
        error: error.message
      };
    }
  }

  // Auto-create tunnel when project starts
  async autoCreateTunnel(projectId, port) {
    const name = projectId.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    return await this.createTunnel(port, name);
  }
}

module.exports = NgrokManager;