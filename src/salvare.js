import { VERSIUNE_SALVARE } from './stare.js';
// Mesajele de mai jos ajung pe ecran (Meniu → Încarcă), deci sunt în limba jocului
import { t } from './limba.js';

// Fiecare migrare duce o salvare de la versiunea n la n+1, ca un joc început mai demult să meargă mai departe
const migrari = {
  // v0.2: lista simplă „obiecte” devine inventar cu stive; apar echipamentul, cufărul, taxa și grupul
  1: (s) => {
    const inventar = [];
    for (const id of s.obiecte || []) {
      const stiva = inventar.find((x) => x.id === id);
      if (stiva) stiva.n++;
      else inventar.push({ id, n: 1 });
    }
    const { obiecte, ...rest } = s;
    return {
      ...rest,
      inventar,
      echipat: {},
      cufar: [],
      poveste: [],
      taxa: { zi: 7, platita: false, ratari: 0, colectorZi: 0 },
      grup: ['vale'],
      formatie: { vale: { linie: 1, rand: 'fata' } },
      versiuneSalvare: 2,
    };
  },
  // Sloturile noi de armură (coif, armură, jambiere); mănușile și bocancii nu mai există în Actul 1,
  // iar pantalonii de pânză au devenit jambierele de piele
  2: (s) => {
    const redenumit = { pantaloni_panza: 'jambiere_piele' };
    const scos = new Set(['manusi_piele', 'bocanci']);
    const lista = (l = []) => l.filter((x) => !scos.has(x.id)).map((x) => ({ ...x, id: redenumit[x.id] || x.id }));
    const e = s.echipat || {};
    const echipat = {};
    for (const [slot, id] of Object.entries(e)) {
      if (!id || scos.has(id)) continue;
      const nou = { haina: 'armura', pantaloni: 'jambiere' }[slot] || slot;
      if (['manusi', 'bocanci'].includes(nou)) continue;
      echipat[nou] = redenumit[id] || id;
    }
    return {
      ...s,
      inventar: lista(s.inventar),
      cufar: lista(s.cufar),
      echipat,
      confiscate: (s.confiscate || []).filter((id) => !scos.has(id)).map((id) => redenumit[id] || id),
      versiuneSalvare: 3,
    };
  },
  // Fără rucsac încap doar 3 sloturi (decis de autor); cine n-are rucsacul de pânză îl găsește în cufărul de acasă
  3: (s) => {
    const are = [...(s.inventar || []), ...(s.cufar || [])].some((x) => x.id === 'rucsac_panza') || Object.values(s.echipat || {}).includes('rucsac_panza');
    return { ...s, cufar: are ? s.cufar || [] : [...(s.cufar || []), { id: 'rucsac_panza', n: 1 }], versiuneSalvare: 4 };
  },
  // Orzul nu mai e obiect de poveste (decis de autor: moara îl dă mereu după misiunea berii): ce era numărat la
  // obiectele de poveste trece în cufărul de acasă, câte 10 pe stivă (rucsacul poate fi plin)
  4: (s) => {
    const n = s.povesteNumar?.orz || 0;
    const poveste = (s.poveste || []).filter((id) => id !== 'orz');
    const povesteNumar = { ...(s.povesteNumar || {}) };
    delete povesteNumar.orz;
    const stive = [];
    for (let r = n; r > 0; r -= 10) stive.push({ id: 'orz', n: Math.min(10, r) });
    return { ...s, poveste, povesteNumar, cufar: [...(s.cufar || []), ...stive], versiuneSalvare: 5 };
  },
  // Vechea întâlnire cu Kaia (pornită din greșeală de o vânătoare pierdută) a lăsat tabăra deschisă și pe Kaia în carte
  // înainte de întâlnirea adevărată; le scoatem, ca firul ei să pornească de la capăt. „kaia_intalnita” se pune doar la
  // întâlnirea nouă, deci se schimbă doar salvările cu întâlnirea veche și fără cea nouă
  5: (s) => {
    const st = s.stari || {};
    if (st.cunoscut_vanatoare !== 'da' || st.kaia_intalnita === 'da') return { ...s, versiuneSalvare: 6 };
    const stari = { ...st };
    delete stari.cunoscut_vanatoare;
    const cunoscutLa = { ...(s.cunoscutLa || {}) };
    delete cunoscutLa.vanatoare;
    return {
      ...s,
      stari,
      cunoscutLa,
      cunoscuti: (s.cunoscuti || []).filter((id) => id !== 'vanatoare'),
      deblocate: (s.deblocate || []).filter((x) => x !== 'padure/campsite'),
      scena: s.scena === 'padure.campsite' ? 'padure' : s.scena,
      versiuneSalvare: 6,
    };
  },
  // Laptele și făina nu mai sunt obiecte de poveste (cerut de autor: vacile dau mereu lapte, moara mereu făină, iar
  // din ele se coace pâine la vatră): ce era numărat trece în cufărul de acasă, ca la orz (rucsacul poate fi plin)
  6: (s) => {
    const poveste = (s.poveste || []).filter((id) => id !== 'lapte' && id !== 'faina');
    const povesteNumar = { ...(s.povesteNumar || {}) };
    const stive = [];
    for (const [id, stiva] of [['lapte', 5], ['faina', 10]]) {
      for (let r = povesteNumar[id] || 0; r > 0; r -= stiva) stive.push({ id, n: Math.min(stiva, r) });
      delete povesteNumar[id];
    }
    // „mutateV7”: jocul le trece apoi din cufăr în rucsac cât încap (aici nu se știe cât de mare e rucsacul), ca o
    // predare dintr-o misiune în lucru (făina mamei, tortul Linei), care numără doar rucsacul, să nu dispară
    return { ...s, poveste, povesteNumar, cufar: [...(s.cufar || []), ...stive], mutateV7: stive.map((x) => ({ ...x })), versiuneSalvare: 7 };
  },
  // Echipamentul tatălui stă în cufăr până la lupta finală (cerut de autor): ce purta Vale sau avea în rucsac trece acolo
  7: (s) => {
    const tata = ['coif_tata', 'jambiere_tata', 'sabia_tata', 'platosa_tata'];
    const echipat = { ...(s.echipat || {}) };
    const mutate = [];
    for (const [slot, id] of Object.entries(echipat))
      if (tata.includes(id)) {
        delete echipat[slot];
        mutate.push(id);
      }
    const inventar = [];
    for (const x of s.inventar || []) {
      if (!tata.includes(x.id)) inventar.push(x);
      else for (let k = 0; k < x.n; k++) mutate.push(x.id);
    }
    return { ...s, echipat, inventar, cufar: [...(s.cufar || []), ...mutate.map((id) => ({ id, n: 1 }))], versiuneSalvare: 8 };
  },
  // Kaia pe Ember ține acum un singur loc (cerut de autor): locul ei din formație trece în spate, unde aruncă glaive-ul
  8: (s) => {
    const formatie = { ...(s.formatie || {}) };
    if (formatie.vanatoare) formatie.vanatoare = { ...formatie.vanatoare, rand: 'spate' };
    return { ...s, formatie, versiuneSalvare: 9 };
  },
};

