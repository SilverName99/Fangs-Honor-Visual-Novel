import '../src/stil.css';
import './editor.css';
import { api } from './api.js';
import { normalizeaza } from '../src/date.js';
import { pregatesteDate } from '../src/limba.js';
import { construiesteLumea } from '../src/lume.js';
import { creeazaGalerie } from './galerie.js';
import { arataMisiunile } from './misiuni.js';
import { arataPrologul } from './prolog.js';
import { creeazaTraduceri } from './traduceri.js';
import { creeazaAranjare } from './aranjare.js';
import { creeazaInterfata } from './interfata.js';

// Editorul citește datele de la server (nu din bundle), ca să vadă imediat ce s-a salvat
const brut = await api('date');
const date = normalizeaza(Object.entries(brut).flatMap(([k, v]) => (k === 'aranjare' ? Object.entries(v).map(([id, a]) => [`aranjare/${id}`, a]) : [[k, v]])));
// Editorul e în română; perechile română / engleză (cheile „_en” din date) le folosește tab-ul „Traduceri”
const texte = pregatesteDate(date, { doarRomana: true });
const lume = construiesteLumea(date);
const comun = { date, lume, texte, imagini: new Map() };

async function reincarcaImagini() {
  // cale -> data modificării; data intră în URL, ca o imagine înlocuită să se vadă imediat
  comun.imagini = new Map((await api('imagini')).map((i) => [i.cale, i.modificat]));
  return comun.imagini;
}
await reincarcaImagini();

const galerie = creeazaGalerie(document.getElementById('galerie'), comun, reincarcaImagini);
const aranjare = creeazaAranjare(document.getElementById('aranjare'), comun, verificaSincronizarea);
// Galeria cere deschiderea unei scene în Aranjare (de exemplu locurile de pe harta de luptă)
document.addEventListener('deschide-aranjare', (e) => {
  document.querySelector('.taburi button[data-tab="aranjare"]').click();
  aranjare.deschideScena(e.detail);
});
const interfata = creeazaInterfata(document.getElementById('interfata'), comun, reincarcaImagini, verificaSincronizarea);
const traduceri = creeazaTraduceri(document.getElementById('traduceri'), comun, verificaSincronizarea);

const cadru = document.getElementById('cadru-test');
let prologDesenat = false;
for (const b of document.querySelectorAll('.taburi button')) {
  b.onclick = () => {
    document.querySelectorAll('.taburi button').forEach((x) => x.classList.toggle('activ', x === b));
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('activ', t.id === b.dataset.tab));
    // Jocul de test se oprește de tot când pleci din Testare, ca muzica și sunetele lui să nu se mai audă
    if (b.dataset.tab !== 'testare' && cadru.src !== 'about:blank') cadru.src = 'about:blank';
    if (b.dataset.tab === 'aranjare') return aranjare.arata();
    aranjare.ascunde();
    if (b.dataset.tab === 'galerie') galerie.arata();
    if (b.dataset.tab === 'misiuni') arataMisiunile(document.getElementById('misiuni'));
    // Prologul se desenează o singură dată: datele nu se schimbă cât e editorul deschis, iar locul citit rămâne
    if (b.dataset.tab === 'prolog' && !prologDesenat) {
      arataPrologul(document.getElementById('prolog'), comun.date.prolog);
      prologDesenat = true;
    }
    if (b.dataset.tab === 'interfata') interfata.arata();
    if (b.dataset.tab === 'traduceri') traduceri.arata();
    // Jocul de test se încarcă abia când e deschis tab-ul, ca să pornească mereu de la ultima variantă
    if (b.dataset.tab === 'testare') incarcaTestul();
  };
}

// „Pornește visul” din galerie (cerut de autor): Testarea se deschide cu visul cerut, o singură dată
let visCerut = null;
// „Pornește finalul” din galerie (cerut de autor), la fel: o singură dată
let finalCerut = null;
function incarcaTestul() {
  cadru.src = `index.html?debug=1&test=1&t=${Date.now()}${visCerut ? `&vis=${encodeURIComponent(visCerut)}` : ''}${finalCerut ? `&final=${encodeURIComponent(finalCerut)}` : ''}`;
  visCerut = null;
  finalCerut = null;
}
document.getElementById('reincarca-test').onclick = () => incarcaTestul();
// Visul și finalul pornite din galerie se văd direct pe tot ecranul (cerut de autor). Browserul dă ecranul complet
// doar dintr-un clic, deci se cere aici, încă în clicul de pe buton, pe cadrul Testării; Esc (sau F) îl închide
const peTotEcranul = () => cadru.requestFullscreen?.().catch(() => {});
document.addEventListener('porneste-vis', (e) => {
  visCerut = e.detail;
  document.querySelector('.taburi button[data-tab="testare"]').click();
  peTotEcranul();
});
document.addEventListener('porneste-final', (e) => {
  finalCerut = e.detail;
  document.querySelector('.taburi button[data-tab="testare"]').click();
  peTotEcranul();
});

