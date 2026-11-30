// Face versiunea .exe pentru Windows (Electron), pe VPS, acolo unde stau imaginile.
// Pornit de server (butonul „Fă versiunea .exe” din editor) sau de mână:
//   node tools/exe/fa_exe.mjs --assets /cale/assets --iesire /cale/exe
// Iese un .zip cu folderul „Fangs&Honor - Recuperarea satului”: în el, „Fangs&Honor.exe” pornește jocul, fără internet.
// Fără dependențe npm: Electron se descarcă o singură dată (curl), cu suma lui de control verificată,
// imaginile PNG devin WebP (cwebp, dacă e instalat) ca pachetul să fie de câteva ori mai mic, iar arhiva o face „zip”.
// Ce se scrie pe ecran cu „@@” în față e starea, citită de server.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ELECTRON = '38.2.2';
const NUME = 'Fangs&Honor';
// Folderul din arhivă are un nume care nu se poate confunda (cerut de autor, după ce „Fangs&Honor” pus pe desktop s-a
// amestecat cu alt folder al lui, cu același nume)
const FOLDER = 'Fangs&Honor - Recuperarea satului';
const ARHIVA = 'fangs-honor-windows.zip';
const APP = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const ZIP_ELECTRON = `electron-v${ELECTRON}-win32-x64.zip`;
const URL_ELECTRON = `https://github.com/electron/electron/releases/download/v${ELECTRON}`;

const stare = (obiect) => console.log(`@@${JSON.stringify(obiect)}`);
const pas = (text, procent) => stare({ pas: text, procent: Math.round(procent) });

function ruleaza(comanda, argumente, optiuni = {}) {
  return new Promise((rezolva) => {
    const p = spawn(comanda, argumente, { stdio: ['ignore', 'pipe', 'pipe'], ...optiuni });
    let iesire = '';
    p.stdout.on('data', (d) => (iesire += d));
    p.stderr.on('data', (d) => (iesire += d));
    p.on('error', (e) => rezolva({ cod: -1, iesire: e.message }));
    p.on('close', (cod) => rezolva({ cod, iesire }));
  });
}
async function sigur(comanda, argumente, optiuni) {
  const r = await ruleaza(comanda, argumente, optiuni);
  if (r.cod !== 0) throw new Error(`${comanda} ${argumente.slice(0, 3).join(' ')}... a eșuat:\n${r.iesire.slice(-2000)}`);
  return r.iesire;
}
const exista = async (comanda) => (await ruleaza('sh', ['-c', `command -v ${comanda}`])).cod === 0;
// Pe VPS rulează și alte site-uri (nu au voie să sufere): munca grea merge cu prioritate mică
let cuNice = false;
const greu = (comanda, argumente, optiuni) => (cuNice ? sigur('nice', ['-n', '15', comanda, ...argumente], optiuni) : sigur(comanda, argumente, optiuni));

async function sha256(fisier) {
  const h = crypto.createHash('sha256');
  for await (const bucata of fs.createReadStream(fisier)) h.update(bucata);
  return h.digest('hex');
}

// Electron se descarcă o singură dată și rămâne în cache; suma de control vine din aceeași versiune, de pe GitHub
async function electron(cache) {
  const zip = path.join(cache, ZIP_ELECTRON);
  const sume = await sigur('curl', ['-fsSL', '--retry', '3', `${URL_ELECTRON}/SHASUMS256.txt`]);
  const asteptat = sume.split('\n').find((r) => r.trim().endsWith(ZIP_ELECTRON))?.split(/\s+/)[0];
  if (!asteptat) throw new Error(`Nu găsesc suma de control pentru ${ZIP_ELECTRON}.`);
  if (fs.existsSync(zip) && (await sha256(zip)) === asteptat) return zip;
  const partial = `${zip}.part`;
  await fsp.rm(partial, { force: true });
  const urmareste = setInterval(() => {
    const mb = fs.existsSync(partial) ? fs.statSync(partial).size / 1048576 : 0;
    pas(`Se descarcă Electron, o singură dată (${mb.toFixed(0)} MB din ~140)...`, 5 + Math.min(10, mb / 14));
  }, 1500);
  try {
    await sigur('curl', ['-fsSL', '--retry', '3', '-o', partial, `${URL_ELECTRON}/${ZIP_ELECTRON}`]);
  } finally {
    clearInterval(urmareste);
  }
  if ((await sha256(partial)) !== asteptat) {
    await fsp.rm(partial, { force: true });
    throw new Error('Electron descărcat nu are suma de control corectă (descărcare stricată). Mai încearcă o dată.');
  }
  await fsp.rename(partial, zip);
  return zip;
}

