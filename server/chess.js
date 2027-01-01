'use strict';

const { spawn } = require('node:child_process');

class ChessError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

function chessPosition(moves, config, spawnProcess = spawn) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawnProcess(config.python, [config.chessScript], {
        cwd: config.root, stdio: ['pipe', 'pipe', 'pipe'], shell: false,
        // The chess worker does not need account, JWT, or SMTP credentials.
        env: { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT,
          PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' }
      });
    } catch {
      reject(new ChessError('Chess service could not start', 503));
      return;
    }
    let output = '';
    let bytes = 0;
    let finished = false;
    let timer;
    const finish = (error, result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (error) {
        child.kill('SIGKILL');
        reject(error);
      } else {
        resolve(result);
      }
    };
    timer = setTimeout(() => finish(new ChessError('Chess service timed out', 504)),
      config.chessTimeoutMs);
    child.on('error', () => finish(new ChessError('Chess service could not start', 503)));
    child.stdin.on('error', () => finish(new ChessError('Chess service input failed')));
    child.stdout.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > 1024 * 1024) {
        finish(new ChessError('Chess service output exceeded limit'));
      } else {
        output += chunk.toString('utf8');
      }
    });
    child.stderr.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > 1024 * 1024) finish(new ChessError('Chess service output exceeded limit'));
    });
    child.on('close', (code) => {
      if (finished) return;
      if (code !== 0) {
        let invalidPosition = false;
        try {
          const result = JSON.parse(output);
          invalidPosition = code === 1 && typeof result?.error === 'string';
        } catch {}
        finish(new ChessError(invalidPosition ? 'Invalid chess position' : 'Chess service exited unsuccessfully',
          invalidPosition ? 422 : 502));
        return;
      }
      try {
        const result = JSON.parse(output);
        if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error();
        if (result.error) {
          finish(new ChessError('Invalid chess position', 422));
        } else {
          finish(null, result);
        }
      } catch {
        finish(new ChessError('Chess service returned invalid JSON'));
      }
    });
    child.stdin.end(JSON.stringify({ moves }) + '\n');
  });
}

module.exports = { chessPosition, ChessError };