export function cheieSalvare(test) {
  // Testarea din editor are salvarea ei, ca să nu strice jocul obișnuit
  return test ? 'fangs-vn-salvare-test' : 'fangs-vn-salvare';
}

export function pregateste(s) {
  if (!s || typeof s !== 'object' || typeof s.versiuneSalvare !== 'number') throw new Error(t('Fișierul nu e o salvare a acestui joc.'));
  if (s.versiuneSalvare > VERSIUNE_SALVARE) throw new Error(t('Salvarea e dintr-o versiune mai nouă a jocului.'));
  let x = s;
  while (x.versiuneSalvare < VERSIUNE_SALVARE) {
    const m = migrari[x.versiuneSalvare];
    if (!m) throw new Error(t('Salvarea e dintr-o versiune veche ({versiune}) care nu mai poate fi încărcată.', { versiune: x.versiuneSalvare }));
    x = m(x);
  }
  return x;
}

export function citeste(cheie) {
  try {
    const text = localStorage.getItem(cheie);
    return text ? pregateste(JSON.parse(text)) : null;
  } catch (e) {
    console.warn('Salvarea nu s-a putut citi:', e.message);
    return null;
  }
}

export function scrie(cheie, stare) {
  try {
    localStorage.setItem(cheie, JSON.stringify(stare));
  } catch (e) {
    console.warn('Salvarea nu s-a putut scrie:', e.message);
  }
}

// În .exe (cerut de autor): salvările stau în folderul „Salvări” de lângă joc, iar jocul le scrie și le citește
// singur (tools/exe/preload.cjs), fără ferestre de ales locul. În browser nu există, deci rămân fișierele
export const dosarSalvari = () => globalThis.fangsExe?.salvari || null;
export const salveazaInDosar = (stare, eticheta) => dosarSalvari().scrie(JSON.stringify(stare, null, 2), eticheta);
export async function citesteDinDosar(nume) {
  try {
    return pregateste(JSON.parse(await dosarSalvari().citeste(nume)));
  } catch (e) {
    throw e instanceof SyntaxError ? new Error(t('Fișierul nu e o salvare validă.')) : e;
  }
}

export function exporta(stare, nume) {
  const blob = new Blob([JSON.stringify(stare, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nume;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function importa() {
  return new Promise((rezolva, respinge) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      try {
        rezolva(pregateste(JSON.parse(await input.files[0].text())));
      } catch (e) {
        respinge(e instanceof SyntaxError ? new Error(t('Fișierul nu e o salvare validă.')) : e);
      }
    };
    input.click();
  });
}
