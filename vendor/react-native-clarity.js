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
      if (typeof window.clarity === 'function') {
        window.clarity('start', { projectId });
      }
      if (!document.querySelector(`script[src*="clarity.ms/tag/${projectId}"]`)) {
        const s = document.createElement('script');
        s.async = true;
        s.src = `https://www.clarity.ms/tag/${projectId}`;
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