async function dezarhiveaza(zip, unde) {
  await fsp.mkdir(unde, { recursive: true });
  if (await exista('unzip')) await sigur('unzip', ['-q', '-o', zip, '-d', unde]);
  else await sigur('python3', ['-m', 'zipfile', '-e', zip, unde]);
}

async function* fisiere(dir, prefix = '') {
  let intrari = [];
  try {
    intrari = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of intrari) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory()) yield* fisiere(path.join(dir, e.name), rel);
    // „.incarcare” = o imagine încă pe drum, din galerie
    else if (e.isFile() && !e.name.endsWith('.incarcare') && !e.name.endsWith('.part')) yield rel;
  }
}

// Fișierele din pachet sunt legături spre cele de pe disc (nu copii), ca pachetul să nu dubleze imaginile pe VPS
async function leaga(sursa, tinta) {
  await fsp.mkdir(path.dirname(tinta), { recursive: true });
  try {
    await fsp.link(sursa, tinta);
  } catch {
    await fsp.copyFile(sursa, tinta);
  }
}

async function cuCoada(elemente, cateDeodata, fn) {
  let i = 0;
  await Promise.all(
    Array.from({ length: cateDeodata }, async () => {
      while (i < elemente.length) await fn(elemente[i++]);
    }),
  );
}

// Iconița jocului (cerut de autor): PNG-ul din galerie, pătrat, devine un .ico cu mărimile pe care le cere Windows
// (de la 16 la 256 px), micșorat cu cwebp și întors în PNG cu dwebp (amândouă din pachetul „webp”)
const ICONITA = 'ui/ui_icon_joc.png';
const MARIMI_ICO = [256, 128, 64, 48, 32, 24, 16];
async function faIco(sursa, lucru) {
  const imagini = [];
  for (const m of MARIMI_ICO) {
    const webp = path.join(lucru, `ico_${m}.webp`);
    const png = path.join(lucru, `ico_${m}.png`);
    await sigur('cwebp', ['-quiet', '-lossless', '-resize', String(m), String(m), sursa, '-o', webp]);
    await sigur('dwebp', ['-quiet', webp, '-o', png]);
    imagini.push([m, await fsp.readFile(png)]);
  }
  // Un .ico cu imagini PNG înăuntru: antetul, câte o intrare de 16 octeți pe mărime, apoi imaginile
  const antet = Buffer.alloc(6 + 16 * imagini.length);
  antet.writeUInt16LE(0, 0);
  antet.writeUInt16LE(1, 2);
  antet.writeUInt16LE(imagini.length, 4);
  let pozitie = antet.length;
  imagini.forEach(([m, b], i) => {
    const o = 6 + 16 * i;
    antet.writeUInt8(m >= 256 ? 0 : m, o);
    antet.writeUInt8(m >= 256 ? 0 : m, o + 1);
    antet.writeUInt16LE(1, o + 4);
    antet.writeUInt16LE(32, o + 6);
    antet.writeUInt32LE(b.length, o + 8);
    antet.writeUInt32LE(pozitie, o + 12);
    pozitie += b.length;
  });
  return { ico: Buffer.concat([antet, ...imagini.map((x) => x[1])]), png256: imagini[0][1] };
}

