// Versiunea .exe (Electron): pornește jocul dintr-un folder de lângă el, fără internet.
// Jocul nu se deschide prin file://, ci printr-un protocol al lui („joc://”): sub file://, Chromium blochează
// modulele JS, citirea fișierelor (filmulețele, verificarea sunetelor) și filtrul sunetului „înfundat”.
// Cu un protocol „standard” și „sigur”, jocul merge exact ca pe site, iar salvarea din localStorage rămâne
// pe calculator, în %APPDATA%\Fangs&Honor - Recuperarea satului (după productName), de la o pornire la alta
// (și după o versiune nouă a jocului).
const { app, BrowserWindow, protocol, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { Readable } = require('node:stream');

const SCHEMA = 'joc';
const GAZDA = 'fangs';
const RADACINA = path.join(__dirname, 'joc');

const TIPURI = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEMA, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

// Un singur joc deschis odată: două ferestre ar scrie peste aceeași salvare
if (!app.requestSingleInstanceLock()) app.quit();

function raspunde(cerere) {
  const url = new URL(cerere.url);
  if (url.host !== GAZDA) return new Response('', { status: 404 });
  const relativ = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
  let absolut = path.normalize(path.join(RADACINA, relativ));
  if (!absolut.startsWith(RADACINA + path.sep)) return new Response('', { status: 400 });
  // Imaginile se împachetează ca WebP (mult mai mici), dar jocul le cere tot cu numele .png
  if (absolut.endsWith('.png')) {
    const webp = `${absolut.slice(0, -4)}.webp`;
    if (fs.existsSync(webp)) absolut = webp;
  }
  let st;
  try {
    st = fs.statSync(absolut);
    if (!st.isFile()) throw new Error();
  } catch {
    // Un fișier lipsă e normal (imaginea are placeholder, sunetul tace), deci doar 404
    return new Response('', { status: 404 });
  }
  const antete = { 'Content-Type': TIPURI[path.extname(absolut)] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
  // Bucăți (Range): sunetele și filmulețele se derulează și se repetă din ele
  const bucata = /^bytes=(\d*)-(\d*)$/.exec(cerere.headers.get('range') || '');
  let start = 0;
  let sfarsit = st.size - 1;
  let cod = 200;
  if (bucata && (bucata[1] || bucata[2])) {
    start = bucata[1] ? Number(bucata[1]) : Math.max(0, st.size - Number(bucata[2]));
    sfarsit = bucata[1] && bucata[2] ? Math.min(Number(bucata[2]), st.size - 1) : st.size - 1;
    if (start > sfarsit) return new Response('', { status: 416, headers: { 'Content-Range': `bytes */${st.size}` } });
    cod = 206;
    antete['Content-Range'] = `bytes ${start}-${sfarsit}/${st.size}`;
  }
  antete['Content-Length'] = String(sfarsit - start + 1);
  if (cerere.method === 'HEAD' || st.size === 0) return new Response(null, { status: cod, headers: antete });
  return new Response(Readable.toWeb(fs.createReadStream(absolut, { start, end: sfarsit })), { status: cod, headers: antete });
}

function deschide() {
  const fereastra = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#000000',
    title: 'Fangs&Honor',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      // Muzica meniului pornește singură, fără să aștepte primul clic (pe site, browserul nu o lasă)
      autoplayPolicy: 'no-user-gesture-required',
      spellcheck: false,
      devTools: false,
    },
  });
  fereastra.once('ready-to-show', () => {
    fereastra.maximize();
    fereastra.show();
  });
  // Jocul nu deschide alte pagini; orice link spre afară rămâne închis
  fereastra.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  fereastra.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${SCHEMA}://${GAZDA}/`)) e.preventDefault();
  });
  fereastra.loadURL(`${SCHEMA}://${GAZDA}/index.html`);
  return fereastra;
}

app.on('second-instance', () => {
  const f = BrowserWindow.getAllWindows()[0];
  if (f) {
    if (f.isMinimized()) f.restore();
    f.focus();
  }
});

app.whenReady().then(() => {
  // Fără meniul ferestrei: Ctrl+R (reîncărcare) și uneltele de programator nu au ce căuta într-un joc
  Menu.setApplicationMenu(null);
  protocol.handle(SCHEMA, raspunde);
  deschide();
});

app.on('window-all-closed', () => app.quit());
