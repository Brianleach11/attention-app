const electron = require('electron')
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, systemPreferences, session, shell, globalShortcut } = electron
const path = require('path')
const brightness = require('brightness')

console.log('[boot] electron loaded, app exists?', !!app)

let tray = null
let win = null
let overlayWin = null
let isDimmed = false
let lastAttentionTs = 0
let pollInterval = null

const ATTENTION_TIMEOUT_MS = 6000
const POLL_MS = 1000
const DIM_LEVEL = 0.05
const BRIGHT_LEVEL = 0.8
let brightnessSupported = true
let manualOverride = false

function getIconPath() {
  const iconName = process.platform === 'darwin' ? 'trayTemplate.png' : 'tray.png'
  return path.join(app.getAppPath(), iconName)
}

function getFallbackTrayImage() {
  const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII='
  return nativeImage.createFromDataURL(dataUrl)
}

async function setBrightnessSafe(level) {
  if (!brightnessSupported) return
  try {
    await brightness.set(level)
    console.log('[brightness] set ->', level)
  } catch (err) {
    console.warn('[brightness] set failed:', err && err.message)
    brightnessSupported = false
    console.log('[brightness] disabling brightness control (not supported)')
  }
}

function createOverlay() {
  const { screen } = require('electron')
  const displays = screen.getAllDisplays()
  
  // Create overlay for each display
  displays.forEach((display) => {
    const { x, y, width, height } = display.bounds
    const overlay = new BrowserWindow({
      x,
      y,
      width,
      height,
      frame: false,
      transparent: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
      backgroundColor: '#000000',
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      }
    })
    overlay.setIgnoreMouseEvents(true)
    overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    overlay.loadFile('overlay.html')
    if (!overlayWin) overlayWin = []
    overlayWin.push(overlay)
  })
}

function showOverlay() {
  if (overlayWin) {
    overlayWin.forEach(w => {
      if (!w.isDestroyed()) w.show()
    })
  }
}

function hideOverlay() {
  if (overlayWin) {
    overlayWin.forEach(w => {
      if (!w.isDestroyed()) w.hide()
    })
  }
}

function toggleOverlay() {
  manualOverride = !manualOverride
  if (manualOverride) {
    hideOverlay()
    console.log('[manual] overlay DISABLED via shortcut')
  } else {
    if (isDimmed) showOverlay()
    console.log('[manual] overlay ENABLED via shortcut')
  }
  updateTrayMenu()
}

async function ensureBrightness(targetDimmed) {
  if (manualOverride) {
    console.log('[attention] skipping - manual override active')
    return
  }
  if (targetDimmed === isDimmed) return
  isDimmed = targetDimmed
  
  // Use overlay instead of brightness
  if (isDimmed) {
    showOverlay()
    await setBrightnessSafe(DIM_LEVEL)
  } else {
    hideOverlay()
    await setBrightnessSafe(BRIGHT_LEVEL)
  }
  
  console.log('[attention] ensureBrightness ->', isDimmed ? 'DIM (overlay shown)' : 'BRIGHT (overlay hidden)')
  updateTrayMenu()
}

function updateTrayMenu() {
  if (!tray) return
  const isVisible = win && !win.isDestroyed() && win.isVisible()
  const contextMenu = Menu.buildFromTemplate([
    { label: isDimmed ? 'Screen: Dimmed' : 'Screen: Bright', enabled: false },
    { label: manualOverride ? 'Manual Override: ON' : 'Manual Override: OFF', enabled: false },
    { type: 'separator' },
    {
      label: 'Toggle Overlay (Cmd+Shift+H)',
      click: toggleOverlay
    },
    { type: 'separator' },
    {
      label: isVisible ? 'Hide Debug Window' : 'Show Debug Window',
      click: () => {
        if (!win || win.isDestroyed()) return
        if (win.isVisible()) win.hide(); else win.show()
        updateTrayMenu()
      }
    },
    { type: 'separator' },
    {
      label: 'Pause Attention Monitoring',
      type: 'checkbox',
      checked: false,
      click: (menuItem) => {
        if (!win) return
        win.webContents.send('attention:toggle-pause', menuItem.checked)
      }
    },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }
  ])
  tray.setContextMenu(contextMenu)
}

