import { verifica } from './conditii.js';
import { puneZilele } from './zileText.js';
import { context } from './stare.js';
import { aplicaEfecte } from './efecte.js';
// Anunțul de pe ecran (misiune terminată) e în limba jocului; titlul misiunii vine deja tradus din date
import { t } from './limba.js';

// Misiunile (data/misiuni.json): pașii se bifează singuri, în ordine, când sunt îndeplinite.
// Pasul la care a ajuns fiecare misiune stă în salvare (pasiMisiuni), ca un pas făcut să rămână făcut
// (lemnul folosit la reparație nu „desface” pasul cu adunatul lemnului)

// Și obiectele de poveste care se numără (orzul pentru bere) intră la socoteală
export const cateAre = (stare, id) => (stare.inventar || []).filter((x) => x.id === id).reduce((s, x) => s + x.n, 0) + (stare.povesteNumar?.[id] || 0);

// „numara” la un pas: un obiect ({ obiect, n }), o listă de obiecte (materialele manechinului lui Roderick) sau o
// numărătoare din salvare ({ contor, n }: zilele de antrenament); pentru fiecare, cât are Vale acum
export const numaratori = (p, stare) =>
  [].concat(p.numara || []).map((x) => ({ ...x, are: x.contor ? stare.contoare?.[x.contor] || 0 : cateAre(stare, x.obiect) }));

// „subpasi” la un pas: bucăți care se fac în orice ordine (prietenii lui Finn: carnea pentru Pip, arcul pentru Ned,
// dintele pentru Wil); cartea le arată pe toate, bifate pe rând, iar pasul e gata când sunt gata toate
export const subpasGata = (sp, stare) => verifica(sp.gata, context(stare));
// „ratat” la o bucată: nu se mai poate face (misiunea „Revolta”: cine nu mai poate ajunge la 8/10 încredere); în
// carte apare scris și tăiat, iar predarea ei nu mai apare în meniu
export const subpasRatat = (sp, stare) => !!sp.ratat && !subpasGata(sp, stare) && verifica(sp.ratat, context(stare));

export function pasGata(p, stare) {
  if (numaratori(p, stare).some((x) => x.are < x.n)) return false;
  // „subpasiOptionale”: bucățile se văd în carte, dar pasul nu le așteaptă pe toate (la revoltă e destul încă unul)
  if (!p.subpasiOptionale && (p.subpasi || []).some((sp) => !subpasGata(sp, stare))) return false;
  return verifica(p.gata, context(stare));
}

export const listaMisiuni = (date) => date.misiuni?.misiuni || [];

// Un text simplu sau o listă { conditii, text } (cu un text simplu la urmă, dacă vrei): primul potrivit stării de
// acum. Așa sfatul din carte se schimbă după ce a ales Vale (Kaia îl așteaptă la noapte sau s-a dus singură), iar
// îndemnul de la cules după misiunea de acum
export function textPotrivit(text, stare) {
  if (!Array.isArray(text)) return puneZilele(text, stare);
  const x = text.find((y) => typeof y === 'string' || verifica(y.conditii, context(stare)));
  return puneZilele(typeof x === 'string' ? x : x?.text, stare);
}
export const pasul = (stare, id) => stare.pasiMisiuni?.[id] ?? 0;

// Se cheamă după fiecare schimbare (la redesenarea HUD-ului); întoarce misiunile terminate acum
// Întoarce misiunile terminate acum (ca jocul să arate ce a primit Vale pentru ele)
export function actualizeazaMisiuni(joc) {
  const s = joc.stare;
  s.pasiMisiuni ||= {};
  const terminate = [];
  for (const m of listaMisiuni(joc.date)) {
    if (s.misiuni[m.id] !== 'inceputa') continue;
    let i = pasul(s, m.id);
    while (i < m.pasi.length && pasGata(m.pasi[i], s)) i++;
    if (i === pasul(s, m.id)) continue;
    s.pasiMisiuni[m.id] = i;
    if (i < m.pasi.length) continue;
    s.misiuni[m.id] = 'terminata';
    // Ziua în care s-a terminat: misiunea următoare a aceluiași personaj vine abia după o zi (decis de autor)
    (s.terminateLa ||= {})[m.id] = Math.floor(s.minute / 1440) + 1;
    aplicaEfecte(m.recompensa?.efecte, joc);
    joc.mesaj(t('Misiune terminată: {titlu}', { titlu: m.titlu }));
    terminate.push(m.id);
  }
  return terminate;
}

// Un nod fix sau o listă { nod, conditii } din care se ia primul îndeplinit (același format ca „start” la dialoguri)
function alegeNod(spec, ctx) {
  if (typeof spec === 'string') return spec;
  return [].concat(spec || []).find((x) => verifica(x.conditii, ctx))?.nod ?? null;
}

