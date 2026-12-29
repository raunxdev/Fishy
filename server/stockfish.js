import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function findStockfishPath() {
  if (process.env.STOCKFISH_PATH && fs.existsSync(process.env.STOCKFISH_PATH)) {
    return process.env.STOCKFISH_PATH;
  }

  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const candidates = [
    path.join(process.cwd(), 'bin', 'stockfish.exe'),
    path.join(process.cwd(), 'stockfish.exe'),
    path.join(appData, 'org.encroissant.app', 'engines', 'stockfish', 'stockfish-windows-x86-64-universal.exe'),
    path.join(appData, 'org.encroissant.app', 'engines', 'stockfish', 'stockfish.exe'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  // Fallback scan inside en-croissant engines folder
  const enginesDir = path.join(appData, 'org.encroissant.app', 'engines');
  if (fs.existsSync(enginesDir)) {
    const stack = [enginesDir];
    while (stack.length) {
      const dir = stack.pop();
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) stack.push(full);
        else if (/stockfish.*\.exe$/i.test(entry.name)) return full;
      }
    }
  }

  return null;
}

export class StockfishEngine {
  constructor(binaryPath) {
    this.binaryPath = binaryPath;
    this.proc = null;
    this.startPromise = null;
    this.buffer = '';
    this.listeners = [];
    this.rejectors = new Set();
    this.engineName = 'Stockfish';
    this.ready = false;
    this.multiPV = 2;
  }

  _rejectAll(err) {
    for (const reject of [...this.rejectors]) {
      reject(err);
    }
    this.rejectors.clear();
    this.listeners = [];
  }

  async start() {
    if (this.proc && this.ready) return;
    if (this.startPromise) return this.startPromise;

    this.startPromise = (async () => {
      const proc = spawn(this.binaryPath, [], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
      this.proc = proc;

      proc.stdout.setEncoding('utf8');
      proc.stdout.on('data', (chunk) => {
        this.buffer += chunk;
        const lines = this.buffer.split(/\r?\n/);
        this.buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          for (const fn of [...this.listeners]) {
            fn(line.trim());
          }
        }
      });

      // Drain stderr so the OS pipe buffer never fills and deadlocks Stockfish
      proc.stderr.on('data', () => {});

      proc.on('error', (err) => {
        this.proc = null;
        this.ready = false;
        this._rejectAll(err || new Error('Stockfish process error.'));
      });

      proc.on('exit', (code) => {
        this.proc = null;
        this.ready = false;
        this._rejectAll(new Error(`Stockfish exited unexpectedly (code ${code ?? 'unknown'}).`));
      });

      await this.sendAndWait('uci', (line) => {
        if (line.startsWith('id name ')) {
          this.engineName = line.slice(8).trim();
        }
        return line === 'uciok';
      });

      const threads = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2) || 1));
      this.send(`setoption name Threads value ${threads}`);
      this.send('setoption name Hash value 128');
      this.send('setoption name MultiPV value 2');