function createWindow() {
  win = new BrowserWindow({
    width: 640,
    height: 480,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    }
  })
  win.loadFile('index.html')
  win.webContents.openDevTools()
}

function createTray() {
  const iconPath = getIconPath()
  let image = nativeImage.createFromPath(iconPath)
  if (image.isEmpty()) {
    image = getFallbackTrayImage()
  }
  tray = new Tray(image)
  tray.setToolTip('Attention Monitor')
  updateTrayMenu()
}

function startPolling() {
  stopPolling()
  pollInterval = setInterval(() => {
    const now = Date.now()
    const seenRecently = now - lastAttentionTs <= ATTENTION_TIMEOUT_MS
    console.log('[attention] poll seenRecently=', seenRecently, 'deltaMs=', now - lastAttentionTs)
    ensureBrightness(!seenRecently)
  }, POLL_MS)
}

function stopPolling() {
  if (pollInterval) {
    clearInterval(pollInterval)
    pollInterval = null
  }
}

async function requestMacCameraAccess() {
  if (process.platform !== 'darwin') return true
  try {
    const status = systemPreferences.getMediaAccessStatus('camera')
    console.log('[permissions] camera status:', status)
    if (status === 'granted') return true
    if (status === 'not-determined') {
      const granted = await systemPreferences.askForMediaAccess('camera')
      return granted
    }
    return false
  } catch (err) {
    console.warn('[permissions] error checking camera:', err.message)
    return false
  }
}

app.whenReady().then(async () => {
  console.log('[app] ready')
  
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    console.log('[permissions] request:', permission)
    if (permission === 'media' || permission === 'camera') {
      callback(true)
    } else {
      callback(false)
    }
  })

  const granted = await requestMacCameraAccess()
  console.log('[permissions] mac camera granted=', granted)
  
  createWindow()
  createOverlay()
  createTray()
  
  // Register global shortcut
  const ret = globalShortcut.register('CommandOrControl+Shift+H', () => {
    console.log('[shortcut] Cmd+Shift+H pressed')
    toggleOverlay()
  })
  
  if (!ret) {
    console.log('[shortcut] registration failed')
  } else {
    console.log('[shortcut] Cmd+Shift+H registered - press to toggle overlay')
  }
  
  // Initialize lastAttentionTs to now so we don't immediately dim
  lastAttentionTs = Date.now()
  
  startPolling()

  if (!granted && process.platform === 'darwin') {
    shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Camera')
  }
})

app.on('window-all-closed', (e) => {
  e.preventDefault()
})

ipcMain.on('attention:seen', () => {
  lastAttentionTs = Date.now()
  console.log('[attention] seen @', new Date(lastAttentionTs).toISOString())
})

ipcMain.on('attention:force-dim', async () => {
  console.log('[attention] force dim by user')
  await ensureBrightness(true)
})

ipcMain.handle('brightness:get', async () => {
  if (!brightnessSupported) return null
  try {
    const val = await brightness.get()
    console.log('[brightness] get ->', val)
    return val
  } catch (err) {
    console.warn('[brightness] get failed:', err.message)
    brightnessSupported = false
    return null
  }
})

ipcMain.handle('brightness:set', async (_e, level) => {
  await setBrightnessSafe(level)
  return true
})

ipcMain.on('log', (_e, msg, ...rest) => {
  console.log('[renderer]', msg, ...rest)
})

if (!app.isPackaged) {
  if (process.platform === 'win32') {
    process.on('message', (data) => {
      if (data === 'graceful-exit') app.quit()
    })
  } else {
    process.on('SIGTERM', () => app.quit())
  }
}
