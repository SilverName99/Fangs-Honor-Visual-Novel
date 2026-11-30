// Serverul editorului: servește jocul și editorul, primește imagini, salvează aranjarea și o trimite pe GitHub.
// Fără dependențe externe, ca instalarea pe VPS să fie doar „npm ci” pentru Vite.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(process.env.APP_DIR || fileURLToPath(new URL('..', import.meta.url)));
const ASSETS = path.resolve(process.env.ASSETS_DIR || path.join(APP, 'assets'));
// Imaginile șterse ajung aici, nu dispar: o ștergere din greșeală se poate repara de pe VPS
const COS = path.join(path.dirname(ASSETS), 'cos');
const DIST = path.join(APP, 'dist');
const DATA = path.join(APP, 'data');
const PORT = Number(process.env.PORT) || 3217;
const HOST = process.env.HOST || '127.0.0.1';
const GIT_SYNC = process.env.GIT_SYNC === '1';

const CATEGORII = ['map', 'map/piese', 'locations', 'events', 'portraits', 'sprites', 'combat', 'items', 'ui'];
// Sunetele (MP3) stau lângă imagini, în assets/sunete/, și se încarcă din aceeași galerie
const CATEGORII_SUNET = ['sunete/ambianta', 'sunete/efecte', 'sunete/muzica'];
const NUME_IMAGINE = /^[a-z0-9]+(?:_[a-z0-9]+)*\.png$/;
const NUME_SUNET = /^[a-z0-9]+(?:_[a-z0-9]+)*\.mp3$/;
// Filmulețele din vise (decis de autor): MP4, doar la evenimente, lângă imaginile visului
const NUME_VIDEO = /^[a-z0-9]+(?:_[a-z0-9]+)*\.mp4$/;
const ID_SCENA = /^[a-z0-9_]+(?:\.[a-z0-9_]+)?$/;
const MAX_IMAGINE = 40 * 1024 * 1024;
// Un filmuleț e mai mare decât o imagine; nginx primește până la 50 MB (client_max_body_size)
const MAX_VIDEO = 48 * 1024 * 1024;
const SEMNATURA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const TIPURI = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// ---------- utilitare ----------

function trimite(res, cod, corp, tip = 'application/json; charset=utf-8') {
  res.writeHead(cod, { 'Content-Type': tip, 'Cache-Control': 'no-store' });
  res.end(typeof corp === 'string' || Buffer.isBuffer(corp) ? corp : JSON.stringify(corp));
}

function eroare(res, cod, mesaj) {
  trimite(res, cod, { eroare: mesaj });
}

function citesteCorp(req, limita) {
  return new Promise((rezolva, respinge) => {
    const bucati = [];
    let marime = 0;
    req.on('data', (b) => {
      marime += b.length;
      if (marime > limita) {
        respinge(new Error('Fișierul e prea mare.'));
        req.destroy();
      } else bucati.push(b);
    });
    req.on('end', () => rezolva(Buffer.concat(bucati)));
    req.on('error', respinge);
  });
}

function ruleaza(comanda, argumente, optiuni = {}) {
  return new Promise((rezolva) => {
    const p = spawn(comanda, argumente, { cwd: APP, ...optiuni });
    let iesire = '';
    p.stdout?.on('data', (d) => (iesire += d));
    p.stderr?.on('data', (d) => (iesire += d));
    p.on('error', (e) => rezolva({ cod: -1, iesire: iesire + e.message }));
    p.on('close', (cod) => rezolva({ cod, iesire }));
  });
}

async function ruleazaSauArunca(comanda, argumente, jurnal) {
  jurnal.push(`$ ${comanda} ${argumente.join(' ')}`);
  const r = await ruleaza(comanda, argumente);
  jurnal.push(r.iesire.trim());
  if (r.cod !== 0) throw new Error(`${comanda} ${argumente[0]} a eșuat (cod ${r.cod})`);
  return r.iesire;
}