      await this.sendAndWait('isready', (line) => line === 'readyok');
      this.ready = true;
    })().finally(() => {
      this.startPromise = null;
    });

    return this.startPromise;
  }

  send(cmd) {
    if (this.proc && this.proc.stdin.writable) {
      this.proc.stdin.write(`${cmd}\n`);
    }
  }

  sendAndWait(cmd, predicate, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        this.listeners = this.listeners.filter((l) => l !== onLine);
        this.rejectors.delete(onFail);
      };

      const onFail = (err) => {
        cleanup();
        reject(err);
      };

      const timer = setTimeout(() => {
        onFail(new Error(`Stockfish timeout waiting for response to: ${cmd}`));
      }, timeoutMs);

      const onLine = (line) => {
        if (predicate(line)) {
          cleanup();
          resolve(line);
        }
      };

      this.rejectors.add(onFail);
      this.listeners.push(onLine);
      this.send(cmd);
    });
  }

  async newGame() {
    this.send('ucinewgame');
    await this.sendAndWait('isready', (line) => line === 'readyok');
  }

  /**
   * Analyzes a FEN and returns up to `multipv` lines.
   * All scores are normalized to WHITE's perspective.
   */
  async analyzeFen(fen, depth = 12, multipv = 2) {
    if (!this.proc) await this.start();

    const targetMultiPV = Math.max(1, Math.min(5, Number(multipv) || 2));
    if (this.multiPV !== targetMultiPV) {
      this.send(`setoption name MultiPV value ${targetMultiPV}`);
      await this.sendAndWait('isready', (line) => line === 'readyok');
      this.multiPV = targetMultiPV;
    }

    const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const sign = turn === 'w' ? 1 : -1;
    const pvs = new Map();

    this.send(`position fen ${fen}`);

    let bestMove = null;
    let timedOut = false;
    await new Promise((resolve, reject) => {
      let drainTimer = null;

      const cleanup = () => {
        clearTimeout(timer);
        clearTimeout(drainTimer);
        this.listeners = this.listeners.filter((l) => l !== onLine);
        this.rejectors.delete(onFail);
      };

      const onFail = (err) => {
        cleanup();
        reject(err);
      };

      const finish = () => {
        cleanup();
        if (timedOut && pvs.size === 0 && !bestMove) {
          reject(new Error(`Stockfish timed out analyzing position at depth ${depth}.`));
        } else {
          resolve();
        }
      };

      const timer = setTimeout(() => {
        timedOut = true;
        this.send('stop');
        // Wait briefly for `bestmove` so stale output never leaks into the next position
        drainTimer = setTimeout(() => {
          this.stop();
          finish();
        }, 2000);
      }, 20000);

      const onLine = (line) => {
        if (line.startsWith('info ') && line.includes(' pv ') && line.includes(' score ')) {
          const mpvMatch = line.match(/\bmultipv (\d+)/);
          const mpv = mpvMatch ? Number(mpvMatch[1]) : 1;
          const cpMatch = line.match(/\bscore cp (-?\d+)/);
          const mateMatch = line.match(/\bscore mate (-?\d+)/);
          const depthMatch = line.match(/\bdepth (\d+)/);
          const pvMatch = line.match(/\bpv (.+)$/);

          let cp = null;
          let mate = null;
          if (mateMatch) {
            mate = Number(mateMatch[1]) * sign;
            cp = mate > 0 ? 10000 - mate * 10 : -10000 - mate * 10;
          } else if (cpMatch) {
            cp = Number(cpMatch[1]) * sign;
          }

          if (pvMatch && (cp !== null || mate !== null)) {
            const moves = pvMatch[1].trim().split(/\s+/);
            pvs.set(mpv, {
              multipv: mpv,
              depth: depthMatch ? Number(depthMatch[1]) : depth,
              cp,
              mate,
              bestMove: moves[0],
              pv: moves.slice(0, 6),
            });
          }
        } else if (line.startsWith('bestmove ')) {
          const parts = line.split(/\s+/);
          bestMove = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
          finish();
        }
      };

      this.rejectors.add(onFail);
      this.listeners.push(onLine);
      this.send(`go depth ${depth}`);
    });

    const lines = [...pvs.values()].sort((a, b) => a.multipv - b.multipv);
    if (!lines.length && !bestMove) {
      throw new Error(
        timedOut
          ? `Stockfish timed out analyzing position at depth ${depth}.`
          : 'Stockfish returned no evaluation for this position.'
      );
    }
    const primary = lines[0] || { cp: 0, mate: null, bestMove, pv: bestMove ? [bestMove] : [], depth };

    return {
      cp: primary.cp,
      mate: primary.mate,
      bestMove: bestMove || primary.bestMove,
      pv: primary.pv,
      lines,
      depth: primary.depth ?? depth,
      timedOut,
      incomplete: timedOut,
    };
  }

  quit() {
    if (this.proc) {
      this.send('quit');
      this.proc.kill();
      this.proc = null;
      this.ready = false;
    }
  }
}
