import { elementImagine, schimbaImagine, preincarca } from './imagini.js';
import { volumEfecte } from './sunet.js';
import { urlFilm, filmLipsa } from './filme.js';
// Numele ochiului (pentru cititoarele de ecran) e în limba jocului; replicile vin deja traduse din date
import { t } from './limba.js';

const div = (clasa) => Object.assign(document.createElement('div'), { className: clasa });

// Dialogul: Vale în stânga, celălalt personaj în dreapta, textul jos, deasupra portretelor.
// Același ecran arată și evenimentele (un singur nod cu alegeri).
// Meniul de discuție (decis de autor): un dialog cu „meniu: true” nu se închide la capătul unei ramuri; sub ultima
// replică apar opțiunile personajului (Vorbește, misiunile cu semnul lor, La revedere), date de „optiuniMeniu”
export function creeazaDialog(parinte, { numeVorbitor, emotieVale, verificaConditii, laEfecte, laFinal, optiuniMeniu, laCapatulRamurii, laImagine, laNod, tabaraVorbitor, asteaptaFilmele, laSunet, laAmbianta, completeazaText = (x) => x }) {
  // Textul unei replici: un text simplu sau o listă { conditii, text } (cu un text simplu la urmă), ca sfaturile din carte:
  // primul potrivit stării de acum („Drumul trezirii”: unchiul bea apă sau din ploscă, după cum a fost „Ultima sticlă”)
  // „completeazaText”: ce se socotește din starea jocului, ca ziua exactă a Linei („{zi:...}”, zileText.js)
  const textPotrivit = (t) => completeazaText(Array.isArray(t) ? t.map((x) => (typeof x === 'string' ? { text: x } : x)).find((x) => verificaConditii(x.conditii))?.text ?? '' : t);
  // Replica următoare: un id sau, ca „start”, o listă de { conditii, nod } cu un id simplu la urmă: prima potrivită
  // stării de acum (la mormântul tatei, Vale pomenește o singură dată fiecare întâmplare mare, apoi vorbele de mereu)
  const urmatorul = (nod) => {
    if (!Array.isArray(nod?.urmator)) return nod?.urmator ?? null;
    const x = nod.urmator.find((u) => typeof u === 'string' || verificaConditii(u.conditii));
    return (typeof x === 'string' ? x : x?.nod) ?? null;
  };
  const el = div('dialog');
  el.hidden = true;
  const stanga = div('loc-portret stanga');
  const dreapta = div('loc-portret dreapta');
  const caseta = div('caseta');
  const nume = div('nume-vorbitor');
  // Când replicile stau peste o imagine (personajele vorbesc între ele), lângă nume stă medalionul din luptă,
  // ca să se vadă repede cine vorbește (cerut de autor)
  const textNume = document.createElement('span');
  const medalionNume = div('medalion medalion-nume aliat');
  nume.append(medalionNume, textNume);
  let cheieMedalion = '';
  const text = div('text-dialog');
  const alegeri = div('alegeri');
  const mai = div('continua');
  mai.textContent = '▸';
  // Rombul de pe marginea de sus: piesă separată, ca să nu se întindă odată cu chenarul (se vede doar cu imaginea lui)
  const ornament = div('ornament-dialog');
  caseta.append(ornament, nume, text, alegeri, mai);
  // Imaginea pe tot ecranul din spatele replicilor (decis de autor: la unele evenimente replicile stau peste imagine);
  // rămâne de la un nod la altul până o schimbă altul sau se termină dialogul
  const fundal = div('fundal-dialog');
  // Ochiul din colțul stânga-jos (cerut de autor): ascunde chenarul și portretele, ca să se vadă toată imaginea;
  // încă un clic oriunde (sau pe ochi) le aduce înapoi
  // Numele lui (aria-label) se pune la fiecare dialog nou, în porneste(), ca să urmeze limba aleasă
  const ochi = Object.assign(document.createElement('button'), { className: 'buton-ochi' });
  ochi.append(Object.assign(div('icon-hud icon-ochi'), { textContent: '👁' }));
  const ascuns = () => el.classList.contains('ascuns-text');
  // „Sari peste” (recapitularea de la final): apare doar la replicile cu „sari”
  const butonSari = document.createElement('button');
  butonSari.className = 'buton buton-mic-meniu sari-dialog';
  butonSari.textContent = t('Sari peste');
  butonSari.hidden = true;
  el.append(butonSari);
  ochi.onclick = (e) => {
    e.stopPropagation();
    el.classList.toggle('ascuns-text');
  };
  el.addEventListener('click', () => ascuns() && el.classList.remove('ascuns-text'));
  // Filmulețele nu se sar (cerut de autor: ca să nu treacă peste ele din greșeală): nici clicul, nici Spațiu sau Enter
  // Harta (cerut de autor, „Drumul trezirii”): un dialog cu „harta” are lângă ochi un buton care arată pe tot ecranul
  // harta soldatului, ca jucătorul să vadă oricând pe unde sunt; un clic oriunde o închide, fără să treacă mai departe
  const butonHarta = Object.assign(document.createElement('button'), { className: 'buton-harta', hidden: true });
  butonHarta.append(Object.assign(div('icon-hud icon-harta'), { textContent: '🗺' }));
  let hartaDeschisa = null;
  const inchideHarta = () => {
    hartaDeschisa?.remove();
    hartaDeschisa = null;
  };
  butonHarta.onclick = (e) => {
    e.stopPropagation();
    if (hartaDeschisa) return inchideHarta();
    hartaDeschisa = div('harta-dialog');
    hartaDeschisa.append(elementImagine([activ.dialog.harta], { clasa: 'imagine-harta-dialog', fundal: true }));
    hartaDeschisa.onclick = (ev) => {
      ev.stopPropagation();
      inchideHarta();
    };
    el.append(hartaDeschisa);
  };
  el.append(fundal, stanga, dreapta, caseta, ochi, butonHarta);
  parinte.append(el);

  // Portretele se refolosesc: un portret deja încărcat nu mai clipește la fiecare replică
  const portrete = new Map();
  function portret(id, emotie) {
    const cheie = `${id}_${emotie}`;
    if (!portrete.has(cheie)) {
      portrete.set(cheie, elementImagine([`portraits/${id}_${emotie}.png`, `portraits/${id}_normal.png`], { clasa: 'portret', raport: 0.8 }));
    }
    return portrete.get(cheie);
  }

  let activ = null;

  // Filmulețele din vise (decis de autor: câte unul la fiecare vis). Un singur <video> pe vis, care merge pe
  // bucăți, de la o replică la alta: „video” la replică = filmulețul; „de” / „pana” (secunde) = bucata pe care o
  // arată replica (fără „pana”, până la sfârșit). Textul replicii apare abia când bucata ajunge la capăt, pe cadrul
  // ei, ca la imagini (al doilea vis: filmulețul se oprește la fiecare imagine-cheie, cu replicile peste ea).
  // Un filmuleț care lipsește: replica își arată imaginea, ca înainte; fără imagine și fără text, se sare
  // („faraVideo” = replica de la care merge visul atunci)
  const filmeLipsa = new Set();
  let film = null;

  // Oprește bucata care merge (s-a trecut mai departe); filmulețul rămâne ca fundal, pe cadrul lui
  function opresteFilmul() {
    if (!film) return;
    cancelAnimationFrame(film.raf);
    if (film.bucata) film.el.pause();
    film.bucata = null;
    film.laGata = null;
  }
  function lasaFilmul() {
    opresteFilmul();
    film = null;
    el.classList.remove('film-pornit');
  }

  function filmNou(src, deLa) {
    lasaFilmul();
    const strat = div('strat-video');
    const v = document.createElement('video');
    v.playsInline = true;
    v.preload = 'auto';
    const nivel = volumEfecte();
    v.volume = Math.min(1, nivel);
    v.muted = nivel <= 0;
    strat.append(v);
    fundal.append(strat);
    const f = { src, el: v, strat, pornit: false, gata: false };
    film = f;
    const lipsa = () => {
      if (film !== f || f.gata) return;
      filmeLipsa.add(src);
      const bucata = f.bucata;
      strat.remove();
      lasaFilmul();
      el.classList.remove('asteapta-imaginea');
      // Replica se arată din nou, fără filmuleț (cu imaginea ei), fără să-și mai aplice efectele
      if (!activ || !bucata || activ.nod !== bucata.nod) return;
      activ.imagine = null;
      arataNod(bucata.idNod, false, true);
    };
    v.onerror = lipsa;
    // Un filmuleț care nu vine deloc (rețeaua) nu ține visul pe loc
    f.asteptare = setTimeout(lipsa, 12000);
    v.oncanplay = () => {
      if (f.gata) return;
      f.gata = true;
      clearTimeout(f.asteptare);
      const laGata = f.laGata;
      f.laGata = null;
      laGata?.();
    };
    // Filmulețul descărcat întreg înainte de vis (din memorie), altfel cel de pe server
    v.src = urlFilm(src);
    // Pornește direct de la bucata cerută (după un refresh în mijlocul visului), fără să arate întâi începutul
    if (deLa) v.currentTime = deLa;
    return f;
  }

  function arataFilmul(nod, idNod) {
    const deLa = nod.de ?? 0;
    const f = film?.src === nod.video ? film : filmNou(nod.video, deLa);
    const v = f.el;
    const bucata = { nod, idNod, start: performance.now() };
    f.bucata = bucata;
    el.classList.add('cu-imagine', 'asteapta-imaginea');
    const ajuns = () => {
      if (f.bucata !== bucata) return;
      cancelAnimationFrame(f.raf);
      f.bucata = null;
      if (nod.pana != null) {
        v.pause();
        v.currentTime = nod.pana;
      }
      el.classList.remove('asteapta-imaginea');
      const dupa = activ?.dupaImagine;
      if (activ) activ.dupaImagine = null;
      dupa?.();
      // O bucată fără text (filmulețul de la începutul visului, ultima bucată) trece singură mai departe, după ce
      // ultimul ei cadru mai stă puțin pe ecran („tine”, ms)
      if (!nod.text && activ?.nod === nod) setTimeout(() => activ?.nod === nod && arataNod(urmatorul(nod)), nod.tine || 0);
    };
    // Doar pentru paza de mai jos: o bucată cu „pana” trece la capătul ei; una până la sfârșit, peste tot ce a rămas
    bucata.sari = () => {
      if (f.bucata !== bucata) return;
      if (nod.pana != null) return ajuns();
      opresteFilmul();
      arataNod(urmatorul(nod));
    };
    const porneste = () => {
      if (f.bucata !== bucata) return;
      if (!f.pornit) {
        f.pornit = true;
        // Cele de dinainte (imaginea de sub replica veche) dispar abia când se vede filmulețul
        for (const x of [...fundal.children]) if (x !== f.strat) x.remove();
        f.strat.classList.add('vizibil');
        // „asteapta-imaginea” rămâne până la capătul filmulețului (ce vine după el îl așteaptă), dar filmulețul se vede de
        // acum: după asta se ia negrul de dinaintea visului, nu după tot filmulețul (cerut de autor: la primul vis,
        // filmulețul mergea în spatele ecranului negru)
        el.classList.add('film-pornit');
      }
      // Imaginea-cheie a replicii intră în galeria din meniu și rămâne fundalul ei după un refresh
      if (nod.imagine && activ) {
        activ.imagine = nod.imagine;
        laImagine?.(nod.imagine);
        laNod?.(activ.original, idNod, activ.imagine);
      }
      if (Math.abs(v.currentTime - deLa) > 0.25) v.currentTime = deLa;
      // „de” = „pana”: doar cadrul acela, oprit (începutul visului, cu prima replică peste el)
      if (nod.pana != null && v.currentTime >= nod.pana - 0.05) return ajuns();
      v.onended = () => f.bucata === bucata && ajuns();
      // Fiindcă filmulețul nu se mai sare cu clicul (cerut de autor), unul care se împotmolește (6 secunde fără să
      // înainteze) trece singur mai departe, ca visul să nu rămână blocat
      clearInterval(f.paza);
      let ultimul = -1;
      let pePloc = 0;
      f.paza = setInterval(() => {
        if (f.bucata !== bucata) return clearInterval(f.paza);
        if (v.currentTime !== ultimul) {
          ultimul = v.currentTime;
          pePloc = 0;
        } else if (++pePloc >= 6) {
          clearInterval(f.paza);
          bucata.sari();
        }
      }, 1000);
      // Fără un clic în pagină, browserul nu lasă sunetul: atunci merge fără sunet, nu deloc
      v.play()?.catch(() => {
        v.muted = true;
        v.play()?.catch(() => {});
      });
      if (nod.pana != null) {
        const urmareste = () => {
          if (f.bucata !== bucata) return;
          if (v.currentTime >= nod.pana - 0.03) return ajuns();
          f.raf = requestAnimationFrame(urmareste);
        };
        f.raf = requestAnimationFrame(urmareste);
      }
    };
    if (f.gata) porneste();
    else f.laGata = porneste;
  }

  // „reluat”: discuția continuă după un refresh al paginii, de la replica la care rămăsese; efectele ei s-au
  // aplicat deja (și s-au salvat), deci nu se mai aplică o dată. „faraFilm”: aceeași replică, arătată din nou
  // fiindcă filmulețul ei lipsește (efectele s-au aplicat deja)
  function arataNod(idNod, reluat = false, faraFilm = false) {
    // Cât se descarcă filmulețul visului, discuția stă pe loc (un clic sau o tastă nu sar peste așteptare)
    if (activ?.asteaptaFilmul) return;
    const nod = idNod ? activ.dialog.noduri[idNod] : null;
    if (!nod) return inchide();
    // „intuneric” la replică (cerut de autor: al cincilea vis, adormit lângă foc, ca visele de după somn): câteva
    // secunde de ecran negru, pe care nu le sare nici un clic, nici o tastă, apoi replica; negrul se stinge abia când
    // se vede imaginea ei. După un refresh chiar în vis, fără. Cât e negru, discuția stă pe loc, ca la așteptarea
    // filmulețului
    if (nod.intuneric && !reluat && activ.intunericLa !== idNod) {
      const a = activ;
      a.intunericLa = idNod;
      a.asteaptaFilmul = true;
      const negru = div('intuneric-vis');
      negru.addEventListener('click', (e) => e.stopPropagation());
      parinte.append(negru);
      setTimeout(() => {
        if (activ !== a) return negru.remove();
        a.asteaptaFilmul = false;
        arataNod(idNod, reluat, faraFilm);
        const pornit = Date.now();
        const stinge = () => {
          const asteapta = el.classList.contains('asteapta-imaginea') && !el.classList.contains('film-pornit');
          if (asteapta && Date.now() - pornit < 15000) return setTimeout(stinge, 100);
          negru.classList.add('se-stinge');
          setTimeout(() => negru.remove(), 700);
        };
        stinge();
      }, nod.intuneric);
      return;
    }
    // „filmLa” (un dialog lung, cu visul spre capăt: „Drumul trezirii”): filmulețul s-a descărcat pe fundal cât au mers
    // replicile de dinainte; la începutul visului (și la filmuleț, după un refresh în vis) discuția așteaptă, dacă mai
    // trebuie, să fie gata, ca visul să nu se oprească la jumătate
    if (activ.dialog.filmLa && asteaptaFilmele && (idNod === activ.dialog.filmLa || nod.video) && !activ.filmeAsteptate?.has(idNod)) {
      const a = activ;
      a.asteaptaFilmul = true;
      return asteaptaFilmele(a.dialog, idNod, () => {
        if (activ !== a) return;
        a.asteaptaFilmul = false;
        (a.filmeAsteptate ||= new Set()).add(idNod);
        arataNod(idNod, reluat, faraFilm);
      });
    }
    activ.nod = nod;
    activ.dupaImagine = null;
    // O bucată de filmuleț care încă mergea se oprește pe cadrul ei
    opresteFilmul();
    const cuFilm = !!nod.video && !filmeLipsa.has(nod.video) && !filmLipsa(nod.video);
    if (nod.video && !cuFilm && !nod.imagine && !nod.text) return arataNod(nod.faraVideo ?? urmatorul(nod), reluat);
    // „trezire” (visele, decis de autor): Vale se trezește; imaginea visului și ceața dispar, rămâne locul unde a dormit
    if (nod.trezire) {
      lasaFilmul();
      // Cu o imagine a ei (prima imagine de după vis: mâna lui Roderick, „Drumul trezirii”), imaginea visului rămâne
      // până se vede cea nouă, ca între ele să nu fie o clipă de negru; altfel dispare pe loc
      if (!nod.imagine) {
        fundal.replaceChildren();
        el.classList.remove('cu-imagine', 'asteapta-imaginea');
      }
      el.classList.remove('vis');
      activ.imagine = null;
      activ.imagineReluata = null;
    }
    // „amintire” (decis de autor: povestea Kaiei despre Ember): replicile peste o amintire au ceața de la vise, ca să
    // se vadă că e trecutul; o pune fiecare replică din amintire (și după un refresh), o ia „trezire”
    if (nod.amintire) el.classList.add('vis');
    // La reluare, imaginea de sub replici e cea de dinainte de refresh (replica de acum poate să n-o aibă pe a ei)
    const imagine = cuFilm ? null : nod.imagine || (reluat ? activ.imagineReluata : null);
    if (cuFilm) arataFilmul(nod, idNod);
    else if (imagine && imagine !== activ.imagine) {
      // O imagine nouă acoperă filmulețul (care se scoate odată cu imaginea veche, când se vede cea nouă)
      lasaFilmul();
      activ.imagine = imagine;
      // Galeria din meniu ține minte și imaginile de sub replici (scandalul din tavernă se petrece peste ele)
      laImagine?.(imagine);
      el.classList.add('cu-imagine', 'asteapta-imaginea');
      // Replicile și portretele apar abia când se vede imaginea, ca între două imagini să nu clipească dialogul
      const nou = elementImagine([imagine], { clasa: 'imagine-fundal-dialog', fundal: true, eticheta: imagine });
      // „apropiere” (visul, decis de autor): imaginea se apropie încet cât stă pe ecran, ca într-un film
      if (nod.apropiere) {
        nou.classList.add('apropiere-lenta');
        nou.style.animationDuration = `${nod.durata || 4000}ms`;
      }
      schimbaImagine(fundal, nou, () => {
        el.classList.remove('asteapta-imaginea');
        const dupa = activ?.dupaImagine;
        if (activ) activ.dupaImagine = null;
        dupa?.();
      }, nod.trecere || 0);
    }
    // „durata” (ochiul de dragon din vis, decis de autor): imaginea stă doar câteva secunde, fără text și fără
    // portrete, apoi discuția trece singură mai departe; ceasul pornește abia când se vede imaginea
    el.classList.toggle('fara-caseta', !!nod.durata || (cuFilm && !nod.text));
    // „sari” la replică: butonul „Sari peste”, în dreapta-jos, duce direct la replica aceea (recapitularea de la
    // finalul Actului 1, decis de autor: imaginile care trec singure, pe melodie)
    butonSari.hidden = !nod.sari;
    butonSari.onclick = (e) => {
      e.stopPropagation();
      el.querySelector('.titlu-peste-imagine')?.remove();
      if (activ?.nod === nod) arataNod(nod.sari);
    };
    if (nod.durata) {
      // Imaginile care trec singure una după alta (recapitularea de la final, pe melodie) țin ritmul unui ceas comun:
      // fiecare se termină la sfârșitul plănuit al celei dinainte plus durata ei, nu după ce s-a încărcat. Altfel
      // încărcarea fiecărei imagini se aduna, iar cele 55 de imagini de câte 4 secunde treceau de 3:42, cât ține
      // melodia (cerut de autor). Una întârziată stă totuși măcar o secundă și jumătate
      const dinLant = activ.ritmPana != null;
      const porneste = () => {
        if (activ?.nod !== nod) return;
        const acum = performance.now();
        activ.ritmPana = (dinLant ? activ.ritmPana : acum) + nod.durata;
        setTimeout(() => activ?.nod === nod && arataNod(urmatorul(nod)), Math.max(activ.ritmPana - acum, dinLant ? 1500 : 0));
      };
      if (el.classList.contains('asteapta-imaginea')) activ.dupaImagine = porneste;
      else porneste();
      // Următoarele două imagini se descarcă de acum, ca să fie gata la timp
      for (let id = urmatorul(nod), i = 0; id && i < 2; i++) {
        const n = activ.dialog.noduri[id];
        if (n?.imagine) preincarca(n.imagine);
        id = urmatorul(n);
      }
    } else activ.ritmPana = null;
    // „titlu” la replică (cerut de autor: începutul recapitulării de la final, „Ce ne-a adus până aici”): un titlu
    // auriu, scris frumos, peste imaginea ei; apare încet odată cu imaginea și se stinge singur. „titluImagini”: peste
    // câte imagini care trec singure stă (cerut de autor: 2, ca să fie timp de citit; se stinge în a doua). Rămâne
    // peste imaginile următoare doar cât trec singure (nu după „Sari peste” sau o replică cu text)
    const vechi = el.querySelector('.titlu-peste-imagine');
    if (vechi && (nod.titlu || !nod.durata)) vechi.remove();
    if (nod.titlu) {
      const titlu = Object.assign(document.createElement('div'), { className: 'titlu-peste-imagine' });
      titlu.append(Object.assign(document.createElement('span'), { textContent: nod.titlu }));
      if (nod.durata) titlu.style.animationDuration = `${nod.durata * (nod.titluImagini || 1)}ms`;
      titlu.addEventListener('animationend', () => titlu.remove());
      const arata = () => activ?.nod === nod && el.append(titlu);
      if (el.classList.contains('asteapta-imaginea')) {
        const inainte = activ.dupaImagine;
        activ.dupaImagine = () => (inainte?.(), arata());
      } else arata();
    }
    if (!reluat && !faraFilm) laEfecte(nod.efecte);
    if (!activ) return; // un efect (de exemplu leșinul) poate închide dialogul
    // „arataCastiguri” (decis de autor: punctul de încredere pentru capcanele desfăcute): ce a primit Vale urcă pe
    // ecran chiar la replica asta, nu abia la capătul discuției; odată cu imaginea ei, dacă încă se încarcă
    if (nod.arataCastiguri && !reluat) {
      if (el.classList.contains('asteapta-imaginea')) {
        const inainte = activ.dupaImagine;
        activ.dupaImagine = () => (inainte?.(), laCapatulRamurii?.());
      } else laCapatulRamurii?.();
    }
    // „sunet” la replică: un efect scurt chiar atunci (cornul paznicului din lupta finală, cerut de autor), odată cu
    // imaginea ei, dacă încă se încarcă; nu și la reluarea după un refresh
    if (nod.sunet && !reluat) {
      if (el.classList.contains('asteapta-imaginea')) {
        const inainte = activ.dupaImagine;
        activ.dupaImagine = () => (inainte?.(), laSunet?.(nod.sunet));
      } else laSunet?.(nod.sunet);
    }
    // „ambianta” la replică (cerut de autor): de aici încolo, sunetul de fundal e altul decât al locului (noaptea de
    // pe imaginile misiunii, drumul spre Marginea satului), până se termină discuția sau îl schimbă altă replică
    // („false” = înapoi la al locului). Se schimbă odată cu imaginea replicii. După un refresh, se caută în replicile
    // de dinainte, ca la cine stă în dreapta
    let ambianta = nod.ambianta;
    const noduri = activ.dialog.noduri;
    const duceLa = (k, id) => [].concat(noduri[k].urmator).some((x) => (x?.nod ?? x) === id) || (noduri[k].alegeri || []).some((a) => a.spre === id);
    for (let id = idNod, i = 0; ambianta === undefined && reluat && id && i < 80; i++) {
      ambianta = noduri[id]?.ambianta;
      id = Object.keys(noduri).find((k) => duceLa(k, id));
    }
    if (ambianta !== undefined && ambianta !== activ.ambianta) {
      activ.ambianta = ambianta;
      const schimba = () => laAmbianta?.(ambianta || null);
      if (el.classList.contains('asteapta-imaginea')) {
        const inainte = activ.dupaImagine;
        activ.dupaImagine = () => (inainte?.(), schimba());
      } else schimba();
    }
    // Jocul ține minte unde a rămas discuția, ca la un refresh să continue de aici (nu să se piardă o misiune)
    laNod?.(activ.original, idNod, activ.imagine);

    // În dreapta stă cel care vorbește (într-o scenă cu mai mulți, de exemplu orcul și Bram); cât vorbește Vale,
    // rămâne ultimul dintre ei
    const vorbesteVale = nod.vorbitor === 'vale';
    // După un refresh, cine stătea în dreapta se află din replicile de dinainte (de la sătenii fără portret: nimeni),
    // nu din partenerul dialogului, care poate fi altcineva (mama, care a rămas acasă)
    if (reluat && !nod.faraPartener && !(nod.vorbitor && !vorbesteVale)) {
      for (let id = idNod, i = 0; id && i < 80; i++) {
        const n = activ.dialog.noduri[id];
        if (n?.faraPartener || n?.faraPortret) {
          activ.dreaptaGoala = true;
          break;
        }
        if (n?.vorbitor && n.vorbitor !== 'vale') {
          activ.inDreapta = n.vorbitor;
          activ.emotiePartener = n.emotie || 'normal';
          break;
        }
        id = Object.keys(activ.dialog.noduri).find((k) => [].concat(activ.dialog.noduri[k].urmator).some((x) => (x?.nod ?? x) === id));
      }
    }
    // „faraPartener”: de la replica asta, în dreapta nu mai stă nimeni (Vale pleacă de acasă cu pâinea), până vorbește altcineva
    if (nod.faraPartener) activ.dreaptaGoala = true;
    if (nod.vorbitor && !vorbesteVale) {
      activ.emotiePartener = nod.emotie || 'normal';
      activ.inDreapta = nod.vorbitor;
      // „faraPortret” (decis de autor: sătenii de la pâinea văduvelor n-au imagini): în dreapta nu stă nimeni, nici
      // cât îi răspunde Vale, iar lângă nume nu e medalion; Vale are portretul lui, ca mereu
      activ.dreaptaGoala = !!nod.faraPortret;
    }
    const partener = activ.dreaptaGoala ? null : activ.inDreapta || activ.dialog.partener;

    stanga.replaceChildren(portret('vale', vorbesteVale ? nod.emotie || 'normal' : emotieVale()));
    dreapta.replaceChildren(...(partener && partener !== 'vale' ? [portret(partener, activ.emotiePartener)] : []));
    // Cine nu vorbește e ușor întunecat, ca să fie clar cine are cuvântul
    stanga.classList.toggle('tacut', !vorbesteVale);
    dreapta.classList.toggle('tacut', vorbesteVale || !nod.vorbitor);

    // „nume” la replică: un vorbitor fără nume propriu care împrumută portretele altuia (orcii din tavernă)
    textNume.textContent = nod.vorbitor ? nod.nume || numeVorbitor(nod.vorbitor, activ.dialog) : '';
    // Fața din medalion urmează emoția replicii (decis de autor); fără portretul acela, cel „normal”
    const cheie = nod.vorbitor && !nod.faraPortret ? `${nod.vorbitor}_${nod.emotie || 'normal'}` : '';
    if (cheie !== cheieMedalion) {
      cheieMedalion = cheie;
      medalionNume.className = `medalion medalion-nume ${tabaraVorbitor?.(nod.vorbitor) || 'aliat'}`;
      medalionNume.replaceChildren(
        ...(cheie
          ? [elementImagine([`portraits/${cheie}.png`, `portraits/${nod.vorbitor}_normal.png`], { clasa: 'portret-medalion', raport: 1, eticheta: nod.vorbitor }), div('rama-medalion')]
          : []),
      );
    }
    nume.hidden = !nod.vorbitor;
    text.textContent = textPotrivit(nod.text) || '';
    caseta.classList.toggle('gand', !!nod.gand);

    let vizibile = (nod.alegeri || []).filter((a) => verificaConditii(a.conditii));
    // Ultima replică a unei ramuri: acum urcă pe ecran ce a primit Vale, dacă tocmai a terminat o misiune.
    // Un „urmator” cu condiții din care nu se potrivește niciuna e tot capăt de ramură (Bram trage zăvorul doar la
    // fierărie): altfel discuția se închidea, fără meniu
    const capat = !vizibile.length && !urmatorul(nod);
    if (capat) laCapatulRamurii?.();
    // La capătul unei ramuri (fără alegeri și fără continuare), meniul personajului apare direct sub replică
    if (activ.dialog.meniu && capat && !nod.sfarsit) vizibile = meniu();
    puneAlegeri(vizibile);
  }

  // Alegerile de sub replică (și meniul, pus din nou sub aceeași replică după un refresh scurt)
  function puneAlegeri(vizibile) {
    alegeri.replaceChildren(
      ...vizibile.map((a, i) => {
        const b = document.createElement('button');
        b.className = 'alegere';
        b.textContent = `${i + 1}. ${completeazaText(a.text)}`;
        // Semnul misiunii, lângă text: ! nouă, ? gri în lucru, ? auriu gata de predat
        if (a.semn) b.append(Object.assign(document.createElement('span'), { className: `semn-misiune ${a.semn}`, textContent: a.semn === 'nou' ? '!' : '?' }));
        b.onclick = (e) => {
          e.stopPropagation();
          alege(a);
        };
        return b;
      }),
    );
    activ.alegeri = vizibile;
    mai.hidden = vizibile.length > 0;
    limiteazaAlegeri();
  }

  // Cel mult 3 alegeri la vedere, plus o bucată din a patra, ca să se vadă că lista se derulează (cerut de autor:
  // altfel, la meniurile lungi, chenarul urca până peste fețe). Înălțimea se măsoară din rândurile adevărate,
  // pentru că ele urmează imaginea încărcată a alegerii (uiGrafica), nu o cifră fixă.
  function limiteazaAlegeri(incercare = 0) {
    if (!incercare) {
      alegeri.style.maxHeight = '';
      alegeri.scrollTop = 0;
    }
    const r = alegeri.children;
    const lunga = r.length > 3;
    alegeri.classList.toggle('derulare-alegeri', lunga);
    if (!lunga) return;
    // Ascunsă încă (replicile apar odată cu imaginea): se măsoară când se vede
    if (!r[3].offsetHeight) return incercare < 300 && requestAnimationFrame(() => r.length > 3 && limiteazaAlegeri(incercare + 1));
    const st = getComputedStyle(alegeri);
    const pad = st.boxSizing === 'border-box' ? parseFloat(st.paddingTop) + parseFloat(st.paddingBottom) : 0;
    alegeri.style.maxHeight = `${r[3].offsetTop - r[0].offsetTop + r[3].offsetHeight * 0.4 + pad}px`;
    alegeri.classList.add('mai-jos');
    alegeri.classList.remove('mai-sus');
  }
  alegeri.addEventListener('scroll', () => {
    alegeri.classList.toggle('mai-jos', alegeri.scrollTop + alegeri.clientHeight < alegeri.scrollHeight - 2);
    alegeri.classList.toggle('mai-sus', alegeri.scrollTop > 2);
  });
  // Rotița derulează doar lista (nu trece la replica următoare și nu mișcă altceva)
  alegeri.addEventListener('wheel', (e) => {
    if (alegeri.classList.contains('derulare-alegeri')) e.stopPropagation();
  });

  // Opțiunile meniului; nodurile misiunilor (din alte dialoguri) se adaugă la dialogul de acum.
  // Alegerile se marchează „dinMeniu”, ca o ramură nouă să știe că vine din meniu (vezi alege)
  function meniu() {
    const { alegeri: lista, noduri } = optiuniMeniu(activ.dialog);
    activ.dialog = { ...activ.dialog, noduri: { ...noduri, ...activ.dialog.noduri } };
    return lista.map((a) => ({ ...a, dinMeniu: true }));
  }

  // Efectele care deschid alt ecran sau mută scena: după ele discuția trebuie să se închidă, nu să pună meniul la loc
  const EFECTE_CU_ECRAN = ['eveniment', 'lupta', 'luptaVanatoare', 'vanatoareCu', 'mergi', 'miniJoc', 'magazin', 'furisare', 'antrenament', 'zaruri', 'tafl', 'groapa', 'pedeapsa'];

  function alege(a) {
    laEfecte(a.efecte);
    if (!activ) return;
    // „inchide”: alegerea încheie discuția (La revedere, sau ceva care pornește după dialog: un eveniment, o luptă)
    if (a.inchide) return inchide();
    // Un refuz scurt dintr-un dialog cu meniu („Poate altă dată.”, fără „spre”): meniul reapare sub aceeași replică,
    // ca la capătul oricărei ramuri (altfel discuția se închidea brusc); „spre: null” scris anume închide discuția
    // (Cumpără, Schimburi). Doar dacă alegerea n-a deschis alt ecran (o luptă, un eveniment), care cere discuția închisă
    if (!('spre' in a) && activ.dialog.meniu && !Object.keys(a.efecte || {}).some((k) => EFECTE_CU_ECRAN.includes(k))) {
      laCapatulRamurii?.();
      return puneAlegeri(meniu());
    }
    // O alegere din meniu pornește altă ramură: imaginea celei de dinainte (capa cusută de mama) nu rămâne
    // în spatele lui „Ce mai faci?”
    if (a.dinMeniu && activ.imagine && !activ.dialog.noduri[a.spre]?.imagine) {
      fundal.replaceChildren();
      el.classList.remove('cu-imagine', 'asteapta-imaginea');
      lasaFilmul();
      activ.imagine = null;
      activ.imagineReluata = null;
    }
    arataNod(a.spre ?? null);
  }

  function continua() {
    // Cu harta deschisă, Spațiul sau Enter doar o închid
    if (hartaDeschisa) return inchideHarta();
    // Cu dialogul ascuns (ochiul), prima apăsare doar îl arată înapoi, nu sare peste replică
    if (ascuns()) return el.classList.remove('ascuns-text');
    // Cât merge o bucată de filmuleț, nimic n-o sare (cerut de autor)
    if (film?.bucata) return;
    if (el.classList.contains('asteapta-imaginea')) return;
    // Cât se descarcă filmulețul visului (un refresh chiar la începutul visului: nicio replică arătată încă), nimic
    if (activ?.asteaptaFilmul || !activ?.nod) return;
    // Recapitularea de la final trece singură, pe melodie: un clic sau o tastă n-o grăbesc, doar „Sari peste”
    if (activ.nod.sari) return;
    if (activ && !activ.alegeri.length) arataNod(urmatorul(activ.nod));
  }

  function inchide() {
    if (!activ) return;
    inchideHarta();
    lasaFilmul();
    el.hidden = true;
    el.querySelector('.titlu-peste-imagine')?.remove();
    fundal.replaceChildren();
    el.classList.remove('cu-imagine', 'asteapta-imaginea', 'vis', 'fara-caseta', 'ascuns-text', 'film-pornit');
    parinte.classList.remove('in-dialog');
    const { dialog, ambianta } = activ;
    activ = null;
    if (ambianta) laAmbianta?.(null);
    laCapatulRamurii?.();
    laFinal(dialog);
  }

  caseta.addEventListener('click', continua);
  addEventListener('keydown', (e) => {
    if (!activ) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      continua();
    }
    const n = Number(e.key);
    if (n >= 1 && n <= activ.alegeri.length) alege(activ.alegeri[n - 1]);
  });

  return {
    // „cuEfecte”: discuția continuă după un mini-joc (nu după un refresh), deci replica de la care continuă își
    // aplică efectele (punctul de încredere pentru capcanele desfăcute)
    porneste(dialog, { delaNod = null, imagine = null, cuEfecte = false } = {}) {
      activ = { dialog, original: dialog, emotiePartener: 'normal', alegeri: [], imagineReluata: imagine };
      el.hidden = false;
      ochi.setAttribute('aria-label', t('Ascunde dialogul'));
      butonHarta.hidden = !dialog.harta;
      butonHarta.setAttribute('aria-label', t('Harta'));
      inchideHarta();
      // Visele (decis de autor): ceață pe marginile ecranului, ca să se vadă că e un vis
      el.classList.toggle('vis', !!dialog.vis);
      parinte.classList.add('in-dialog');
      if (delaNod) return arataNod(delaNod, !cuEfecte);
      // „start” poate fi o listă: primul nod ale cărui condiții sunt îndeplinite (prima întâlnire cu un personaj e o prezentare)
      // „aleator”: un nod ales la întâmplare din listă (replicile paznicului de la poartă), ca discuția să nu fie mereu aceeași
      const start = [].concat(dialog.start).find((s) => typeof s === 'string' || verificaConditii(s.conditii));
      const nod = typeof start === 'string' ? start : start?.aleator ? start.aleator[Math.floor(Math.random() * start.aleator.length)] : start?.nod;
      arataNod(nod);
    },
    inchide,
    activ: () => !!activ,
  };
}