// În .exe, în locul celor ale lui Electron: iconița jocului și numele lui (în Task Manager și la „Proprietăți”).
// Cu „resedit”, în JavaScript, fără unelte de Windows (la fel face și @electron/packager)
async function pregatesteExe(exe, ico, versiune) {
  const ResEdit = await import('resedit');
  const executabil = ResEdit.NtExecutable.from(await fsp.readFile(exe), { ignoreCert: true });
  const resurse = ResEdit.NtExecutableResource.from(executabil);
  if (ico) {
    const imagini = ResEdit.Data.IconFile.from(ico).icons.map((i) => i.data);
    const grupuri = ResEdit.Resource.IconGroupEntry.fromEntries(resurse.entries);
    for (const g of grupuri.length ? grupuri : [{ id: 1, lang: 1033 }]) ResEdit.Resource.IconGroupEntry.replaceIconsForResource(resurse.entries, g.id, g.lang, imagini);
  }
  const info = ResEdit.Resource.VersionInfo.fromEntries(resurse.entries)[0];
  if (info) {
    const [a = 0, b = 0, c = 0] = versiune.split('.').map(Number);
    for (const limba of info.getAllLanguagesForStringValues())
      info.setStringValues(limba, {
        ProductName: NUME,
        FileDescription: `${NUME}: Recuperarea satului`,
        CompanyName: NUME,
        InternalName: NUME,
        OriginalFilename: `${NUME}.exe`,
        ProductVersion: versiune,
        FileVersion: versiune,
        LegalCopyright: '',
      });
    info.setProductVersion(a, b, c, 0);
    info.setFileVersion(a, b, c, 0);
    info.outputToResourceEntries(resurse.entries);
  }
  resurse.outputResource(executabil);
  await fsp.writeFile(exe, Buffer.from(executabil.generate()));
}

