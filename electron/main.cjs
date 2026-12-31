// Steel Tycoon - Electron 메인 프로세스 (Windows 실행 셸)
const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

// GPU 드라이버가 없는 PC(원격 데스크톱/VDI)에서도 WebGL이 동작하도록 소프트웨어 렌더링을 허용한다.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
// 게임이므로 첫 클릭 이전에도 효과음을 낼 수 있게 한다.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const SMOKE = process.argv.find((a) => a.startsWith('--smoke-test'));
const WINDOWED = process.argv.includes('--windowed');

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: '#1b2329',
    autoHideMenuBar: true,
    title: '스틸 타이쿤',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  Menu.setApplicationMenu(null);

  win.once('ready-to-show', () => {
    if (!SMOKE && !WINDOWED) win.maximize();
    win.show();
  });

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
    if (input.key === 'F12' && input.control) {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  // 외부 링크는 기본 브라우저로 연다. 게임 창 자체는 다른 주소로 이동하지 않는다.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());

  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  if (SMOKE) runSmokeTest(win, SMOKE.split('=')[1]);
}

// 빌드 검증용: 화면을 띄우고 상태를 파일로 남긴 뒤 종료한다.
function runSmokeTest(w, outDir) {
  const logs = [];
  w.webContents.on('console-message', (e) => logs.push(`[${e.level}] ${e.message}`));
  w.webContents.on('render-process-gone', (_e, d) => {
    logs.push(`render-process-gone ${d.reason}`);
    finish(false);
  });
  const dir = outDir || app.getPath('temp');
  async function finish(ok) {
    let state = null;
    try {
      state = await w.webContents.executeJavaScript('window.__steelSmoke ? window.__steelSmoke() : null');
      const img = await w.webContents.capturePage();
      fs.writeFileSync(path.join(dir, 'smoke.png'), img.toPNG());
    } catch (err) {
      logs.push(String(err));
      ok = false;
    }
    fs.writeFileSync(
      path.join(dir, 'smoke.json'),
      JSON.stringify({ ok, state, platform: process.platform, versions: process.versions, logs }, null, 2),
    );
    app.exit(ok ? 0 : 1);
  }
  w.webContents.once('did-finish-load', () => setTimeout(() => finish(true), 12000));
  w.webContents.once('did-fail-load', () => finish(false));
}

ipcMain.handle('save-file', async (_e, { name, text }) => {
  const r = await dialog.showSaveDialog(win, {
    title: '세이브 파일 내보내기',
    defaultPath: path.join(app.getPath('documents'), String(name).replace(/[\\/:*?"<>|]/g, '_')),
    filters: [{ name: '스틸 타이쿤 세이브', extensions: ['json'] }],
  });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, String(text), 'utf8');
  return true;
});

ipcMain.handle('quit', () => app.quit());
ipcMain.handle('toggle-fullscreen', () => win && win.setFullScreen(!win.isFullScreen()));

if (!SMOKE && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}