// ----- starea sincronizării (build + GitHub) -----
const elStare = document.getElementById('stare-sincronizare');
let ultimaEroare = '';
let temporizator;
async function verificaSincronizarea() {
  clearTimeout(temporizator);
  try {
    const { sincronizare: s } = await api('stare');
    elStare.className = `stare ${s.stare}`;
    ultimaEroare = s.stare === 'eroare' ? s.mesaj : '';
    elStare.textContent = s.stare === 'eroare' ? 'Eroare la salvare (click pentru detalii)' : s.mesaj;
    if (s.stare === 'in_curs') temporizator = setTimeout(verificaSincronizarea, 1500);
  } catch {
    elStare.className = 'stare eroare';
    elStare.textContent = 'Serverul nu răspunde.';
  }
}
elStare.onclick = () => ultimaEroare && alert(ultimaEroare);
verificaSincronizarea();

document.getElementById('actualizeaza').onclick = async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  b.textContent = 'Se actualizează...';
  try {
    const r = await api('actualizeaza', { method: 'POST' });
    alert(`Jocul a fost actualizat.\n\n${r.jurnal}`);
    location.reload();
  } catch (err) {
    alert(`Actualizarea a eșuat:\n\n${err.message}`);
  } finally {
    b.disabled = false;
    b.textContent = 'Actualizează jocul';
  }
};

// ----- versiunea .exe (Windows) -----
// Se face pe VPS, cu imaginile de acum; durează câteva minute, deci butonul arată cât a ajuns
const butonExe = document.getElementById('fa-exe');
const linkExe = document.getElementById('descarca-exe');
let urmarireExe;
const mb = (octeti) => `${Math.round(octeti / 1048576)} MB`;
function arataExe(e, dupaClic = false) {
  clearTimeout(urmarireExe);
  const lucreaza = e.stare === 'in_curs';
  butonExe.disabled = lucreaza;
  butonExe.textContent = lucreaza ? `Se face .exe: ${e.procent || 0}%` : 'Fă versiunea .exe';
  butonExe.title = lucreaza ? e.pas : 'Face un .zip cu jocul pentru Windows, cu imaginile și aranjarea de acum';
  linkExe.hidden = lucreaza || !e.info;
  if (e.info) {
    linkExe.textContent = `Descarcă .exe (${mb(e.info.marime)})`;
    linkExe.title = `Făcută pe ${new Date(e.info.la).toLocaleString('ro-RO')}`;
  }
  if (lucreaza) urmarireExe = setTimeout(verificaExe, 2000);
  else if (dupaClic && e.stare === 'gata') alert(`Versiunea .exe e gata (${mb(e.info.marime)}). Apasă „Descarcă .exe”.`);
  else if (dupaClic && e.stare === 'eroare') alert(`Versiunea .exe n-a mers:\n\n${e.mesaj}`);
}
let exeCerut = false;
async function verificaExe() {
  try {
    const e = await api('exe');
    arataExe(e, exeCerut);
    if (e.stare !== 'in_curs') exeCerut = false;
  } catch {
    urmarireExe = setTimeout(verificaExe, 5000);
  }
}
butonExe.onclick = async () => {
  if (!confirm('Fac versiunea .exe cu imaginile și aranjarea de acum? Durează câteva minute (prima dată mai mult). Poți lucra mai departe în editor între timp.')) return;
  exeCerut = true;
  try {
    arataExe(await api('exe', { method: 'POST' }), true);
  } catch (err) {
    alert(`Nu pot porni versiunea .exe:\n\n${err.message}`);
  }
};
verificaExe();

addEventListener('beforeunload', (e) => {
  if (aranjare.areModificari()) e.preventDefault();
});

galerie.arata();
