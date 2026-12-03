import { completeazaVal } from './valuri.js';
import { elementImagine } from './imagini.js';
import { iconita as iconitaObiect } from './ecranInventar.js';
import { candidati, LOCURI_LUPTA, idHartaLupta } from './lume.js';
import { pozitie, aplicaPozitie, INALTIME } from './scena.js';
import { context } from './stare.js';
import { verifica } from './conditii.js';
import { SET_TATA } from './inventar.js';
import { creeazaDialog } from './dialog.js';
// Pauzele din luptă se scurtează cu viteza aleasă de jucător (×1 / ×2 / ×4)
import { asteapta, viteza, butonViteza } from './viteza.js';
// Textele luptei (butoane, jurnal, panouri) în limba jocului; se cer când se desenează, ca să urmeze limba aleasă
import { t } from './limba.js';

const div = (clasa, text) => Object.assign(document.createElement('div'), { className: clasa, textContent: text ?? '' });
function buton(text, clic, dezactivat = false, titlu = '') {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = clic;
  b.disabled = dezactivat;
  b.title = titlu;
  return b;
}
// Butonul pătrat de pe tabla de acțiuni (designul autorului): doar iconița; numele apare deasupra, pe eticheta de pânză
function butonActiune(iconita, simbol, nume, clic, dezactivat = false, titlu = '') {
  // Fără „title” cu numele: căsuța albă a browserului ar apărea peste eticheta de pânză; rămâne doar motivul dezactivării
  const b = buton('', clic, dezactivat, titlu);
  b.className = 'buton-lupta';
  b.append(Object.assign(div(`icon-hud icon-${iconita}`), { textContent: simbol }), div('eticheta-lupta', nume));
  return b;
}
// golesteBara → goleste_bara: numele fișierelor sunt cu _ (ui_icon_goleste_bara.png)
const caFisier = (id) => id.replace(/[A-Z]/g, (l) => `_${l.toLowerCase()}`);
const intre = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
// Poza „cazut” (răpus) e nouă; până o încarcă autorul, căderea folosește poza „lovit”, înclinată din cod.
// „lovit”, nu „ranit”: altfel numele s-ar fi bătut cu portretul rănit (fierar_ranit.png) în galerie
// O putere cu poza ei (preotul: vindecare, scut...) cade pe poza „atac” până e încărcată
const POZE_DE_BAZA = ['idle', 'atac', 'aparare', 'lovit', 'cazut'];
const cuRezerva = (p) => (p === 'cazut' ? ['cazut', 'lovit'] : POZE_DE_BAZA.includes(p) ? [p] : [p, 'atac']);

// Unde stă fiecare loc pe ecran (picioarele): fața e spre mijloc, spatele spre margine

// Abilitățile au nevoie de o țintă, deci au registrul lor; efectele fără țintă folosesc registrul general
const abilitati = {
  vindecare: (sursa, tinta, a, L) => {
    const v = intre(a.min, a.max);
    // Un aliat căzut se ridică, cu viața vindecării (cerut de autor: „ridica” la putere)
    if (tinta.cazut) {
      L.ridica(tinta, v);
      L.numar(tinta, `+${v}`, 'vindecare');
      L.jurnal(t('{sursa} îl ridică pe {tinta} (+{v}).', { sursa: sursa.nume, tinta: tinta.nume, v }));
      return;
    }
    tinta.viata = Math.min(tinta.viataMax, tinta.viata + v);
    L.numar(tinta, `+${v}`, 'vindecare');
    L.jurnal(t('{sursa} îl vindecă pe {tinta} (+{v}).', { sursa: sursa.nume, tinta: tinta.nume, v }));
  },
  golesteBara: (sursa, tinta, a, L) => {
    tinta.bara = 0;
    L.jurnal(t('{sursa}: {putere}! Bara lui {tinta} se golește.', { sursa: sursa.nume, putere: a.nume, tinta: tinta.nume }));
  },
  // Scutul rămâne până primește o lovitură (nu expiră cu timpul), ca jucătorul să-l poată pune din timp
  scutLumina: (sursa, tinta, a, L) => {
    L.puneScut(tinta, a.imagine);
    L.jurnal(t('{sursa}: {putere} în fața lui {tinta}. Următoarea lovitură nu-l atinge.', { sursa: sursa.nume, putere: a.nume, tinta: tinta.nume }));
  },
};

// Clicul pe luptători se verifică pe forma pozei (pixelii neopaci), nu pe dreptunghiul ei: pozele au mult
// spațiu transparent și se suprapun, iar cel din față (mistrețul) acoperea clicul pe cel din spate (lupul)
const alfaCache = new Map();
function alfa(img) {
  if (!alfaCache.has(img.src)) {
    let a = null;
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      a = { w: c.width, h: c.height, date: x.getImageData(0, 0, c.width, c.height).data };
    } catch {
      // O imagine care nu se poate citi (de exemplu din alt loc) răspunde pe tot dreptunghiul
    }
    alfaCache.set(img.src, a);
  }
  return alfaCache.get(img.src);
}

// Poza e desenată „contain”, lipită jos: se calculează ce pixel din imagine e sub mouse
function atinge(f, x, y) {
  const img = f.corp.querySelector('img');
  const r = (img || f.corp).getBoundingClientRect();
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
  const a = img?.naturalWidth ? alfa(img) : null;
  if (!a) return true;
  const s = Math.min(r.width / a.w, r.height / a.h);
  const px = Math.floor((x - r.left - (r.width - a.w * s) / 2) / s);
  const py = Math.floor((y - r.top - (r.height - a.h * s)) / s);
  if (px < 0 || py < 0 || px >= a.w || py >= a.h) return false;
  return a.date[(py * a.w + px) * 4 + 3] > 40;
}

