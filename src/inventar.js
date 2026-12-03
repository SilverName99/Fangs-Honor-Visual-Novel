import { t } from './limba.js';

// Logica inventarului: stive, sloturi, echipament, cufăr. Fără interfață, ca s-o poată folosi și lupta, și magazinul.
// Sloturile de echipament (decis de autor): armura se îmbunătățește din coif, armură și jambiere; fără mănuși și bocanci în Actul 1
export const SLOTURI = ['cap', 'armura', 'jambiere', 'arma_primara', 'arma_secundara', 'rucsac'];
export const NUME_SLOTURI = {
  cap: 'Coif',
  armura: 'Armură',
  jambiere: 'Jambiere',
  arma_primara: 'Armă primară',
  arma_secundara: 'Armă secundară',
  rucsac: 'Rucsac',
};
// Numele sloturilor pe ecranul jocului, în limba de acum. NUME_SLOTURI rămâne în română, pentru editor (Aranjare,
// galeria), care e mereu în română; aici t() se cheamă la fiecare desenare, ca ecranul să urmeze limba aleasă în
// Opțiuni. Cheile stau scrise întregi, ca să le găsească scriptul traducerilor (tools/traduceri.mjs)
export const numeSlot = (slot) =>
  ({ cap: t('Coif'), armura: t('Armură'), jambiere: t('Jambiere'), arma_primara: t('Armă primară'), arma_secundara: t('Armă secundară'), rucsac: t('Rucsac') })[slot];

// Echipamentul lui Edwin, pe sloturi: purtat tot, Vale luptă cu pozele „tata” (vale_tata_*.png)
export const SET_TATA = { cap: 'coif_tata', armura: 'platosa_tata', jambiere: 'jambiere_tata', arma_primara: 'sabia_tata' };

