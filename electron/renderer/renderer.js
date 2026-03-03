// ── State ──────────────────────────────────────────────────────────────────
let isRecording = false;

// ── DOM refs ───────────────────────────────────────────────────────────────
const btnStart     = document.getElementById('btn-start');
const btnStop      = document.getElementById('btn-stop');
const statusDot    = document.getElementById('status-dot');
const statusLabel  = document.getElementById('status-label');
const outputPath   = document.getElementById('output-path');
const errorCard    = document.getElementById('error-card');
const btnSettings  = document.getElementById('btn-settings');
const overlay      = document.getElementById('settings-overlay');
const btnCancel    = document.getElementById('btn-settings-cancel');
const btnSave      = document.getElementById('btn-settings-save');
const btnBrowseDir = document.getElementById('btn-browse-dir');

const cfgOutputDir    = document.getElementById('cfg-output-dir');
const cfgPythonPath   = document.getElementById('cfg-python-path');
const cfgShortcutStart = document.getElementById('cfg-shortcut-start');
const cfgShortcutStop  = document.getElementById('cfg-shortcut-stop');

// ── UI helpers ──────────────────────────────────────────────────────────────
function setRecordingState(recording) {
  isRecording = recording;
  btnStart.disabled = recording;
  btnStop.disabled  = !recording;

  statusDot.className   = recording ? 'status-dot recording' : 'status-dot';
  statusLabel.textContent = recording ? '录制中' : '空闲';
  statusLabel.className   = recording ? 'status-label recording' : 'status-label';
}

function showError(msg) {
  if (msg) {
    errorCard.textContent = msg;
    errorCard.classList.add('visible');
  } else {
    errorCard.classList.remove('visible');
  }
}

function showOutputPath(p) {
  if (p) {
    outputPath.textContent = p;
    outputPath.classList.remove('empty');
  } else {
    outputPath.textContent = '暂无';
    outputPath.classList.add('empty');
  }
}

// ── Button actions ─────────────────────────────────────────────────────────
btnStart.addEventListener('click', () => {
  showError(null);
  setRecordingState(true);
  window.electronAPI.startRecording();
});

btnStop.addEventListener('click', () => {
  window.electronAPI.stopRecording();
});

// ── IPC event listeners ────────────────────────────────────────────────────
window.electronAPI.onRecordingStarted(() => {
  setRecordingState(true);
});

window.electronAPI.onRecordingStopped(({ outputFile }) => {
  setRecordingState(false);
  if (outputFile) showOutputPath(outputFile);
});

window.electronAPI.onRecordingOutput(({ path: p }) => {
  showOutputPath(p);
});

window.electronAPI.onRecordingError(({ message }) => {
  setRecordingState(false);
  showError('错误：' + message);
});

// ── Settings overlay ───────────────────────────────────────────────────────
btnSettings.addEventListener('click', async () => {
  const cfg = await window.electronAPI.getConfig();
  cfgOutputDir.value      = cfg.outputDir    || '';
  cfgPythonPath.value     = cfg.pythonPath   || '';
  cfgShortcutStart.value  = cfg.shortcutStart || 'Ctrl+Shift+R';
  cfgShortcutStop.value   = cfg.shortcutStop  || 'Ctrl+Shift+S';
  overlay.classList.add('visible');
});

btnCancel.addEventListener('click', () => {
  overlay.classList.remove('visible');
});

overlay.addEventListener('click', (e) => {
  if (e.target === overlay) overlay.classList.remove('visible');
});

btnBrowseDir.addEventListener('click', async () => {
  const dir = await window.electronAPI.selectOutputDir();
  if (dir) cfgOutputDir.value = dir;
});

btnSave.addEventListener('click', async () => {
  const cfg = {
    outputDir:     cfgOutputDir.value.trim(),
    pythonPath:    cfgPythonPath.value.trim() || 'python',
    shortcutStart: cfgShortcutStart.value.trim() || 'Ctrl+Shift+R',
    shortcutStop:  cfgShortcutStop.value.trim()  || 'Ctrl+Shift+S',
  };
  await window.electronAPI.saveConfig(cfg);
  overlay.classList.remove('visible');
});

// ── Shortcut key capture ───────────────────────────────────────────────────
function setupShortcutCapture(input) {
  input.addEventListener('keydown', (e) => {
    e.preventDefault();
    const parts = [];
    if (e.ctrlKey)  parts.push('Ctrl');
    if (e.altKey)   parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');
    if (e.metaKey)  parts.push('Meta');

    const key = e.key;
    const ignore = ['Control', 'Alt', 'Shift', 'Meta'];
    if (!ignore.includes(key)) {
      parts.push(key.length === 1 ? key.toUpperCase() : key);
    }
    if (parts.length > 0) input.value = parts.join('+');
  });
}

setupShortcutCapture(cfgShortcutStart);
setupShortcutCapture(cfgShortcutStop);