export function creeazaLupta(parinte, joc) {
  const cfg = joc.date.config.lupta;
  const inv = joc.inventar;
  const el = div('lupta');
  el.hidden = true;
  parinte.append(el);
  let L = null;

  // ---------- luptătorii ----------
  // Armura (decis de autor): fiecare piesă adaugă puncte la o bară gri, peste viață; loviturile golesc întâi armura,
  // apoi viața. La fiecare luptă armura pornește plină (nu se uzează între lupte)
  const armuraDin = (listaPiese) => listaPiese.reduce((s, p) => s + (p.armura || 0), 0);

  function luptatorVale(def) {
    const s = joc.stare;
    // „echipamentVale” (F2 → Luptele din joc, cerut de autor): Vale luptă cu un set ales din panou, fără să i se schimbe
    // echipamentul din salvare, ca o luptă din joc să se poată încerca și cu armura de fier sau cu a tatălui
    const ev = def?.echipamentVale;
    if (ev) return valeCuEchipament(def, ev);
    const piese = (def?.test && def.armaVale === '__tata' ? Object.values(SET_TATA) : Object.values(s.echipat).filter(Boolean)).map((id) => inv.def(id));
    // În lupta de test, arma lui Vale se alege din panou (ca să se vadă fiecare set de poze), fără să-i schimbe echipamentul
    const deTest = def?.test && def.armaVale !== undefined;
    // „__tata”: în lupta de test, tot echipamentul tatei (ca să se vadă pozele lui), fără să-l echipeze de-adevăratelea
    const tataTest = deTest && def.armaVale === '__tata';
    // „faraArme”: Vale se bate doar cu pumnii (bătaia cu colectorul pentru fierul lui Bram, decis de autor);
    // „faraEchipament”: și fără armură (bătaia cu bețivul din tavernă, decis de autor)
    const faraArme = def?.faraArme || def?.faraEchipament;
    const idArma = faraArme ? null : tataTest ? SET_TATA.arma_primara : deTest ? def.armaVale : s.echipat.arma_primara;
    const arma = idArma ? inv.def(idArma) : null;
    const idScut = faraArme || tataTest ? null : deTest ? (def.scutVale && !arma?.douaMaini ? 'scut_lemn' : null) : s.echipat.arma_secundara;
    const scut = idScut ? inv.def(idScut) : null;
    const tipDeBaza = arma?.tipArma || 'pumni';
    const tipArma = faraArme ? 'pumni' : tataTest ? 'tata' : deTest ? (tipDeBaza === 'sabie' && scut?.scut ? 'sabie_scut' : tipDeBaza) : inv.tipArmaVale();
    return {
      ...dupaArma(arma, scut, tipArma),
      id: 'vale',
      idPoze: 'vale',
      nume: 'Vale',
      viata: def?.test ? 100 : Math.round(s.nevoi.viata),
      viataMax: 100,
      staminaMax: cfg.vale.staminaMax,
      armura: def?.faraEchipament ? 0 : armuraDin(piese),
      armuraMax: def?.faraEchipament ? 0 : armuraDin(piese),
      abilitati: [],
      // Vale obosit, flămând sau însetat (cerut de autor: consecințe reale) pornește cu bara goală, odihnit cu ea pe jumătate
      bara: s.nevoi.stamina < joc.date.config.nevoi.prag || s.nevoi.foame < (joc.date.config.nevoi.consecinte?.foame?.prag ?? 0) || s.nevoi.sete < (joc.date.config.nevoi.consecinte?.sete?.prag ?? 0) ? 0 : 50,
    };
  }

  function valeCuEchipament(def, ev) {
    const s = joc.stare;
    const arma = ev.arma ? inv.def(ev.arma) : null;
    const scut = ev.scut && !arma?.douaMaini ? inv.def(ev.scut) : null;
    const piese = [...(ev.piese || []).map((id) => inv.def(id)), ...(scut ? [scut] : [])];
    const tipDeBaza = arma?.tipArma || 'pumni';
    const tipArma = ev.tata ? 'tata' : tipDeBaza === 'sabie' && scut?.scut ? 'sabie_scut' : tipDeBaza;
    return {
      ...dupaArma(arma, scut, tipArma),
      id: 'vale',
      idPoze: 'vale',
      nume: 'Vale',
      viata: Math.round(s.nevoi.viata),
      viataMax: 100,
      staminaMax: cfg.vale.staminaMax,
      armura: armuraDin(piese),
      armuraMax: armuraDin(piese),
      abilitati: [],
      bara: 50,
    };
  }

  // Ce a învățat Vale pe drum („bonusVale” în config, după condiții): antrenamentul cu Roderick dă +2 la atac,
  // orice ar ține în mână (decis de autor)
  function cuBonusVale(atac) {
    const plus = (cfg.bonusVale || []).filter((b) => verifica(b.conditii, context(joc.stare))).reduce((s, b) => s + (b.atac || 0), 0);
    return plus ? { ...atac, min: atac.min + plus, max: atac.max + plus } : atac;
  }

  // Tot ce ține de arma din mână; separat, ca Vale să-și poată schimba arma în timpul luptei
  function dupaArma(arma, scut, tipArma) {
    return {
      // Ținut minte pentru pozele anume (Vale în echipamentul tatei ridică toiagul altfel)
      tipArma,
      atac: cuBonusVale(arma?.atac || cfg.pumni),
      blocare: scut?.blocare ?? cfg.blocareImplicita,
      // Sunetul loviturii, după arma din mână
      sunetAtac: { pumni: 'lupta_pumn', topor_doua_maini: 'lupta_topor', arc: 'lupta_arc' }[tipArma] || 'lupta_sabie',
      // Setul tatei, cât lipsesc pozele lui, împrumută pozele cu sabie (tot o sabie de o mână ține)
      poze: (p) => {
        const seturi = tipArma === 'tata' ? ['tata', 'sabie'] : [tipArma];
        return [...seturi.flatMap((t) => cuRezerva(p).map((x) => `combat/vale_${t}_${x}.png`)), ...seturi.map((t) => `combat/vale_${t}_idle.png`), `combat/vale_pumni_idle.png`];
      },
    };
  }

  // Schimbarea armei (decis de autor): în tura lui Vale, o armă din rucsac se echipează de-adevăratelea
  // (cea veche intră în rucsac), apoi pozele, atacul, blocarea și armura (scutul) urmează noul echipament
  function armaNouaVale(f) {
    const e = joc.stare.echipat;
    const arma = e.arma_primara ? inv.def(e.arma_primara) : null;
    const scut = e.arma_secundara ? inv.def(e.arma_secundara) : null;
    Object.assign(f, dupaArma(arma, scut, inv.tipArmaVale()));
    const max = armuraDin(Object.values(e).filter(Boolean).map((id) => inv.def(id)));
    f.armura = Math.max(0, Math.min(max, f.armura + max - f.armuraMax));
    f.armuraMax = max;
    f.cache = null;
    poza(f, 'idle');
  }

  function luptatorDinDate(id, x, nume) {
    return {
      id,
      // Medalionul din rândul de sus folosește aceleași poze ca lupta (orcii din tavernă = paznicul de la poartă)
      idPoze: x.poze || id,
      // Fața din medalion: de obicei a pozelor; Kaia pe jos, în Groapă, are alte poze, dar aceeași față („portret”)
      idPortret: x.portret || x.poze || id,
      nume,
      viata: x.viata,
      viataMax: x.viata,
      staminaMax: x.staminaMax,
      // Preotul nu atacă normal („faraAtac”): are doar puterile lui; pumnii stau ca rezervă, să nu crape codul
      atac: x.atac || cfg.pumni,
      faraAtac: !!x.faraAtac,
      armura: x.armura || 0,
      armuraMax: x.armura || 0,
      blocare: x.blocare ?? cfg.blocareImplicita,
      abilitati: x.abilitati || [],
      // Puterile pe care nu le poate folosi în lupta asta (Elian, în Groapă: doar vindecarea, ca orcii să-l creadă
      // în continuare un începător), cu motivul, care apare pe butonul stins
      abilitatiBlocate: x.abilitatiBlocate || [],
      motivBlocat: x.motivBlocat || '',
      // Toboșarul orcilor (cerut de autor): nu lovește; bate tobele, iar ceilalți din tabăra lui lovesc mai tare
      toba: x.toba || null,
      // Steagul satului (decis de autor: Roderick îl poartă în lupta finală): cât stă în picioare, ceilalți lovesc mai tare
      steag: x.steag || null,
      // Strigătul inamicului când atacă (lupul mârâie, orcul răcnește) și sunetul loviturii lui
      sunet: x.sunet || null,
      sunetAtac: x.atac?.sunet || (x.atac?.tip === 'distanta' ? 'lupta_arc' : 'lupta_sabie'),
      // „locuri: 2”: personaj mare care ține toată linia, față și spate (acum nimeni)
      lat: x.locuri === 2,
      // „pozaLata”: poza e lată (Kaia pe Ember), dar ține un singur loc (cerut de autor: ca în lupta finală să
      // încapă în față toți trei care lovesc de aproape, iar Kaia, care aruncă glaive-ul, să stea în spate)
      pozaLata: x.locuri === 2 || !!x.pozaLata,
      bara: intre(0, 30),
      // Pozele refolosite pot arăta altfel: lupul negru = pozele lupului, întunecate și puțin mai mari
      filtru: x.filtru || '',
      marime: (x.marime ?? 100) / 100,
      // „poze”: inamicul folosește pozele altcuiva (orcii din tavernă arată ca paznicii de la poartă)
      // Fără atac normal (preotul), o putere fără poza ei cade direct pe idle, nu pe o poză „atac” care nu există
      poze: (p) => [...cuRezerva(p).filter((y) => !(x.faraAtac && y === 'atac')).map((y) => `combat/${x.poze || id}_${y}.png`), `combat/${x.poze || id}_idle.png`],
    };
  }

  // ---------- reguli ----------
  const vii = (tabara) => L.toti.filter((f) => f.tabara === tabara && !f.cazut);
  // Un personaj lat ocupă ambele locuri ale liniei lui (stă oficial „în față”)
  const laLoc = (tabara, linie, rand) => L.toti.find((f) => f.tabara === tabara && f.linie === linie && (f.rand === rand || f.lat));
  const linieGoala = (tabara, linie, faraCine) => !L.toti.some((f) => f !== faraCine && f.tabara === tabara && f.linie === linie);

  // Apropiat: doar fața; spatele doar dacă locul din fața lui, pe aceeași linie, e gol sau personajul de acolo a căzut
  function tintePosibile(sursa, tip) {
    const altii = vii(sursa.tabara === 'aliat' ? 'inamic' : 'aliat');
    if (tip !== 'apropiat') return altii;
    return altii.filter((t) => {
      if (t.rand === 'fata') return true;
      const fata = laLoc(t.tabara, t.linie, 'fata');
      return !fata || fata.cazut;
    });
  }
  const poateAtaca = (f) => !(f.atac.tip === 'apropiat' && f.rand === 'spate');

  // ---------- desenare ----------
  // Unde stă un loc pe harta luptei: cum l-a mutat autorul în editor, altfel poziția implicită
  function locPeHarta(tabara, linie, rand) {
    const id = `${tabara}_${linie}_${rand}`;
    return joc.date.aranjare?.[L.harta]?.obiecte?.[id] || LOCURI_LUPTA.find((x) => x.id === id);
  }

  function aseaza(f) {
    let p = locPeHarta(f.tabara, f.linie, f.rand);
    if (f.lat) {
      // Pe mijlocul dintre locul din față și cel din spate al liniei
      const s = locPeHarta(f.tabara, f.linie, 'spate');
      p = { x: (p.x + s.x) / 2, y: (p.y + s.y) / 2, scara: p.scara };
    }
    f.el.classList.toggle('lat', !!f.pozaLata);
    f.el.style.left = `${p.x * 100}%`;
    f.el.style.top = `${p.y * 100}%`;
    // Pe unele hărți luptătorii trebuie să pară mai mari sau mai mici (camera e mai aproape sau mai departe)
    const m = joc.date.aranjare?.marimi_lupta;
    const factor = (m?.harti?.[L.harta] ?? 100) / 100;
    f.el.style.height = `${p.scara * factor * (f.marime ?? 1) * 100}%`;
    f.el.style.zIndex = String(10 + f.linie * 10 + (f.rand === 'fata' ? 5 : 0));
  }

  // „p” poate fi și calea unei poze anume (Vale cu toiagul, în lupta finală) sau o listă de căi, încercate pe rând
  // (în echipamentul tatei, apoi cea obișnuită), cu „atac” ca rezervă până se încarcă
  function poza(f, p) {
    f.cache ||= new Map();
    const cheie = Array.isArray(p) ? p.join('|') : p;
    if (!f.cache.has(cheie)) {
      const cai = Array.isArray(p) ? p : p.includes('/') ? [p] : null;
      const img = elementImagine(cai ? [...cai, ...f.poze('atac')] : f.poze(p), { clasa: 'poza-luptator', raport: 0.6, eticheta: `${f.nume} (${cai ? cai[0].split('/').pop() : p})` });
      if (f.filtru) img.style.filter = f.filtru;
      // Mărimea fiecărei poze se reglează din galerie (în procente), pentru poze generate puțin mai mari sau mai mici
      img.addEventListener('incarcat', (e) => {
        // Mărimea pozei pe zona de luptă de acum; dacă nu e setată, mărimea ei generală (mai veche)
        const m = joc.date.aranjare?.marimi_lupta;
        const procent = m?.imaginiHarti?.[e.detail]?.[L?.harta] ?? m?.marimi?.[e.detail] ?? 100;
        img.style.transform = procent === 100 ? '' : `scale(${procent / 100})`;
        img.style.transformOrigin = 'bottom center';
      });
      // Cu poza lui de răpus, personajul nu se mai înclină din cod: poza arată deja căderea
      if (p === 'cazut') img.addEventListener('incarcat', (e) => f.el.classList.toggle('poza-cazut', e.detail.endsWith('_cazut.png')));
      f.cache.set(cheie, img);
    }
    f.corp.replaceChildren(f.cache.get(cheie));
  }

  // Bara verticală (designul autorului): umplerea crește de jos în sus, rama de fier stă peste ea
  function baraVerticala(tip) {
    const b = div(`bara-v ${tip}`);
    const umplere = div('umplere-v');
    // Pe bara vieții, armura e partea gri de deasupra roșului
    const armura = tip === 'viata' ? div('armura-v') : null;
    b.append(umplere, ...(armura ? [armura] : []), div('rama-v'));
    return [b, umplere, armura];
  }

  function creeazaElement(f) {
    f.el = div(`luptator ${f.tabara}`);
    // Viața și stamina stau pe verticală, în stânga luptătorului, fără nume (numele e sus, sub medalion)
    const bare = div('bare-luptator');
    bare.title = f.nume;
    const [bv, uv, av] = baraVerticala('viata');
    const [bs, us] = baraVerticala('stamina');
    f.elViata = uv;
    f.elArmuraBara = av;
    f.elBara = us;
    bare.append(bv, bs);
    // Inelul de pe jos: auriu sub cel care e la rând, roșu sub ținta de sub mouse
    f.corp = div('corp');
    // Numele apare lângă luptător doar cu mouse-ul deasupra (decis de autor)
    f.el.append(div('inel-lupta'), bare, f.corp, div('nume-luptator', f.nume));
    poza(f, 'idle');
    aseaza(f);
    return f.el;
  }

  // Barele celui de sub mouse vin deasupra tuturor, cu numerele exacte pe ele (cerut de autor: la cei din spate, cei din
  // față le acopereau): o copie a barelor lui, pusă peste scenă, în același loc; se reface doar când se schimbă ceva
  function arataBareHover(f) {
    // Copia se reface doar când se schimbă luptătorul sau locul lui; viața, armura și bara doar se potrivesc pe ea,
    // ca să alunece la fel ca barele de dedesubt (cerut de autor: refăcută la fiecare lovitură, sărea dintr-odată,
    // iar mouse-ul stă tocmai pe ținta lovită)
    const cheie = f && !f.cazut ? `${f.nume}|${f.el.style.left}|${f.el.style.top}` : '';
    if (cheie !== L.cheieBareHover) {
      L.cheieBareHover = cheie;
      L.elBareHover?.remove();
      L.elBareHover = null;
      if (!cheie) return;
      const sursa = f.el.querySelector('.bare-luptator');
      const s = L.scena.getBoundingClientRect();
      const r = sursa.getBoundingClientRect();
      const k = s.width / L.scena.offsetWidth || 1;
      const c = sursa.cloneNode(true);
      c.classList.add('bare-hover');
      c.removeAttribute('title');
      c.querySelector('.semn-steag')?.remove();
      Object.assign(c.style, { left: `${(r.left - s.left) / k}px`, top: `${(r.top - s.top) / k}px`, width: `${r.width / k}px`, height: `${r.height / k}px` });
      const [bv, bs] = c.querySelectorAll('.bara-v');
      bv.append(div('numar-bara viata-nr'));
      bs.append(div('numar-bara stamina-nr'));
      L.scena.append(c);
      L.elBareHover = c;
    }
    const c = L.elBareHover;
    if (!c) return;
    // Umplerile copiei urmează barele luptătorului (cu tranziția din CSS)
    const [uv, us] = c.querySelectorAll('.umplere-v');
    const ar = c.querySelector('.armura-v');
    uv.style.height = f.elViata.style.height;
    us.style.height = f.elBara.style.height;
    if (ar) Object.assign(ar.style, { top: f.elArmuraBara.style.top, height: f.elArmuraBara.style.height });
    const viata = Math.max(0, Math.round(f.viata));
    const nr = c.querySelector('.viata-nr');
    nr.className = `numar-bara viata-nr${viata < 10 && !(f.armura > 0) ? ' o-cifra' : ''}`;
    nr.textContent = String(viata);
    if (f.armura > 0) nr.append(Object.assign(document.createElement('span'), { className: 'armura-nr', textContent: ` +${f.armura}` }));
    c.querySelector('.stamina-nr').textContent = String(Math.round(Math.min(100, f.bara)));
  }

  // Lupta se poate închide cât o animație încă rulează: atunci nu mai e nimic de desenat
  function actualizeazaBare() {
    if (!L) return;
    // Umplerea stă doar în golul ramei (--bara-sus / --bara-jos, măsurate din imaginea ei); o bară plină ajunge sus
    // abia la 100 (înainte se oprea la 90 și părea plină înainte să vină rândul)
    const inaltime = (p) => `calc((100% - var(--bara-sus) - var(--bara-jos)) * ${(Math.max(0, Math.min(100, p)) / 100).toFixed(4)})`;
    for (const f of L.toti) {
      // Armura (decis de autor): griul acoperă vârful roșului; la lovituri se retrage în sus până dă de viață,
      // apoi scade viața în jos. Bara e doar viața, ca la armura pierdută bara să rămână plină cât viața e plină
      const pViata = (Math.max(0, f.viata) / f.viataMax) * 100;
      const pArmura = Math.min(pViata, (f.armura / f.viataMax) * 100);
      f.elViata.style.height = inaltime(pViata);
      f.elArmuraBara.style.top = `calc(100% - var(--bara-jos) - ${inaltime(pViata)})`;
      // Câtă armură a mai rămas, oricât de puțină, se vede (cerut de autor: 3 puncte dintr-o viață mare nu se vedeau)
      f.elArmuraBara.style.height = f.armura > 0 ? `max(2px, ${inaltime(pArmura)})` : '0px';
      f.elBara.style.height = inaltime(f.bara);
      // Cu armură și fără, câte o propoziție întreagă, ca traducerea să nu fie lipită din bucăți
      const viata = Math.max(0, Math.round(f.viata));
      f.elViata.parentElement.parentElement.title = f.armuraMax
        ? t('{nume}: viață {viata}/{viataMax}, armură {armura}/{armuraMax}', { nume: f.nume, viata, viataMax: f.viataMax, armura: f.armura, armuraMax: f.armuraMax })
        : t('{nume}: viață {viata}/{viataMax}', { nume: f.nume, viata, viataMax: f.viataMax });
    }
    if (L.subMouse !== undefined) arataBareHover(L.subMouse);
  }

  // Ordinea următoare: cine își umple primul bara, presupunând că nimeni nu face nimic special
  function arataOrdinea() {
    if (!L) return;
    const rate = (f) => f.staminaMax * cfg.viteza;
    const urm = [];
    for (const f of L.toti.filter((x) => !x.cazut)) {
      // Bara curentă se umple cu încetinirea de după o putere; următoarele, normal
      const t0 = Math.max(0, 100 - f.bara) / (rate(f) * (f.incetinire ?? 1));
      for (let k = 0; k < 3; k++) urm.push({ f, t: t0 + (k * 100) / rate(f) });
    }
    urm.sort((a, b) => a.t - b.t);
    // Doar când se schimbă ordinea se redesenează (altfel portretele s-ar reîncărca de 60 de ori pe secundă)
    // Următorii 6 (decis de autor), la mărimea lor, nu întinși pe toată bara
    const lista = urm.slice(0, 6).map(({ f }) => f);
    const cheie = lista.map((f) => L.toti.indexOf(f)).join(',');
    if (cheie === L.cheieOrdine) return;
    L.cheieOrdine = cheie;
    L.elMedalioane.replaceChildren(...lista.map((f, i) => medalion(f, i === 0)));
  }

  // Medalionul: fața din portretul de dialog (decis de autor: fără poze separate de medalion), rama și numele
  function medalion(f, primul) {
    const m = div(`medalion ${f.tabara}${primul ? ' primul' : ''}`);
    const portret = elementImagine([`portraits/${f.idPortret || f.idPoze}_normal.png`, `combat/${f.idPoze}_idle.png`], { clasa: 'portret-medalion', raport: 1, eticheta: f.nume });
    // Sub medalion încape doar un nume scurt („F. Elian”); numele întreg apare la hover pe luptător
    m.append(portret, div('rama-medalion'), div('eticheta-medalion', f.numeScurt || f.nume));
    return m;
  }

  function jurnal(text) {
    if (L) L.elJurnal.textContent = text;
  }

  function numar(f, text, clasa = '') {
    const n = div(`numar-lupta ${clasa}`, text);
    f.el.append(n);
    setTimeout(() => n.remove(), 1100 / viteza());
  }

  // ---------- acțiuni ----------
  async function loveste(sursa, tinta) {
    if (sursa.atac.sageata) return trage(sursa, tinta);
    poza(sursa, 'atac');
    if (sursa.sunet) joc.sunet.efect(sursa.sunet);
    joc.sunet.efect(sursa.sunetAtac);
    sursa.corp.classList.add(sursa.tabara === 'aliat' ? 'ataca-dreapta' : 'ataca-stanga');
    await asteapta(250);
    const d = aplicaLovitura(sursa, tinta);
    await asteapta(450);
    sursa.corp.classList.remove('ataca-dreapta', 'ataca-stanga');
    tinta.corp.classList.remove('lovit');
    poza(sursa, 'idle');
    if (!tinta.cazut && !tinta.apara) poza(tinta, 'idle');
    return d;
  }

  // Atacurile speciale ale lui Bram și Roderick (cerute de autor): doi inamici dintr-o lovitură, cu poza lor de luptă
  // („special”; până se încarcă, „atac”). Bram lovește țintei și celui de deasupra sau de dedesubt ei („vertical”, doar
  // unul pe care-l poate lovi de aproape), Roderick țintei din față și celui din spatele ei („spate”)
  function aDouaTinta(sursa, a, tinta) {
    if (a.forma === 'spate') {
      if (tinta.rand !== 'fata' || tinta.lat) return null;
      const x = laLoc(tinta.tabara, tinta.linie, 'spate');
      return x && !x.cazut && x !== tinta ? x : null;
    }
    const valide = tintePosibile(sursa, 'apropiat');
    const cand = [tinta.linie - 1, tinta.linie + 1]
      .map((l) => valide.find((x) => x !== tinta && x.linie === l && (x.rand === tinta.rand || x.lat || tinta.lat)))
      .filter(Boolean);
    // Dintre cele două (deasupra și dedesubt), cel mai slăbit, ca lovitura să doboare ce se poate
    return cand.sort((x, y) => x.viata + x.armura - (y.viata + y.armura))[0] || null;
  }
  const tinteSpecial = (f, a) => (poateAtaca(f) ? tintePosibile(f, 'apropiat').filter((x) => aDouaTinta(f, a, x)) : []);
  // O dată la două ture (cerut de autor): după atacul special, tura următoare a lui e fără el
  const specialGata = (f) => (f.ture || 0) >= (f.specialLa || 0);
  // O singură lovitură care atinge mai mulți deodată: atacul special al lui Bram și Roderick (doi) și lovitura
  // colectorului peste tot rândul din față (cerut de autor); fiecare ține lovitura întreagă, înmulțită cu „factor”
  async function lovesteMai(sursa, a, tinte) {
    poza(sursa, a.poza || 'atac');
    joc.sunet.efect(a.sunet || sursa.sunetAtac);
    sursa.corp.classList.add(sursa.tabara === 'aliat' ? 'ataca-dreapta' : 'ataca-stanga');
    await asteapta(250);
    const daune = tinte.map((x) => aplicaLovitura(sursa, x, a.factor ?? 1));
    await asteapta(500);
    sursa.corp.classList.remove('ataca-dreapta', 'ataca-stanga');
    poza(sursa, 'idle');
    for (const x of tinte) {
      x.corp.classList.remove('lovit');
      if (!x.cazut && !x.apara) poza(x, 'idle');
    }
    return daune;
  }
  async function lovesteDublu(sursa, a, tinta, a2) {
    const [d1, d2 = null] = await lovesteMai(sursa, a, [tinta, a2].filter(Boolean));
    return [d1, d2];
  }
  // Rândul din față al celor pe care îi lovește (lovitura colectorului): cei în picioare, din față
  const randulDinFata = (sursa) => vii(sursa.tabara === 'aliat' ? 'inamic' : 'aliat').filter((x) => x.rand === 'fata' || x.lat);

  // Centrul unui luptător, în pixeli, față de scena luptei (pentru proiectil)
  // Scena e micșorată ca să încapă în fereastră: pixelii de pe ecran se împart la scară,
  // altfel glaive-ul s-ar opri înaintea țintei
  function centru(f) {
    const s = L.scena.getBoundingClientRect();
    const r = f.corp.getBoundingClientRect();
    const k = s.width / L.scena.offsetWidth || 1;
    return { x: (r.left - s.left + r.width / 2) / k, y: (r.top - s.top + r.height * 0.55) / k, latime: r.width / k };
  }

  // Punctul în care glaive-ul „intră” în țintă: trece de centrul ei, pe direcția din care vine,
  // ca să pară că o lovește, nu că se oprește în fața ei
  function inTinta(de, f) {
    const c = centru(f);
    const dx = c.x - de.x;
    const dy = c.y - de.y;
    const d = Math.hypot(dx, dy) || 1;
    const adanc = c.latime * 0.35;
    return { x: c.x + (dx / d) * adanc, y: c.y + (dy / d) * adanc };
  }

  // Viteză și rotire constante pe tot drumul (și între ținte): durata depinde de distanță, iar unghiul continuă
  // de unde a rămas, ca glaive-ul să nu pară că se oprește sau că sare la fiecare inamic
  const VITEZA = 2.6; // pixeli de scenă pe milisecundă
  const ROTIRE = 1.6; // grade pe milisecundă
  async function zboara(el, de, la) {
    const ms = Math.max(120, Math.hypot(la.x - de.x, la.y - de.y) / VITEZA);
    const unghi = el.unghi || 0;
    el.unghi = unghi + ms * ROTIRE;
    const a = el.animate(
      [
        { left: `${de.x}px`, top: `${de.y}px`, transform: `translate(-50%, -50%) rotate(${unghi}deg)` },
        { left: `${la.x}px`, top: `${la.y}px`, transform: `translate(-50%, -50%) rotate(${el.unghi}deg)` },
      ],
      { duration: ms / viteza(), easing: 'linear', fill: 'forwards' },
    );
    await a.finished.catch(() => {});
  }

  // Arma aruncată (glaive-ul Kaiei): zboară rotindu-se la fiecare țintă pe rând, apoi se întoarce în mâna ei.
  // Mărimea proiectilului se reglează din galerie, ca la poze (procent pe imagine)
  async function atacCuProiectil(sursa, tinte) {
    // „poza” la atac: aruncătorul are poza lui (Finn aruncă cuțitul, în lupta finală); până se încarcă, „atac”
    poza(sursa, sursa.atac.poza || 'atac');
    const cale = sursa.atac.proiectil;
    const procent = joc.date.aranjare?.marimi_lupta?.marimi?.[cale] ?? 100;
    const p = elementImagine([cale], { clasa: 'proiectil', raport: 1, eticheta: sursa.atac.numeProiectil || 'glaive' });
    p.style.height = `${8 * (procent / 100)}%`;
    L.scena.append(p);
    const daune = [];
    let de = centru(sursa);
    // Sunetul aruncării o dată, la plecare; la fiecare țintă atinsă (și la ricoșeu) se aude lovitura, aceeași ca
    // atunci când atacă un lup (decis de autor)
    joc.sunet.efect(sursa.sunetAtac);
    for (const t of tinte) {
      const la = inTinta(de, t);
      await zboara(p, de, la);
      if (!L) return daune;
      joc.sunet.efect(sursa.atac.sunetImpact || 'lupta_lovit');
      daune.push(aplicaLovitura(sursa, t));
      de = la;
    }
    // Glaive-ul se întoarce în mână; toporul aruncat de orc („seIntoarce: false”) rămâne în țintă și dispare
    if (sursa.atac.seIntoarce !== false) await zboara(p, de, centru(sursa));
    else await p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 / viteza(), fill: 'forwards' }).finished.catch(() => {});
    p.remove();
    if (!L) return daune;
    poza(sursa, 'idle');
    for (const t of tinte) {
      t.corp.classList.remove('lovit');
      if (!t.cazut && !t.apara) poza(t, 'idle');
    }
    return daune;
  }

  // Arcul (Vale): săgeata zboară drept spre țintă, cu vârful pe direcția de zbor, fără să se întoarcă.
  // Arcașul nu se aruncă înainte ca la sabie; mărimea săgeții se reglează din galerie, ca la glaive
  async function trage(sursa, tinta) {
    // Fiecare săgeată trasă de Vale se ia din rucsac (decis de autor); în lupta de test, nu
    if (sursa.id === 'vale' && !L.def.test) {
      inv.scoate('sageti', 1);
      arataSageti(sursa);
    }
    poza(sursa, 'atac');
    joc.sunet.efect(sursa.sunetAtac);
    await asteapta(200);
    if (!L) return 0;
    const cale = sursa.atac.sageata;
    const procent = joc.date.aranjare?.marimi_lupta?.marimi?.[cale] ?? 100;
    const s = elementImagine([cale], { clasa: 'proiectil sageata-lupta', raport: 4, eticheta: t('săgeată') });
    s.style.height = `${3.5 * (procent / 100)}%`;
    L.scena.append(s);
    const de = centru(sursa);
    de.y -= de.latime * 0.25;
    const la = inTinta(de, tinta);
    // Zborul aproape drept (decis de autor): pornește aproape de înălțimea țintei, ca să nu cadă pieziș
    de.y = la.y + (de.y - la.y) * 0.3;
    const unghi = (Math.atan2(la.y - de.y, la.x - de.x) * 180) / Math.PI;
    const ms = Math.max(120, Math.hypot(la.x - de.x, la.y - de.y) / (VITEZA * 1.1));
    const transform = `translate(-50%, -50%) rotate(${unghi}deg)`;
    await s
      .animate([{ left: `${de.x}px`, top: `${de.y}px`, transform }, { left: `${la.x}px`, top: `${la.y}px`, transform }], { duration: ms / viteza(), easing: 'linear', fill: 'forwards' })
      .finished.catch(() => {});
    s.remove();
    if (!L) return 0;
    const d = aplicaLovitura(sursa, tinta);
    await asteapta(400);
    tinta.corp.classList.remove('lovit');
    poza(sursa, 'idle');
    if (!tinta.cazut && !tinta.apara) poza(tinta, 'idle');
    return d;
  }

  // Scutul de lumină: imaginea stă în fața aliatului (spre inamici); mărimea se reglează din galerie, ca la glaive
  function puneScut(f, cale) {
    f.elScut?.remove();
    const procent = joc.date.aranjare?.marimi_lupta?.marimi?.[cale] ?? 100;
    const s = elementImagine([cale], { clasa: 'scut-lumina', raport: 1, eticheta: t('scut de lumină') });
    s.style.height = `${55 * (procent / 100)}%`;
    f.el.append(s);
    f.elScut = s;
    f.scut = true;
  }

  function spargeScut(f) {
    f.scut = false;
    const s = f.elScut;
    f.elScut = null;
    s?.classList.add('sparge');
    setTimeout(() => s?.remove(), 450 / viteza());
  }

  // Lovitura propriu-zisă: daune, armură, poza „lovit”, căderea
  // Cu scutul de lumină, lovitura se oprește în scut: fără daune și fără uzura armurii (întoarce 0)
  // „factor”: atacul special lovește doi inamici, fiecare cu partea lui din lovitură (date: „factor” la abilitate)
  function aplicaLovitura(sursa, tinta, factor = 1) {
    if (tinta.scut) {
      joc.sunet.efect('lupta_scut');
      spargeScut(tinta);
      numar(tinta, t('blocat'), 'scut');
      return 0;
    }
    let d = Math.max(1, Math.round((intre(sursa.atac.min, sursa.atac.max) + bonusToba(sursa) + bonusSteag(sursa)) * factor));
    if (tinta.apara) d = Math.max(1, Math.round(d * (1 - tinta.blocare)));
    // Lovitura golește întâi armura (bara gri), apoi viața
    const dinArmura = Math.min(tinta.armura, d);
    tinta.armura -= dinArmura;
    tinta.viata -= d - dinArmura;
    if (dinArmura && tinta.armura === 0) {
      jurnal(t('Armura lui {nume} s-a dus!', { nume: tinta.nume }));
      // Rândul acesta rămâne în jurnal: atacul nu-l mai acoperă cu „X îl lovește pe Y”
      if (L) L.armuraSparta = true;
    }
    numar(tinta, `−${d}`, dinArmura === d ? 'armura' : '');
    // Se aude doar ce se întâmplă (decis de autor): arma, iar în scut când ținta se apără; fără un impact în plus
    if (tinta.apara) joc.sunet.efect('lupta_scut');
    if (!tinta.apara) poza(tinta, 'lovit');
    tinta.corp.classList.add('lovit');
    // „otrava” la atac (șobolanul care scuipă bale acide, decis de autor): ținta pierde viață la fiecare tură a ei
    if (sursa.atac.otrava && tinta.viata > 0) {
      tinta.otrava = { ...sursa.atac.otrava };
      tinta.el.classList.add('otravit');
      jurnal(t('{nume} e otrăvit!', { nume: tinta.nume }));
    }
    if (tinta.viata <= 0) cade(tinta);
    actualizeazaBare();
    return d;
  }

  function cade(f) {
    f.viata = 0;
    f.cazut = true;
    f.otrava = null;
    f.el.classList.remove('otravit');
    joc.sunet.efect('lupta_cazut');
    f.el.classList.add('cazut');
    poza(f, 'cazut');
    // Cel căzut nu mai strălucește roșu; iar toboșarul răpus nu mai bate, deci nici ceilalți nu mai lovesc mai tare
    marcheazaToba();
  }

  // Un aliat căzut, ridicat de vindecarea lui Elian (cerut de autor): stă iar în picioare, cu viața dată, și își
  // așteaptă rândul de la zero; armura pierdută nu se întoarce
  function ridica(f, viata) {
    f.cazut = false;
    f.viata = Math.min(f.viataMax, viata);
    f.bara = 0;
    f.apara = false;
    f.el.classList.remove('cazut', 'poza-cazut');
    poza(f, 'idle');
    // Steagul lui Roderick, ridicat, îi întărește iar pe ceilalți
    marcheazaToba();
    actualizeazaBare();
  }

  // Cât lovește în plus un orc pentru care a bătut un toboșar care încă stă în picioare (decis de autor: toboșarul
  // întărește câte un orc anume, la fiecare tură a lui; dacă toboșarul cade, întărirea se duce)
  const bonusToba = (sursa) => (sursa.intaritDe || []).filter((x) => !x.cazut).reduce((s, x) => s + (x.toba?.atac || 0), 0);
  // Steagul satului (decis de autor): cât stă în picioare cel care îl poartă (Roderick, în lupta finală), ceilalți din
  // tabăra lui lovesc mai tare (ales de Claude: +2, TODO echilibru); când cade el, cade și steagul
  const bonusSteag = (sursa) =>
    L.toti.filter((x) => x.steag && x !== sursa && !x.cazut && x.tabara === sursa.tabara).reduce((s, x) => s + (x.steag.atac || 0), 0);
  // Cei întăriți de tobă au o strălucire roșiatică, iar cei de sub steag un semn mic sub bare, cu steagul și „+2”, ca
  // jucătorul să vadă de ce lovesc mai tare (cerut de autor: o strălucire aurie se confunda cu semnul celui care e la
  // rând); se reface și când cade cineva: toboșarul sau cel cu steagul
  function marcheazaToba() {
    for (const f of L.toti) {
      f.el.classList.toggle('intarit-toba', !f.cazut && bonusToba(f) > 0);
      const steag = f.cazut ? 0 : bonusSteag(f);
      let semn = f.el.querySelector('.semn-steag');
      if (!steag) {
        semn?.remove();
        continue;
      }
      if (!semn) {
        semn = div('semn-steag');
        semn.append(div('text-semn'), div('info-semn'));
        // Explicația apare după o secundă cu mouse-ul deasupra (cerut de autor), nu la orice trecere peste el
        semn.onmouseenter = () =>
          (semn.ceas = setTimeout(() => {
            semn.classList.add('arata-info');
            f.el.classList.add('cu-info');
          }, 1000));
        semn.onmouseleave = () => {
          clearTimeout(semn.ceas);
          semn.classList.remove('arata-info');
          f.el.classList.remove('cu-info');
        };
        f.el.querySelector('.bare-luptator')?.append(semn);
      }
      const purtatori = L.toti.filter((x) => x.steag && x !== f && !x.cazut && x.tabara === f.tabara).map((x) => x.nume);
      semn.querySelector('.text-semn').textContent = `⚑ +${steag}`;
      semn.querySelector('.info-semn').textContent = t('Steagul satului: cât stă {purtatori} în picioare, {nume} lovește cu +{plus}.', {
        purtatori: purtatori.join(` ${t('și')} `),
        nume: f.nume,
        plus: steag,
      });
    }
  }

  // Toboșarul (decis de autor: e gras și nu poate lupta deloc): când nu mai rămâne în picioare niciun orc care să
  // lovească, se prăbușește singur. Așa lupta se termină și când nimeni din echipă n-ar mai putea lovi (Elian).
  // Întoarce true dacă a căzut cineva acum
  function tobosariSinguri() {
    let cazuti = false;
    for (const tabara of ['inamic', 'aliat']) {
      const ramasi = vii(tabara);
      if (!ramasi.length || !ramasi.every((x) => x.toba)) continue;
      for (const x of ramasi) cade(x);
      jurnal(t('{nume} rămâne singur. Gâfâie, se împiedică de tobă și se prăbușește.', { nume: ramasi.map((x) => x.nume).join(', ') }));
      cazuti = true;
    }
    if (cazuti) actualizeazaBare();
    return cazuti;
  }

  // Inamicii unui val sunt toți jos: vine valul următor (Groapa, lupta finală), altfel e victorie
  const inamiciInvinsi = () => (L.def.valuri && L.val + 1 < L.def.valuri.length ? valulUrmator() : termina('victorie'));

  // Valurile (cerute de autor): cei răpuși ies din scenă și intră alți inamici; aliații rămân cum sunt
  // (viața, armura și bara nu se refac între valuri, ca un vraci în echipă să conteze)
  async function valulUrmator() {
    L.pauza = true;
    // „inainteDeVal”: o discuție peste luptă înainte să intre valul acela (lupta finală, decis de autor: șobolanii care
    // ies din pământ, orcii care vin în fugă, colectorul), cu imaginea ei; după un refresh lupta pornește oricum de la capăt
    const d = L.def.inainteDeVal?.[L.val + 1];
    if (d) {
      const lupta = L;
      await discutieInLupta(d);
      if (!L || L !== lupta) return;
    }
    L.val += 1;
    const total = L.def.valuri.length;
    const anunt = div('val-lupta', t('Valul {n} din {total}', { n: L.val + 1, total }));
    el.append(anunt);
    joc.sunet.efect('lupta_val');
    await asteapta(1100);
    if (!L) return;
    for (const f of L.toti.filter((x) => x.tabara === 'inamic')) f.el.remove();
    L.toti = L.toti.filter((x) => x.tabara !== 'inamic');
    const noi = inamiciDin(L.def.valuri[L.val], L.def).map((f) => ({ ...f, tabara: 'inamic' }));
    for (const f of noi) {
      L.toti.push(f);
      L.scena.insertBefore(creeazaElement(f), L.elLocuri);
    }
    L.cheieOrdine = null;
    marcheazaToba();
    jurnal(t('Valul {n} din {total}: {inamici}.', { n: L.val + 1, total, inamici: noi.map((f) => f.nume).join(', ') }));
    actualizeazaBare();
    arataOrdinea();
    await asteapta(600);
    anunt.remove();
    if (!L) return;
    L.pauza = false;
  }

  // Otrava lovește la începutul turei celui otrăvit, trece de armură și ține câteva ture; dacă îl doboară,
  // tura lui se pierde. Întoarce true când luptătorul a căzut din cauza ei
  function otravaLaRand(f) {
    const o = f.otrava;
    if (!o) return false;
    f.viata = Math.max(0, f.viata - o.daune);
    numar(f, `−${o.daune}`, 'otrava');
    jurnal(t('Otrava îl roade pe {nume}: −{daune} viață.', { nume: f.nume, daune: o.daune }));
    if (--o.ture <= 0) {
      f.otrava = null;
      f.el.classList.remove('otravit');
    }
    if (f.viata > 0) return false;
    cade(f);
    tobosariSinguri();
    f.bara = 0;
    actualizeazaBare();
    if (!vii('aliat').length) {
      L.pauza = true;
      termina('infrangere');
    } else if (!vii('inamic').length) {
      L.pauza = true;
      inamiciInvinsi();
    }
    return true;
  }

  // O discuție peste luptă (gândurile lui Vale peste imaginea ambuscadei): aceeași fereastră de dialog ca în joc, pusă
  // peste ecranul de luptă, cât timp lupta stă pe loc. Nu se ține minte în salvare: după un refresh, lupta pornește
  // oricum de la capăt. Fereastra se face o singură dată și se refolosește (fiecare dialog nou ar lăsa în urmă un
  // ascultător de taste)
  let dialogLupta = null;
  function discutieInLupta(idDialog) {
    const d = joc.date.dialoguri?.[idDialog];
    if (!d) return Promise.resolve();
    if (!dialogLupta) {
      const personaje = new Map(joc.date.npcs.personaje.map((p) => [p.id, p]));
      const strat = div('strat-dialog-lupta');
      dialogLupta = { strat, gata: null };
      dialogLupta.dlg = creeazaDialog(strat, {
        numeVorbitor: (id) => (id === 'vale' ? 'Vale' : personaje.get(id)?.nume || id),
        emotieVale: () => 'normal',
        verificaConditii: (c) => verifica(c, context(joc.stare)),
        laEfecte: () => {},
        optiuniMeniu: () => ({ alegeri: [], noduri: {} }),
        tabaraVorbitor: () => 'aliat',
        // Imaginea ambuscadei intră în galeria din meniu, ca toate imaginile văzute; din lupta de test, nu
        laImagine: (cale) => {
          if (!L || L.def.test) return;
          const s = joc.stare;
          s.imaginiVazute ||= [];
          if (!s.imaginiVazute.includes(cale)) s.imaginiVazute.push(cale);
        },
        laFinal: () => {
          strat.remove();
          const g = dialogLupta.gata;
          dialogLupta.gata = null;
          g?.();
        },
      });
    }
    return new Promise((gata) => {
      dialogLupta.gata = gata;
      el.append(dialogLupta.strat);
      dialogLupta.dlg.porneste(d);
    });
  }

  // Fluierul lui Finn (decis de autor): o singură dată, în lupta finală, pe valul ales de jucător. Peste luptă apare
  // imaginea cu cei patru băieți care trag cu arcul din umbră, cu gândurile lui Vale, apoi toți inamicii valului de
  // acum sunt răniți cu jumătate din viața lor întreagă (ales de Claude: săgețile trec de armură, iar cine era deja
  // slăbit poate cădea; TODO echilibru, „rana” la obiect)
  async function ambuscada(sursa, id) {
    const d = inv.def(id);
    const lf = d.luptaFinala;
    const lupta = L;
    L.folosite.add(id);
    joc.sunet.efect(lf.sunet || 'fluier');
    await discutieInLupta(lf.dialog);
    // Lupta s-a închis sau a pornit alta (din F2) cât stătea discuția pe ecran: săgețile nu mai cad nicăieri
    if (!L || L !== lupta) return false;
    const tinte = vii(sursa.tabara === 'aliat' ? 'inamic' : 'aliat');
    joc.sunet.efect('lupta_arc');
    // „x”, nu „t”: „t” e traducerea textelor (limba.js)
    for (const x of tinte) {
      const r = Math.max(1, Math.round(x.viataMax * (lf.rana ?? 0.5)));
      x.viata = Math.max(0, x.viata - r);
      numar(x, `−${r}`);
      // Cine se apără rămâne în poza de apărare (ca la o lovitură obișnuită)
      if (!x.apara) {
        poza(x, 'lovit');
        x.corp.classList.add('lovit');
      }
    }
    jurnal(lf.jurnal || t('Din umbră, săgețile prietenilor lui Finn cad peste inamici.'));
    actualizeazaBare();
    await asteapta(650);
    if (!L || L !== lupta) return false;
    for (const x of tinte) {
      x.corp.classList.remove('lovit');
      if (x.viata <= 0) cade(x);
      else if (!x.apara) poza(x, 'idle');
    }
    if (lf.intra) intraInLupta(lf.intra, sursa.tabara);
    return true;
  }

  // După ambuscadă, Finn coboară de pe acoperiș și intră în luptă (cerut de autor), pe un loc liber, întâi în spate:
  // acolo aruncă cuțite. Rămâne până la sfârșitul luptei, dar nu intră în grup și nu-și ține minte locul
  function intraInLupta({ id, varianta }, tabara) {
    if (L.toti.some((x) => x.id === id)) return;
    const p = joc.date.npcs.personaje.find((x) => x.id === id);
    if (!p?.lupta) return;
    const loc = ['spate', 'fata'].flatMap((rand) => [1, 0, 2].map((linie) => ({ linie, rand }))).find((x) => !laLoc(tabara, x.linie, x.rand));
    if (!loc) return;
    const f = { ...luptatorDinDate(id, cuVarianta(p.lupta, varianta), p.nume), numeScurt: p.numeScurt, tabara, temporar: true, ...loc };
    L.toti.push(f);
    L.scena.insertBefore(creeazaElement(f), L.elLocuri);
    L.cheieOrdine = null;
    jurnal(t('{nume} intră în luptă.', { nume: f.nume }));
    actualizeazaBare();
    arataOrdinea();
  }

  async function executa(sursa, actiune) {
    L.pauza = true;
    ascundeMeniul();
    sursa.apara = false;
    // Încetinirea de după o putere ține doar până la mișcarea următoare
    sursa.incetinire = 1;
    // Câte ture a jucat (pentru pauza atacului special)
    sursa.ture = (sursa.ture || 0) + 1;
    if (actiune.tip === 'atac' && sursa.atac.proiectil) {
      // Ținta aleasă, apoi (cu „ricoseu”) încă doi inamici la întâmplare; arma zboară pe la toți
      // „x”, nu „t”: „t” e traducerea textelor (limba.js)
      const altii = vii(sursa.tabara === 'aliat' ? 'inamic' : 'aliat').filter((x) => x !== actiune.tinta);
      const tinte = [actiune.tinta];
      while (tinte.length < (sursa.atac.ricoseu || 1) && altii.length) tinte.push(altii.splice(Math.floor(Math.random() * altii.length), 1)[0]);
      const daune = await atacCuProiectil(sursa, tinte);
      if (!L) return;
      const cat = (i) => (daune[i] ? daune[i] : t('oprit de scut'));
      jurnal(
        tinte.length > 1
          ? t('{nume}: glaive-ul ricoșează! {loviti}.', { nume: sursa.nume, loviti: tinte.map((x, i) => `${x.nume} (${cat(i)})`).join(', ') })
          : daune[0]
            ? t('{sursa} îl lovește pe {tinta}: {daune} daune.', { sursa: sursa.nume, tinta: tinte[0].nume, daune: daune[0] })
            : t('Scutul de lumină al lui {nume} oprește lovitura.', { nume: tinte[0].nume }),
      );
      sursa.bara = 0;
    } else if (actiune.tip === 'atac') {
      // Un semn, nu o căutare în textul jurnalului (care nu mai mergea, iar în engleză nu mersese niciodată)
      L.armuraSparta = false;
      const d = await loveste(sursa, actiune.tinta);
      if (!L) return;
      if (!d) jurnal(t('Scutul de lumină al lui {nume} oprește lovitura.', { nume: actiune.tinta.nume }));
      else if (!L.armuraSparta) jurnal(t('{sursa} îl lovește pe {tinta}: {daune} daune.', { sursa: sursa.nume, tinta: actiune.tinta.nume, daune: d }));
      // „ricoseu: 3”: arma (glaive-ul vânătoarei) sare la încă doi inamici aleși la întâmplare
      if (sursa.atac.ricoseu > 1) {
        const altii = vii(sursa.tabara === 'aliat' ? 'inamic' : 'aliat').filter((x) => x !== actiune.tinta);
        const loviti = [`${actiune.tinta.nume} (${d})`];
        for (let i = 1; i < sursa.atac.ricoseu && altii.length; i++) {
          const alta = altii.splice(Math.floor(Math.random() * altii.length), 1)[0];
          loviti.push(`${alta.nume} (${(await loveste(sursa, alta)) || t('oprit de scut')})`);
        }
        if (loviti.length > 1) jurnal(t('{nume}: glaive-ul ricoșează! {loviti}.', { nume: sursa.nume, loviti: loviti.join(', ') }));
      }
      sursa.bara = 0;
    } else if (actiune.tip === 'aparare') {
      sursa.apara = true;
      poza(sursa, 'aparare');
      jurnal(t('{nume} se apără.', { nume: sursa.nume }));
      sursa.bara = 0;
    } else if (actiune.tip === 'obiect' && inv.def(actiune.id).luptaFinala?.tip === 'fluier') {
      if (!(await ambuscada(sursa, actiune.id))) return;
      sursa.bara = 0;
    } else if (actiune.tip === 'obiect' && inv.def(actiune.id).luptaFinala) {
      // Toiagul celor 23 (decis de autor): golește bara tuturor inamicilor și pune scutul de lumină pe toți aliații.
      // E prima dată când Vale folosește magia luminii: lumina iese din cristal, dar și din mâinile lui
      const d = inv.def(actiune.id);
      const lf = d.luptaFinala;
      // Se ține minte în salvare abia la sfârșitul luptei: o luptă reluată după un refresh pornește de la capăt,
      // deci și toiagul trebuie să fie din nou acolo; valurile de după îl găsesc folosit
      L.folosite.add(actiune.id);
      // În echipamentul tatei, poza lui anume cu toiagul (cerut de autor); până se încarcă, cea obișnuită
      poza(sursa, sursa.tipArma === 'tata' && lf.pozaTata ? [lf.pozaTata, ...(lf.poza ? [lf.poza] : [])] : lf.poza || 'atac');
      joc.sunet.efect(lf.sunet || 'lupta_magie');
      el.classList.add('lumina-toiag');
      await asteapta(500);
      if (!L) return;
      for (const x of vii(sursa.tabara === 'aliat' ? 'inamic' : 'aliat')) x.bara = 0;
      for (const x of vii(sursa.tabara)) puneScut(x, lf.scut || 'combat/scut_lumina.png');
      jurnal(lf.jurnal || t('{nume} ridică {obiect}. Lumina orbește inamicii, iar aliații primesc scutul de lumină.', { nume: sursa.nume, obiect: d.nume }));
      await asteapta(700);
      el.classList.remove('lumina-toiag');
      if (!L) return;
      poza(sursa, 'idle');
      sursa.bara = 0;
    } else if (actiune.tip === 'obiect') {
      const d = inv.def(actiune.id);
      const v = d.efecte?.nevoi?.viata || 0;
      inv.scoate(actiune.id, 1);
      // Un obiect cu sunetul lui (pansamentul) îl folosește pe acela, nu sunetul băutului
      joc.sunet.efect(d.sunet || 'baut');
      actiune.tinta.viata = Math.min(actiune.tinta.viataMax, actiune.tinta.viata + v);
      if (v) numar(actiune.tinta, `+${v}`, 'vindecare');
      // „lupta: { armura, atac }” la obiect: ține până la sfârșitul luptei (pielea de piatră, furia)
      if (d.lupta?.armura) {
        actiune.tinta.armura += d.lupta.armura;
        actiune.tinta.armuraMax += d.lupta.armura;
        numar(actiune.tinta, t('+{n} armură', { n: d.lupta.armura }), 'vindecare');
      }
      if (d.lupta?.atac) {
        const a = actiune.tinta.atac;
        actiune.tinta.atac = { ...a, min: a.min + d.lupta.atac, max: a.max + d.lupta.atac };
        numar(actiune.tinta, t('+{n} atac', { n: d.lupta.atac }), 'vindecare');
      }
      // Leacul de otravă (decis de autor): oprește otrava șobolanilor pe loc
      if (d.vindecaOtrava && actiune.tinta.otrava) {
        actiune.tinta.otrava = null;
        actiune.tinta.el.classList.remove('otravit');
        numar(actiune.tinta, t('Vindecat'), 'vindecare');
      }
      jurnal(t('{sursa} folosește {obiect} pe {tinta}.', { sursa: sursa.nume, obiect: d.nume, tinta: actiune.tinta.nume }));
      sursa.bara = 0;
    } else if (actiune.tip === 'muta') {
      const altul = laLoc(sursa.tabara, actiune.linie, actiune.rand);
      // În jurnal, încotro: ca jucătorul să înțeleagă de ce s-au mutat inamicii (cel de departe se ferește în spate).
      // Fiecare caz e o propoziție întreagă, ca engleza să-și poată așeza cuvintele în altă ordine; se alege înainte de
      // mutare, cât „sursa.rand” e încă locul de unde pleacă
      const cuSchimb = altul && altul !== sursa;
      const valori = { nume: sursa.nume, altul: altul?.nume };
      let text;
      if (actiune.rand === sursa.rand) text = cuSchimb ? t('{nume} își schimbă locul, în locul lui {altul}.', valori) : t('{nume} își schimbă locul.', valori);
      else if (actiune.rand === 'spate') text = cuSchimb ? t('{nume} se retrage în spate, în locul lui {altul}.', valori) : t('{nume} se retrage în spate.', valori);
      else text = cuSchimb ? t('{nume} trece în față, în locul lui {altul}.', valori) : t('{nume} trece în față.', valori);
      if (altul) Object.assign(altul, { linie: sursa.linie, rand: sursa.rand });
      Object.assign(sursa, { linie: actiune.linie, rand: actiune.rand });
      L.toti.forEach(aseaza);
      jurnal(text);
      sursa.bara = 0;
    } else if (actiune.tip === 'abilitate' && actiune.abilitate.tip === 'atacDublu') {
      const a = actiune.abilitate;
      const a2 = aDouaTinta(sursa, a, actiune.tinta);
      const [d1, d2] = await lovesteDublu(sursa, a, actiune.tinta, a2);
      if (!L) return;
      const cat = (d) => (d ? d : t('oprit de scut'));
      jurnal(
        a2
          ? t('{sursa}: {putere}! {tinta} ({d1}) și {tinta2} ({d2}).', { sursa: sursa.nume, putere: a.nume, tinta: actiune.tinta.nume, d1: cat(d1), tinta2: a2.nume, d2: cat(d2) })
          : t('{sursa} îl lovește pe {tinta}: {daune} daune.', { sursa: sursa.nume, tinta: actiune.tinta.nume, daune: cat(d1) }),
      );
      sursa.specialLa = sursa.ture + 1;
      sursa.bara = 0;
    } else if (actiune.tip === 'abilitate' && actiune.abilitate.tip === 'lovesteRandul') {
      const a = actiune.abilitate;
      const tinte = randulDinFata(sursa);
      const daune = await lovesteMai(sursa, a, tinte);
      if (!L) return;
      const loviti = tinte.map((x, i) => `${x.nume} (${daune[i] || t('oprit de scut')})`).join(', ');
      jurnal(t('{sursa}: {putere}! Lovește tot rândul din față: {loviti}.', { sursa: sursa.nume, putere: a.nume, loviti }));
      // „laFiecare”: o dată la câte ture o poate folosi (3 = două ture obișnuite între ele)
      sursa.specialLa = sursa.ture + (a.laFiecare ?? 2) - 1;
      sursa.bara = 0;
    } else if (actiune.tip === 'abilitate') {
      const a = actiune.abilitate;
      poza(sursa, a.poza || 'atac');
      joc.sunet.efect(a.sunet || (a.id === 'vindecare' ? 'lupta_vindecare' : 'lupta_magie'));
      await asteapta(300);
      abilitati[a.id]?.(sursa, actiune.tinta, a, L);
      await asteapta(400);
      poza(sursa, 'idle');
      // După o putere, personajul așteaptă mai mult până la mișcarea următoare: bara pornește de la 0,
      // dar se umple mai încet (cât ar fi durat de la −cost), ca jucătorul să vadă că se încarcă, nu că s-a blocat
      sursa.bara = 0;
      sursa.incetinire = 100 / (100 + (a.cost || 0));
    } else if (actiune.tip === 'arma') {
      armaNouaVale(sursa);
      joc.sunet.efect('echipare');
      jurnal(t('{nume} își schimbă arma: {arma}.', { nume: sursa.nume, arma: actiune.nume }));
      sursa.bara = 0;
    } else if (actiune.tip === 'toba' && tobosariSinguri()) {
      // Rămas singur (de exemplu chiar de la începutul unui val), toboșarul nu mai bate: cade
      await asteapta(700);
      if (!L) return;
    } else if (actiune.tip === 'toba') {
      // Toboșarul bate toba pentru un orc anume (decis de autor), întâi pentru cel care lovește cel mai tare dintre
      // cei pe care nu i-a întărit încă: orcul ales pulsează roșu, primește „+3 atac” și rămâne întărit cât stă
      // toboșarul în picioare. Dacă i-a întărit pe toți, doar ține ritmul
      const tinta = vii(sursa.tabara)
        .filter((x) => !x.toba && !(x.intaritDe || []).includes(sursa))
        .sort((a, b) => (b.atac?.max || 0) - (a.atac?.max || 0))[0];
      poza(sursa, 'atac');
      joc.sunet.efect(sursa.toba.sunet || 'toba');
      sursa.corp.classList.add('bate-toba');
      await asteapta(450);
      if (!L) return;
      if (tinta) {
        (tinta.intaritDe ||= []).push(sursa);
        tinta.el.classList.add('primeste-toba');
        numar(tinta, t('+{n} atac', { n: sursa.toba.atac }), 'toba');
        marcheazaToba();
        jurnal(t('{sursa} bate toba pentru {tinta}: lovește mai tare (+{plus}).', { sursa: sursa.nume, tinta: tinta.nume, plus: sursa.toba.atac }));
      } else jurnal(t('{nume} ține ritmul: orcii lui lovesc în continuare mai tare.', { nume: sursa.nume }));
      await asteapta(700);
      sursa.corp.classList.remove('bate-toba');
      tinta?.el.classList.remove('primeste-toba');
      if (!L) return;
      poza(sursa, 'idle');
      sursa.bara = 0;
    } else if (actiune.tip === 'fuga') {
      return termina('fuga');
    }
    actualizeazaBare();
    await asteapta(250);
    if (!L) return;
    // Ultimul orc care lovea a căzut: toboșarul rămas singur se prăbușește și el (o clipă, ca să se vadă)
    if (tobosariSinguri()) {
      await asteapta(800);
      if (!L) return;
    }
    if (!vii('aliat').length) return termina('infrangere');
    if (!vii('inamic').length) return inamiciInvinsi();
    L.pauza = false;
  }

  // Cine are ce căuta în față: cel care lovește de aproape (nu toboșarul, care nu lovește deloc, și nici cel care
  // aruncă toporul de departe)
  const deAproape = (x) => !x.toba && x.atac?.tip === 'apropiat';

  // Un loc din față unde poate trece un inamic din spate care nu poate lovi de acolo: întâi un loc liber, pe linia lui,
  // apoi pe alta; altfel schimbă locul cu cel din fața lui, dacă acela n-are ce căuta acolo (lovește de departe, bate
  // toba) sau a căzut (cerut de autor: inamicii se mută între ei)
  function locInFata(f) {
    if (f.lat) return null;
    const linii = [f.linie, ...[0, 1, 2].filter((l) => l !== f.linie)];
    const linie = linii.find((l) => !laLoc(f.tabara, l, 'fata'));
    if (linie !== undefined) return { linie, rand: 'fata' };
    const inFata = laLoc(f.tabara, f.linie, 'fata');
    return inFata && !inFata.lat && (inFata.cazut || !deAproape(inFata)) ? { linie: f.linie, rand: 'fata' } : null;
  }

  // Cel care lovește de departe și toboșarul, ajunși în față, se retrag în spate (cerut de autor), ca să lase locul
  // celor care lovesc de aproape: întâi schimbă locul cu unul de aproape din spatele lor (amândoi câștigă), apoi trec
  // pe un loc liber din spate, dar doar unde îi apără cineva din față; altfel cel de departe rămâne și luptă de unde e.
  // Toboșarul caută oricum spatele (cerut de autor): orice loc din spate (liber sau cu un căzut), întâi pe linia lui,
  // apoi schimb cu cel din spatele lui; iar din spate, dacă nu-l apără nimeni din față, trece în spatele unuia care-l apără
  function locInSpate(f) {
    if (f.lat || deAproape(f)) return null;
    const pazit = (l) => {
      const p = laLoc(f.tabara, l, 'fata');
      return !!p && p !== f && !p.cazut && !p.lat && deAproape(p);
    };
    const liber = (l) => {
      const x = laLoc(f.tabara, l, 'spate');
      return !x || (!!f.toba && x.cazut && !x.lat);
    };
    const pazitSiLiber = [0, 1, 2].find((l) => l !== f.linie && liber(l) && pazit(l));
    if (f.rand === 'spate') return f.toba && !pazit(f.linie) && pazitSiLiber !== undefined ? { linie: pazitSiLiber, rand: 'spate' } : null;
    const inSpate = laLoc(f.tabara, f.linie, 'spate');
    if (inSpate && inSpate !== f && !inSpate.cazut && !inSpate.lat && deAproape(inSpate)) return { linie: f.linie, rand: 'spate' };
    if (pazitSiLiber !== undefined) return { linie: pazitSiLiber, rand: 'spate' };
    if (!f.toba) return null;
    const oricare = [f.linie, ...[0, 1, 2].filter((l) => l !== f.linie)].find(liber);
    if (oricare !== undefined) return { linie: oricare, rand: 'spate' };
    return inSpate && inSpate !== f && !inSpate.lat && !inSpate.toba ? { linie: f.linie, rand: 'spate' } : null;
  }

  // Inamicii (cerut de autor): nu doar atacă; își fac loc între ei (cei de aproape în față, cei de departe și
  // toboșarul în spate), iar uneori, mai ales când sunt răniți, se apără
  async function randInamic(f) {
    L.pauza = true;
    await asteapta(300);
    if (!L) return;
    // Toboșarul nu lovește niciodată (decis de autor: e gras): se retrage în spate dacă e în față, altfel bate tobele;
    // rămas singur, cade (executa, „toba”)
    if (f.toba) {
      const spate = !vii(f.tabara).every((x) => x.toba) && locInSpate(f);
      return executa(f, spate ? { tip: 'muta', ...spate } : { tip: 'toba' });
    }
    const ci = cfg.inamici || {};
    if (!poateAtaca(f)) {
      const loc = locInFata(f);
      return executa(f, loc ? { tip: 'muta', ...loc } : { tip: 'aparare' });
    }
    const spate = locInSpate(f);
    if (spate) return executa(f, { tip: 'muta', ...spate });
    const tinte = tintePosibile(f, f.atac.tip);
    if (!tinte.length) return executa(f, { tip: 'aparare' });
    // Lovitura peste tot rândul din față (colectorul, cerut de autor): din tura „dinTura”, apoi o dată la „laFiecare”,
    // doar cu cel puțin doi în față (altfel e o lovitură obișnuită)
    const rand = (f.abilitati || []).find((a) => a.tip === 'lovesteRandul');
    if (rand && (f.ture || 0) >= (f.specialLa ?? (rand.dinTura ?? 2) - 1) && randulDinFata(f).length >= 2) return executa(f, { tip: 'abilitate', abilitate: rand });
    const ranit = f.viata < f.viataMax * (ci.pragRanit ?? 0.35);
    // Cu viața de tot pe sfârșit (cerut de autor: 4 sau mai puțin), apărarea nu-l mai salvează: doar lovește sau se mută
    const peSfarsit = f.viata <= (ci.faraAparareLaViata ?? 4);
    if (!peSfarsit && Math.random() < (ranit ? ci.sansaAparareRanit ?? 0.35 : ci.sansaAparare ?? 0.1)) return executa(f, { tip: 'aparare' });
    executa(f, { tip: 'atac', tinta: tinte[intre(0, tinte.length - 1)] });
  }

  // ---------- meniul jucătorului ----------
  function ascundeMeniul() {
    L.elMeniu.hidden = true;
    L.laClic = null;
    L.aDoua = null;
    L.toti.forEach((f) => f.el.classList.remove('tinta-valida', 'la-rand', 'tinta-a-doua'));
    L.elLocuri.replaceChildren();
  }

  // Pe tablă, cât alegi ceva pe câmp: îndemnul și butonul „Înapoi”
  const inapoi = (f) => butonActiune('inapoi', '↩', t('Înapoi'), () => meniu(f));

  // „aDoua”: la atacurile speciale (Bram, Roderick), cine mai e lovit odată cu ținta de sub mouse; se aprinde și el
  // (cerut de autor: să se vadă dinainte pe cine prinde lovitura)
  function alegeTinta(lista, laAlegere, aDoua = null) {
    L.toti.forEach((f) => f.el.classList.toggle('tinta-valida', lista.includes(f)));
    L.aDoua = aDoua;
    L.laClic = (f) => lista.includes(f) && laAlegere(f);
    L.elMeniu.replaceChildren(div('titlu-meniu-lupta', t('Alege ținta')), inapoi(L.activ));
  }

  // Marcajul pentru o linie întreagă (unde poate merge un personaj lat)
  function marcajLinie(linie, clic) {
    const a = locPeHarta('aliat', linie, 'fata');
    const b = locPeHarta('aliat', linie, 'spate');
    const loc = div('loc-liber');
    loc.style.left = `${((a.x + b.x) / 2) * 100}%`;
    loc.style.top = `${((a.y + b.y) / 2) * 100}%`;
    loc.onclick = clic;
    L.elLocuri.append(loc);
  }

  function alegeLoc(f) {
    // Cât alegi locul, tabla e străvezie în stânga, ca să se vadă (și să se poată apăsa) locurile de sub ea (cerut de autor)
    L.elMeniu.classList.add('alege-loc');
    L.elLocuri.replaceChildren();
    if (f.lat) {
      // Personajul lat se mută doar pe o linie întreagă liberă
      for (const linie of [0, 1, 2]) if (linie !== f.linie && linieGoala('aliat', linie, f)) marcajLinie(linie, () => executa(f, { tip: 'muta', linie, rand: 'fata' }));
      L.elMeniu.replaceChildren(div('titlu-meniu-lupta', t('Alege linia')), inapoi(f));
      return;
    }
    for (const linie of [0, 1, 2]) {
      for (const rand of ['fata', 'spate']) {
        const ocupant = laLoc('aliat', linie, rand);
        // Pe un loc liber oricând; cu cineva doar pe aceeași linie (față ↔ spate); nu peste un personaj lat
        const ok = ocupant ? ocupant !== f && !ocupant.lat && linie === f.linie : true;
        if (!ok) continue;
        const loc = div('loc-liber');
        const p = locPeHarta('aliat', linie, rand);
        loc.style.left = `${p.x * 100}%`;
        loc.style.top = `${p.y * 100}%`;
        loc.onclick = () => executa(f, { tip: 'muta', linie, rand });
        L.elLocuri.append(loc);
      }
    }
    L.elMeniu.replaceChildren(div('titlu-meniu-lupta', t('Alege locul')), inapoi(f));
  }

  // Armele (și scutul) din rucsac, cu locul lor în inventar, ca să se poată echipa
  const armeInRucsac = () =>
    joc.stare.inventar.map((x, index) => ({ ...x, index })).filter((x) => ['arma_primara', 'arma_secundara'].includes(inv.def(x.id).slot));

  function alegeArma(f) {
    const titlu = div('titlu-meniu-lupta', t('Alege arma'));
    L.elMeniu.replaceChildren(
      titlu,
      ...armeInRucsac().map((x) => {
        const b = buton('', () => {
          // Dacă nu încape ce dă jos (de exemplu sabia și scutul în locul arcului), rămâne tura lui și vede de ce
          const eroare = inv.echipeaza(x.index);
          if (eroare) return (titlu.textContent = eroare);
          executa(f, { tip: 'arma', nume: inv.def(x.id).nume });
        });
        b.className = 'buton-lupta obiect-lupta';
        b.append(iconitaObiect(inv, x.id), div('eticheta-lupta', inv.def(x.id).nume));
        return b;
      }),
      inapoi(f),
    );
  }

  // Câte săgeți are Vale (decis de autor): lângă el, cât ține arcul în mână, cu iconița săgeților și numărul
  const sagetiVale = () => inv.numar(joc.stare.inventar, 'sageti');
  const cuArc = (f) => f.id === 'vale' && !!f.atac?.sageata;
  function arataSageti(f) {
    let el = f.el.querySelector('.sageti-lupta');
    if (!cuArc(f) || L.def.test) return el?.remove();
    if (!el) {
      el = div('sageti-lupta');
      el.append(iconitaObiect(inv, 'sageti'), div('numar-sageti'));
      f.el.append(el);
    }
    el.querySelector('.numar-sageti').textContent = String(sagetiVale());
    el.classList.toggle('gol', !sagetiVale());
  }

  // Cât poate lovi acum, cu tot ce-l întărește (toba, steagul; furia și antrenamentul sunt deja în arma lui), ca
  // jucătorul să știe dacă un inamic poate cădea dintr-o lovitură (cerut de autor: să nu țină minte armele)
  function intervalDaune(f, factor = 1) {
    const plus = bonusToba(f) + bonusSteag(f);
    const min = Math.max(1, Math.round((f.atac.min + plus) * factor));
    const max = Math.max(1, Math.round((f.atac.max + plus) * factor));
    return t('{min}–{max} daune', { min, max });
  }
  function etichetaAtac(f) {
    const parti = [intervalDaune(f)];
    if ((f.atac.ricoseu || 1) > 1) parti.push(t('până la {n} ținte', { n: f.atac.ricoseu }));
    return `${t('Atac')} (${parti.join(', ')})`;
  }

  function meniu(f) {
    L.elMeniu.classList.remove('alege-loc');
    if (f.id === 'vale') arataSageti(f);
    // Fără săgeți, arcul nu trage (decis de autor): Vale își poate schimba arma sau se apără
    const faraSageti = cuArc(f) && !L.def.test && !sagetiVale();
    L.activ = f;
    L.elLocuri.replaceChildren();
    L.toti.forEach((x) => x.el.classList.remove('tinta-valida'));
    f.el.classList.add('la-rand');
    L.laClic = null;
    // Toiagul celor 23 și fluierul lui Finn (decis de autor): stau la obiectele de poveste, iar doar Vale le poate
    // folosi, doar în lupta finală și o singură dată; în lupta de test din F2 (bifa „lupta finală”) se pot încerca și
    // fără să le ai
    const toiage = Object.entries(joc.date.items.obiecte).filter(([, o]) => o.luptaFinala).map(([id]) => id);
    const speciale =
      f.id === 'vale' && L.def.finala
        ? toiage
            .filter((id) => (L.def.test || L.def.obiecteFinale || ((joc.stare.poveste || []).includes(id) && !joc.stare.stari?.[`folosit_${id}`])) && !L.folosite.has(id))
            .map((id) => ({ id, n: 1 }))
        : [];
    const consumabile = [...speciale, ...(inv.def ? joc.stare.inventar.filter((x) => inv.def(x.id).inLupta) : [])];
    const m = L.elMeniu;
    m.hidden = false;
    // Fiecare putere are butonul ei (preotul: vindecare, golirea barei, scutul de lumină), fără un „Abilitate” cu listă
    // Ținta aleasă se cheamă „x”, nu „t”: „t” e traducerea textelor (limba.js)
    m.replaceChildren(
      ...(f.faraAtac
        ? []
        : [
            butonActiune(
              // „iconita” la atac: un atac altfel are iconița lui (cuțitul aruncat al lui Finn)
              f.atac.iconita || 'atac',
              '⚔',
              etichetaAtac(f),
              () => alegeTinta(tintePosibile(f, f.atac.tip), (x) => executa(f, { tip: 'atac', tinta: x })),
              !poateAtaca(f) || faraSageti,
              faraSageti ? t('N-ai săgeți') : poateAtaca(f) ? '' : t('Din spate nu poți ataca apropiat'),
            ),
          ]),
      ...f.abilitati.map((a) => {
        // Atacul special (Bram, Roderick): doar pe cei pe care-i poate lovi de aproape și care au o a doua țintă
        // potrivită; după el, o tură de pauză
        if (a.tip === 'atacDublu') {
          const tinte = tinteSpecial(f, a);
          const motiv = !specialGata(f) ? t('Gata la tura următoare') : !poateAtaca(f) ? t('Din spate nu poți ataca apropiat') : !tinte.length ? a.faraTinte || t('Nu sunt doi inamici așezați așa') : '';
          // Cât lovește fiecare țintă, apoi ce face (date: „scurt”)
          const scurt = [intervalDaune(f, a.factor ?? 1), a.scurt].filter(Boolean).join('; ');
          return butonActiune(caFisier(a.id), '✦', `${a.nume} (${scurt})`, () => alegeTinta(tinte, (x) => executa(f, { tip: 'abilitate', abilitate: a, tinta: x }), (x) => aDouaTinta(f, a, x)), !!motiv, motiv);
        }
        const blocata = f.abilitatiBlocate.includes(a.id);
        // Pe eticheta de la hover, numele și, în paranteză, pe scurt ce face (cerut de autor); {min}/{max} vin din date
        const scurt = a.scurt?.replace('{min}', a.min).replace('{max}', a.max);
        return butonActiune(
          caFisier(a.id),
          '✦',
          scurt ? `${a.nume} (${scurt})` : a.nume,
          // „ridica” (vindecarea lui Elian, cerut de autor): ținta poate fi și un aliat căzut
          () => alegeTinta(a.tinta === 'aliat' ? (a.ridica ? L.toti.filter((x) => x.tabara === 'aliat') : vii('aliat')) : vii('inamic'), (x) => executa(f, { tip: 'abilitate', abilitate: a, tinta: x })),
          blocata,
          blocata ? f.motivBlocat || t('Nu acum.') : '',
        );
      }),
      butonActiune('aparare', '🛡', `${t('Apărare')} (${t('blochează {p}% din lovituri', { p: Math.round((f.blocare ?? 0.5) * 100) })})`, () => executa(f, { tip: 'aparare' })),
      butonActiune('obiect', '🧪', t('Obiect'), () => {
        // Obiectele de luptă: câte un buton cu iconița obiectului și câte bucăți ai
        m.replaceChildren(
          div('titlu-meniu-lupta', t('Alege obiectul')),
          ...consumabile.map((x) => {
            // Toiagul lucrează asupra tuturor, deci n-are țintă de ales
            const b = buton('', () =>
              inv.def(x.id).luptaFinala ? executa(f, { tip: 'obiect', id: x.id, tinta: f }) : alegeTinta(vii('aliat'), (y) => executa(f, { tip: 'obiect', id: x.id, tinta: y })),
            );
            b.className = 'buton-lupta obiect-lupta';
            b.append(iconitaObiect(inv, x.id), div('numar-obiect', `×${x.n}`), div('eticheta-lupta', inv.def(x.id).nume));
            return b;
          }),
          inapoi(f),
        );
      }, !consumabile.length, consumabile.length ? '' : t('N-ai nimic de folosit în luptă')),
      // Doar Vale își schimbă arma: recruții au arma lor, din npcs.json
      ...(f.id === 'vale' && !L.def.faraArme && !L.def.faraEchipament
        ? [butonActiune('schimba_arma', '⟳', t('Schimbă arma'), () => alegeArma(f), !armeInRucsac().length, armeInRucsac().length ? '' : t('N-ai altă armă în rucsac'))]
        : []),
      butonActiune('schimba', '⇄', t('Schimbă locul'), () => alegeLoc(f)),
      ...(L.def.fuga ? [butonActiune('fugi', '🏃', t('Fugi'), () => executa(f, { tip: 'fuga' }))] : []),
    );
  }

  // ---------- bucla ----------
  function bucla(acum) {
    if (!L) return;
    const dt = Math.min(0.1, (acum - (L.ultim || acum)) / 1000);
    L.ultim = acum;
    if (!L.pauza) {
      for (const f of L.toti) if (!f.cazut) f.bara += f.staminaMax * cfg.viteza * (f.incetinire ?? 1) * dt * viteza();
      const gata = L.toti.filter((f) => !f.cazut && f.bara >= 100).sort((a, b) => b.bara - a.bara)[0];
      if (gata && otravaLaRand(gata)) {
        // Căzut din cauza otrăvii: nu mai joacă (lupta poate să se fi și terminat)
        if (!L) return;
      } else if (gata) {
        gata.bara = 100;
        // Rândul jucătorului: timpul se oprește până alege
        if (gata.tabara === 'aliat') {
          L.pauza = true;
          meniu(gata);
        } else randInamic(gata);
      }
      actualizeazaBare();
      arataOrdinea();
    }
    requestAnimationFrame(bucla);
  }

  // ---------- pornire și final ----------
  // Statisticile de luptă ale unui recrut, cu schimbările lui pentru o anumită luptă (de exemplu Groapa):
  // „doarAbilitati” lasă doar puterile acelea, iar celelalte stau stinse pe tablă, cu motivul lor
  function cuVarianta(lupta, varianta) {
    const v = varianta && lupta.variante?.[varianta];
    if (!v) return lupta;
    const x = { ...lupta, ...v };
    if (v.doarAbilitati) x.abilitatiBlocate = (lupta.abilitati || []).map((a) => a.id).filter((id) => !v.doarAbilitati.includes(id));
    // „ascundeBlocate” (decis de autor: Elian în Groapă, până la „Secretul lui Elian”): puterile de care Vale încă nu
    // știe nici nu apar pe tablă, stinse; altfel jucătorul le vedea înainte de trapa din spatele bisericii
    if (v.doarAbilitati && v.ascundeBlocate && verifica(v.ascundeBlocate, context(joc.stare))) {
      x.abilitati = (lupta.abilitati || []).filter((a) => v.doarAbilitati.includes(a.id));
      x.abilitatiBlocate = [];
    }
    return x;
  }

  // „putere” la luptă (lupte.json; echilibrul luptelor, ales de Claude): inamicii ei sunt mai tari decât în restul
  // jocului (Groapa, lupta finală: garda de la poartă), fără să se schimbe orcii din luptele de la început.
  // Aceeași regulă e în simulatorul de lupte (tools/simulator_lupta.mjs)
  function cuPutere(f, p) {
    if (!p) return f;
    const viata = Math.round(f.viata * (p.viata ?? 1));
    const armura = Math.round(f.armura * (p.armura ?? 1));
    const atac = f.atac ? { ...f.atac, min: Math.round(f.atac.min * (p.atac ?? 1)), max: Math.round(f.atac.max * (p.atac ?? 1)) } : f.atac;
    return { ...f, viata, viataMax: viata, armura, armuraMax: armura, atac, staminaMax: Math.round(f.staminaMax * (p.viteza ?? 1)) };
  }

  // Inamicii unei liste (a luptei sau a unui val), numerotați când sunt mai mulți de același fel („Orc 1”, „Orc 2”)
  function inamiciDin(listaDate, def) {
    // În Groapă, valul primește orci în plus, la întâmplare (completeaza la luptă)
    const lista = completeazaVal(listaDate, def, joc.date.lupte.inamici);
    const numarari = {};
    return lista.map((x) => {
      const d = joc.date.lupte.inamici[x.id];
      numarari[x.id] = (numarari[x.id] || 0) + 1;
      const multi = lista.filter((y) => y.id === x.id).length > 1;
      const f = { ...cuPutere(luptatorDinDate(x.id, d, multi ? `${d.nume} ${numarari[x.id]}` : d.nume), def.putere), linie: x.linie, rand: x.rand };
      if (d.numeScurt) f.numeScurt = multi ? `${d.numeScurt} ${numarari[x.id]}` : d.numeScurt;
      // Doar în lupta de test: inamici care dărâmă repede (pentru poza „cazut” a aliaților) sau care cad dintr-o lovitură
      if (def.test && def.inamiciPuternici) f.atac = { ...f.atac, min: f.atac.min * 10, max: f.atac.max * 10 };
      if (def.test && def.inamiciSlabi) f.viata = f.viataMax = 1;
      return f;
    });
  }

  // Primește id-ul unei lupte din lupte.json sau direct o luptă (cea de test, alcătuită în panoul debug)
  function porneste(idLupta) {
    if (dialogLupta?.dlg.activ()) dialogLupta.dlg.inchide();
    const def = typeof idLupta === 'object' ? idLupta : joc.date.lupte?.lupte?.[idLupta];
    if (!def) return joc.mesaj(t('Lupta „{id}” nu există.', { id: idLupta }));
    const s = joc.stare;
    // Lupta finală adevărată (cerut de autor): Vale poartă tot ce are din echipamentul tatei, orice ar fi avut pe el.
    // De obicei s-a îmbrăcat deja în zori (efectul „imbracaTot”); aici e plasa de siguranță, pentru o platoșă
    // nereparată (atunci scena din zori nu vine, dar celelalte piese tot se pun), pentru o salvare făcută înainte de
    // reparația asta (lupta pornește din nou după „Actualizează jocul” și un refresh) și pentru „Reia din dimineața
    // revoltei”. Doar după ce a pornit revolta, ca o luptă finală pornită din F2 mai devreme să nu-l îmbrace
    if (def.finala && !def.test && !def.echipamentVale && s.stari?.revolta === 'pornita') inv.imbracaTata();
    // Muzica de luptă ține locul ambianței până se termină lupta; „faraMuzica”: rămâne ambianța locului
    // (bătaia cu bețivul, decis de autor: se aude tot muzica tavernei)
    if (!def.faraMuzica) joc.sunet.muzica('lupta');
    const personaje = new Map(joc.date.npcs.personaje.map((p) => [p.id, p]));
    // Un recrut poate lupta altfel într-un anumit loc („varianta” luptei, „variante” la statisticile lui): în Groapă,
    // Kaia vine pe jos, fără Ember, iar Elian folosește doar vindecarea (decis de autor)
    // În lupta finală, un recrut poate veni altfel, după ce s-a întâmplat în joc („luptaFinala” și „conditii” la
    // varianta lui): Roderick, cu steagul satului (decis de autor). Lupta de test „Ca în lupta finală” îl aduce oricum,
    // ca toiagul lui Vale, ca să se vadă pozele
    const variantaFinala = (p) =>
      def.finala ? Object.keys(p.lupta.variante || {}).find((k) => p.lupta.variante[k].luptaFinala && (def.test || verifica(p.lupta.variante[k].conditii || {}, context(s)))) : null;
    // „alta”: varianta cerută anume pentru un aliat de o luptă (F2, lupta de test: Roderick cu steagul, Kaia pe jos)
    const recrut = (id, alta) => {
      const p = personaje.get(id);
      if (!p?.lupta) return null;
      const varianta = p.lupta.variante?.[alta] ? alta : p.lupta.variante?.[def.varianta] ? def.varianta : variantaFinala(p);
      return { ...luptatorDinDate(id, cuVarianta(p.lupta, varianta), p.nume), numeScurt: p.numeScurt };
    };
    // Lupta de test are doar aliații aleși în panou, nu grupul din salvare
    // „doarVale”: o bătaie unu la unu, fără grup (bețivul din tavernă, decis de autor)
    // „aliatiAlesi”: cei aleși pentru lupta asta (Groapa: cel mult doi, cu încrederea cerută), în locul grupului
    const ids = def.test || def.doarVale ? ['vale'] : def.aliatiAlesi ? ['vale', ...def.aliatiAlesi] : s.grup;
    const aliati = ids.map((id) => (id === 'vale' ? luptatorVale(def) : recrut(id))).filter(Boolean);
    // Locurile libere se dau pe rând celor care nu au încă loc în formație
    const ocupate = new Set();
    const asaza = (f, loc) => {
      if (f.lat) {
        // Cel lat are nevoie de o linie întreagă liberă
        const libera = (l) => !ocupate.has(`${l}fata`) && !ocupate.has(`${l}spate`);
        const linie = loc?.linie != null && libera(loc.linie) ? loc.linie : [1, 0, 2].find(libera) ?? 2;
        Object.assign(f, { linie, rand: 'fata' });
        ocupate.add(`${linie}fata`).add(`${linie}spate`);
        return;
      }
      if (loc?.linie != null && !ocupate.has(`${loc.linie}${loc.rand}`)) Object.assign(f, { linie: loc.linie, rand: loc.rand });
      else {
        // Fără loc ales: cine lovește de aproape merge întâi în față, cine aruncă sau vindecă (Kaia, Elian) întâi în spate
        const randuri = f.faraAtac || f.atac?.tip !== 'apropiat' ? ['spate', 'fata'] : ['fata', 'spate'];
        Object.assign(f, randuri.flatMap((r) => [1, 0, 2].map((l) => ({ linie: l, rand: r }))).find((x) => !ocupate.has(`${x.linie}${x.rand}`)));
      }
      ocupate.add(`${f.linie}${f.rand}`);
    };
    for (const f of aliati) asaza(f, s.formatie[f.id]);
    // Aliații de o singură luptă (unchiul în scandalul din tavernă) nu intră în grup și nu-și salvează locul
    // „conditii” la un aliat: vine doar dacă s-a întâmplat ceva (lupta finală: doar cine a fost la foc în noaptea revoltei)
    for (const x of def.aliati || []) {
      if (aliati.some((f) => f.id === x.id)) continue;
      if (x.conditii && !def.test && !verifica(x.conditii, context(s))) continue;
      const r = recrut(x.id, x.varianta);
      if (!r) continue;
      const f = { ...r, temporar: true };
      asaza(f, x);
      aliati.push(f);
    }
    // Un aliat de o luptă pus în spate, pe o linie fără nimeni în față (lupta finală fără Bram: Elian), trece în
    // spatele cuiva care stă în față, ca să nu-l lovească orcii de aproape; formația se poate schimba oricum
    for (const f of aliati.filter((x) => x.temporar && x.rand === 'spate')) {
      if (aliati.some((x) => x.rand === 'fata' && x.linie === f.linie)) continue;
      const l = [1, 0, 2].find((l) => aliati.some((x) => x.rand === 'fata' && x.linie === l) && !aliati.some((x) => x.rand === 'spate' && x.linie === l));
      if (l != null) f.linie = l;
    }
    // Cu valuri (Groapa, lupta finală), întâi intră primul val; celelalte vin pe rând
    const inamici = inamiciDin(def.valuri ? def.valuri[0] : def.inamici, def);

    el.replaceChildren();
    el.hidden = false;
    // Harta de luptă a locului (imagine separată); până e încărcată, se vede scena locului
    // „fundalDupaLoc” (bătaia cu patrula de noapte, ales de Claude): lupta se vede pe harta de luptă a locului în care
    // te-a prins patrula (pădurea, câmpurile...), dacă are una; altfel pe „fundal” (piața). Altfel lupta din pădure
    // se vedea în piață
    const areHarta = (id) => id && joc.lume.get(idHartaLupta(id));
    const zona = (s.scena || '').split('.')[0];
    const fundal = (def.fundalDupaLoc && [s.scena, zona, ...(joc.date.lupte?.harti || []).filter((h) => h.startsWith(`${zona}.`))].find(areHarta)) || def.fundal || '';
    const scena = joc.lume.get(idHartaLupta(fundal)) || joc.lume.get(fundal);
    if (scena) el.append(elementImagine(candidati(scena.imagine, scena.variante, context(s)), { clasa: 'fundal fundal-lupta', fundal: true }));
    L = {
      def,
      harta: idHartaLupta(fundal),
      id: idLupta,
      toti: [...aliati.map((f) => ({ ...f, tabara: 'aliat' })), ...inamici.map((f) => ({ ...f, tabara: 'inamic' }))],
      // Valul de acum (0 = primul)
      val: 0,
      pauza: true,
      jurnal,
      numar,
      puneScut,
      ridica,
      // Obiectele de o singură folosire (toiagul) folosite în lupta asta; în lupta de test nu se țin minte în salvare
      folosite: new Set(),
    };
    L.elOrdine = div('ordine-lupta');
    // Medalioanele sunt o bucată separată, așezată de autor peste bară, ca să stea exact pe lemnul ei
    L.elMedalioane = div('medalioane-lupta');
    L.elJurnal = div('jurnal-lupta', def.valuri ? t('{nume} · Valul {n} din {total}', { nume: def.nume, n: 1, total: def.valuri.length }) : def.nume);
    L.elMeniu = div('lupta-meniu');
    L.elLocuri = div('locuri-lupta');
    const scenaLupta = div('scena-lupta');
    L.scena = scenaLupta;
    // Cine e sub mouse: întâi cei din față (z-index mai mare), pe forma pozei; dacă nu, numele și barele de deasupra.
    // Dintre cei atinși, o țintă valabilă are întâietate, ca un aliat suprapus să nu „fure” clicul pe un inamic
    const subMouse = (e) => {
      const ordine = [...L.toti].sort((a, b) => Number(b.el.style.zIndex) - Number(a.el.style.zIndex));
      // Un căzut se poate apăsa doar când e ținta unei puteri (vindecarea care ridică)
      const atinsi = ordine.filter((f) => (!f.cazut || f.el.classList.contains('tinta-valida')) && atinge(f, e.clientX, e.clientY));
      if (!atinsi.length) {
        const peBare = ordine.find((f) => {
          const r = f.el.querySelector('.bare-luptator').getBoundingClientRect();
          return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        });
        return peBare || null;
      }
      return atinsi.find((f) => f.el.classList.contains('tinta-valida')) || atinsi[0];
    };
    scenaLupta.addEventListener('click', (e) => {
      // Marcajele de loc (formația, „Schimbă locul”) au clicul lor
      if (!L?.laClic || e.target.closest('.loc-liber')) return;
      const f = subMouse(e);
      if (f) L.laClic(f);
    });
    // Cine e sub mouse primește clasa „sub-mouse”: strălucirea roșie a inamicilor apare doar atunci
    const marcheazaSubMouse = (f) => {
      if (!L) return;
      L.subMouse = f;
      arataBareHover(f);
      L.toti.forEach((x) => x.el.classList.toggle('sub-mouse', x === f));
      const doi = L.laClic && L.aDoua && f?.el.classList.contains('tinta-valida') ? L.aDoua(f) : null;
      L.toti.forEach((x) => x.el.classList.toggle('tinta-a-doua', x === doi));
      scenaLupta.classList.toggle('peste-tinta', !!f && !!L?.laClic && (f.el.classList.contains('tinta-valida') || f.tabara === 'aliat'));
    };
    scenaLupta.addEventListener('mousemove', (e) => {
      if (!L) return;
      // Oricând, nu doar când se alege ținta: cel de sub mouse se luminează fin și își arată numele
      marcheazaSubMouse(subMouse(e));
    });
    scenaLupta.addEventListener('mouseleave', () => marcheazaSubMouse(null));
    for (const f of L.toti) scenaLupta.append(creeazaElement(f));
    scenaLupta.append(L.elLocuri);
    const viteza = butonViteza();
    viteza.classList.add('viteza-lupta');
    // Interfața stă unde a pus-o autorul în editor (Aranjare → „Ecranul de luptă: interfața”); conținutul fiecărei
    // bucăți se măsoară din înălțimea ei (--h), ca o bară micșorată să-și micșoreze și medalioanele, și butoanele
    const ui = joc.lume.get('lupta_interfata');
    const bucati = { bara_sus: L.elOrdine, medalioane: L.elMedalioane, jurnal: L.elJurnal, actiuni: L.elMeniu, viteza };
    // Tabla de acțiuni are două locuri: cel de luptă (jos) și cel de la formație (în locul barii de sus)
    L.pune = (elem, id) => {
      const i = ui?.obiecte.findIndex((o) => o.id === id) ?? -1;
      if (i < 0) return;
      const p = pozitie(joc.date.aranjare.lupta_interfata, ui.obiecte[i], i);
      elem.classList.add('bucata-lupta');
      aplicaPozitie(elem, p);
      elem.style.zIndex = '';
      elem.style.setProperty('--h', `${p.scara * INALTIME}px`);
    };
    for (const [id, elem] of Object.entries(bucati)) L.pune(elem, id);
    el.append(scenaLupta, L.elOrdine, L.elMedalioane, L.elJurnal, L.elMeniu, viteza);
    actualizeazaBare();

    // Cu mai mulți aliați, formația se poate schimba înainte de începere
    if (aliati.length > 1) pregatire();
    else start();
  }

  function start() {
    L.elMeniu.classList.remove('alege-loc');
    // Abia acum apar bara turelor și jurnalul, iar tabla coboară la locul ei de luptă
    L.elOrdine.hidden = false;
    L.elMedalioane.hidden = false;
    L.elJurnal.hidden = false;
    L.pune(L.elMeniu, 'actiuni');
    L.elMeniu.hidden = true;
    // Cel cu steagul satului îl ridică de la început: ceilalți știu de ce lovesc mai tare
    for (const f of L.toti.filter((x) => x.steag && !x.cazut)) jurnal(t('{nume} ridică steagul satului: ceilalți lovesc cu +{plus} cât stă el în picioare.', { nume: f.nume, plus: f.steag.atac }));
    marcheazaToba();
    L.pauza = false;
    requestAnimationFrame(bucla);
  }

  function pregatire() {
    // Formația (decis de autor): fără bara turelor și jurnal; doar tabla cu „Începe lupta”, sus, în locul barii
    L.elOrdine.hidden = true;
    L.elMedalioane.hidden = true;
    L.elJurnal.hidden = true;
    L.pune(L.elMeniu, 'formatie');
    let ales = null;
    const gata = () => {
      L.toti.forEach(aseaza);
      ales.el.classList.remove('la-rand');
      ales = null;
      arataLocuri();
    };
    const arataLocuri = () => {
      L.elLocuri.replaceChildren();
      if (!ales) return;
      if (ales.lat) {
        // Personajul lat schimbă linia întreagă cu cei de pe linia aleasă
        for (const linie of [0, 1, 2]) {
          if (linie === ales.linie) continue;
          marcajLinie(linie, () => {
            for (const o of L.toti.filter((x) => x.tabara === 'aliat' && x.linie === linie)) o.linie = ales.linie;
            ales.linie = linie;
            gata();
          });
        }
        return;
      }
      for (const linie of [0, 1, 2]) {
        for (const rand of ['fata', 'spate']) {
          const loc = div('loc-liber');
          const p = locPeHarta('aliat', linie, rand);
          loc.style.left = `${p.x * 100}%`;
          loc.style.top = `${p.y * 100}%`;
          const altul = laLoc('aliat', linie, rand);
          // Peste un personaj lat nu se poate pune cineva (el ține toată linia)
          if (altul?.lat) continue;
          loc.onclick = () => {
            if (altul) Object.assign(altul, { linie: ales.linie, rand: ales.rand });
            Object.assign(ales, { linie, rand });
            gata();
          };
          L.elLocuri.append(loc);
        }
      }
    };
    L.laClic = (f) => {
      if (f.tabara !== 'aliat') return;
      ales?.el.classList.remove('la-rand');
      ales = f;
      f.el.classList.add('la-rand');
      arataLocuri();
    };
    L.elMeniu.hidden = false;
    const incepe = buton(t('Începe lupta'), () => {
        L.laClic = null;
        L.elLocuri.replaceChildren();
        L.toti.forEach((f) => f.el.classList.remove('la-rand'));
        start();
      });
    incepe.className = 'buton buton-mic-meniu';
    L.elMeniu.replaceChildren(div('titlu-meniu-lupta', t('Formația: click pe un aliat, apoi pe locul nou')), incepe);
  }

  function termina(rezultat) {
    const s = joc.stare;
    const vale = L.toti.find((f) => f.id === 'vale');
    // Formația rămâne salvată pentru lupta următoare
    if (!L.def.test) for (const f of L.toti.filter((x) => x.tabara === 'aliat' && !x.temporar)) s.formatie[f.id] = { linie: f.linie, rand: f.rand };
    // „dupaFuga”: unde ajunge Vale când fuge (din pivniță fuge sus, nu rămâne lângă șobolani)
    const parte = rezultat === 'victorie' ? L.def.victorie : rezultat === 'infrangere' ? L.def.infrangere : L.def.dupaFuga || null;
    const titlu = { victorie: t('Victorie!'), infrangere: t('Înfrângere'), fuga: t('Ai fugit') }[rezultat];
    // Un jingle scurt la victorie și la înfrângere; la fugă revine direct ambianța
    if (rezultat === 'fuga') joc.sunet.muzica(null);
    else if (!L.def.faraMuzica) joc.sunet.muzica(rezultat, { repetat: false });
    L.elMeniu.hidden = true;
    // Rezultatul stă pe panoul mic (același ca la Dormi), peste câmpul de luptă
    const fundalRezultat = div('rezultat-lupta');
    const panou = div('panou-actiune');
    fundalRezultat.append(panou);
    el.append(fundalRezultat);
    const continua = buton(t('Continuă'), () => {
        joc.sunet.muzica(null);
        // Lupta de test nu lasă urme: nici viață pierdută, nici timp trecut
        if (L.def.test) {
          el.hidden = true;
          el.replaceChildren();
          L = null;
          return joc.dupaLupta(null, 0);
        }
        // Cu toiagul și fluierul date din F2 („obiecteFinale”), folosirea nu se ține minte: Vale nu le are cu adevărat
        if (!L.def.obiecteFinale) for (const id of L.folosite) s.stari[`folosit_${id}`] = 'da';
        if (vale) s.nevoi.viata = vale.cazut ? cfg.viataDupaCadere : Math.max(1, vale.viata);
        s.nevoi.stamina = Math.max(0, s.nevoi.stamina - cfg.staminaConsumata);
        el.hidden = true;
        el.replaceChildren();
        L = null;
        joc.dupaLupta(parte?.efecte, cfg.minute);
      });
    continua.className = 'buton buton-mic-meniu';
    panou.append(div('titlu-meniu', titlu), ...(parte?.text ? [div('text-anunt', parte.text)] : []), continua);
    L.pauza = true;
  }

  return { porneste, activa: () => !!L };
}
