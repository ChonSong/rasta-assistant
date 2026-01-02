/**
 * Settings Handlers
 * 
 * WebSocket handlers for settings operations.
 * Replicates the functionality of apps/frontend/src/main/ipc-handlers/settings-handlers.ts
 */

import fs from 'fs';
import path from 'path';

const DATA_DIR = process.env.DATA_DIR || '/app/data';
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

// Default settings
const DEFAULT_SETTINGS = {
  theme: 'dark',
  language: 'en',
  autoUpdate: true,
  telemetry: false,
  agentProfiles: {
    profiles: [
      {
        id: 'auto-optimized',
        name: 'Auto (Optimized)',
        perPhase: {
          spec: { model: 'glm-4.7', thinkingLevel: 'medium' },
          planning: { model: 'glm-4.7', thinkingLevel: 'high' },
          coding: { model: 'glm-4.7', thinkingLevel: 'low' },
          qa: { model: 'glm-4.7', thinkingLevel: 'medium' }
        }
      },
      {
        id: 'balanced',
        name: 'Balanced',
        perPhase: {
          spec: { model: 'glm-4.7', thinkingLevel: 'medium' },
          planning: { model: 'glm-4.7', thinkingLevel: 'medium' },
          coding: { model: 'glm-4.7', thinkingLevel: 'medium' },
          qa: { model: 'glm-4.7', thinkingLevel: 'medium' }
        }
      },
      {
        id: 'fast',
        name: 'Fast',
        perPhase: {
          spec: { model: 'glm-4.5-air', thinkingLevel: 'low' },
          planning: { model: 'glm-4.5-air', thinkingLevel: 'low' },
          coding: { model: 'glm-4.5-air', thinkingLevel: 'low' },
          qa: { model: 'glm-4.5-air', thinkingLevel: 'low' }
        }
      }
    ],
    activeProfileId: 'auto-optimized'
  },
  claudeProfiles: {
    profiles: [],
    activeProfileId: null,
    autoSwitch: true,
    swapThreshold: 50
  },
  paths: {
    python: process.env.PYTHON_PATH || 'python3',
    git: 'git'
  }
};

/**
 * Load settings from disk
 */
function loadSettings() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(SETTINGS_FILE)) {
    try {
      const content = fs.readFileSync(SETTINGS_FILE, 'utf-8');
      return { ...DEFAULT_SETTINGS, ...JSON.parse(content) };
    } catch (error) {
      console.error('[Settings] Failed to load settings:', error);
      return DEFAULT_SETTINGS;
    }
  }

  return DEFAULT_SETTINGS;
}

/**
 * Save settings to disk
 */
function saveSettings(settings) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
    console.log('[Settings] Settings saved');
    return true;
  } catch (error) {
    console.error('[Settings] Failed to save settings:', error);
    return false;
  }
}

/**
 * Register settings-related WebSocket handlers
 */