export function creeazaInventar(date, getStare) {
  const defs = date.items.obiecte;
  const cfg = date.config.inventar;
  const def = (id) => defs[id] || { nume: id, tip: 'material', stiva: 1 };
  const sloturiStiva = (x) => def(x.id).sloturi || 1;
  const ocupate = (lista) => lista.reduce((s, x) => s + sloturiStiva(x), 0);
  // Monedele stau și ele în rucsac, într-o singură căsuță (decis de autor: ocupă un loc), deci obiectele au un loc mai puțin
  const LOC_BANI = 1;
  const capacitateRucsac = () => {
    const r = getStare().echipat.rucsac;
    return r ? def(r).capacitate : cfg.faraRucsac;
  };
  const capacitate = () => capacitateRucsac() - LOC_BANI;

  // Pune întâi în stivele începute, apoi în stive noi cât e loc; întoarce câte n-au încăput
  function adaugaIn(lista, cap, id, n) {
    const d = def(id);
    const max = d.stiva || 1;
    for (const x of lista) {
      if (n <= 0) break;
      if (x.id !== id || x.n >= max) continue;
      const pune = Math.min(n, max - x.n);
      x.n += pune;
      n -= pune;
    }
    while (n > 0 && ocupate(lista) + (d.sloturi || 1) <= cap) {
      const pune = Math.min(n, max);
      lista.push({ id, n: pune });
      n -= pune;
    }
    return n;
  }

  function scoateDin(lista, id, n) {
    for (let i = lista.length - 1; i >= 0 && n > 0; i--) {
      if (lista[i].id !== id) continue;
      const ia = Math.min(n, lista[i].n);
      lista[i].n -= ia;
      n -= ia;
      if (lista[i].n === 0) lista.splice(i, 1);
    }
    return n;
  }

  const numar = (lista, id) => lista.filter((x) => x.id === id).reduce((s, x) => s + x.n, 0);
  const incape = (lista, cap, id, n) => adaugaIn(structuredClone(lista), cap, id, n) === 0;

  // Mută o stivă întreagă dintr-o listă în alta (inventar ↔ cufăr)
  function mutaStiva(din, spre, capSpre, index) {
    const x = din[index];
    if (!x) return t('Nu există.');
    const rest = adaugaIn(spre, capSpre, x.id, x.n);
    x.n = rest;
    if (rest === 0) din.splice(index, 1);
    return rest ? t('Nu e loc pentru tot.') : null;
  }

  function echipeaza(index) {
    const s = getStare();
    const x = s.inventar[index];
    const d = def(x?.id);
    if (!x || d.tip !== 'echipament') return t('Obiectul ăsta nu se poate echipa.');
    const slot = d.slot;
    // Ce trebuie dat jos: ce e deja în slot, plus cealaltă mână dacă una dintre arme e cu două mâini
    const josDe = new Set([slot]);
    if (d.douaMaini) josDe.add('arma_secundara');
    if (slot === 'arma_secundara' && def(s.echipat.arma_primara).douaMaini) josDe.add('arma_primara');
    const dateJos = [...josDe].map((sl) => s.echipat[sl]).filter(Boolean);

    const proba = structuredClone(s.inventar);
    proba.splice(index, 1);
    const capNoua = slot === 'rucsac' ? d.capacitate - LOC_BANI : capacitate();
    for (const id of dateJos) if (adaugaIn(proba, capNoua, id, 1) > 0) return slot === 'rucsac' ? t('Rucsacul e prea mic: golește mai întâi {n} sloturi.', { n: ocupate(proba) + 1 - capNoua }) : t('Nu e loc în inventar pentru ce dai jos.');
    if (ocupate(proba) > capNoua) return t('Rucsacul e prea mic: golește mai întâi {n} sloturi.', { n: ocupate(proba) - capNoua });

    s.inventar = proba;
    for (const sl of josDe) delete s.echipat[sl];
    s.echipat[slot] = x.id;
    return null;
  }

  // Echipează direct din cufărul de acasă (de exemplu rucsacul, cât inventarul e plin); ce se dă jos rămâne în cufăr
  function echipeazaDinCufar(index) {
    const s = getStare();
    const x = s.cufar[index];
    const d = def(x?.id);
    if (!x || d.tip !== 'echipament') return t('Obiectul ăsta nu se poate echipa.');
    if (d.doarLaRevolta) return { gand: cfg.gandDoarLaRevolta };
    const slot = d.slot;
    const josDe = new Set([slot]);
    if (d.douaMaini) josDe.add('arma_secundara');
    if (slot === 'arma_secundara' && def(s.echipat.arma_primara).douaMaini) josDe.add('arma_primara');
    if (slot === 'rucsac' && ocupate(s.inventar) > d.capacitate - LOC_BANI) return t('Rucsacul e prea mic: golește mai întâi {n} sloturi.', { n: ocupate(s.inventar) - d.capacitate + LOC_BANI });
    const cufar = structuredClone(s.cufar);
    if (--cufar[index].n <= 0) cufar.splice(index, 1);
    for (const id of [...josDe].map((sl) => s.echipat[sl]).filter(Boolean)) if (adaugaIn(cufar, cfg.cufar, id, 1) > 0) return t('Nu e loc în cufăr pentru ce dai jos.');
    s.cufar = cufar;
    for (const sl of josDe) delete s.echipat[sl];
    s.echipat[slot] = x.id;
    return null;
  }

  // Dă jos ce e pe un slot, fără să-l piardă: în rucsac, iar dacă nu încape, în cufărul de acasă; „pesteLimita”: cu
  // cufărul plin intră peste limită. Altfel rămâne în „unde.rest”, pe care cine a chemat îl dă mai departe ca pe un
  // obiect primit („N-ai loc pentru...”)
  function daJos(sl, unde, pesteLimita = false) {
    const s = getStare();
    const vechi = s.echipat[sl];
    if (!vechi) return;
    delete s.echipat[sl];
    if (adaugaIn(s.inventar, capacitate(), vechi, 1) === 0) unde?.rucsac.push(vechi);
    else if (adaugaIn(s.cufar, pesteLimita ? Infinity : cfg.cufar, vechi, 1) === 0) unde?.cufar.push(vechi);
    else unde?.rest.push(vechi);
  }

  // Bram îi pune platoșa pe umeri (decis de autor): se echipează pe loc, fără să treacă prin rucsac. Ce era pe slot
  // trece în rucsac, iar dacă nu încape, în cufărul de acasă, ca să nu se piardă. Întoarce unde a ajuns fiecare;
  // „rest” = ce n-a încăput nicăieri, pe care efectul îl dă mai departe ca pe un obiect primit („N-ai loc pentru...”)
  function imbraca(id, pesteLimita = false) {
    const s = getStare();
    const d = def(id);
    const josDe = new Set([d.slot]);
    if (d.douaMaini) josDe.add('arma_secundara');
    if (d.slot === 'arma_secundara' && def(s.echipat.arma_primara).douaMaini) josDe.add('arma_primara');
    const unde = { rucsac: [], cufar: [], rest: [] };
    for (const sl of josDe) daJos(sl, unde, pesteLimita);
    s.echipat[d.slot] = id;
    return unde;
  }

  function dezechipeaza(slot) {
    const s = getStare();
    const id = s.echipat[slot];
    if (!id) return null;
    const proba = structuredClone(s.inventar);
    const cap = slot === 'rucsac' ? cfg.faraRucsac - LOC_BANI : capacitate();
    if (adaugaIn(proba, cap, id, 1) > 0 || ocupate(proba) > cap) return slot === 'rucsac' ? t('Fără rucsac nu încape tot ce ai. Golește întâi inventarul.') : t('Nu e loc în inventar.');
    s.inventar = proba;
    delete s.echipat[slot];
    return null;
  }

  return {
    def,
    capacitate,
    // Toate locurile rucsacului, cu tot cu căsuța monedelor (pentru „Rucsac x / N”)
    capacitateRucsac,
    ocupate,
    sloturiStiva,
    numar,
    incape: (id, n = 1) => def(id).tip === 'poveste' || incape(getStare().inventar, capacitate(), id, n),
    // Întoarce câte n-au încăput (obiectele de poveste încap mereu)
    adauga(id, n = 1) {
      const s = getStare();
      if (def(id).tip === 'poveste') {
        if (!s.poveste.includes(id)) s.poveste.push(id);
        // Unele obiecte de poveste se numără (orzul și mierea pentru berea lui Agnes), tot fără loc în rucsac
        if (def(id).numarabil) (s.povesteNumar ||= {})[id] = (s.povesteNumar[id] || 0) + n;
        return 0;
      }
      return adaugaIn(s.inventar, capacitate(), id, n);
    },
    scoate: (id, n = 1) => scoateDin(getStare().inventar, id, n),
    scoateOriunde(id, n = 1) {
      const s = getStare();
      const i = s.poveste.indexOf(id);
      if (i >= 0 && def(id).numarabil) {
        s.povesteNumar[id] = (s.povesteNumar?.[id] || 0) - n;
        if (s.povesteNumar[id] <= 0) {
          delete s.povesteNumar[id];
          s.poveste.splice(i, 1);
        }
        return;
      }
      if (i >= 0) return s.poveste.splice(i, 1);
      const rest = scoateDin(s.inventar, id, n);
      // Ce nu e în rucsac se ia din mână: arcul dat lui Ned poate fi chiar cel echipat (o armă cu două mâini stă doar
      // în „arma_primara”)
      if (rest > 0) {
        const slot = Object.keys(s.echipat).find((sl) => s.echipat[sl] === id);
        if (slot) delete s.echipat[slot];
      }
    },
    // Un dar care nu are voie să se piardă (echipamentul tatei, de la mama) merge direct în cufărul de acasă: cu
    // rucsacul plin, „Lasă-l” l-ar fi aruncat pentru totdeauna. Întoarce câte n-au încăput; „pesteLimita”: cu cufărul
    // plin intră peste limită
    adaugaInCufar: (id, n = 1, pesteLimita = false) => adaugaIn(getStare().cufar, pesteLimita ? Infinity : cfg.cufar, id, n),
    imbraca,
    // Echipamentul tatei, pus pe Vale (cerut de autor: în zorii revoltei și în lupta finală, orice ar fi purtat
    // înainte): fiecare piesă pe care o are, din rucsac sau din cufăr (fără platoșa reparată, celelalte trei tot se
    // pun). Edwin a luptat fără scut (decis de autor), deci cu sabia lui mâna a doua se golește și ea: altfel Vale nu
    // arăta ca el în luptă (pozele „tata” cer mâna a doua goală). Ce se dă jos merge în rucsac, apoi în cufăr, iar cu
    // amândouă pline, în cufăr peste limită: e chiar înainte de lupta finală, nu e momentul unui panou „N-ai loc”
    imbracaTata(ids = Object.values(SET_TATA)) {
      const s = getStare();
      const pune = [].concat(ids).filter((id) => !Object.values(s.echipat).includes(id) && (numar(s.inventar, id) || numar(s.cufar, id)));
      for (const id of pune) {
        scoateDin(numar(s.inventar, id) ? s.inventar : s.cufar, id, 1);
        imbraca(id, true);
      }
      if (s.echipat.arma_primara === SET_TATA.arma_primara && s.echipat.arma_secundara) daJos('arma_secundara', null, true);
      return pune;
    },
    spreCufar: (index) => mutaStiva(getStare().inventar, getStare().cufar, cfg.cufar, index),
    // Echipamentul tatălui nu iese din cufăr până la lupta finală (cerut de autor): doar gândul lui Vale
    dinCufar: (index) => (def(getStare().cufar[index]?.id)?.doarLaRevolta ? { gand: cfg.gandDoarLaRevolta } : mutaStiva(getStare().cufar, getStare().inventar, capacitate(), index)),
    echipeaza,
    echipeazaDinCufar,
    dezechipeaza,
    // Ce poză de luptă folosește Vale: după arma primară, plus scutul din mâna a doua. Cu tot echipamentul tatei pe el
    // (coiful, platoșa reparată, jambierele și sabia, fără scut), are setul lui de poze (decis de autor: în lupta finală
    // arată ca Edwin; ales de Claude: doar cu toate patru, ca pozele să se potrivească cu ce poartă)
    tipArmaVale() {
      const e = getStare().echipat;
      if (Object.entries(SET_TATA).every(([sl, id]) => e[sl] === id) && !e.arma_secundara) return 'tata';
      const tip = e.arma_primara ? def(e.arma_primara).tipArma || 'pumni' : 'pumni';
      return tip === 'sabie' && e.arma_secundara && def(e.arma_secundara).scut ? 'sabie_scut' : tip;
    },
  };
}