// Misiunile din meniul de discuție al unui personaj (decis de autor): ! = nouă, ? gri = în lucru (dă indicația
// pasului de acum), ? auriu = gata de predat. Un personaj poate avea mai multe deodată, iar pasul unei misiuni
// poate fi la alt personaj decât cel care a dat-o („la” la pas). Nodurile vin din dialogul misiunii („dialog”,
// implicit dialogul celui care o dă), ca să poată fi folosite și din dialogul altcuiva
// „loc”: unde e personajul, când semnul lui se pune de departe (pe ușa din zonă sau pe clădirea de pe hartă);
// condițiile de loc ale ofertei se verifică acolo unde e el, nu unde e Vale (Elian în biserică: „!” doar afară, pe scări)
export function optiuniMisiuni(joc, idPersonaj, loc) {
  const s = joc.stare;
  const ctx = loc ? { ...context(s), loc } : context(s);
  const rez = [];
  for (const m of listaMisiuni(joc.date)) {
    const st = s.misiuni[m.id];
    const dialog = m.dialog || joc.date.npcs.personaje.find((p) => p.id === m.dela)?.dialog || m.dela;
    if (!st && m.oferta && (m.oferta.la || m.dela) === idPersonaj && verifica(m.oferta.conditii, ctx)) {
      rez.push({ alegere: { text: m.oferta.text, spre: alegeNod(m.oferta.nod, ctx), semn: 'nou' }, dialog });
      continue;
    }
    if (st !== 'inceputa') continue;
    const p = m.pasi[pasul(s, m.id)];
    if (!p) continue;
    // Bucățile pasului care se fac în orice ordine au fiecare predarea ei (una sau mai multe căi: arcul lui Ned, de la
    // Kaia sau cumpărat), cu ? auriu cât se poate preda acum. O bucată poate fi la alt personaj („la” la bucată: la
    // revoltă, câte una la Bram, Elian, Roderick și Finn)
    for (const sp of p.subpasi || []) {
      if ((sp.la || p.la || m.dela) !== idPersonaj || subpasGata(sp, s) || subpasRatat(sp, s)) continue;
      for (const pr of [].concat(sp.predare || []))
        if (verifica(pr.conditii, ctx)) rez.push({ alegere: { text: textPotrivit(pr.text, s), spre: alegeNod(pr.nod, ctx), semn: 'gata' }, dialog });
    }
    if ((p.la || m.dela) !== idPersonaj) continue;
    const gata = p.predare && verifica(p.predare.conditii, ctx);
    // Și textul opțiunii poate depinde de stare (la „Convoiul” Kaiei: „Mergem?” noaptea, „Ce-ai văzut?” a doua zi)
    if (gata) rez.push({ alegere: { text: textPotrivit(p.predare.text, s), spre: alegeNod(p.predare.nod, ctx), semn: 'gata' }, dialog });
    else if (p.indiciu) rez.push({ alegere: { text: textPotrivit(p.indiciu.text, s), spre: alegeNod(p.indiciu.nod, ctx), semn: 'lucru' }, dialog });
  }
  return rez;
}

// O misiune care pornește singură, dintr-un eveniment („ofertaEveniment”: cărțile lui Elian, ziua la forjă a lui
// Bram), cu evenimentul ei gata să pornească acum: are și ea „!” (decis de autor: ca jucătorul să nu fie luat prin
// surprindere), iar apăsarea pe personaj o pornește. Altfel, dacă la sosire pornise alt eveniment (orcul care cere
// toporul ascuțit la fierărie), semnul promitea o misiune pe care discuția nu o avea
export function evenimentOferit(joc, idPersonaj, loc) {
  const s = joc.stare;
  const ctx = loc ? { ...context(s), loc } : context(s);
  for (const m of listaMisiuni(joc.date)) {
    if (!m.ofertaEveniment || m.dela !== idPersonaj || s.misiuni[m.id]) continue;
    const ev = (joc.date.events?.evenimente || []).find((e) => e.id === m.ofertaEveniment);
    if (ev && s.evenimente?.[ev.id] == null && verifica(ev.conditii, ctx)) return ev;
  }
  return null;
}

// Semnul cel mai important al unui personaj, pentru scenă și hartă: ? auriu (de predat), ! (nouă), ? gri (în lucru)
export function semnPersonaj(joc, idPersonaj, loc) {
  const semne = optiuniMisiuni(joc, idPersonaj, loc).map((x) => x.alegere.semn);
  if (evenimentOferit(joc, idPersonaj, loc)) semne.push('nou');
  return ['gata', 'nou', 'lucru'].find((s) => semne.includes(s)) || null;
}