export function registerSettingsHandlers(socket, io) {
  // Get all settings
  socket.on('settings:get', async (callback) => {
    console.log('[SettingsHandler] Get settings');
    const settings = loadSettings();
    if (callback) callback({ success: true, data: settings });
  });

  // Save settings
  socket.on('settings:save', async (settings, callback) => {
    console.log('[SettingsHandler] Save settings');
    const currentSettings = loadSettings();
    const newSettings = { ...currentSettings, ...settings };
    const saved = saveSettings(newSettings);
    
    if (saved) {
      io.emit('settings:updated', newSettings);
    }
    
    if (callback) callback({ success: saved });
  });

  // Get specific setting
  socket.on('settings:getValue', async (key, callback) => {
    console.log(`[SettingsHandler] Get setting: ${key}`);
    const settings = loadSettings();
    const value = key.split('.').reduce((obj, k) => obj?.[k], settings);
    if (callback) callback({ success: true, data: value });
  });

  // Set specific setting
  socket.on('settings:setValue', async (key, value, callback) => {
    console.log(`[SettingsHandler] Set setting: ${key}`);
    const settings = loadSettings();
    
    // Navigate to nested key and set value
    const keys = key.split('.');
    let current = settings;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]]) {
        current[keys[i]] = {};
      }
      current = current[keys[i]];
    }
    current[keys[keys.length - 1]] = value;
    
    const saved = saveSettings(settings);
    
    if (saved) {
      io.emit('settings:updated', settings);
    }
    
    if (callback) callback({ success: saved });
  });

  // Get agent profiles
  socket.on('settings:getAgentProfiles', async (callback) => {
    console.log('[SettingsHandler] Get agent profiles');
    const settings = loadSettings();
    if (callback) callback({ success: true, data: settings.agentProfiles });
  });

  // Set active agent profile
  socket.on('settings:setActiveAgentProfile', async (profileId, callback) => {
    console.log(`[SettingsHandler] Set active agent profile: ${profileId}`);
    const settings = loadSettings();
    
    if (settings.agentProfiles) {
      settings.agentProfiles.activeProfileId = profileId;
      const saved = saveSettings(settings);
      
      if (saved) {
        io.emit('settings:agentProfileChanged', profileId);
      }
      
      if (callback) callback({ success: saved });
    } else {
      if (callback) callback({ success: false, error: 'Agent profiles not found' });
    }
  });

  // Get Claude profiles (for multi-account support)
  socket.on('claude:getProfiles', async (callback) => {
    console.log('[SettingsHandler] Get Claude profiles');
    const settings = loadSettings();
    if (callback) callback({ success: true, data: settings.claudeProfiles });
  });

  // Set active Claude profile
  socket.on('claude:setActiveProfile', async (profileId, callback) => {
    console.log(`[SettingsHandler] Set active Claude profile: ${profileId}`);
    const settings = loadSettings();
    
    if (settings.claudeProfiles) {
      settings.claudeProfiles.activeProfileId = profileId;
      const saved = saveSettings(settings);
      
      if (saved) {
        io.emit('claude:profileChanged', profileId);
      }
      
      if (callback) callback({ success: saved });
    } else {
      if (callback) callback({ success: false, error: 'Claude profiles not found' });
    }
  });

  // Add Claude profile
  socket.on('claude:addProfile', async (profile, callback) => {
    console.log(`[SettingsHandler] Add Claude profile: ${profile.name}`);
    const settings = loadSettings();
    
    if (!settings.claudeProfiles) {
      settings.claudeProfiles = { profiles: [], activeProfileId: null };
    }
    
    const newProfile = {
      id: `profile-${Date.now()}`,
      ...profile,
      createdAt: new Date().toISOString()
    };
    
    settings.claudeProfiles.profiles.push(newProfile);
    const saved = saveSettings(settings);
    
    if (saved) {
      io.emit('claude:profileAdded', newProfile);
    }
    
    if (callback) callback({ success: saved, data: newProfile });
  });

  // Remove Claude profile
  socket.on('claude:removeProfile', async (profileId, callback) => {
    console.log(`[SettingsHandler] Remove Claude profile: ${profileId}`);
    const settings = loadSettings();
    
    if (settings.claudeProfiles?.profiles) {
      settings.claudeProfiles.profiles = settings.claudeProfiles.profiles.filter(
        p => p.id !== profileId
      );
      
      // Reset active profile if removed
      if (settings.claudeProfiles.activeProfileId === profileId) {
        settings.claudeProfiles.activeProfileId = settings.claudeProfiles.profiles[0]?.id || null;
      }
      
      const saved = saveSettings(settings);
      
      if (saved) {
        io.emit('claude:profileRemoved', profileId);
      }
      
      if (callback) callback({ success: saved });
    } else {
      if (callback) callback({ success: false, error: 'Profile not found' });
    }
  });

  // Get theme
  socket.on('settings:getTheme', async (callback) => {
    const settings = loadSettings();
    if (callback) callback({ success: true, data: settings.theme });
  });

  // Set theme
  socket.on('settings:setTheme', async (theme, callback) => {
    console.log(`[SettingsHandler] Set theme: ${theme}`);
    const settings = loadSettings();
    settings.theme = theme;
    const saved = saveSettings(settings);
    
    if (saved) {
      io.emit('settings:themeChanged', theme);
    }
    
    if (callback) callback({ success: saved });
  });

  // Get language
  socket.on('settings:getLanguage', async (callback) => {
    const settings = loadSettings();
    if (callback) callback({ success: true, data: settings.language });
  });

  // Set language
  socket.on('settings:setLanguage', async (language, callback) => {
    console.log(`[SettingsHandler] Set language: ${language}`);
    const settings = loadSettings();
    settings.language = language;
    const saved = saveSettings(settings);
    
    if (saved) {
      io.emit('settings:languageChanged', language);
    }
    
    if (callback) callback({ success: saved });
  });

  // Get Z.AI configuration
  socket.on('settings:getZaiConfig', async (callback) => {
    console.log('[SettingsHandler] Get Z.AI config');
    
    const config = {
      baseUrl: process.env.ANTHROPIC_BASE_URL || 'https://api.z.ai/api/anthropic',
      apiKeySet: !!process.env.ZAI_API_KEY,
      timeout: parseInt(process.env.API_TIMEOUT_MS || '3000000', 10),
      defaultSonnetModel: process.env.ANTHROPIC_DEFAULT_SONNET_MODEL || 'glm-4.7',
      defaultOpusModel: process.env.ANTHROPIC_DEFAULT_OPUS_MODEL || 'glm-4.7',
      defaultHaikuModel: process.env.ANTHROPIC_DEFAULT_HAIKU_MODEL || 'glm-4.5-air'
    };
    
    if (callback) callback({ success: true, data: config });
  });

  // Check authentication status
  socket.on('auth:status', async (callback) => {
    console.log('[SettingsHandler] Check auth status');
    
    const hasZaiKey = !!process.env.ZAI_API_KEY;
    const hasClaudeToken = !!process.env.CLAUDE_CODE_OAUTH_TOKEN;
    const hasAnthropicToken = !!process.env.ANTHROPIC_AUTH_TOKEN;
    
    if (callback) callback({
      success: true,
      data: {
        authenticated: hasZaiKey || hasClaudeToken || hasAnthropicToken,
        provider: hasZaiKey ? 'zai' : (hasClaudeToken || hasAnthropicToken ? 'claude' : null),
        methods: {
          zai: hasZaiKey,
          claudeOAuth: hasClaudeToken,
          anthropicToken: hasAnthropicToken
        }
      }
    });
  });

  // Get app info
  socket.on('app:info', async (callback) => {
    console.log('[SettingsHandler] Get app info');
    
    if (callback) callback({
      success: true,
      data: {
        name: 'Auto Claude (Containerized)',
        version: '1.0.0',
        platform: 'docker',
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || 'production'
      }
    });
  });
}
