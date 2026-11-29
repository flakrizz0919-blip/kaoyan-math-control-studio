const { app, BrowserWindow, ipcMain, screen } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const smoke = process.argv.includes('--smoke-test')
const index = path.join(__dirname, '../../dist/index.html')
let win
const overlay = !process.argv.includes('--native-titlebar')
const titleBar = {
  dark: { color: '#0c1621', symbolColor: '#d9e5ed', height: 48 },
  light: { color: '#ffffff', symbolColor: '#263947', height: 48 },
}

function createWindow() {
  const stateFile = path.join(app.getPath('userData'), 'window-state.json')
  let state = {}
  try {
    state = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
  } catch {}
  const bounds = state.bounds
  const visible =
    bounds &&
    ['width', 'height', 'x', 'y'].every((k) => Number.isInteger(bounds[k])) &&
    bounds.width >= 480 &&
    bounds.height >= 320 &&
    screen
      .getAllDisplays()
      .some(
        ({ workArea: r }) =>
          bounds.x < r.x + r.width &&
          bounds.x + 60 > r.x &&
          bounds.y >= r.y &&
          bounds.y < r.y + r.height - 40,
      )
  win = new BrowserWindow({
    width: 1120,
    height: 760,
    ...(visible ? bounds : {}),
    minWidth: 480,
    minHeight: 320,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: overlay ? 'hidden' : 'default',
    titleBarOverlay: overlay ? titleBar.dark : false,
    backgroundColor: '#060b12',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  if (state.maximized && !smoke) win.maximize()
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.on('before-input-event', (event, key) => {
    if (key.type !== 'keyDown') return
    if (key.key === 'F11') {
      event.preventDefault()
      win.setFullScreen(!win.isFullScreen())
    }
    if (key.control && key.key === '0') win.webContents.setZoomLevel(0)
    if (key.control && ['+', '=', '-'].includes(key.key))
      win.webContents.setZoomLevel(
        Math.max(-3, Math.min(4, win.webContents.getZoomLevel() + (key.key === '-' ? -0.5 : 0.5))),
      )
  })
  win.once('ready-to-show', () => {
    if (!smoke) win.show()
  })
  win.on('close', () => {
    if (!smoke)
      fs.writeFileSync(
        stateFile,
        JSON.stringify({ bounds: win.getNormalBounds(), maximized: win.isMaximized() }),
      )
  })
  win
    .loadFile(index)
    .then(async () => {
      if (smoke) {
        const frame = await win.webContents.capturePage()
        const result = await win.webContents.executeJavaScript(`(() => {
          const header = document.querySelector('.studio-header')
          const actions = header?.querySelector('.header-actions')
          const controls = navigator.windowControlsOverlay
          const area = controls?.getTitlebarAreaRect()
          return {
            mounted: Boolean(document.querySelector('#root main')),
            chart: Boolean(document.querySelector('main canvas')),
            titlebar: !controls?.visible || Boolean(header && actions && area &&
              actions.getBoundingClientRect().right <= area.x + area.width + 1 &&
              getComputedStyle(header).getPropertyValue('-webkit-app-region') === 'drag' &&
              getComputedStyle(actions).getPropertyValue('-webkit-app-region') === 'no-drag'),
          }
        })()`)
        result.paint = !frame.isEmpty()
        const loaded = Object.values(result).every(Boolean)
        // The NSIS portable launcher does not forward the child's stdout.
        if (process.env.MATH_CONTROL_SMOKE_REPORT)
          fs.writeFileSync(process.env.MATH_CONTROL_SMOKE_REPORT, JSON.stringify(result), { flag: 'wx' })
        console.log('Electron file renderer:', loaded ? 'OK' : 'failed', result)
        if (loaded) app.quit()
        else app.exit(1)
      }
    })
    .catch((error) => {
      console.error(error)
      app.exit(1)
    })
}
app.whenReady().then(() => {
  ipcMain.handle('studio:version', () => app.getVersion())
  ipcMain.on('studio:theme', (event, theme) => {
    if (overlay && event.sender === win?.webContents && (theme === 'dark' || theme === 'light'))
      win.setTitleBarOverlay(titleBar[theme])
  })
  createWindow()
})
app.on('window-all-closed', () => app.quit())