// Calea cerută trebuie să rămână în folderul de imagini, într-o categorie cunoscută (fără ../ și alte trucuri)
function caleImagine(relativ) {
  const curat = decodeURIComponent(relativ);
  const categorie = path.posix.dirname(curat);
  const nume = path.posix.basename(curat);
  const sunet = CATEGORII_SUNET.includes(categorie);
  const video = nume.endsWith('.mp4');
  if (!sunet && !CATEGORII.includes(categorie)) return { eroare: `Categorie necunoscută: ${categorie}` };
  if (video && categorie !== 'events') return { eroare: 'Filmulețele (MP4) merg doar la evenimente.' };
  if (sunet ? !NUME_SUNET.test(nume) : video ? !NUME_VIDEO.test(nume) : !NUME_IMAGINE.test(nume))
    return { eroare: `Nume invalid: ${nume} (doar litere mici, cifre și _, terminat în ${sunet ? '.mp3' : video ? '.mp4' : '.png'})` };
  const absolut = path.join(ASSETS, categorie, nume);
  if (!absolut.startsWith(ASSETS + path.sep)) return { eroare: 'Cale invalidă.' };
  return { absolut, relativ: `${categorie}/${nume}`, sunet, video };
}

async function listeazaImagini(dir = ASSETS, prefix = '') {
  let intrari;
  try {
    intrari = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const rezultat = [];
  for (const i of intrari) {
    if (i.name.startsWith('.')) continue;
    const rel = prefix ? `${prefix}/${i.name}` : i.name;
    if (i.isDirectory()) rezultat.push(...(await listeazaImagini(path.join(dir, i.name), rel)));
    else if (i.name.endsWith('.png') || i.name.endsWith('.mp3') || i.name.endsWith('.mp4')) {
      const st = await fsp.stat(path.join(dir, i.name));
      rezultat.push({ cale: rel, marime: st.size, modificat: st.mtimeMs });
    }
  }
  return rezultat;
}

async function citesteDate() {
  const date = { aranjare: {} };
  for (const f of await fsp.readdir(DATA)) {
    if (f.endsWith('.json')) date[f.slice(0, -5)] = JSON.parse(await fsp.readFile(path.join(DATA, f), 'utf8'));
  }
  const dirAranjare = path.join(DATA, 'aranjare');
  for (const f of await fsp.readdir(dirAranjare).catch(() => [])) {
    if (f.endsWith('.json')) date.aranjare[f.slice(0, -5)] = JSON.parse(await fsp.readFile(path.join(dirAranjare, f), 'utf8'));
  }
  return date;
}

// ---------- build și sincronizare cu GitHub ----------

// O singură operație grea odată (build, git), altfel două salvări rapide s-ar călca pe picioare
let coada = Promise.resolve();
function inCoada(fn) {
  const rezultat = coada.then(fn, fn);
  coada = rezultat.catch(() => {});
  return rezultat;
}

const sincronizare = { stare: GIT_SYNC ? 'ok' : 'oprita', mesaj: GIT_SYNC ? '' : 'Sincronizarea cu GitHub e oprită (mod local).', la: Date.now() };

async function construieste(jurnal) {
  // Build-ul se face alături și apoi se mută peste, ca jocul să nu dispară cât timp se compilează
  const nou = path.join(APP, '.dist-nou');
  await ruleazaSauArunca(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', nou, '--emptyOutDir'], jurnal);
  await fsp.rm(DIST, { recursive: true, force: true });
  await fsp.rename(nou, DIST);
}

async function trimitePeGitHub(jurnal) {
  await ruleazaSauArunca('git', ['add', 'data/aranjare'], jurnal);
  const diferente = await ruleaza('git', ['diff', '--cached', '--quiet']);
  if (diferente.cod !== 0) {
    await ruleazaSauArunca('git', ['commit', '-m', 'Editor: aranjare actualizată'], jurnal);
  }
  await ruleazaSauArunca('git', ['pull', '--rebase', 'origin', 'main'], jurnal);
  await ruleazaSauArunca('git', ['push', 'origin', 'HEAD:main'], jurnal);
}

let temporizatorSincronizare;
function programeazaSincronizare() {
  sincronizare.stare = 'in_curs';
  sincronizare.mesaj = 'Se actualizează jocul...';
  // Așteaptă puțin: mai multe salvări una după alta devin un singur build și un singur commit
  clearTimeout(temporizatorSincronizare);
  temporizatorSincronizare = setTimeout(() => {
    inCoada(async () => {
      const jurnal = [];
      try {
        await construieste(jurnal);
        if (GIT_SYNC) await trimitePeGitHub(jurnal);
        Object.assign(sincronizare, { stare: GIT_SYNC ? 'ok' : 'oprita', mesaj: GIT_SYNC ? 'Salvat și trimis pe GitHub.' : 'Jocul e actualizat (fără GitHub, mod local).', la: Date.now() });
      } catch (e) {
        Object.assign(sincronizare, { stare: 'eroare', mesaj: `${e.message}\n\n${jurnal.join('\n')}`, la: Date.now() });
      }
    });
  }, 3000);
}

// Pachetele (node_modules) se potrivesc cu package-lock.json? Amprenta lock-ului cu care s-a făcut ultimul „npm ci”
// stă într-un fișier din node_modules. Se verifică de fiecare dată, nu doar când „Actualizează jocul” a adus el însuși
// un package.json nou: și salvările din editor fac „git pull” și pot aduce unul pe nesimțite (așa a lipsit „resedit”)
const SEMN_PACHETE = path.join(APP, 'node_modules', '.amprenta-lock');
async function asiguraPachetele(jurnal) {
  if (!GIT_SYNC) return; // local, pachetele le instalează cine lucrează la cod
  const amprenta = crypto.createHash('sha256').update(await fsp.readFile(path.join(APP, 'package-lock.json'))).digest('hex');
  const avem = await fsp.readFile(SEMN_PACHETE, 'utf8').catch(() => '');
  if (avem.trim() === amprenta) return;
  await ruleazaSauArunca('npm', ['ci', '--no-audit', '--no-fund'], jurnal);
  await fsp.writeFile(SEMN_PACHETE, amprenta + '\n');
}

// Codul serverului cu care a pornit procesul (arborele din git al folderului server/): tot din cauza salvărilor din
// editor, care pot aduce cod nou, repornirea se hotărăște comparând cu el, nu doar cu ce a adus „Actualizează jocul”
let serverLaPornire = null;
if (GIT_SYNC) ruleaza('git', ['rev-parse', 'HEAD:server']).then((r) => (serverLaPornire = r.cod === 0 ? r.iesire.trim() : null));

async function actualizeazaJocul() {
  const jurnal = [];
  let reporneste = false;
  if (GIT_SYNC) {
    const inainte = (await ruleazaSauArunca('git', ['rev-parse', 'HEAD'], jurnal)).trim();
    await ruleazaSauArunca('git', ['pull', '--rebase', 'origin', 'main'], jurnal);
    const dupa = (await ruleazaSauArunca('git', ['rev-parse', 'HEAD'], jurnal)).trim();
    if (inainte === dupa) jurnal.push('Nu e cod nou pe GitHub.');
    await asiguraPachetele(jurnal);
    const serverAcum = (await ruleaza('git', ['rev-parse', 'HEAD:server'])).iesire.trim();
    if (serverLaPornire) reporneste = serverAcum !== serverLaPornire;
    else if (inainte !== dupa) {
      const schimbate = (await ruleazaSauArunca('git', ['diff', '--name-only', inainte, dupa], jurnal)).split('\n');
      reporneste = schimbate.some((f) => f.startsWith('server/'));
    }
  }
  await construieste(jurnal);
  jurnal.push(reporneste ? 'Serverul s-a schimbat: repornește singur în câteva secunde.' : 'Gata.');
  return { jurnal: jurnal.filter(Boolean).join('\n'), reporneste };
}

// ---------- versiunea .exe ----------

// Pachetul de Windows (Electron) se face aici, pe VPS, unde stau imaginile, într-un proces separat (tools/exe/fa_exe.mjs):
// durează câteva minute, deci editorul doar îl pornește și apoi întreabă cât a ajuns. Ca proces separat, folosește
// mereu ultima variantă a scriptului, chiar dacă serverul n-a fost repornit după „Actualizează jocul”
const EXE = path.join(path.dirname(ASSETS), 'exe');
const ARHIVA_EXE = path.join(EXE, 'fangs-honor-windows.zip');
const exe = { stare: 'nimic', pas: '', procent: 0, mesaj: '', info: null };
try {
  if (fs.existsSync(ARHIVA_EXE)) Object.assign(exe, { stare: 'gata', info: JSON.parse(fs.readFileSync(path.join(EXE, 'info.json'), 'utf8')) });
} catch {}

async function pornesteExe() {
  if (exe.stare === 'in_curs') return;
  Object.assign(exe, { stare: 'in_curs', pas: 'Pornește...', procent: 0, mesaj: '' });
  // Întâi pachetele de care are nevoie scriptul (resedit, pentru iconiță), dacă lipsesc: în coadă, ca să nu se
  // calce cu un build
  const jurnal = [];
  try {
    await inCoada(async () => {
      const lipsesc = GIT_SYNC && (await fsp.readFile(SEMN_PACHETE, 'utf8').catch(() => '')) === '';
      if (lipsesc) Object.assign(exe, { pas: 'Se instalează pachetele...' });
      await asiguraPachetele(jurnal);
    });
  } catch (e) {
    return Object.assign(exe, { stare: 'eroare', mesaj: `${e.message}\n\n${jurnal.join('\n')}`.slice(-4000) });
  }
  const p = spawn(process.execPath, ['tools/exe/fa_exe.mjs', '--assets', ASSETS, '--iesire', EXE], { cwd: APP });
  let rest = '';
  let erori = '';
  p.stdout.on('data', (d) => {
    rest += d;
    const randuri = rest.split('\n');
    rest = randuri.pop();
    for (const r of randuri) {
      if (!r.startsWith('@@')) continue;
      try {
        const m = JSON.parse(r.slice(2));
        if (m.gata) Object.assign(exe, { info: m.info });
        else Object.assign(exe, { pas: m.pas, procent: m.procent });
      } catch {}
    }
  });
  p.stderr.on('data', (d) => (erori = (erori + d).slice(-4000)));
  p.on('error', (e) => Object.assign(exe, { stare: 'eroare', mesaj: e.message }));
  p.on('close', (cod) => {
    if (cod === 0) Object.assign(exe, { stare: 'gata', pas: 'Gata.', procent: 100 });
    else Object.assign(exe, { stare: 'eroare', mesaj: erori.trim() || `Scriptul s-a oprit (cod ${cod}).` });
  });
}

// ---------- fișiere statice ----------

async function servesteFisier(req, res, absolut, cacheLung = false, alteAntete = {}) {
  let st;
  try {
    st = await fsp.stat(absolut);
    if (!st.isFile()) throw new Error();
  } catch {
    return trimite(res, 404, 'Nu există.', 'text/plain; charset=utf-8');
  }
  const modificat = st.mtime.toUTCString();
  const antete = {
    'Content-Type': TIPURI[path.extname(absolut)] || 'application/octet-stream',
    'Last-Modified': modificat,
    // Imaginile se pot înlocui oricând din galerie, deci browserul trebuie să verifice de fiecare dată
    'Cache-Control': cacheLung ? 'public, max-age=31536000, immutable' : 'no-cache',
    ...alteAntete,
  };
  if (!cacheLung && req.headers['if-modified-since'] === modificat) {
    res.writeHead(304, antete);
    return res.end();
  }
  // Bucăți dintr-un fișier (Range): browserul le cere la sunete, ca să le poată derula și repeta
  const bucata = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (bucata && (bucata[1] || bucata[2])) {
    let start = bucata[1] ? Number(bucata[1]) : Math.max(0, st.size - Number(bucata[2]));
    let sfarsit = bucata[1] && bucata[2] ? Number(bucata[2]) : st.size - 1;
    sfarsit = Math.min(sfarsit, st.size - 1);
    if (start > sfarsit) {
      res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
      return res.end();
    }
    res.writeHead(206, { ...antete, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${sfarsit}/${st.size}`, 'Content-Length': sfarsit - start + 1 });
    return fs.createReadStream(absolut, { start, end: sfarsit }).pipe(res);
  }
  res.writeHead(200, { ...antete, 'Accept-Ranges': 'bytes', 'Content-Length': st.size });
  fs.createReadStream(absolut).pipe(res);
}

// ---------- rute ----------

async function api(req, res, ruta) {
  const metoda = req.method;

  if (metoda === 'GET' && ruta === 'date') return trimite(res, 200, await citesteDate());

  if (metoda === 'GET' && ruta === 'imagini') return trimite(res, 200, await listeazaImagini());

  if (ruta.startsWith('imagini/') && (metoda === 'PUT' || metoda === 'DELETE')) {
    const c = caleImagine(ruta.slice('imagini/'.length));
    if (c.eroare) return eroare(res, 400, c.eroare);
    if (metoda === 'DELETE') {
      await fsp.mkdir(COS, { recursive: true });
      await fsp.rename(c.absolut, path.join(COS, `${Date.now()}_${c.relativ.replaceAll('/', '__')}`)).catch(() => {});
      return trimite(res, 200, { ok: true });
    }
    let corp;
    try {
      corp = await citesteCorp(req, c.video ? MAX_VIDEO : MAX_IMAGINE);
    } catch (e) {
      return eroare(res, 413, `${e.message} (cel mult ${c.video ? 48 : 40} MB)`);
    }
    // Un MP3 începe cu eticheta „ID3” sau direct cu un cadru audio (0xFF 0xE.); un MP4 are „ftyp” la octetul 4;
    // un PNG are semnătura lui
    const eMp3 = corp.subarray(0, 3).toString('latin1') === 'ID3' || (corp[0] === 0xff && (corp[1] & 0xe0) === 0xe0);
    const eMp4 = corp.subarray(4, 8).toString('latin1') === 'ftyp';
    if (c.sunet ? !eMp3 : c.video ? !eMp4 : !corp.subarray(0, 8).equals(SEMNATURA_PNG))
      return eroare(res, 400, c.sunet ? 'Fișierul nu e un MP3 adevărat.' : c.video ? 'Fișierul nu e un MP4 adevărat.' : 'Fișierul nu e un PNG adevărat.');
    await fsp.mkdir(path.dirname(c.absolut), { recursive: true });
    // O imagine înlocuită nu se pierde: varianta veche merge în coș, ca la ștergere
    if (fs.existsSync(c.absolut)) {
      await fsp.mkdir(COS, { recursive: true });
      await fsp.copyFile(c.absolut, path.join(COS, `${Date.now()}_${c.relativ.replaceAll('/', '__')}`)).catch(() => {});
    }
    const temporar = `${c.absolut}.incarcare`;
    await fsp.writeFile(temporar, corp);
    await fsp.rename(temporar, c.absolut);
    return trimite(res, 200, { ok: true, cale: c.relativ });
  }

  if (metoda === 'PUT' && ruta.startsWith('aranjare/')) {
    const id = ruta.slice('aranjare/'.length);
    if (!ID_SCENA.test(id)) return eroare(res, 400, 'Id de scenă invalid.');
    let continut;
    try {
      continut = JSON.parse((await citesteCorp(req, 2 * 1024 * 1024)).toString('utf8'));
    } catch {
      return eroare(res, 400, 'JSON invalid.');
    }
    if (typeof continut !== 'object' || continut === null || Array.isArray(continut)) return eroare(res, 400, 'Aranjarea trebuie să fie un obiect.');
    await fsp.mkdir(path.join(DATA, 'aranjare'), { recursive: true });
    // Perechile de coordonate stau pe un rând, ca fișierul să fie ușor de citit și diff-urile mici
    const text = JSON.stringify(continut, null, 2).replace(/\[\s+(-?[\d.e-]+),\s+(-?[\d.e-]+)\s+\]/g, '[$1, $2]');
    await fsp.writeFile(path.join(DATA, 'aranjare', `${id}.json`), text + '\n');
    programeazaSincronizare();
    return trimite(res, 200, { ok: true });
  }

  if (metoda === 'GET' && ruta === 'stare') return trimite(res, 200, { sincronizare });

  if (metoda === 'POST' && ruta === 'actualizeaza') {
    try {
      const r = await inCoada(actualizeazaJocul);
      trimite(res, 200, { ok: true, jurnal: r.jurnal });
      // systemd îl repornește imediat (Restart=always), cu codul nou
      if (r.reporneste) setTimeout(() => process.exit(0), 500);
    } catch (e) {
      trimite(res, 500, { ok: false, eroare: e.message });
    }
    return;
  }

  if (ruta === 'exe' && metoda === 'GET') return trimite(res, 200, exe);
  if (ruta === 'exe' && metoda === 'POST') {
    pornesteExe();
    return trimite(res, 200, exe);
  }
  if (ruta === 'exe/descarca' && metoda === 'GET') {
    if (exe.stare === 'in_curs') return eroare(res, 409, 'Versiunea .exe încă se face.');
    const zi = new Date(exe.info?.la || Date.now()).toISOString().slice(0, 10);
    return servesteFisier(req, res, ARHIVA_EXE, false, { 'Content-Disposition': `attachment; filename="fangs-honor-windows-${zi}.zip"`, 'Cache-Control': 'no-store' });
  }

  if (metoda === 'GET' && ruta === 'backup') {
    const radacina = path.dirname(ASSETS);
    const elemente = [path.relative(radacina, ASSETS), path.relative(radacina, DATA)].filter((p) => fs.existsSync(path.join(radacina, p)));
    const zi = new Date().toISOString().slice(0, 10);
    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="fangs-vn-backup-${zi}.zip"`,
      'Cache-Control': 'no-store',
    });
    const zip = spawn('zip', ['-r', '-q', '-', ...elemente], { cwd: radacina });
    zip.stdout.pipe(res);
    zip.on('error', () => res.end());
    return;
  }

  eroare(res, 404, 'Rută necunoscută.');
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const cale = decodeURIComponent(url.pathname);

    if (cale.startsWith('/api/')) return await api(req, res, url.pathname.slice('/api/'.length));

    if (cale.startsWith('/assets/')) {
      const absolut = path.join(ASSETS, cale.slice('/assets/'.length));
      if (!absolut.startsWith(ASSETS + path.sep)) return eroare(res, 400, 'Cale invalidă.');
      return await servesteFisier(req, res, absolut);
    }

    const relativ = cale === '/' ? 'index.html' : cale.slice(1);
    const absolut = path.join(DIST, relativ);
    if (!absolut.startsWith(DIST + path.sep)) return eroare(res, 400, 'Cale invalidă.');
    return await servesteFisier(req, res, absolut, relativ.startsWith('build/'));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) eroare(res, 500, e.message);
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Server pe http://${HOST}:${PORT} (imagini: ${ASSETS}, GitHub: ${GIT_SYNC ? 'da' : 'nu'})`);
});