export async function faExe({ assets, iesire }) {
  cuNice = await exista('nice');
  const lucru = path.join(iesire, 'lucru');
  const cache = path.join(iesire, 'cache');
  const folder = path.join(lucru, FOLDER);
  const aplicatie = path.join(folder, 'resources', 'app');
  const joc = path.join(aplicatie, 'joc');
  await fsp.rm(lucru, { recursive: true, force: true });
  await fsp.mkdir(cache, { recursive: true });

  pas('Se pregătește Electron...', 2);
  const zipElectron = await electron(cache);
  pas('Se despachetează Electron...', 16);
  await dezarhiveaza(zipElectron, folder);
  await fsp.rename(path.join(folder, 'electron.exe'), path.join(folder, `${NUME}.exe`));
  // Fără aplicația de întâmpinare a lui Electron: pornește direct jocul din resources/app
  await fsp.rm(path.join(folder, 'resources', 'default_app.asar'), { force: true });

  pas('Se face build-ul jocului...', 20);
  await fsp.mkdir(aplicatie, { recursive: true });
  await greu(process.execPath, [path.join(APP, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', joc, '--emptyOutDir'], { cwd: APP });
  // Editorul nu are ce căuta în .exe (n-are server cu care să vorbească)
  await fsp.rm(path.join(joc, 'editor.html'), { force: true });
  await fsp.copyFile(path.join(APP, 'tools/exe/main.cjs'), path.join(aplicatie, 'main.cjs'));
  await fsp.copyFile(path.join(APP, 'tools/exe/preload.cjs'), path.join(aplicatie, 'preload.cjs'));
  const versiune = JSON.parse(await fsp.readFile(path.join(APP, 'package.json'), 'utf8')).version || '0.1.0';
  // Iconița, dacă e în galerie și se poate micșora; fără ea, .exe-ul rămâne cu cea a lui Electron
  let ico = null;
  const sursaIco = path.join(assets, ICONITA);
  if (fs.existsSync(sursaIco)) {
    if ((await exista('cwebp')) && (await exista('dwebp'))) {
      pas('Se pune iconița jocului...', 19);
      const facut = await faIco(sursaIco, lucru);
      ico = facut.ico;
      await fsp.writeFile(path.join(aplicatie, 'iconita.png'), facut.png256);
    } else console.error(`Iconița nu s-a pus: lipsește pachetul „webp” (cwebp, dwebp).`);
  }
  await pregatesteExe(path.join(folder, `${NUME}.exe`), ico, versiune);
  await fsp.writeFile(
    path.join(aplicatie, 'package.json'),
    JSON.stringify({ name: 'fangs-honor-recuperarea-satului', productName: FOLDER, version: versiune, main: 'main.cjs', private: true }, null, 2) + '\n',
  );

  // Imaginile: PNG → WebP (cu cache, deci a doua oară se convertesc doar cele schimbate); sunetele și filmulețele, ca atare
  const lista = [];
  for await (const rel of fisiere(assets)) lista.push(rel);
  const cuWebp = await exista('cwebp');
  const nuclee = Math.max(1, (os.cpus()?.length || 1) - 1);
  let facute = 0;
  let convertite = 0;
  await cuCoada(lista, nuclee, async (rel) => {
    const sursa = path.join(assets, rel);
    const tinta = path.join(joc, 'assets', rel);
    if (cuWebp && rel.endsWith('.png')) {
      const webp = path.join(cache, 'webp', `${rel.slice(0, -4)}.webp`);
      const stSursa = await fsp.stat(sursa);
      const stWebp = await fsp.stat(webp).catch(() => null);
      let bun = stWebp && stWebp.mtimeMs >= stSursa.mtimeMs;
      if (!bun) {
        await fsp.mkdir(path.dirname(webp), { recursive: true });
        // Calitate mare și transparența fără pierderi: marginile sprite-urilor și ale ramelor rămân curate
        const r = await (cuNice
          ? ruleaza('nice', ['-n', '15', 'cwebp', '-quiet', '-q', '90', '-alpha_q', '100', '-m', '4', sursa, '-o', `${webp}.part`])
          : ruleaza('cwebp', ['-quiet', '-q', '90', '-alpha_q', '100', '-m', '4', sursa, '-o', `${webp}.part`]));
        if (r.cod === 0) {
          await fsp.rename(`${webp}.part`, webp);
          bun = true;
        } else await fsp.rm(`${webp}.part`, { force: true });
      }
      // O imagine pe care cwebp n-o poate converti (prea mare, de exemplu) rămâne PNG
      if (bun) {
        await leaga(webp, `${tinta.slice(0, -4)}.webp`);
        convertite++;
      } else await leaga(sursa, tinta);
    } else await leaga(sursa, tinta);
    facute++;
    if (facute % 10 === 0 || facute === lista.length)
      pas(`${cuWebp ? 'Se pregătesc imaginile (PNG → WebP)' : 'Se copiază imaginile'}: ${facute} din ${lista.length}...`, 25 + (facute / Math.max(1, lista.length)) * 55);
  });

  pas('Se face arhiva .zip...', 82);
  const final = path.join(iesire, ARHIVA);
  await fsp.rm(`${final}.part`, { force: true });
  // Imaginile, sunetele și filmulețele sunt deja comprimate: intră în arhivă fără să mai fie strânse (mult mai repede)
  await greu('zip', ['-r', '-q', '-n', '.png:.webp:.mp3:.mp4:.woff2', `${final}.part`, FOLDER], { cwd: lucru });
  await fsp.rename(`${final}.part`, final);
  await fsp.rm(lucru, { recursive: true, force: true });

  const info = {
    la: Date.now(),
    marime: (await fsp.stat(final)).size,
    electron: ELECTRON,
    versiune,
    fisiere: lista.length,
    iconita: !!ico,
    webp: cuWebp,
    convertite,
  };
  await fsp.writeFile(path.join(iesire, 'info.json'), JSON.stringify(info, null, 2) + '\n');
  return info;
}

// Pornit de mână sau de server
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (nume, implicit) => {
    const i = process.argv.indexOf(`--${nume}`);
    return i > 0 ? path.resolve(process.argv[i + 1]) : implicit;
  };
  const assets = arg('assets', path.join(APP, 'assets'));
  const iesire = arg('iesire', path.join(path.dirname(assets), 'exe'));
  faExe({ assets, iesire })
    .then((info) => {
      stare({ gata: true, info });
      console.log(`Gata: ${path.join(iesire, ARHIVA)} (${(info.marime / 1048576).toFixed(0)} MB)`);
    })
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
