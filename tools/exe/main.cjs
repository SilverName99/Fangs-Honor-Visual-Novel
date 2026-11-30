// Versiunea .exe (Electron): pornește jocul dintr-un folder de lângă el, fără internet.
// Jocul nu se deschide prin file://, ci printr-un protocol al lui („joc://”): sub file://, Chromium blochează
// modulele JS, citirea fișierelor (filmulețele, verificarea sunetelor) și filtrul sunetului „înfundat”.
// Cu un protocol „standard” și „sigur”, jocul merge exact ca pe site, iar salvarea din localStorage rămâne
// pe calculator, în %APPDATA%\Fangs&Honor - Recuperarea satului (după productName), de la o pornire la alta
// (și după o versiune nouă a jocului).
const { app, BrowserWindow, protocol, Menu, ipcMain, shell } = require('electron');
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

// Salvările (cerut de autor): în folderul „Salvări” de lângă joc, fără ferestre de ales locul; o salvare nouă
// nu scrie peste alta, iar ștergerea le duce în Coșul de gunoi, nu le pierde. Dacă lângă joc nu se poate scrie
// (jocul pus în Program Files, de exemplu), merg în Documente
function dosarSalvari() {
  const langaJoc = path.join(path.dirname(process.execPath), 'Salvări');
  try {
    fs.mkdirSync(langaJoc, { recursive: true });
    fs.accessSync(langaJoc, fs.constants.W_OK);
    return langaJoc;
  } catch {
    const rezerva = path.join(app.getPath('documents'), 'Fangs&Honor - Salvări');
    fs.mkdirSync(rezerva, { recursive: true });
    return rezerva;
  }
}
// Doar un nume de fișier din folder (fără căi), ca jocul să nu poată atinge altceva de pe disc
const numeBun = (nume) => typeof nume === 'string' && nume === path.basename(nume) && nume.endsWith('.json') && !nume.startsWith('.');
const dinJoc = (e) => (e.senderFrame?.url || '').startsWith(`${SCHEMA}://${GAZDA}/`);

function salvari() {
  ipcMain.handle('salvari:scrie', (e, text, eticheta) => {
    if (!dinJoc(e) || typeof text !== 'string') throw new Error('Cerere respinsă.');
    const dosar = dosarSalvari();
    const curat = String(eticheta || 'Salvare').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').trim().slice(0, 100) || 'Salvare';
    let nume = `${curat}.json`;
    for (let i = 2; fs.existsSync(path.join(dosar, nume)); i++) nume = `${curat} (${i}).json`;
    const temporar = path.join(dosar, `.${nume}.tmp`);
    fs.writeFileSync(temporar, text);
    fs.renameSync(temporar, path.join(dosar, nume));
    return nume;
  });
  ipcMain.handle('salvari:lista', (e) => {
    if (!dinJoc(e)) throw new Error('Cerere respinsă.');
    const dosar = dosarSalvari();
    const lista = [];
    for (const nume of fs.readdirSync(dosar)) {
      if (!numeBun(nume)) continue;
      const cale = path.join(dosar, nume);
      try {
        const st = fs.statSync(cale);
        if (!st.isFile()) continue;
        // Din salvare, doar ce arată lista: ziua, ora și locul (restul îl citește jocul când o alegi)
        const s = JSON.parse(fs.readFileSync(cale, 'utf8'));
        lista.push({ nume, la: st.mtimeMs, minute: s.minute, scena: s.scena, versiune: s.versiuneSalvare });
      } catch {
        lista.push({ nume, la: 0, stricata: true });
      }
    }
    return lista.sort((a, b) => b.la - a.la);
  });
  ipcMain.handle('salvari:citeste', (e, nume) => {
    if (!dinJoc(e) || !numeBun(nume)) throw new Error('Cerere respinsă.');
    return fs.readFileSync(path.join(dosarSalvari(), nume), 'utf8');
  });
  ipcMain.handle('salvari:sterge', async (e, nume) => {
    if (!dinJoc(e) || !numeBun(nume)) throw new Error('Cerere respinsă.');
    await shell.trashItem(path.join(dosarSalvari(), nume));
    return true;
  });
  ipcMain.handle('salvari:deschide', (e) => {
    if (!dinJoc(e)) throw new Error('Cerere respinsă.');
    return shell.openPath(dosarSalvari());
  });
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
    // Iconița jocului (din galerie, la împachetare); fără ea, cea a lui .exe
    ...(fs.existsSync(path.join(__dirname, 'iconita.png')) ? { icon: path.join(__dirname, 'iconita.png') } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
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
  salvari();
  deschide();
});

app.on('window-all-closed', () => app.quit());
