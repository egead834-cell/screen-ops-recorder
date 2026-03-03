const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path   = require('path');
const fs     = require('fs');
const { spawn } = require('child_process');

// ── Config ──────────────────────────────────────────────────────────────────
const CONFIG_PATH = path.join(__dirname, 'config.json');

const DEFAULT_CONFIG = {
  outputDir:     '',
  pythonPath:    'python',
  shortcutStart: 'Ctrl+Shift+R',
  shortcutStop:  'Ctrl+Shift+S',
};

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) };
    }
  } catch (_) { /* fall through */ }
  return { ...DEFAULT_CONFIG };
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

let config = loadConfig();

// ── Window + Recording state ────────────────────────────────────────────────
let mainWindow    = null;
let pythonProcess = null;
let stdoutBuffer  = '';
let recordingState = 'idle'; // 'idle' | 'starting' | 'recording'

// ── Resolve paths ───────────────────────────────────────────────────────────
function resolveMainPy() {
  // main.py is one level up from electron/
  return path.resolve(__dirname, '..', 'main.py');
}

function resolveOutputDir() {
  if (config.outputDir) return config.outputDir;
  return path.resolve(__dirname, '..', 'output');
}

// ── Window ──────────────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 500,
    height: 620,
    resizable: false,
    title: 'ScreenOpsRecorder',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('close', (e) => {
    // US-006: minimize to tray instead of closing
    if (app.quitting) return;
    e.preventDefault();
    mainWindow.hide();
  });
}

// ── Python process management ────────────────────────────────────────────────
function startPython() {
  if (pythonProcess) return;

  const pythonBin = config.pythonPath || 'python';
  const mainPy    = resolveMainPy();
  const outputDir = resolveOutputDir();

  // Ensure output dir exists
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  pythonProcess = spawn(pythonBin, [mainPy], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, PYTHONUNBUFFERED: '1' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  stdoutBuffer  = '';
  recordingState = 'starting';

  pythonProcess.stdout.on('data', (data) => {
    const text = data.toString();
    stdoutBuffer += text;

    // Once Python has printed its prompt and is waiting for first Enter,
    // send '\n' to start the recording session.
    if (recordingState === 'starting' && stdoutBuffer.includes('按 Enter 开始录制')) {
      recordingState = 'recording';
      pythonProcess.stdin.write('\n');
      if (mainWindow) mainWindow.webContents.send('recording-started', {});
    }
  });

  pythonProcess.stderr.on('data', (data) => {
    const msg = data.toString().trim();
    if (msg && mainWindow) {
      mainWindow.webContents.send('recording-error', { message: msg });
    }
  });

  pythonProcess.on('close', () => {
    recordingState = 'idle';

    // Parse annotated path from stdout (look for absolute path ending with _annotated.png)
    const match = stdoutBuffer.match(/([^\r\n]+_annotated\.png)/);
    const outputFile = match ? match[1].trim() : null;

    if (mainWindow) {
      mainWindow.webContents.send('recording-stopped', { outputFile });
    }
    pythonProcess = null;
    stdoutBuffer  = '';
    updateTrayMenu();
  });

  pythonProcess.on('error', (err) => {
    recordingState = 'idle';
    if (mainWindow) {
      mainWindow.webContents.send('recording-error', { message: err.message });
    }
    pythonProcess = null;
    updateTrayMenu();
  });
}

function stopPython() {
  if (!pythonProcess || recordingState !== 'recording') return;
  // Send Enter to stop the recording in Python
  try { pythonProcess.stdin.write('\n'); } catch (_) { /* ignore */ }
}

// ── IPC Handlers ──────────────────────────────────────────────────────────
ipcMain.handle('start-recording', () => {
  if (recordingState !== 'idle') return;
  startPython();
});

ipcMain.handle('stop-recording', () => {
  stopPython();
});

ipcMain.handle('get-config', () => config);

ipcMain.handle('save-config', (_, newCfg) => {
  config = { ...config, ...newCfg };
  saveConfig(config);
  registerGlobalShortcuts();
});

ipcMain.handle('select-output-dir', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: '选择输出目录',
  });
  return result.canceled ? null : result.filePaths[0];
});

// ── Global shortcuts (US-005) ────────────────────────────────────────────────
function registerGlobalShortcuts() {
  const { globalShortcut } = require('electron');
  globalShortcut.unregisterAll();

  const startKey = config.shortcutStart || 'Ctrl+Shift+R';
  const stopKey  = config.shortcutStop  || 'Ctrl+Shift+S';

  globalShortcut.register(startKey, () => {
    if (recordingState === 'idle') {
      startPython();
      if (mainWindow) mainWindow.webContents.send('recording-started', {});
    }
  });

  globalShortcut.register(stopKey, () => {
    if (recordingState === 'recording') stopPython();
  });
}

// ── Tray (US-006) ─────────────────────────────────────────────────────────
let tray = null;

function buildTrayIcon() {
  const { nativeImage } = require('electron');
  // Generate 16x16 BGRA buffer: dark-red filled circle
  const W = 16, H = 16;
  const buf = Buffer.alloc(W * H * 4, 0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const cx = x - 7.5, cy = y - 7.5;
      if (cx * cx + cy * cy <= 7 * 7) {
        const i = (y * W + x) * 4;
        buf[i]   = 50;   // B
        buf[i+1] = 50;   // G
        buf[i+2] = 200;  // R
        buf[i+3] = 255;  // A
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: W, height: H, scaleFactor: 1 });
}

function updateTrayMenu() {
  if (!tray) return;
  const { Menu } = require('electron');
  const menu = Menu.buildFromTemplate([
    {
      label: '显示窗口',
      click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } },
    },
    { type: 'separator' },
    {
      label: '开始录制',
      enabled: recordingState === 'idle',
      click: () => { if (recordingState === 'idle') startPython(); },
    },
    {
      label: '停止录制',
      enabled: recordingState === 'recording',
      click: () => stopPython(),
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        app.quitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  const { Tray } = require('electron');
  const icon = buildTrayIcon();
  tray = new Tray(icon);
  tray.setToolTip('ScreenOpsRecorder');
  tray.on('double-click', () => {
    if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
  });
  updateTrayMenu();
}

// ── App lifecycle ─────────────────────────────────────────────────────────
app.whenReady().then(() => {
  createWindow();
  createTray();
  registerGlobalShortcuts();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  const { globalShortcut } = require('electron');
  globalShortcut.unregisterAll();
  if (pythonProcess) {
    try { pythonProcess.kill(); } catch (_) { /* ignore */ }
  }
});

app.on('window-all-closed', () => {
  // On non-macOS without tray, quit normally; with tray we keep running.
  if (process.platform !== 'darwin' && !tray) app.quit();
});
