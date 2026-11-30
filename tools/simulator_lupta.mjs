// Simulatorul de lupte (bucata „echilibrul luptelor”): joacă mii de lupte după aceleași reguli ca src/lupta.js, fără
// ecran, ca să se vadă cât de grea e fiecare luptă (procentul de victorii, cât rămâne din echipă). Aliații joacă „ca
// un jucător priceput” (o politică simplă, scrisă mai jos), iar inamicii exact ca în joc (randInamic din lupta.js).
// Nu face parte din joc: doar o unealtă de echilibrare. Rulare: node tools/simulator_lupta.mjs [scenariu]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { completeazaVal } from '../src/valuri.js';

const RADACINA = join(dirname(fileURLToPath(import.meta.url)), '..');
const citeste = (f) => JSON.parse(readFileSync(join(RADACINA, 'data', f), 'utf8'));
export const DATE = { config: citeste('config.json'), lupte: citeste('lupte.json'), items: citeste('items.json'), npcs: citeste('npcs.json') };

// Zaruri cu sămânță, ca o rulare să poată fi repetată
function rng(samanta) {
  let a = samanta >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const cfgL = () => DATE.config.lupta;
const obiect = (id) => DATE.items.obiecte[id];
const personaj = (id) => DATE.npcs.personaje.find((p) => p.id === id);

// ---------- luptătorii ----------
function dinDate(id, x, nume, R) {
  return {
    id,
    nume,
    viata: x.viata,
    viataMax: x.viata,
    staminaMax: x.staminaMax,
    atac: x.atac || cfgL().pumni,
    faraAtac: !!x.faraAtac,
    armura: x.armura || 0,
    armuraMax: x.armura || 0,
    blocare: x.blocare ?? cfgL().blocareImplicita,
    abilitati: x.abilitati || [],
    abilitatiBlocate: x.abilitatiBlocate || [],
    toba: x.toba || null,
    steag: x.steag || null,
    lat: x.locuri === 2,
    bara: Math.floor(R() * 31),
  };
}

function cuVarianta(lupta, varianta) {
  const v = varianta && lupta.variante?.[varianta];
  if (!v) return lupta;
  const x = { ...lupta, ...v };
  if (v.doarAbilitati) x.abilitatiBlocate = (lupta.abilitati || []).map((a) => a.id).filter((id) => !v.doarAbilitati.includes(id));
  return x;
}

// Vale după echipament: { arma, scut, piese: [id...], bonus, viata, odihnit }
function vale(e, R) {
  const arma = e.arma ? obiect(e.arma) : null;
  const scut = e.scut ? obiect(e.scut) : null;
  const atac = { ...(arma?.atac || cfgL().pumni) };
  atac.min += e.bonus || 0;
  atac.max += e.bonus || 0;
  const armura = [...(e.piese || []), ...(e.scut ? [e.scut] : [])].reduce((s, id) => s + (obiect(id).armura || 0), 0);
  return {
    id: 'vale',
    nume: 'Vale',
    viata: e.viata ?? 100,
    viataMax: 100,
    staminaMax: cfgL().vale.staminaMax,
    atac,
    armura,
    armuraMax: armura,
    blocare: scut?.blocare ?? cfgL().blocareImplicita,
    abilitati: [],
    abilitatiBlocate: [],
    bara: e.odihnit === false ? 0 : 50,
    R,
  };
}

function recrut(id, varianta, R) {
  const p = personaj(id);
  return dinDate(id, cuVarianta(p.lupta, varianta), p.nume, R);
}

// „putere” la luptă (lupte.json): inamicii ei sunt mai tari decât în restul jocului (Groapa, lupta finală), fără să se
// schimbe orcii din luptele de la început; aceeași regulă ca în src/lupta.js
export function cuPutere(f, p) {
  if (!p) return f;
  const viata = Math.round(f.viata * (p.viata ?? 1));
  const armura = Math.round(f.armura * (p.armura ?? 1));
  const atac = f.atac ? { ...f.atac, min: Math.round(f.atac.min * (p.atac ?? 1)), max: Math.round(f.atac.max * (p.atac ?? 1)) } : f.atac;
  return { ...f, viata, viataMax: viata, armura, armuraMax: armura, atac, staminaMax: Math.round(f.staminaMax * (p.viteza ?? 1)) };
}

// ---------- o luptă ----------
// sc: { lupta: id din lupte.json | def, aliati: [{ id | 'vale', ..., linie, rand, varianta }], vale: {...},
//       obiecte: { potiune_viata: n, ... }, toiag, fluier, politica: {...} }
export function simuleaza(sc, samanta = 1) {
  const R = rng(samanta);
  const intre = (a, b) => a + Math.floor(R() * (b - a + 1));
  const def = typeof sc.lupta === 'string' ? DATE.lupte.lupte[sc.lupta] : sc.lupta;
  const pol = { toiagLaVal: 3, fluierLaVal: 4, pragPotiune: 0.3, pragVindecare: 0.55, pragRotire: 0.3, ...(sc.politica || {}) };
  const obiecte = { ...(sc.obiecte || {}) };
  const toti = [];
  for (const a of sc.aliati) {
    const f = a.id === 'vale' ? vale(sc.vale || {}, R) : recrut(a.id, a.varianta, R);
    Object.assign(f, { tabara: 'aliat', linie: a.linie, rand: f.lat ? 'fata' : a.rand });
    toti.push(f);
  }
  const inamiciDin = (lista) => completeazaVal(lista, def, DATE.lupte.inamici, R).map((x) => ({ ...cuPutere(dinDate(x.id, DATE.lupte.inamici[x.id], x.id, R), def.putere), tabara: 'inamic', linie: x.linie, rand: x.rand }));
  const valuri = def.valuri || [def.inamici];
  let val = 0;
  let L = { toti: [...toti, ...inamiciDin(valuri[0])], folosite: new Set() };
  const vii = (tab) => L.toti.filter((f) => f.tabara === tab && !f.cazut);
  const laLoc = (tab, linie, rand) => L.toti.find((f) => f.tabara === tab && f.linie === linie && (f.rand === rand || f.lat));
  const alt = (tab) => (tab === 'aliat' ? 'inamic' : 'aliat');
  function tintePosibile(sursa, tip) {
    const altii = vii(alt(sursa.tabara));
    if (tip !== 'apropiat') return altii;
    return altii.filter((x) => {
      if (x.rand === 'fata') return true;
      const fata = laLoc(x.tabara, x.linie, 'fata');
      return !fata || fata.cazut;
    });
  }
  const poateAtaca = (f) => !(f.atac.tip === 'apropiat' && f.rand === 'spate');
  const bonusToba = (s) => (s.intaritDe || []).filter((x) => !x.cazut).reduce((t, x) => t + (x.toba?.atac || 0), 0);
  const bonusSteag = (s) => L.toti.filter((x) => x.steag && x !== s && !x.cazut && x.tabara === s.tabara).reduce((t, x) => t + (x.steag.atac || 0), 0);
  const stat = { lovituriAliati: 0, daunePrimite: 0 };

  function cade(f) {
    f.viata = 0;
    f.cazut = true;
    f.otrava = null;
  }
  function loveste(sursa, tinta, factor = 1) {
    if (tinta.scut) {
      tinta.scut = false;
      return 0;
    }
    let d = Math.round((intre(sursa.atac.min, sursa.atac.max) + bonusToba(sursa) + bonusSteag(sursa)) * factor);
    if (tinta.apara) d = Math.max(1, Math.round(d * (1 - tinta.blocare)));
    const dinArmura = Math.min(tinta.armura, d);
    tinta.armura -= dinArmura;
    tinta.viata -= d - dinArmura;
    if (tinta.tabara === 'aliat') stat.daunePrimite += d;
    if (sursa.atac.otrava && tinta.viata > 0) tinta.otrava = { ...sursa.atac.otrava };
    if (tinta.viata <= 0) cade(tinta);
    return d;
  }
  function tobosariSinguri() {
    for (const tab of ['inamic', 'aliat']) {
      const r = vii(tab);
      if (r.length && r.every((x) => x.toba)) r.forEach(cade);
    }
  }
  const deAproape = (x) => !x.toba && x.atac?.tip === 'apropiat';
  function locInFata(f) {
    if (f.lat) return null;
    const linii = [f.linie, ...[0, 1, 2].filter((l) => l !== f.linie)];
    const linie = linii.find((l) => !laLoc(f.tabara, l, 'fata'));
    if (linie !== undefined) return { linie, rand: 'fata' };
    const inFata = laLoc(f.tabara, f.linie, 'fata');
    return inFata && !inFata.lat && (inFata.cazut || !deAproape(inFata)) ? { linie: f.linie, rand: 'fata' } : null;
  }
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
  function muta(sursa, linie, rand) {
    const altul = laLoc(sursa.tabara, linie, rand);
    if (altul && altul !== sursa) Object.assign(altul, { linie: sursa.linie, rand: sursa.rand });
    Object.assign(sursa, { linie, rand });
  }

  // Atacurile speciale ale lui Bram și Roderick (cerute de autor): a doua țintă e cea de deasupra/dedesubt (Bram)
  // sau cea din spatele țintei (Roderick)
  function aDouaTinta(sursa, a, tinta) {
    if (a.forma === 'spate') {
      if (tinta.rand !== 'fata' || tinta.lat) return null;
      const s = laLoc(tinta.tabara, tinta.linie, 'spate');
      return s && !s.cazut && s !== tinta ? s : null;
    }
    // „vertical”: pe linia de deasupra sau de dedesubt, în același rând, dacă poate fi lovit de aproape
    const valide = tintePosibile(sursa, 'apropiat');
    const cand = [tinta.linie - 1, tinta.linie + 1]
      .map((l) => valide.find((x) => x !== tinta && x.linie === l && (x.rand === tinta.rand || x.lat || tinta.lat)))
      .filter(Boolean);
    return cand.sort((x, y) => x.viata + x.armura - (y.viata + y.armura))[0] || null;
  }

  const randulDinFata = (sursa) => vii(alt(sursa.tabara)).filter((x) => x.rand === 'fata' || x.lat);
  function executa(sursa, act) {
    sursa.apara = false;
    sursa.incetinire = 1;
    sursa.ture = (sursa.ture || 0) + 1;
    if (act.tip === 'atac') {
      loveste(sursa, act.tinta);
      if (sursa.tabara === 'aliat') stat.lovituriAliati++;
      if (sursa.atac.ricoseu > 1) {
        const altii = vii(alt(sursa.tabara)).filter((x) => x !== act.tinta);
        for (let i = 1; i < sursa.atac.ricoseu && altii.length; i++) loveste(sursa, altii.splice(Math.floor(R() * altii.length), 1)[0]);
      }
    } else if (act.tip === 'special') {
      const a = act.abilitate;
      loveste(sursa, act.tinta, a.factor ?? 1);
      if (act.a2) loveste(sursa, act.a2, a.factor ?? 1);
      sursa.specialLa = sursa.ture + 1;
    } else if (act.tip === 'rand') {
      // Lovitura colectorului peste tot rândul din față (ca în joc)
      for (const x of randulDinFata(sursa)) loveste(sursa, x, act.abilitate.factor ?? 1);
      sursa.specialLa = sursa.ture + (act.abilitate.laFiecare ?? 2) - 1;
    } else if (act.tip === 'aparare') sursa.apara = true;
    else if (act.tip === 'muta') muta(sursa, act.linie, act.rand);
    else if (act.tip === 'abilitate') {
      const a = act.abilitate;
      // Vindecarea ridică și un aliat căzut, cu viața ei, de la bara goală (ca în joc)
      if (a.id === 'vindecare' && act.tinta.cazut) Object.assign(act.tinta, { cazut: false, viata: Math.min(act.tinta.viataMax, intre(a.min, a.max)), bara: 0, apara: false });
      else if (a.id === 'vindecare') act.tinta.viata = Math.min(act.tinta.viataMax, act.tinta.viata + intre(a.min, a.max));
      if (a.id === 'golesteBara') act.tinta.bara = 0;
      if (a.id === 'scutLumina') act.tinta.scut = true;
      sursa.bara = 0;
      sursa.incetinire = 100 / (100 + (a.cost || 0));
      return;
    } else if (act.tip === 'toiag') {
      L.folosite.add('toiag');
      for (const x of vii(alt(sursa.tabara))) x.bara = 0;
      for (const x of vii(sursa.tabara)) x.scut = true;
    } else if (act.tip === 'fluier') {
      L.folosite.add('fluier');
      const rana = obiect('fluier')?.luptaFinala?.rana ?? 0.5;
      for (const x of vii(alt(sursa.tabara))) {
        x.viata = Math.max(0, x.viata - Math.max(1, Math.round(x.viataMax * rana)));
        if (x.viata <= 0) cade(x);
      }
      // După ambuscadă intră Finn, cu cuțitele aruncate, pe un loc liber (întâi în spate), ca în joc (intraInLupta)
      const intra = obiect('fluier')?.luptaFinala?.intra;
      if (intra && !L.toti.some((x) => x.id === intra.id)) {
        const loc = ['spate', 'fata'].flatMap((rand) => [1, 0, 2].map((linie) => ({ linie, rand }))).find((x) => !laLoc(sursa.tabara, x.linie, x.rand));
        if (loc) L.toti.push(Object.assign(recrut(intra.id, intra.varianta, R), { tabara: sursa.tabara, ...loc }));
      }
    } else if (act.tip === 'obiect') {
      const d = obiect(act.id);
      obiecte[act.id]--;
      act.tinta.viata = Math.min(act.tinta.viataMax, act.tinta.viata + (d.efecte?.nevoi?.viata || 0));
      if (d.lupta?.armura) {
        act.tinta.armura += d.lupta.armura;
        act.tinta.armuraMax += d.lupta.armura;
      }
      if (d.lupta?.atac) act.tinta.atac = { ...act.tinta.atac, min: act.tinta.atac.min + d.lupta.atac, max: act.tinta.atac.max + d.lupta.atac };
      if (d.vindecaOtrava) act.tinta.otrava = null;
    } else if (act.tip === 'toba') {
      const tinta = vii(sursa.tabara)
        .filter((x) => !x.toba && !(x.intaritDe || []).includes(sursa))
        .sort((a, b) => (b.atac?.max || 0) - (a.atac?.max || 0))[0];
      if (tinta) (tinta.intaritDe ||= []).push(sursa);
    }
    sursa.bara = 0;
  }

  function randInamic(f) {
    if (f.toba) {
      const spate = !vii(f.tabara).every((x) => x.toba) && locInSpate(f);
      return executa(f, spate ? { tip: 'muta', ...spate } : { tip: 'toba' });
    }
    const ci = cfgL().inamici || {};
    if (!poateAtaca(f)) {
      const loc = locInFata(f);
      return executa(f, loc ? { tip: 'muta', ...loc } : { tip: 'aparare' });
    }
    const spate = locInSpate(f);
    if (spate) return executa(f, { tip: 'muta', ...spate });
    const tinte = tintePosibile(f, f.atac.tip);
    if (!tinte.length) return executa(f, { tip: 'aparare' });
    const rand = (f.abilitati || []).find((a) => a.tip === 'lovesteRandul');
    if (rand && (f.ture || 0) >= (f.specialLa ?? (rand.dinTura ?? 2) - 1) && randulDinFata(f).length >= 2) return executa(f, { tip: 'rand', abilitate: rand });
    const ranit = f.viata < f.viataMax * (ci.pragRanit ?? 0.35);
    // Cu viața de tot pe sfârșit (cerut de autor: 4 sau mai puțin), apărarea nu-l mai salvează: doar lovește sau se mută
    const peSfarsit = f.viata <= (ci.faraAparareLaViata ?? 4);
    if (!peSfarsit && R() < (ranit ? ci.sansaAparareRanit ?? 0.35 : ci.sansaAparare ?? 0.1)) return executa(f, { tip: 'aparare' });
    executa(f, { tip: 'atac', tinta: tinte[intre(0, tinte.length - 1)] });
  }

  // ---------- jucătorul (o politică simplă, de jucător priceput) ----------
  const ramas = (x) => x.viata + x.armura;
  const mediu = (f) => (f.atac.min + f.atac.max) / 2 + bonusSteag(f);
  // Pe cine lovește: întâi cine cade acum, apoi toboșarul, apoi cel mai slăbit
  function alegeTinta(f, lista) {
    const m = mediu(f);
    const moare = lista.filter((x) => ramas(x) <= m).sort((a, b) => (b.atac?.max || 0) - (a.atac?.max || 0));
    if (moare.length) return moare[0];
    const toba = lista.find((x) => x.toba);
    if (toba) return toba;
    return [...lista].sort((a, b) => ramas(a) - ramas(b))[0];
  }
  function randAliat(f) {
    const echipa = vii('aliat');
    const inamici = vii('inamic');
    const slab = [...echipa].sort((a, b) => a.viata / a.viataMax - b.viata / b.viataMax)[0];
    // Obiectele lui Vale (toiagul, fluierul) doar în lupta finală, o dată
    if (f.id === 'vale' && def.finala) {
      if (sc.toiag && !L.folosite.has('toiag') && (val >= pol.toiagLaVal || echipa.reduce((s, x) => s + x.viata, 0) < echipa.reduce((s, x) => s + x.viataMax, 0) * 0.4)) return executa(f, { tip: 'toiag' });
      if (sc.fluier && !L.folosite.has('fluier') && val >= pol.fluierLaVal && inamici.length >= 4) return executa(f, { tip: 'fluier' });
    }
    // Elian: întâi ridică un aliat căzut (cel cu viața cea mai mare: Bram, apoi ceilalți), apoi vindecă pe cel mai
    // slăbit, altfel scut pe cel din față, altfel golește bara celui mai periculos
    if (f.faraAtac) {
      const ab = (id) => f.abilitati.find((a) => a.id === id && !f.abilitatiBlocate.includes(id));
      const cazut = L.toti.filter((x) => x.tabara === 'aliat' && x.cazut).sort((a, b) => b.viataMax - a.viataMax)[0];
      if (cazut && ab('vindecare')?.ridica) return executa(f, { tip: 'abilitate', abilitate: ab('vindecare'), tinta: cazut });
      if (ab('vindecare') && slab.viata / slab.viataMax < pol.pragVindecare) return executa(f, { tip: 'abilitate', abilitate: ab('vindecare'), tinta: slab });
      const fata = echipa.filter((x) => x.rand === 'fata' && !x.scut).sort((a, b) => a.viata / a.viataMax - b.viata / b.viataMax)[0];
      if (ab('scutLumina') && fata) return executa(f, { tip: 'abilitate', abilitate: ab('scutLumina'), tinta: fata });
      const periculos = [...inamici].filter((x) => !x.toba).sort((a, b) => (b.atac?.max || 0) * (b.bara + 50) - (a.atac?.max || 0) * (a.bara + 50))[0];
      if (ab('golesteBara') && periculos) return executa(f, { tip: 'abilitate', abilitate: ab('golesteBara'), tinta: periculos });
      if (ab('vindecare') && slab.viata < slab.viataMax) return executa(f, { tip: 'abilitate', abilitate: ab('vindecare'), tinta: slab });
      return executa(f, { tip: 'aparare' });
    }
    // O poțiune, dacă cineva e foarte slăbit
    if (slab.viata / slab.viataMax < pol.pragPotiune) {
      for (const id of ['potiune_viata', 'pansament']) if (obiecte[id] > 0) return executa(f, { tip: 'obiect', id, tinta: slab });
    }
    // Leacul de otravă pe cel otrăvit care mai are de suferit (cumpărat de la Bătrâna Morwen)
    const otravit = echipa.find((x) => x.otrava && x.otrava.ture >= 2 && x.viata / x.viataMax < 0.7);
    if (otravit && obiecte.leac_otrava > 0) return executa(f, { tip: 'obiect', id: 'leac_otrava', tinta: otravit });
    // La început de val, pielea de piatră și furia pe cei din față
    if (obiecte.potiune_piatra > 0 && f.rand === 'fata' && !f.piatra && inamici.length >= 4) {
      f.piatra = true;
      return executa(f, { tip: 'obiect', id: 'potiune_piatra', tinta: f });
    }
    if (obiecte.potiune_furie > 0 && f.rand === 'fata' && !f.furie && inamici.length >= 4) {
      f.furie = true;
      return executa(f, { tip: 'obiect', id: 'potiune_furie', tinta: f });
    }
    // Cel de aproape, din spate: trece în față, cu mutările permise în joc (alegeLoc din lupta.js): pe aceeași
    // linie, schimb cu cel din față dacă a căzut sau e mult mai slăbit decât el (un jucător bun îl trage în spate);
    // pe altă linie, doar pe un loc cu totul gol (un căzut ține locul); niciodată peste un personaj lat
    if (!poateAtaca(f)) {
      if (!f.lat) {
        const inFata = laLoc('aliat', f.linie, 'fata');
        const frac = (x) => x.viata / x.viataMax;
        if (!inFata || (!inFata.lat && (inFata.cazut || (frac(inFata) < pol.pragRotire && frac(f) > frac(inFata) + 0.3)))) return executa(f, { tip: 'muta', linie: f.linie, rand: 'fata' });
        const gol = [0, 1, 2].find((l) => !laLoc('aliat', l, 'fata') && !laLoc('aliat', l, 'spate')?.lat);
        if (gol !== undefined) return executa(f, { tip: 'muta', linie: gol, rand: 'fata' });
      }
      return executa(f, { tip: 'aparare' });
    }
    const valide = tintePosibile(f, f.atac.tip);
    if (!valide.length) return executa(f, { tip: 'aparare' });
    // Atacul special, dacă e gata și prinde doi
    const sp = f.abilitati.find((a) => a.tip === 'atacDublu');
    if (sp && (f.ture || 0) >= (f.specialLa || 0)) {
      let best = null;
      for (const x of valide) {
        const a2 = aDouaTinta(f, sp, x);
        if (a2 && (!best || ramas(x) + ramas(a2) < best.s)) best = { x, a2, s: ramas(x) + ramas(a2) };
      }
      if (best) return executa(f, { tip: 'special', abilitate: sp, tinta: best.x, a2: best.a2 });
    }
    return executa(f, { tip: 'atac', tinta: alegeTinta(f, valide) });
  }

  // ---------- bucla: cine se umple primul joacă ----------
  const vit = cfgL().viteza;
  let pasi = 0;
  while (pasi++ < 5000) {
    const vi = L.toti.filter((f) => !f.cazut);
    let t = Infinity;
    for (const f of vi) t = Math.min(t, Math.max(0, 100 - f.bara) / (f.staminaMax * vit * (f.incetinire ?? 1)));
    for (const f of vi) f.bara += f.staminaMax * vit * (f.incetinire ?? 1) * t;
    const gata = vi.filter((f) => f.bara >= 100 - 1e-9).sort((a, b) => b.bara - a.bara)[0];
    gata.bara = 100;
    if (gata.otrava) {
      gata.viata = Math.max(0, gata.viata - gata.otrava.daune);
      if (--gata.otrava.ture <= 0) gata.otrava = null;
      if (gata.viata <= 0) {
        cade(gata);
        tobosariSinguri();
        gata.bara = 0;
      }
    }
    if (!gata.cazut) (gata.tabara === 'aliat' ? randAliat : randInamic)(gata);
    tobosariSinguri();
    if (!vii('aliat').length) return { victorie: false, val, ...rezumat() };
    if (!vii('inamic').length) {
      if (val + 1 < valuri.length) {
        val++;
        L.toti = [...L.toti.filter((x) => x.tabara !== 'inamic'), ...inamiciDin(valuri[val])];
      } else return { victorie: true, val, ...rezumat() };
    }
  }
  return { victorie: false, val, blocat: true, ...rezumat() };
  function rezumat() {
    const al = L.toti.filter((x) => x.tabara === 'aliat');
    return { cazuti: al.filter((x) => x.cazut).length, viataRamasa: al.reduce((s, x) => s + Math.max(0, x.viata), 0) / al.reduce((s, x) => s + x.viataMax, 0), valeViata: al.find((x) => x.id === 'vale')?.viata ?? 0, ...stat };
  }
}

// N lupte, rezultatul pe scurt
export function ruleaza(sc, n = 2000) {
  let v = 0;
  let cazuti = 0;
  let viata = 0;
  const valuri = {};
  for (let i = 0; i < n; i++) {
    const r = simuleaza(sc, i + 1);
    if (r.victorie) {
      v++;
      cazuti += r.cazuti;
      viata += r.viataRamasa;
    } else valuri[r.val + 1] = (valuri[r.val + 1] || 0) + 1;
  }
  return { victorii: v / n, cazutiLaVictorie: v ? cazuti / v : 0, viataLaVictorie: v ? viata / v : 0, pierduteLaValul: valuri };
}

// ---------- raportul: node tools/simulator_lupta.mjs [filtru] ----------
// Scenariile cu care s-au ales cifrele (bucata „echilibrul luptelor”): echipamentul și aliații pe care îi poate avea
// Vale la momentul fiecărei lupte
const TATA = { arma: 'sabia_tata', piese: ['coif_tata', 'platosa_tata', 'jambiere_tata'], bonus: 2 };
const FIER = { arma: 'sabie', scut: 'scut_fier', piese: ['coif_fier', 'platosa_fier', 'jambiere_fier'], bonus: 2 };
const PIELE = { arma: 'sabie', scut: 'scut_lemn', piese: ['gluga', 'vesta_piele', 'jambiere_piele'] };
const SABIE = { arma: 'sabie' };
const POTIUNI = { potiune_viata: 3, pansament: 3, potiune_piatra: 2, potiune_furie: 2, leac_otrava: 2 };
const MULTE = { potiune_viata: 10, pansament: 5, potiune_piatra: 3, potiune_furie: 3, leac_otrava: 4 };
const PUTINE = { potiune_viata: 2, pansament: 2 };
// Kaia pe Ember ține un singur loc, în spate (cerut de autor), deci în față încap Vale, Bram și Roderick
const LOC = { vale: [1, 'fata'], vanatoare: [1, 'spate'], fierar: [2, 'fata'], soldat: [0, 'fata'], mag: [2, 'spate'] };
// Cei din spate (Kaia, Elian) stau, ca în joc, în spatele cuiva care e în față (asazaInSpate în lupta.js)
const echipa = (ids) => {
  const e = ids.map((id) => ({ id, linie: LOC[id][0], rand: LOC[id][1], varianta: id === 'soldat' ? 'steag' : undefined }));
  for (const a of e.filter((x) => x.rand === 'spate')) {
    if (e.some((x) => x.rand === 'fata' && x.linie === a.linie)) continue;
    const l = [1, 0, 2].find((l) => e.some((x) => x.rand === 'fata' && x.linie === l) && !e.some((x) => x.rand === 'spate' && x.linie === l));
    if (l != null) a.linie = l;
  }
  return e;
};
const TOTI = ['vale', 'vanatoare', 'fierar', 'soldat', 'mag'];
const fara = (id) => TOTI.filter((x) => x !== id);
const fin = (ids, extra = {}) => ({ lupta: 'lupta_finala', aliati: echipa(ids), vale: TATA, obiecte: POTIUNI, toiag: true, fluier: true, ...extra });
const V = { id: 'vale', linie: 1, rand: 'fata' };
const IN_GROAPA = { fierar: { id: 'fierar', linie: 2, rand: 'fata' }, soldat: { id: 'soldat', linie: 0, rand: 'fata' }, vanatoare: { id: 'vanatoare', linie: 0, rand: 'fata', varianta: 'groapa' }, mag: { id: 'mag', linie: 2, rand: 'spate', varianta: 'groapa' } };
const groapa = (lupta, vale, ...cu) => ({ lupta, aliati: [V, ...cu.map((id) => IN_GROAPA[id])], vale, obiecte: PUTINE });
export const SCENARII = {
  'Finala: toți, armura tatei, toiagul, fluierul, poțiuni': fin(TOTI),
  'Finala: fără poțiuni': fin(TOTI, { obiecte: {} }),
  'Finala: fără toiag și fluier': fin(TOTI, { toiag: false, fluier: false }),
  'Finala: cu setul de fier, nu al tatei': fin(TOTI, { vale: FIER }),
  'Finala: fără Bram': fin(fara('fierar')),
  'Finala: fără Roderick': fin(fara('soldat')),
  'Finala: fără Roderick, multe poțiuni': fin(fara('soldat'), { obiecte: MULTE }),
  'Finala: fără Elian': fin(fara('mag')),
  'Finala: fără Elian, multe poțiuni': fin(fara('mag'), { obiecte: MULTE }),
  'Finala: doar Vale și Kaia, multe poțiuni': fin(['vale', 'vanatoare'], { obiecte: MULTE }),
  'Vânătoare: 2 lupi, sabie': { lupta: 'vanatoare_lupi_2', aliati: [V], vale: SABIE },
  'Vânătoare: 3 lupi, sabie': { lupta: 'vanatoare_lupi_3', aliati: [V], vale: SABIE },
  'Vânătoare: 4 lupi, piele': { lupta: 'vanatoare_lupi_4', aliati: [V], vale: PIELE },
  'Vânătoare: mistrețul, sabie': { lupta: 'vanatoare_mistret', aliati: [V], vale: SABIE },
  'Lupul negru (cu Kaia), sabie': { lupta: 'lupta_lup_negru', aliati: [V, { id: 'vanatoare', linie: 0, rand: 'fata' }], vale: SABIE },
  'Cuștile (Kaia pe jos, Finn), piele': { lupta: 'custi_vanatori', aliati: [V, { id: 'vanatoare', linie: 0, rand: 'fata', varianta: 'groapa' }, { id: 'hot', linie: 2, rand: 'fata' }], vale: PIELE, obiecte: PUTINE },
  'Groapa ușor: singur, sabie': groapa('groapa_usor', SABIE),
  'Groapa mediu: singur, piele': groapa('groapa_mediu', PIELE),
  'Groapa mediu: piele, Bram și Kaia': groapa('groapa_mediu', PIELE, 'fierar', 'vanatoare'),
  'Groapa greu: piele, Bram și Kaia': groapa('groapa_greu', PIELE, 'fierar', 'vanatoare'),
  'Groapa greu: piele, Bram și Elian': groapa('groapa_greu', PIELE, 'fierar', 'mag'),
  'Groapa greu: fier, Roderick și Elian': groapa('groapa_greu', FIER, 'soldat', 'mag'),
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const filtru = process.argv[2];
  for (const [nume, sc] of Object.entries(SCENARII)) {
    if (filtru && !nume.toLowerCase().includes(filtru.toLowerCase())) continue;
    const r = ruleaza(sc, Number(process.env.N || 1000));
    console.log(`${nume.padEnd(56)} ${(r.victorii * 100).toFixed(0).padStart(4)}% câștigate | căzuți la victorie ${r.cazutiLaVictorie.toFixed(1)} | viață rămasă ${(r.viataLaVictorie * 100).toFixed(0)}%`);
  }
}
