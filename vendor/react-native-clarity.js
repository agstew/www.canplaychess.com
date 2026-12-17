export const LogLevel = {
  Verbose: 'Verbose',
  Debug: 'Debug',
  Info: 'Info',
  Warning: 'Warning',
  Error: 'Error',
  None: 'None'
};

export function initialize(projectId = 'zrjt082290', config = { logLevel: LogLevel.None }) {
  try {
    if (typeof window !== 'undefined') {
      window.__clarityInitializedProjects = window.__clarityInitializedProjects || [];
      if (!window.__clarityInitializedProjects.includes(projectId)) {
        window.__clarityInitializedProjects.push(projectId);
      }
      if (typeof window.clarity === 'function') {
        window.clarity('set', 'sdk_project_id', String(projectId));
      }
      if (!document.querySelector('script[src*="clarity.ms/tag/zrjpzrs4o3"]')) {
        const s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.clarity.ms/tag/zrjpzrs4o3?ref=bwt';
        document.head?.appendChild(s);
      }
      if (config && config.logLevel === LogLevel.Verbose) {
        console.info('[Clarity] Initialized project:', projectId, config);
      }
    }
  } catch (e) {
    // ignore
  }
}

if (typeof window !== 'undefined') {
  window.ClarityPlugin = {
    LogLevel,
    initialize: (projectId, successCb, errorCb, config) => {
      initialize(projectId || 'zrjt082290', config || { logLevel: LogLevel.None });
      if (typeof successCb === 'function') successCb(true);
    }
  };
}

export default {
  LogLevel,
  initialize
};
