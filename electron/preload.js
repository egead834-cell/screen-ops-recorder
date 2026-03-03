const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Recording control
  startRecording: () => ipcRenderer.invoke('start-recording'),
  stopRecording: () => ipcRenderer.invoke('stop-recording'),

  // Config management
  getConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (config) => ipcRenderer.invoke('save-config', config),
  selectOutputDir: () => ipcRenderer.invoke('select-output-dir'),

  // Event listeners from main process
  onRecordingStarted: (cb) => ipcRenderer.on('recording-started', (_, data) => cb(data)),
  onRecordingStopped: (cb) => ipcRenderer.on('recording-stopped', (_, data) => cb(data)),
  onRecordingOutput: (cb) => ipcRenderer.on('recording-output', (_, data) => cb(data)),
  onRecordingError: (cb) => ipcRenderer.on('recording-error', (_, data) => cb(data)),
});
