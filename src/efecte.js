import { schimbaNevoie } from './stare.js';
import { MINUTE_ZI, inMinute } from './timp.js';
// Mesajele de pe ecran sunt în limba jocului; numele obiectelor și titlurile misiunilor vin deja traduse din date
import { t } from './limba.js';

// Un id sau o listă de id-uri = câte una din fiecare; „{ sageti: 10 }” = mai multe deodată (săgețile de la Bram)
const perObiect = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v) : [].concat(v).map((id) => [id, 1]));

// Registru de efecte: evenimentele, dialogurile (și mai târziu abilitățile din luptă) folosesc aceleași funcții.
// Un efect nou = o funcție nouă aici, fără să atingi restul codului.
const efecte = {
  timp: (v, joc) => joc.avanseaza(v),
  // „panaLaOra: "19:00"”: timpul trece până la ora aceea (azi, sau mâine dacă a trecut); berea lui Agnes e gata seara
  panaLaOra: (v, joc) => {
    const [h, m] = v.split(':').map(Number);
    const acum = joc.stare.minute % 1440;
    const tinta = h * 60 + m;
    joc.avanseaza((tinta - acum + 1440) % 1440);
  },
  // Ce primește Vale (bani, încredere, obiecte) se ține minte puțin, ca la sfârșitul unei misiuni să urce pe ecran
  bani: (v, joc) => {
    joc.stare.bani = Math.max(0, joc.stare.bani + v);
    if (v > 0) joc.inregistreazaCastig?.({ tip: 'bani', n: v });
  },
  // O misiune sau un eveniment nu-l lasă pe Vale fără nicio stamina (ales de Claude): la 0 s-ar prăbuși imediat după
  // discuție (prabusire din joc.js), fără avertisment; prăbușirea rămâne doar pentru munca și oboseala alese de el
  nevoi: (v, joc) =>
    Object.entries(v).forEach(([k, cu]) => {
      const inainte = joc.stare.nevoi[k];
      schimbaNevoie(joc.stare, k, cu);
      if (k === 'stamina' && cu < 0 && inainte > 0) joc.stare.nevoi.stamina = Math.max(1, joc.stare.nevoi.stamina);
    }),
  reputatie: (v, joc) => (joc.stare.reputatie += v),
  // Încrederea stă între 0 și maxim (10), ca bara din cartea personajelor să nu iasă din scară
  // Și ce se pierde urcă pe ecran, cu roșu (Kaia află de capcanele vândute orcilor, decis de autor): doar cât s-a
  // pierdut cu adevărat (de la 0 nu mai coboară nimic)
  relatie: (v, joc) =>
    Object.entries(v).forEach(([id, cu]) => {
      const inainte = joc.stare.relatii[id] || 0;
      joc.stare.relatii[id] = Math.max(0, Math.min(joc.date.config.incredere?.max ?? 10, inainte + cu));
      if (cu > 0) joc.inregistreazaCastig?.({ tip: 'incredere', id, n: cu });
      else if (joc.stare.relatii[id] < inainte) joc.inregistreazaCastig?.({ tip: 'incredere', id, n: joc.stare.relatii[id] - inainte });
    }),
  obiect: (v, joc) =>
    perObiect(v).forEach(([id, n]) => {
      const primit = joc.primeste(id, n);
      if (primit > 0) joc.inregistreazaCastig?.({ tip: 'obiect', id, n: primit });
    }),
  // Un dar care nu are voie să se piardă (echipamentul tatei, de la mama, decis de autor): direct în cufărul de acasă,
  // nu în rucsac, unde un rucsac plin l-ar fi lăsat pe jos; doar dacă și cufărul e plin, încearcă rucsacul
  obiectCufar: (v, joc) =>
    perObiect(v).forEach(([id, n]) => {
      // Un dar care nu are voie să se piardă: cu cufărul plin intră peste limită (foaia arată 41/40 până faci loc),
      // nu la panoul „N-ai loc”, unde „Lasă-l” sau un refresh l-ar arunca pentru totdeauna
      const rest = joc.inventar.adaugaInCufar(id, n);
      if (rest > 0) joc.inventar.adaugaInCufar(id, rest, true);
      joc.inregistreazaCastig?.({ tip: 'obiect', id, n });
    }),
  // Bram îi pune lui Vale platoșa pe umeri (decis de autor): se echipează pe loc; ce purta înainte merge în rucsac
  // sau, dacă nu încape, în cufărul de acasă (spus pe ecran, ca să știe unde s-o caute)
  imbraca: (v, joc) => {
    const unde = joc.inventar.imbraca(v);
    joc.inregistreazaCastig?.({ tip: 'obiect', id: v, n: 1 });
    if (unde.cufar.length) joc.mesaj(t('N-ai loc în rucsac: {obiecte} te așteaptă în cufărul de acasă.', { obiecte: unde.cufar.map((id) => joc.inventar.def(id).nume).join(', ') }));
    // Rucsacul și cufărul pline: panoul obișnuit „N-ai loc pentru...”, ca jucătorul să aleagă, nu să piardă piesa pe ascuns
    unde.rest.forEach((id) => joc.primeste(id, 1));
  },
  // Vale se îmbracă cu ce are, oriunde ar fi (rucsac sau cufăr): în zorii revoltei, tot echipamentul tatei (decis de
  // autor). Piesa se scoate de unde era, ca să nu rămână și acolo; ce era pe slot trece în rucsac sau în cufăr
  // Muzica pornită dintr-o replică (finalul Actului 1, decis de autor: melodia de sub recapitulare); null o oprește și
  // întoarce ambianța locului
  muzica: (v, joc) => joc.sunet.muzica(v || null, { repetat: false }),
  // Jocul se ține minte în clipa asta, în salvare, ca să se poată relua de aici (dimineața revoltei, decis de autor:
  // după o înfrângere în lupta finală, „Reia din dimineața revoltei”)
  // „retine: { id, apoi }”: „apoi” = efectele de după reluare (lupta finală pornește din nou)
  retine: (v, joc) => {
    const { instantanee, ...rest } = joc.stare;
    const { id, apoi } = typeof v === 'string' ? { id: v } : v;
    joc.stare.instantanee = { ...(instantanee || {}), [id]: { stare: JSON.parse(JSON.stringify(rest)), apoi } };
  },
  reia: (v, joc) => setTimeout(() => joc.reiaInstantaneu(v), 0),
  jocNou: (v, joc) => setTimeout(() => joc.jocNou(), 0),
  // Sfârșitul Actului I: ecranul negru cu titlul auriu, apoi meniul principal
  // Pe loc (nu după replică): ecranul negru acoperă imediat tot, fără să mai clipească chenarul gol al replicii
  sfarsitActului: (v, joc) => joc.sfarsitActului(),
  // Lucrurile tatei stau în cufărul de acasă până la lupta finală (cerut de autor): platoșa, după ce i-o pune Bram pe
  // umeri și îl vede mama, trece și ea acolo, de pe Vale sau din rucsac (și peste limita cufărului, ca să nu se piardă)
  inCufar: (v, joc) =>
    [].concat(v).forEach((id) => {
      const s = joc.stare;
      const slot = Object.keys(s.echipat).find((sl) => s.echipat[sl] === id);
      if (slot) delete s.echipat[slot];
      else if (joc.inventar.scoate(id, 1) > 0) return;
      const rest = joc.inventar.adaugaInCufar(id, 1);
      if (rest > 0) joc.inventar.adaugaInCufar(id, rest, true);
    }),
  imbracaTot: (v, joc) => {
    const s = joc.stare;
    for (const id of [].concat(v)) {
      if (Object.values(s.echipat).includes(id)) continue;
      const din = [s.inventar, s.cufar].find((l) => l.some((x) => x.id === id));
      if (!din) continue;
      const i = din.findIndex((x) => x.id === id);
      if (--din[i].n <= 0) din.splice(i, 1);
      const unde = joc.inventar.imbraca(id);
      unde.rest.forEach((x) => joc.primeste(x, 1));
    }
  },
  // Orcii iau un lucru (fierul lui Bram): stă la ei, iar la zaruri e primul pus pe masă (se poate câștiga înapoi)
  confisca: (v, joc) => [].concat(v).forEach((id) => joc.stare.confiscate.includes(id) || joc.stare.confiscate.unshift(id)),
  // Lucrul confiscat ajunge înapoi la Vale (plătit, câștigat), deci nu mai e la orci
  // Un obiect luat de orci, recăpătat; unele au un eveniment al lor după aceea (fierul lui Bram: colectorul
  // îi spune lui Vale că-l mai așteaptă la poartă)
  recupereaza: (v, joc) =>
    [].concat(v).forEach((id) => {
      const i = joc.stare.confiscate.indexOf(id);
      if (i >= 0) joc.stare.confiscate.splice(i, 1);
      joc.primeste(id, 1);
      const ev = joc.inventar.def(id)?.evenimentRecuperat;
      if (ev) joc.pornesteEvenimentDupa(ev);
    }),
  // Tot ce au luat orcii (pedepsele), recăpătat din lada colectorului (misiunea lui Finn). Lucrurile de poveste
  // care au o întâmplare a lor la recuperare (fierul lui Bram) rămân la orci: se iau înapoi doar pe drumul lor
  recupereazaConfiscate: (v, joc) =>
    [...joc.stare.confiscate].filter((id) => !joc.inventar.def(id)?.evenimentRecuperat).forEach((id) => efecte.recupereaza(id, joc)),
  // Furișatul (misiunea lui Finn, decis de autor): după replică, pe imagine, două locuri desenate de autor;
  // unul e sigur, celălalt îl alertează pe orc. Discuția continuă de la „reusit” sau de la „esuat”
  furisare: (v, joc) => joc.furisare(v),
  // Antrenamentul cu Roderick: valoarea e evenimentul cu imaginile și regulile lui (decis de autor)
  antrenament: (v, joc) => joc.antrenament(v),
  // Mini-jocul barei peste imaginea unui eveniment (capcanele Kaiei, decis de autor): ca la furișat, discuția
  // continuă de la „reusit” sau de la „esuat”
  miniJoc: (v, joc) => joc.miniJocEveniment(v),
  daObiect: (v, joc) => [].concat(v).forEach((id) => joc.inventar.scoateOriunde(id, 1)),
  // „consuma: { lemn: 10 }” = Vale dă (sau folosește) atâtea bucăți din rucsac
  consuma: (v, joc) => Object.entries(v).forEach(([id, n]) => joc.inventar.scoateOriunde(id, n)),
  // Replicile din „Vorbește” deja auzite: cele noi vin primele, apoi toate la întâmplare
  auzit: (v, joc) => (joc.stare.auzite ||= []).includes(v) || joc.stare.auzite.push(v),
  stare: (v, joc) => Object.assign(joc.stare.stari, v),
  deblocheaza: (v, joc) => [].concat(v).forEach((loc) => joc.stare.deblocate.includes(loc) || joc.stare.deblocate.push(loc)),
  // O misiune nouă intră în carte (în ordinea în care a început) și se anunță pe ecran
  misiune: (v, joc) =>
    Object.entries(v).forEach(([id, st]) => {
      const s = joc.stare;
      if (st === 'inceputa' && !s.misiuni[id]) {
        // Pentru testare: jocul de dinainte de misiune, ca „Resetează” din F2 să poată reveni la el
        joc.retineInainteDeMisiune?.(id);
        (s.ordineMisiuni ||= []).push(id);
        const m = joc.date.misiuni?.misiuni?.find((x) => x.id === id);
        if (m) joc.mesaj(t('Misiune nouă: {titlu} (în carte)', { titlu: m.titlu }));
      }
      s.misiuni[id] = st;
    }),
  lupta: (v, joc) => joc.pornesteLupta(v),
  // Jocul de zaruri cu paznicii pornește după ce se închide dialogul (ca să nu stea peste el)
  zaruri: (v, joc) => setTimeout(() => joc.pornesteZaruri(), 0),
  // Masa regelui cu bătrânul din tavernă (nivelul ales în discuție), tot după ce se închide dialogul
  tafl: (v, joc) => setTimeout(() => joc.pornesteTafl(v), 0),
  // După o luptă în Groapă (nivelul și rezultatul): banii, reputația, prima victorie, inelul mamei
  groapa: (v, joc) => joc.rezultatGroapa(v),
  plataTaxa: (v, joc) => joc.platesteTaxa(),
  // Mama plătește taxa săptămânii cu banii lăsați de Vale, cât lipsește el („Drumul trezirii”); cu un nume de stare
  // („taxaPrinMama: "drum_taxa_mama"”), starea aceea devine „platita” doar dacă a plătit-o chiar ea, ca dialogul de la
  // întoarcere să știe dacă are ce povesti
  taxaPrinMama: (v, joc) => joc.taxaPrinMama(typeof v === 'string' ? v : null),
  // Pune o nevoie la o valoare fixă (de exemplu viața 10 după bătaie, foamea plină după masa de la Agnes)
  seteazaNevoi: (v, joc) => Object.entries(v).forEach(([k, val]) => (joc.stare.nevoi[k] = Math.max(0, Math.min(100, val)))),
  // Ridică o nevoie cel puțin până la o valoare, fără s-o scadă (mama îi hrănește la plecare: cine a mâncat deja
  // rămâne sătul, cine pleacă flămând nu mai leșină pe drum, unde leșinul ar bloca misiunea)
  nevoiMinim: (v, joc) =>
    Object.entries(v).forEach(([k, val]) => (joc.stare.nevoi[k] = Math.max(joc.stare.nevoi[k] ?? 0, Math.min(100, val)))),
  // Ține minte când s-a întâmplat ceva, pentru condiția „trecut” (unchiul lipsește 2 zile după bătaie)
  // Numărătorile: „contor: { vanatori: 1 }” adună, „contorZero: ["vanatori_dupa_refuz"]” o ia de la zero
  contor: (v, joc) => Object.entries(v).forEach(([k, n]) => ((joc.stare.contoare ||= {})[k] = (joc.stare.contoare[k] || 0) + n)),
  contorZero: (v, joc) => [].concat(v).forEach((k) => ((joc.stare.contoare ||= {})[k] = 0)),
  marcheaza: (v, joc) => [].concat(v).forEach((k) => ((joc.stare.marcaje ||= {})[k] = joc.stare.minute)),
  // Camera de la tavernă ține până la prânzul de după noaptea pentru care ai plătit-o:
  // plătită seara sau după miezul nopții, tot în dimineața următoare expiră
  inchiriaza: (v, joc) => {
    const peste = joc.stare.minute + 10 * 60;
    let pana = Math.floor(peste / MINUTE_ZI) * MINUTE_ZI + inMinute(joc.date.config.somn.cameraPanaLa || '12:00');
    if (pana <= peste) pana += MINUTE_ZI;
    (joc.stare.inchirieri ||= {})[v] = pana;
  },
  // Taxa crește de acum înainte (orcii țin minte cine s-a bătut cu ei)
  // Taxa nu trece de plafon (cerut de autor: cel mult 80)
  taxaCrestere: (v, joc) => {
    const c = joc.date.config.taxa;
    joc.stare.taxa.extra = Math.min((joc.stare.taxa.extra || 0) + v, (c.maxim ?? Infinity) - c.suma);
  },
  // Alt eveniment, după ce se închide ce e acum pe ecran (dialogul sau lupta)
  eveniment: (v, joc) => joc.pornesteEvenimentDupa(v),
  // Vale e dus altundeva, după ce se închide dialogul (vânătoarea îl duce la campsite-ul ei)
  mergi: (v, joc) => setTimeout(() => joc.mergi(v, { faraTimp: true }), 0),
  // O luptă din poveste care pornește ca o vânătoare (lupul negru): întâi imaginea pădurii, apoi lupta
  luptaVanatoare: (v, joc) => joc.luptaVanatoare(v),
  // Vânătoarea împreună cu un personaj (Kaia, dimineața la campsite), după ce se închide dialogul
  vanatoareCu: (v, joc) => joc.vanatoareCu(v),
  // Magazinul unui personaj, deschis din dialog (Agnes: „Cumpără”)
  magazin: (v, joc) => joc.deschideMagazin(v),
  // Orcii îl pedepsesc pe Vale (după ce se închide ce e pe ecran); valoarea e orcul care vorbește
  pedeapsa: (v, joc) => joc.pedeapsa(v),
  // Un rând scurt pe ecran (de exemplu „Ai scăpat!”)
  mesaj: (v, joc) => joc.mesaj(v),
  pedeapsaAplicata: (v, joc) => joc.aplicaPedeapsa(v.id, v.obiect),
  // Blănurile cerute de orci, predate colectorului
  predaBlanuri: (v, joc) => {
    const d = joc.stare.datorieBlanuri;
    if (!d) return;
    joc.inventar.scoateOriunde(d.obiect, d.cate);
    joc.stare.datorieBlanuri = null;
  },
  // Un rezultat la întâmplare: [{ sansa, efecte }] (fuga de patrula de noapte: uneori scapi, alteori nu)
  laIntamplare: (v, joc) => {
    let z = Math.random() * v.reduce((s, x) => s + (x.sansa ?? 1), 0);
    const ales = v.find((x) => (z -= x.sansa ?? 1) < 0) || v.at(-1);
    aplicaEfecte(ales.efecte, joc);
  },
};

export function registreazaEfect(nume, functie) {
  efecte[nume] = functie;
}

export function aplicaEfecte(lista, joc) {
  for (const [tip, valoare] of Object.entries(lista || {})) {
    const f = efecte[tip];
    if (f) f(valoare, joc);
    else console.warn('Efect necunoscut:', tip);
  }
}
