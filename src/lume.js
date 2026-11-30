import { IMAGINI_PROLOG } from './prolog.js';
import { verifica } from './conditii.js';
import { ELEMENTE_UI, fisierUi } from './uiGrafica.js';
import { caleSunet } from './sunet.js';
import { fisierCarte } from './carte.js';
import { SLOTURI, NUME_SLOTURI } from './inventar.js';
import { IMAGINE_MASA as IMAGINE_MASA_TAFL } from './taflReguli.js';

// Transformă arborele din locations.json într-o listă plată de scene, cu care lucrează și jocul, și editorul
// Un interval din programul unui personaj poate cere alt sprite în același loc (Miriam la cină):
// devine o variantă a sprite-ului, activă doar în orele acelea
function varianteDinProgram(p, cheie, fisier) {
  const minusUnMinut = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    const t = (h * 60 + m + 1439) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  };
  return (p.program || [])
    .filter((x) => x.sprite && x.loc === cheie)
    .map((x) => ({
      imagine: `sprites/${p.id}_${fisier}_${x.sprite}.png`,
      nume: x.sprite,
      // Un interval peste miezul nopții (18:00 → 02:00) e „după 18:00 SAU până la 01:59”; unul care se oprește fix la 00:00 nu trece peste
      conditii: {
        ...(x.de < x.pana || x.pana === '00:00' ? { ora: { min: x.de, max: minusUnMinut(x.pana) } } : { oricare: [{ ora: { min: x.de } }, { ora: { max: minusUnMinut(x.pana) } }] }),
        ...(x.zile ? { zileSaptamana: x.zile } : {}),
        // Și condițiile intervalului: Lina are alt sprite seara doar cât e Marta bolnavă (ea stă atunci în pat)
        ...(x.conditii || {}),
      },
    }));
}

export function construiesteLumea(date) {
  const scene = new Map();
  const { harta, zone } = date.locations;
  const personaje = date.npcs.personaje;

  // Mai multe hărți (decis de autor: „Marginea satului”, a doua hartă, ca cea a satului, cu mai puține locuri).
  // Harta satului rămâne „harta”; celelalte stau în „harti”, fiecare cu zonele ei („harta” la zonă) și cu un drum
  // (piesele lui) pe harta de unde se ajunge la ea („din”, implicit satul). „Înapoi” de pe ea duce tot acolo
  const harti = [{ ...harta, id: 'harta' }, ...(date.locations.harti || [])];
  const hartaZonei = (z) => z.harta || 'harta';
  for (const h of harti) {
    const aleEi = zone.filter((z) => hartaZonei(z) === h.id);
    const drumuri = harti.filter((x) => x.id !== 'harta' && x.id !== h.id && (x.din || 'harta') === h.id);
    scene.set(h.id, {
      id: h.id,
      tip: 'harta',
      titlu: h.nume,
      imagine: h.imagine,
      variante: h.variante || [],
      estompare: h.estompare || [],
      parinte: h.id === 'harta' ? null : h.din || 'harta',
      // O zonă poate fi și ea încuiată de pe hartă (poarta noaptea, până e gata misiunea lui Bram): doar gândul lui Vale.
      // Un drum spre altă hartă poate fi ascuns până la o misiune (Marginea satului, după eliberarea lui Finn)
      tinte: [
        ...aleEi.map((z) => ({ id: z.id, nume: z.nume, spre: z.id, incuiat: z.incuiat || null, ascuns: z.ascuns || null })),
        ...drumuri.map((x) => ({ id: x.id, nume: x.nume, spre: x.id, incuiat: x.incuiat || null, ascuns: x.ascuns || null })),
        // Și drumul înapoi (decis de autor): pe fiecare hartă se desenează în editor locul pe unde treci
        // dintr-o parte în alta, fără o piesă separată
        ...(h.id === 'harta' ? [] : [{ id: `spre_${h.din || 'harta'}`, nume: harti.find((x) => x.id === (h.din || 'harta'))?.nume || 'Satul', spre: h.din || 'harta' }]),
      ],
      obiecte: [
        ...aleEi.flatMap((z) =>
          (z.piese || []).map((p) => ({ id: p.id, tip: 'piesa', nume: z.nume, imagine: p.imagine, variante: p.variante || [], tinta: z.id, deasupra: !!p.deasupra })),
        ),
        ...drumuri.flatMap((x) =>
          (x.piese || []).map((p) => ({ id: p.id, tip: 'piesa', nume: x.nume, imagine: p.imagine, variante: p.variante || [], tinta: x.id, deasupra: !!p.deasupra })),
        ),
      ],
    });
  }

  // Personajele care au sprite într-un loc (cheie „zona/loc”) sau direct într-o zonă (cheie „zona”, ca piața)
  const spriteuri = (cheie, fisier) =>
    personaje
      .filter((p) => (p.locuriSprite || []).includes(cheie))
      .map((p) => ({ id: p.id, tip: 'sprite', nume: p.nume, imagine: `sprites/${p.id}_${fisier}.png`, variante: varianteDinProgram(p, cheie, fisier), tinta: null }));
  // Regula autorului: tot ce e clicabil (în afară de piesele de pe hartă) are o zonă desenată de el.
  // Fiecare personaj dintr-o scenă primește deci și o zonă; până e desenată, personajul răspunde pe forma lui.
  // Personajele marcate „clicabil: false” (de exemplu negustorul din piață) doar se văd, nu primesc zonă
  const neclicabili = new Set(personaje.filter((p) => p.clicabil === false).map((p) => p.id));
  const zonePersonaje = (obiecte) =>
    obiecte.filter((o) => !neclicabili.has(o.id)).map((o) => ({ id: `personaj_${o.id}`, nume: o.nume, personaj: o.id }));
  // „incuiat” la o acțiune: zona rămâne de apăsat, dar Vale doar se gândește de ce nu acum (decis de autor: pâinea și
  // găleata din bucătărie, seara și noaptea), ca la locurile încuiate
  const actiuniCaTinte = (actiuni) => (actiuni || []).map((a, i) => ({ id: a.id || `actiune_${i}`, nume: a.nume, act: a, ascuns: a.ascuns || null, incuiat: a.incuiat || null }));

  const decor = (x) => ({ id: x.id, tip: 'decor', nume: x.nume, imagine: x.imagine, variante: x.variante || [], apare: x.apare || null });
  for (const z of zone) {
    const tintaLoc = (l) => ({
      id: l.id,
      nume: l.nume,
      // Un loc de vânătoare nu se deschide: arată imaginea lui câteva secunde și pornește lupta
      // Groapa nici ea: peste imaginea ei apare panoul în care alegi nivelul și aliații
      spre: l.actiune || l.vanatoare || l.groapa ? null : `${z.id}.${l.id}`,
      actiune: l.actiune || null,
      vanatoare: l.vanatoare ? { ...l.vanatoare, imagine: l.imagine } : null,
      groapa: l.groapa ? { imagine: l.imagine, nume: l.nume } : null,
      incuiat: l.incuiat || null,
      ascuns: l.ascuns || null,
      zoneVariante: l.zoneVariante || null,
    });
    scene.set(z.id, {
      id: z.id,
      tip: 'zona',
      titlu: z.nume,
      imagine: z.imagine,
      variante: z.variante || [],
      filtruSeara: z.filtruSeara || null,
      parinte: hartaZonei(z),
      tinte: [
        ...z.locuri.filter((l) => !l.din).map(tintaLoc),
        // O zonă fără locuri (piața) e ea însăși scena: acțiunile și personajele stau direct pe ea
        ...actiuniCaTinte(z.actiuni),
        ...zonePersonaje(spriteuri(z.id, z.id)),
      ],
      // Și o zonă care e ea însăși scena poate avea decor (taraba negustorului din piață)
      obiecte: [...spriteuri(z.id, z.id), ...(z.decor || []).map(decor)],
    });

    for (const l of z.locuri) {
      if (l.actiune) continue;
      const cheieLoc = `${z.id}/${l.id}`;
      scene.set(`${z.id}.${l.id}`, {
        id: `${z.id}.${l.id}`,
        tip: 'loc',
        titlu: l.nume,
        imagine: l.imagine,
        variante: l.variante || [],
        filtruSeara: l.filtruSeara || null,
        // „laPlecare”: efectele de la ieșirea din loc (contrabandistul pleacă odată cu Vale din cocioabă)
        laPlecare: l.laPlecare || null,
        // „din”: locul se deschide din alt loc al zonei, nu din imaginea zonei (camera fierarului e prin magazin)
        parinte: l.din ? `${z.id}.${l.din}` : z.id,
        // Acțiunile locului (dormit, cufăr, magazin...) au și ele zone care se pot desena pe imagine
        tinte: [...actiuniCaTinte(l.actiuni), ...zonePersonaje(spriteuri(cheieLoc, `${z.id}_${l.id}`))],
        // „decor”: obiecte puse peste fundal, mereu acolo și neclicabile (glaive-ul Kaiei la campsite);
        // se aranjează în editor ca sprite-urile și primesc filtrul de seară/noapte ca restul scenei
        obiecte: [
          ...spriteuri(cheieLoc, `${z.id}_${l.id}`),
          ...(l.decor || []).map(decor),
        ],
      });
    }
    // Ușa spre un loc „din” alt loc devine o țintă (zonă de desenat) în scena acelui loc
    for (const l of z.locuri.filter((x) => x.din)) scene.get(`${z.id}.${l.din}`)?.tinte.push(tintaLoc(l));
  }
  // Hărțile de luptă: câte una pentru locurile din „harti” (lupte.json); deocamdată sala tavernei și adâncul pădurii.
  // Imaginea e separată (locations/lupta_<zona>_<loc>.png); până e încărcată, se vede scena locului.
  // Cele 12 locuri ale luptătorilor (6 aliați, 6 inamici) se mută în editor, peste imagine.
  // Doar locurile din lista „harti” din lupte.json au hartă separată; celelalte lupte folosesc scena locului
  for (const fundal of date.lupte?.harti || []) {
    const loc = scene.get(fundal);
    if (!loc) continue;
    const id = idHartaLupta(fundal);
    scene.set(id, {
      id,
      tip: 'lupta',
      titlu: `Luptă: ${loc.titlu}`,
      imagine: loc.imagine,
      harta: `locations/${id}.png`,
      variante: [{ imagine: `locations/${id}.png`, nume: 'harta de luptă' }],
      parinte: null,
      tinte: [],
      obiecte: LOCURI_LUPTA.map((l) => ({
        id: l.id,
        tip: 'loc-lupta',
        nume: l.nume,
        eticheta: l.nume,
        imagine: l.tabara === 'aliat' ? 'combat/vale_pumni_idle.png' : 'combat/paznic_orc_1_idle.png',
        variante: [],
        implicit: { x: l.x, y: l.y, scara: l.scara },
      })),
    });
  }
  // Hărți de luptă fără un loc al lor în sat („hartiNoi” în lupte.json: id → nume), de exemplu tabăra orcilor
  // vânători de la marginea pădurii (misiunea lui Finn „Cuștile vânătorilor”): doar imaginea de luptă, cu cele 12 locuri
  for (const [fundal, nume] of Object.entries(date.lupte?.hartiNoi || {})) {
    if (fundal.startsWith('_')) continue;
    if (fundal.endsWith('_en')) continue;
    const id = idHartaLupta(fundal);
    // „rezerveHarti”: până se încarcă imaginea ei, se vede harta de luptă a altui loc (lupta finală: harta porții)
    const rezerva = date.lupte?.rezerveHarti?.[fundal];
    scene.set(id, {
      id,
      tip: 'lupta',
      titlu: `Luptă: ${nume}`,
      imagine: rezerva ? `locations/${idHartaLupta(rezerva)}.png` : `locations/${id}.png`,
      harta: `locations/${id}.png`,
      // Fără un loc al ei: până e încărcată, lupta arată doar dreptunghiul cu numele fișierului
      faraLoc: !rezerva,
      variante: rezerva ? [{ imagine: `locations/${id}.png`, nume: 'harta de luptă' }] : [],
      parinte: null,
      tinte: [],
      obiecte: LOCURI_LUPTA.map((l) => ({
        id: l.id,
        tip: 'loc-lupta',
        nume: l.nume,
        eticheta: l.nume,
        imagine: l.tabara === 'aliat' ? 'combat/vale_pumni_idle.png' : 'combat/paznic_orc_1_idle.png',
        variante: [],
        implicit: { x: l.x, y: l.y, scara: l.scara },
      })),
    });
  }
  // Ecranul de inventar (designul autorului) se aranjează în editor ca o scenă: în stânga Vale și sloturile de echipament,
  // în dreapta foaia de pergament cu inventarul, semnul de carte, titlurile și butonul „Închide”
  // În editor, tot ce nu e figura sau foaia stă peste ele (ca în joc), ca să poată fi apucat cu mouse-ul
  // Barele din inventar sunt lungi (lățimea = de atâtea ori înălțimea), ca cele din panoul lui Vale
  const bucata = (id, tip, nume, imagine, raport, implicit) => ({ id, tip, nume, eticheta: nume, imagine, raport, variante: [], implicit, deasupra: !['figura', 'inv-foaie', 'mag-marfa', 'mag-rucsac'].includes(tip) });
  scene.set('echipament', {
    id: 'echipament',
    tip: 'ecran',
    titlu: 'Ecranul de inventar și echipament',
    titluObiecte: 'Bucățile ecranului',
    imagine: fisierUi('inventar_fundal'),
    variante: [],
    parinte: null,
    tinte: [],
    obiecte: [
      bucata('figura', 'figura', 'Vale (A-pose)', fisierUi('vale_apoza'), 0.7, { x: 0.31, y: 0.8, scara: 0.62 }),
      ...SLOTURI.map((sl) => bucata(sl, 'inv-slot', `Slotul: ${NUME_SLOTURI[sl]}`, fisierUi('slot_echipament'), 1, POZITII_SLOTURI[sl])),
      // Capătul de pe corp al liniei aurii a fiecărui slot (în joc nu se vede, e doar locul unde ajunge linia)
      ...SLOTURI.map((sl) => ({ ...bucata(`punct_${sl}`, 'inv-punct', `Capătul liniei: ${NUME_SLOTURI[sl]}`, `ui/text_punct_${sl}.png`, 1, PUNCTE_LINII[sl]), eticheta: '●' })),
      bucata('foaie', 'inv-foaie', 'Foaia de pergament (inventarul)', fisierUi('inventar_foaie'), 0.72, { x: 0.7, y: 0.95, scara: 0.84 }),
      bucata('semn', 'inv-semn', 'Semnul de carte („Obiecte de poveste”)', fisierUi('inventar_semn'), 0.667, { x: 0.885, y: 0.36, scara: 0.2 }),
      // Tipurile au prefixul „inv-”: în editor tipul devine clasă CSS, iar „slot” și „foaie” sunt deja folosite (ramele din joc, foaia din carte)
      // Titlurile și butonul sunt scrise de joc; în editor se văd ca dreptunghiuri, doar ca să fie mutate
      bucata('titlu_echipament', 'inv-titlu', 'Titlul „Echipament”', 'ui/text_titlu_echipament.png', 5, { x: 0.31, y: 0.1, scara: 0.06 }),
      bucata('titlu_inventar', 'inv-titlu', 'Titlul „Inventar”', 'ui/text_titlu_inventar.png', 4, { x: 0.7, y: 0.1, scara: 0.06 }),
      bucata('inchide', 'inv-inchide', 'Butonul „Închide”', fisierUi('meniu_buton'), 3.2, { x: 0.93, y: 0.975, scara: 0.075 }),
      // Bara nevoii (decis de autor): una singură; apare doar când alegi ceva de mâncat sau de băut
      bucata('bara', 'inv-bara', 'Bara nevoii (apare când alegi ceva de mâncat sau de băut)', 'ui/text_bara_nevoie.png', RAPORT_BARA_INV, { x: 0.31, y: 0.9, scara: 0.036 }),
    ],
  });
  // Panoul mic (Dormi, Muncă, lemnele): bara de stamina care arată, sub mouse, cât crește sau scade (decis de autor:
  // locul ei se alege în editor). Panoul stă mereu la mijloc; în editor se vede ca dreptunghi, doar ca reper
  scene.set('panou', {
    id: 'panou',
    tip: 'ecran',
    titlu: 'Panoul mic (Dormi, Muncă): bara de stamina',
    titluObiecte: 'Bucățile panoului',
    imagine: 'ui/text_fundal_panou.png',
    variante: [],
    parinte: null,
    tinte: [],
    obiecte: [
      { ...bucata('reper', 'pan-reper', 'Panoul (doar reper, stă mereu la mijloc)', fisierUi('panou'), 900 / 700, { x: 0.5, y: 0.82, scara: 0.65 }), deasupra: false },
      bucata('bara', 'inv-bara', 'Bara de stamina (sub mouse: cât crește sau scade)', 'ui/text_bara_panou.png', RAPORT_BARA_INV, { x: 0.5, y: 0.9, scara: 0.036 }),
    ],
  });
  // Magazinul (același la negustor, la Bram și la Agnes): două foi de pergament peste scena estompată, ca la inventar.
  // Tipurile au prefixul „mag-”, ca să nu se ciocnească în editor cu clase CSS existente
  scene.set('magazin', {
    id: 'magazin',
    tip: 'ecran',
    titlu: 'Magazinul (negustor, Bram, Agnes)',
    titluObiecte: 'Bucățile magazinului',
    imagine: fisierUi('magazin_fundal'),
    variante: [],
    parinte: null,
    tinte: [],
    obiecte: [
      bucata('marfa', 'mag-marfa', 'Foaia cu marfa negustorului', fisierUi('inventar_foaie'), 0.72, { x: 0.3, y: 0.95, scara: 0.84 }),
      bucata('rucsac', 'mag-rucsac', 'Foaia cu rucsacul lui Vale', fisierUi('inventar_foaie'), 0.72, { x: 0.7, y: 0.95, scara: 0.84 }),
      bucata('monede', 'mag-monede', 'Monedele lui Vale', 'ui/text_monede_magazin.png', 4, { x: 0.5, y: 0.08, scara: 0.06 }),
      bucata('inchide', 'mag-inchide', 'Butonul „Închide”', fisierUi('meniu_buton'), 3.2, { x: 0.93, y: 0.975, scara: 0.075 }),
    ],
  });
  // Interfața luptei (bara de sus cu medalioanele, jurnalul, tabla de acțiuni, butonul de viteză): autorul o mută și o
  // mărește în editor; conținutul (medalioane, butoane, texte) crește odată cu înălțimea fiecărei bucăți.
  // Tipurile au prefixul „lup-”, ca să nu se ciocnească în editor cu clasele din joc
  scene.set('lupta_interfata', {
    id: 'lupta_interfata',
    tip: 'ecran',
    titlu: 'Ecranul de luptă: interfața',
    titluObiecte: 'Bucățile interfeței de luptă',
    imagine: 'locations/lupta_padure_interior.png',
    variante: [],
    parinte: null,
    tinte: [],
    obiecte: [
      bucata('bara_sus', 'lup-bara', 'Bara de sus (rândul turelor)', fisierUi('lupta_bara_sus'), 1500 / 170, POZITII_LUPTA_UI.bara_sus),
      // Medalioanele (următorii 6), așezate peste lemnul barii; în editor e doar un dreptunghi
      bucata('medalioane', 'lup-medalioane', 'Medalioanele (următorii 6 la rând)', 'ui/text_medalioane_lupta.png', RAPORT_MEDALIOANE, POZITII_LUPTA_UI.medalioane),
      bucata('jurnal', 'lup-jurnal', 'Jurnalul (ce s-a întâmplat)', fisierUi('lupta_jurnal'), 900 / 64, POZITII_LUPTA_UI.jurnal),
      bucata('actiuni', 'lup-actiuni', 'Tabla de acțiuni (și formația)', fisierUi('lupta_actiuni'), 1300 / 190, POZITII_LUPTA_UI.actiuni),
      bucata('viteza', 'lup-viteza', 'Butonul de viteză', fisierUi('lupta_buton'), 1, POZITII_LUPTA_UI.viteza),
      bucata('formatie', 'lup-actiuni', 'Tabla de la formație (înainte de luptă, cu „Începe lupta”)', fisierUi('lupta_actiuni'), 1300 / 190, POZITII_LUPTA_UI.formatie),
    ],
  });
  // Masa de zaruri de la poartă: fundalul văzut prin ochii lui Vale, cu buturuga; peste el orcii și paharele lor
  scene.set('zaruri', {
    id: 'zaruri',
    tip: 'ecran',
    titlu: 'Jocul de zaruri (la poartă)',
    titluObiecte: 'Orcii și paharele',
    titluFundal: 'Masa de zaruri, privită de Vale',
    // Prim-planul (buturuga) taie doar orcii: paharele stau peste el
    primPlan: true,
    imagine: 'locations/zaruri_masa.png',
    variante: [],
    parinte: null,
    tinte: [],
    obiecte: [
      ...(date.config.jocZaruri?.jucatori || []).map((j, i) => ({
        id: j.id,
        tip: 'figura',
        nume: `${j.nume} la masă`,
        imagine: `sprites/zaruri_${j.id}.png`,
        raport: 0.8,
        variante: [],
        implicit: { x: i ? 0.8 : 0.2, y: 0.72, scara: 0.6 },
      })),
      ...(date.config.jocZaruri?.jucatori || []).map((j, i) => ({
        id: `pahar_${j.id}`,
        tip: 'pahar-masa',
        pentru: j.id,
        nume: `Paharul: ${j.nume}`,
        imagine: fisierUi('pahar_zaruri'),
        raport: 1,
        pestePrimPlan: true,
        variante: [],
        implicit: { x: i ? 0.66 : 0.34, y: 0.64, scara: 0.12 },
      })),
    ],
  });
  // Masa regelui din tavernă (cerut de autor): tabla, căsuțele (grila de 11 × 11, așezată peste pătratele desenate pe
  // tablă) și rândul cu ce spune bătrânul, peste masa văzută de sus (în joc, până se încarcă masa, se vede taverna întunecată)
  scene.set('tafl', {
    id: 'tafl',
    tip: 'ecran',
    titlu: 'Masa regelui (tavernă)',
    titluObiecte: 'Tabla, căsuțele, ce spune bătrânul și unde cad piesele luate',
    titluFundal: 'Masa de sub tablă (până o încarci, în joc se vede taverna întunecată)',
    imagine: IMAGINE_MASA_TAFL,
    variante: [],
    parinte: null,
    tinte: [],
    obiecte: [
      { id: 'tabla', tip: 'tafl-tabla', nume: 'Tabla', imagine: fisierUi('tafl_tabla'), raport: 1, variante: [], implicit: { x: 0.5, y: 0.97, scara: 0.88 } },
      // Căsuțele stau în editor peste tablă (altfel tabla, mai jos pe ecran, le acoperea și nu se puteau așeza)
      { id: 'grila', tip: 'tafl-grila', nume: 'Căsuțele (11 × 11: trage-le peste pătratele de pe tablă)', imagine: 'ui/text_tafl_grila.png', raport: 1, deasupra: true, variante: [], implicit: { x: 0.5, y: 0.926, scara: 0.792 } },
      // Fără portretul bătrânului pe ecran (decis de autor): doar rândul cu ce spune el, deasupra tablei
      { id: 'balon', tip: 'tafl-balon', nume: 'Ce spune bătrânul (rândul de deasupra tablei)', eticheta: 'Ce spune bătrânul', imagine: 'ui/text_tafl_balon.png', raport: 12, variante: [], implicit: { x: 0.5, y: 0.085, scara: 0.06 } },
      // Piesele luate (cerut de autor): cad la întâmplare în aceste două zone, lângă tablă
      { id: 'luate_aparatori', tip: 'tafl-luate', nume: 'Piesele luate: apărătorii și regele (unde cad)', eticheta: 'Apărătorii luați', imagine: 'ui/text_tafl_luate_aparatori.png', raport: 0.75, variante: [], implicit: { x: 0.17, y: 0.93, scara: 0.3 } },
      { id: 'luate_atacatori', tip: 'tafl-luate', nume: 'Piesele luate: atacatorii (unde cad)', eticheta: 'Atacatorii luați', imagine: 'ui/text_tafl_luate_atacatori.png', raport: 0.75, variante: [], implicit: { x: 0.83, y: 0.93, scara: 0.3 } },
    ],
  });
  // Setul 2 al Masei regelui (cerut de autor: a doua tablă, cu piesele ei): tabla 2 poate avea pătratele în alt loc,
  // deci are căsuțele ei; până le aranjează autorul, tabla și căsuțele stau unde sunt cele ale setului 1
  const taflSet1 = date.aranjare?.tafl?.obiecte || {};
  scene.set('tafl_2', {
    id: 'tafl_2',
    tip: 'ecran',
    titlu: 'Masa regelui: setul 2 (tabla 2)',
    titluObiecte: 'Tabla 2 și căsuțele ei',
    titluFundal: 'Masa de sub tablă',
    imagine: IMAGINE_MASA_TAFL,
    variante: [],
    parinte: null,
    tinte: [],
    obiecte: [
      { id: 'tabla', tip: 'tafl-tabla', nume: 'Tabla 2', imagine: fisierUi('tafl_tabla_2'), raport: 1, variante: [], implicit: taflSet1.tabla || { x: 0.5, y: 0.97, scara: 0.88 } },
      { id: 'grila', tip: 'tafl-grila', nume: 'Căsuțele tablei 2 (trage-le peste pătratele ei)', imagine: 'ui/text_tafl_grila.png', raport: 1, deasupra: true, variante: [], implicit: taflSet1.grila || { x: 0.5, y: 0.926, scara: 0.792 } },
    ],
  });
  // Mini-jocurile muncii (decis de autor): autorul mută și mărește bucata fiecăruia pe imaginea muncii, ca în joc.
  // Fundalul e imaginea primei munci care folosește mini-jocul (lemnele, aratul, vacile, moara)
  const toateActiunile = zone.flatMap((z) => [...(z.actiuni || []), ...(z.locuri || []).flatMap((l) => l.actiuni || [])]);
  const imagineMiniJoc = (tip) =>
    Object.values(date.config.munca || {}).find((m) => m.miniJoc === tip)?.imagine || toateActiunile.find((a) => a.miniJoc === tip)?.imagine || null;
  const piesaMini = (id, nume, raport, implicit) => ({ id, tip: 'mini-piesa', nume, eticheta: nume, imagine: `ui/text_mini_${id}.png`, raport, variante: [], implicit });
  for (const [tip, titlu, obiecte] of [
    ['cerc', 'Mini-joc: lemnele (cercul)', [piesaMini('inel', 'Inelul auriu (cercul pornește de 3 ori mai mare)', 1, { x: 0.5, y: 0.652, scara: 0.2037 })]],
    ['arat', 'Mini-joc: aratul (bara)', [piesaMini('bara', 'Bara cu zona verde', 1000 / 46, { x: 0.5, y: 0.6226, scara: 0.0426 })]],
    ['muls', 'Mini-joc: vacile (cercul în ritm)', [piesaMini('puls', 'Cercul care pulsează (la cea mai mare mărime)', 1, { x: 0.5, y: 0.699, scara: 0.2778 })]],
    ['moara', 'Mini-joc: moara (sacul)', [piesaMini('sac', 'Sacul de făină', 260 / 420, { x: 0.5, y: 0.689, scara: 0.389 }), piesaMini('timp', 'Secundele rămase', 2.5, { x: 0.66, y: 0.56, scara: 0.06 })]],
  ]) {
    scene.set(`minijoc_${tip}`, { id: `minijoc_${tip}`, tip: 'ecran', titlu, titluObiecte: 'Bucățile mini-jocului', titluFundal: 'Imaginea muncii', imagine: imagineMiniJoc(tip), variante: [], parinte: null, tinte: [], obiecte });
  }
  // Antrenamentul cu Roderick (decis de autor): același joc ca la lemne, cu inelul pus separat, pe manechin,
  // peste prima imagine a antrenamentului (Vale se pregătește să lovească)
  for (const ev of (date.events?.evenimente || []).filter((e) => e.antrenament))
    scene.set(`minijoc_${ev.id}`, {
      id: `minijoc_${ev.id}`,
      tip: 'ecran',
      titlu: `Mini-joc: ${ev.nume}`,
      titluObiecte: 'Bucățile mini-jocului',
      titluFundal: 'Imaginea pregătirii',
      imagine: ev.imagini?.[0] || null,
      variante: [],
      parinte: null,
      tinte: [],
      obiecte: [piesaMini('inel', 'Inelul auriu (pe manechin; cercul pornește de 3 ori mai mare)', 1, { x: 0.5, y: 0.5, scara: 0.2037 })],
    });
  // Mini-jocul barei peste imaginea unui eveniment (capcanele Kaiei, decis de autor): bara se pune separat, pe
  // imaginea capcanei, nu unde stă la arat
  for (const ev of (date.events?.evenimente || []).filter((e) => e.miniJoc))
    scene.set(`minijoc_${ev.id}`, {
      id: `minijoc_${ev.id}`,
      tip: 'ecran',
      titlu: `Mini-joc: ${ev.nume}`,
      titluObiecte: 'Bucățile mini-jocului',
      titluFundal: 'Imaginea mini-jocului',
      imagine: ev.miniJoc.imagine || null,
      variante: [],
      parinte: null,
      tinte: [],
      obiecte: [piesaMini('bara', 'Bara cu zona verde', 1000 / 46, { x: 0.5, y: 0.82, scara: 0.0426 })],
    });
  // Mai multe mini-jocuri pe nume la un eveniment (forja lui Bram, decis de autor): fiecare cu ecranul lui, ca bucata
  // (cercul în ritm al foalelor, inelul ciocanului) să se pună pe imaginea lui
  const piesaDupaTip = {
    muls: () => piesaMini('puls', 'Cercul care pulsează (la cea mai mare mărime)', 1, { x: 0.5, y: 0.5, scara: 0.2778 }),
    cerc: () => piesaMini('inel', 'Inelul auriu (cercul pornește de 3 ori mai mare)', 1, { x: 0.5, y: 0.5, scara: 0.2037 }),
    arat: () => piesaMini('bara', 'Bara cu zona verde', 1000 / 46, { x: 0.5, y: 0.82, scara: 0.0426 }),
  };
  for (const ev of date.events?.evenimente || [])
    for (const [nume, m] of Object.entries(ev.miniJocuri || {}))
      scene.set(`minijoc_${ev.id}_${nume}`, {
        id: `minijoc_${ev.id}_${nume}`,
        tip: 'ecran',
        titlu: `Mini-joc: ${m.titlu || ev.nume}`,
        titluObiecte: 'Bucățile mini-jocului',
        titluFundal: 'Imaginea mini-jocului',
        imagine: m.imagine || null,
        variante: [],
        parinte: null,
        tinte: [],
        obiecte: [(piesaDupaTip[m.tip] || piesaDupaTip.arat)()],
      });
  // Furișatul (decis de autor, lada colectorului): pe fiecare imagine a pasului, autorul desenează cele două locuri
  for (const ev of date.events?.evenimente || [])
    (ev.furisare || []).forEach((f, i) =>
      scene.set(`furis_${ev.id}_${f.pas}`, {
        id: `furis_${ev.id}_${f.pas}`,
        tip: 'ecran',
        titlu: `Furișatul: ${ev.nume} (${i + 1})`,
        titluFundal: 'Imaginea pasului',
        imagine: f.imagine,
        variante: [],
        parinte: null,
        tinte: [
          { id: 'sigur', nume: 'Pe aici e sigur' },
          { id: 'periculos', nume: 'Pe aici te vede orcul' },
        ],
        obiecte: [],
      }),
    );
  // Culesul ierburilor (decis de autor): pe imaginea culesului, autorul desenează zona în care apar plantele, la
  // întâmplare; „planta” e doar un model, ca să se aleagă mărimea lor (poziția ei nu contează)
  for (const z of zone)
    for (const a of [...(z.actiuni || []), ...(z.locuri || []).flatMap((l) => l.actiuni || [])].filter((x) => x.tip === 'culege')) {
      const buna = a.plante.find((p) => p.corecta)?.id;
      scene.set(`culege_${a.id}`, {
        id: `culege_${a.id}`,
        tip: 'ecran',
        titlu: `Culesul (mini-joc): ${a.nume.replace(/\s*\(.*\)/, '')}`,
        titluObiecte: 'Mărimea plantelor',
        titluFundal: 'Vale culege',
        imagine: a.imagine,
        variante: [],
        parinte: null,
        tinte: [{ id: 'plante', nume: 'Zona în care apar plantele' }],
        obiecte: [
          {
            id: 'planta',
            tip: 'figura',
            nume: 'O plantă (doar mărimea contează)',
            imagine: `items/${buna}.png`,
            raport: 1,
            variante: [],
            implicit: { x: 0.5, y: 0.8, scara: 0.1 },
          },
        ],
      });
    }
  return scene;
}

// Locurile din luptă: 3 linii (sus, mijloc, jos), câte un loc în față și unul în spate, pe fiecare tabără.
// Fața e spre mijlocul ecranului, spatele spre margine. Pozițiile sunt cele implicite, până le mută autorul.
const NUME_LINII = ['sus', 'mijloc', 'jos'];
export const LOCURI_LUPTA = ['aliat', 'inamic'].flatMap((tabara) =>
  [0, 1, 2].flatMap((linie) =>
    ['fata', 'spate'].map((rand) => ({
      id: `${tabara}_${linie}_${rand}`,
      tabara,
      linie,
      rand,
      nume: `${tabara === 'aliat' ? 'Aliat' : 'Inamic'} · ${NUME_LINII[linie]} · ${rand === 'fata' ? 'față' : 'spate'}`,
      x: { aliat: { fata: 0.29, spate: 0.12 }, inamic: { fata: 0.71, spate: 0.88 } }[tabara][rand],
      y: [0.5, 0.72, 0.94][linie],
      scara: 0.25,
    })),
  ),
);
// Unde stă implicit interfața luptei (picioarele bucății, ca la sprite-uri; scara = înălțimea din ecran).
// Mai mică decât prima variantă (cerut de autor), cu tabla de acțiuni jos și la formație
// Rândul de medalioane: 6 coloane de 0.72 × înălțime, cu 5 spații de 0.1 (la fel în stil.css)
const RAPORT_MEDALIOANE = 6 * 0.72 + 5 * 0.1;
export const RAPORT_BARA_INV = 8;
export const POZITII_LUPTA_UI = {
  bara_sus: { x: 0.5, y: 0.125, scara: 0.12 },
  medalioane: { x: 0.5, y: 0.115, scara: 0.1 },
  jurnal: { x: 0.5, y: 0.175, scara: 0.045 },
  actiuni: { x: 0.5, y: 0.99, scara: 0.14 },
  viteza: { x: 0.965, y: 0.985, scara: 0.075 },
  // La formație, tabla cu „Începe lupta” stă sus, în locul barii turelor (care apare abia la începerea luptei)
  formatie: { x: 0.5, y: 0.15, scara: 0.15 },
};
export const idHartaLupta = (fundal) => `lupta_${fundal.replace('.', '_')}`;

// Pozițiile de pornire, ca în designul autorului: rucsacul și armele în stânga lui Vale, coiful, armura și jambierele în dreapta
const POZITII_SLOTURI = {
  cap: { x: 0.4, y: 0.25, scara: 0.095 },
  armura: { x: 0.415, y: 0.37, scara: 0.095 },
  jambiere: { x: 0.42, y: 0.6, scara: 0.095 },
  arma_primara: { x: 0.19, y: 0.46, scara: 0.095 },
  arma_secundara: { x: 0.205, y: 0.6, scara: 0.095 },
  rucsac: { x: 0.205, y: 0.31, scara: 0.095 },
};

// Unde ajung implicit liniile aurii pe corpul lui Vale (calculat pentru figura în poziția ei implicită: cap, piept, genunchi, mâini, umăr)
const PUNCTE_LINII = Object.fromEntries(
  Object.entries({ cap: [0.5, 0.07], armura: [0.5, 0.32], jambiere: [0.5, 0.62], arma_primara: [0.14, 0.5], arma_secundara: [0.3, 0.55], rucsac: [0.36, 0.22] }).map(
    ([sl, [fx, fy]]) => {
      const h = 0.62;
      const w = (h * 0.7 * 1080) / 1920;
      return [sl, { x: +(0.31 - w / 2 + fx * w).toFixed(4), y: +(0.8 - h + fy * h + 0.0125).toFixed(4), scara: 0.025 }];
    },
  ),
);

// Lista de imagini încearcă întâi variantele cu nume exact (de exemplu casa_reparata_zona_noapte.png),
// apoi combinația de sufixe, apoi câte unul, apoi imaginea de bază,
// ca să nu fie nevoie de o imagine pentru fiecare combinație
export function candidati(imagine, variante, context) {
  const toate = (variante || []).filter((v) => verifica(v.conditii, context));
  const potrivite = toate.filter((v) => v.sufix).map((v) => v.sufix);
  const baza = imagine.replace(/\.png$/, '');
  const lista = toate.filter((v) => v.imagine).map((v) => v.imagine);
  if (potrivite.length > 1) lista.push(`${baza}${potrivite.join('')}.png`);
  for (const s of potrivite) lista.push(`${baza}${s}.png`);
  lista.push(imagine);
  return lista;
}

export function categorie(cale) {
  return cale.includes('/') ? cale.slice(0, cale.lastIndexOf('/')) : '';
}

const ZILE_SCURT = { luni: 'L', marti: 'Ma', miercuri: 'Mi', joi: 'J', vineri: 'V', sambata: 'S', duminica: 'D' };
const MOMENTE = { dimineata: 'dimineața', amiaza: 'amiaza', seara: 'seara', noaptea: 'noaptea' };

// Când e personajul în locul ăsta cu sprite-ul dat (null = cel de bază), pe scurt: „09:00–12:00 (S,D) pregătește taverna”
function candApare(p, cheie, sprite) {
  if (p?.program) {
    return p.program
      .filter((x) => x.loc === cheie && (x.sprite || null) === sprite)
      .map((x) => `${x.de}–${x.pana}${x.zile ? ` (${x.zile.map((z) => ZILE_SCURT[z]).join(',')})` : ''}${x.ce ? ` ${x.ce}` : ''}`)
      .join('; ');
  }
  if (p?.rutina && !sprite) return Object.entries(p.rutina).filter(([, r]) => r.loc === cheie).map(([m]) => MOMENTE[m] || m).join(', ');
  return '';
}

// Tot ce cere jocul, pentru lista „lipsă” din galerie. Variantele și stările în plus sunt opționale (au rezervă)
export function imaginiCerute(date, scene) {
  const rezultat = new Map();
  // grup = unde apare imaginea în galerie (Harta, Casa, Piața..., Portrete, Luptă...), ca autorul să vadă pe zone ce mai lipsește
  let grup = '';
  const adauga = (cale, scop, optional = false) => {
    if (!rezultat.has(cale)) rezultat.set(cale, { cale, categorie: categorie(cale), scop, optional, grup });
  };
  const cuVariante = (imagine, variante, scop) => {
    adauga(imagine, scop);
    for (const v of variante || []) {
      if (v.imagine) adauga(v.imagine, `${scop} (varianta ${v.nume || 'specială'})`, true);
      else adauga(imagine.replace(/\.png$/, `${v.sufix}.png`), `${scop} (varianta ${v.sufix.slice(1)})`, true);
    }
  };

  for (const s of scene.values()) {
    if (s.tip === 'ecran') continue;
    if (s.tip === 'lupta') {
      grup = 'Hărți de luptă';
      adauga(s.harta, `Hartă de luptă: ${s.titlu.replace('Luptă: ', '')} (${s.faraLoc ? 'fără ea, lupta n-are fundal' : 'până o încarci, se vede scena locului'})`);
      continue;
    }
    const tipScena = { harta: 'Harta', zona: 'Zona', loc: 'Loc' }[s.tip];
    grup = s.tip === 'harta' ? (s.id === 'harta' ? 'Harta' : s.titlu) : s.tip === 'zona' ? s.titlu : scene.get(s.parinte).titlu;
    cuVariante(s.imagine, s.variante, `${tipScena}: ${s.titlu}`);
    for (const o of s.obiecte) {
      // Piesa de pe hartă stă la zona ei (casa la Casa), nu la Harta
      if (o.tip === 'piesa') grup = o.nume;
      if (o.tip !== 'sprite') {
        cuVariante(o.imagine, o.variante, o.tip === 'piesa' ? `Piesă pe hartă: ${o.id}` : o.nume);
        continue;
      }
      // La sprite-uri scrie și orele, ca autorul să știe ce face personajul în poza aceea
      const p = date.npcs.personaje.find((x) => x.id === o.id);
      const cheie = s.id.replace('.', '/');
      const cand = (sprite) => {
        const ore = candApare(p, cheie, sprite);
        return ore ? ` · ${ore}` : '';
      };
      adauga(o.imagine, `Sprite: ${o.nume} în ${s.titlu}${cand(null)}`);
      for (const v of o.variante) adauga(v.imagine, `Sprite: ${o.nume} în ${s.titlu} (varianta ${v.nume})${cand(v.nume)}`, true);
    }
  }
  // Imaginile evenimentelor (scenele derulate), grupate pe eveniment: tot ce ține de el se încarcă într-un loc
  for (const ev of date.events?.evenimente || []) {
    if (!ev.imagini?.length) continue;
    grup = `Eveniment: ${ev.grup || ev.nume || ev.id}`;
    ev.imagini.forEach((cale, i) => adauga(cale, `${ev.nume || ev.id}: imaginea ${i + 1}`));
  }
  // Imaginile de sub replici (un dialog care se petrece peste o imagine, de exemplu orcul care ia fierul lui Bram)
  for (const [id, d] of Object.entries(date.dialoguri || {})) {
    const imagini = [...new Set(Object.values(d.noduri || {}).map((n) => n.imagine).filter(Boolean))];
    // Filmulețele din vise (MP4): opționale, fiindcă fără ele visul începe cu imaginea lui, ca înainte
    const filme = [...new Set(Object.values(d.noduri || {}).map((n) => n.video).filter(Boolean))];
    if (!imagini.length && !filme.length) continue;
    grup = `Eveniment: ${d.grup || id}`;
    // Și filmulețul poate sta la alt grup decât dialogul („grupGalerie” la nodul lui): visul din „Drumul trezirii”
    // are grupul lui, „Al cincilea vis”, cu imaginile visului
    filme.forEach((cale) => {
      const g = Object.values(d.noduri).find((n) => n.video === cale && n.grupGalerie)?.grupGalerie;
      grup = `Eveniment: ${g || d.grup || id}`;
      adauga(cale, `${g || d.grup || id}: filmulețul (MP4; fără el, visul merge doar cu imaginile)`, true);
    });
    // Un nod poate trimite imaginea lui la alt grup („grupGalerie”): dialogul Miriamei are scene din mai multe misiuni
    // (inelul, capa Kaiei), iar fiecare stă la misiunea ei
    imagini.forEach((cale, i) => {
      const g = Object.values(d.noduri).find((n) => n.imagine === cale && n.grupGalerie)?.grupGalerie;
      grup = `Eveniment: ${g || d.grup || id}`;
      adauga(cale, `${g || d.grup || id}: imaginea ${i + 1} (sub replici)`);
    });
  }
  grup = 'Portrete';
  for (const p of date.npcs.personaje) {
    if (p.faraPortret) continue;
    // Unele personaje au stări în plus (orcii râd zeflemitor), doar pentru ele
    // Un personaj minor poate cere mai puține stări (negustorul: doar „normal”, celelalte ar cădea oricum pe el)
    for (const st of [...(p.stariPortret || date.npcs.stariPortret), ...(p.stariExtra || [])]) {
      adauga(`portraits/${p.id}_${st}.png`, `Portret: ${p.nume} (${st})`, st !== 'normal');
    }
  }
  // Personajele care apar doar în evenimente (de exemplu călătorul rănit) au și ele nevoie de portret
  const cunoscute = new Set(date.npcs.personaje.map((p) => p.id));
  for (const ev of date.events?.evenimente || []) {
    if (!ev.vorbitor || cunoscute.has(ev.vorbitor)) continue;
    adauga(`portraits/${ev.vorbitor}_normal.png`, `Portret: ${ev.numeVorbitor || ev.vorbitor} (eveniment)`);
    if (ev.emotie && ev.emotie !== 'normal') adauga(`portraits/${ev.vorbitor}_${ev.emotie}.png`, `Portret: ${ev.numeVorbitor || ev.vorbitor} (${ev.emotie})`, true);
  }
  // Pozele de luptă: Vale are câte un set pentru fiecare tip de armă; ceilalți câte unul (un inamic cu „poze” le refolosește pe ale altuia)
  const POZE = ['idle', 'atac', 'aparare', 'lovit', 'cazut'];
  grup = 'Luptă';
  for (const arma of ['pumni', 'sabie', 'sabie_scut', 'sabie_doua_maini', 'topor_doua_maini', 'arc']) {
    for (const p of POZE) adauga(`combat/vale_${arma}_${p}.png`, `Luptă: Vale cu ${arma.replaceAll('_', ' ')} (${p})`, arma !== 'pumni' || p !== 'idle');
  }
  // Vale cu tot echipamentul tatei (coif, platoșă, jambiere, sabie): setul lui de poze
  for (const p of POZE) adauga(`combat/vale_tata_${p}.png`, `Luptă: Vale în echipamentul tatălui (${p})`, true);
  // Săgeata care zboară din arcul lui Vale (o singură imagine, pentru orice arc)
  for (const s of new Set(Object.values(date.items.obiecte).map((o) => o.atac?.sageata).filter(Boolean))) adauga(s, 'Luptă: săgeata trasă cu arcul (vârful spre dreapta)');
  // Cine nu atacă normal (preotul, doar puteri) nu are nevoie de poza „atac”
  // „grupGalerie”: luptătorii Groapei (orcii ei, Kaia pe jos) stau la un loc, ca să fie ușor de găsit
  const luptatori = [
    ...date.npcs.personaje.filter((p) => p.lupta).map((p) => [p.id, p.nume, p.lupta.faraAtac]),
    ...Object.entries(date.lupte?.inamici || {}).filter(([, x]) => !x.poze).map(([id, x]) => [id, x.nume, x.faraAtac, x.grupGalerie]),
  ];
  // Pozele refolosite (orcii din tavernă arată ca paznicul de la poartă) trebuie cerute și ele, o singură dată
  for (const x of Object.values(date.lupte?.inamici || {})) {
    if (!x.poze || luptatori.some(([id]) => id === x.poze)) continue;
    luptatori.push([x.poze, date.npcs.personaje.find((p) => p.id === x.poze)?.nume || x.poze, false]);
  }
  // Un recrut care luptă altfel într-un loc (Kaia pe jos, în Groapă) are setul lui de poze
  for (const p of date.npcs.personaje)
    for (const v of Object.values(p.lupta?.variante || {})) if (v.poze) luptatori.push([v.poze, `${p.nume}, ${v.nume || v.poze}`, p.lupta.faraAtac, v.grupGalerie]);
  for (const [id, nume, faraAtac, g] of luptatori) {
    grup = g || 'Luptă';
    for (const p of POZE) if (!(faraAtac && p === 'atac')) adauga(`combat/${id}_${p}.png`, `Luptă: ${nume} (${p})`, p !== 'idle');
  }
  // Inamicii noi (orcii Groapei) au și o față pentru medalionul din rândul turelor; până e încărcată, se vede poza idle
  for (const [id, x] of Object.entries(date.lupte?.inamici || {})) {
    if (!x.grupGalerie || x.poze) continue;
    grup = x.grupGalerie;
    adauga(`portraits/${id}_normal.png`, `Luptă: ${x.nume}, fața pentru medalion (portret 4:5, de exemplu 1024 × 1280, fundal transparent)`, true);
    if (x.atac?.proiectil) adauga(x.atac.proiectil, `Luptă: ${x.nume}, ${x.atac.numeProiectil || 'arma aruncată'} (512 × 512, fundal transparent; rotirea o face jocul)`);
  }
  // Puterile inamicilor (colectorul, lovitura peste tot rândul din față): poza lor; până e încărcată, poza „atac”
  for (const [id, x] of Object.entries(date.lupte?.inamici || {})) {
    for (const ab of x.abilitati || []) if (ab.poza) adauga(`combat/${x.poze || id}_${ab.poza}.png`, `Luptă: ${x.nume} (${ab.nume}; aceeași pânză 2:3 ca celelalte poze)`, true);
  }
  grup = 'Luptă';
  // Puterile: poza personajului când o folosește (altfel „atac”) și, unde e cazul, imaginea efectului (scutul de lumină)
  for (const p of date.npcs.personaje) {
    for (const ab of p.lupta?.abilitati || []) {
      if (ab.poza) adauga(`combat/${p.id}_${ab.poza}.png`, `Luptă: ${p.nume} (${ab.nume})`, true);
      if (ab.imagine) adauga(ab.imagine, `Luptă: ${ab.nume} (efectul puterii lui ${p.nume})`);
      // Și în variantele cu alte poze (Roderick cu steagul, în lupta finală): poza puterii, cu pozele variantei
      for (const v of Object.values(p.lupta.variante || {})) {
        if (!ab.poza || !v.poze || v.poze === p.id) continue;
        const g = grup;
        grup = v.grupGalerie || grup;
        adauga(`combat/${v.poze}_${ab.poza}.png`, `Luptă: ${p.nume}, ${v.nume} (${ab.nume})`, true);
        grup = g;
      }
    }
  }
  // Un atac cu poza lui și cu arma aruncată (Finn, în lupta finală: cuțitul): poza și cuțitul care zboară
  for (const p of date.npcs.personaje)
    for (const v of [p.lupta || {}, ...Object.values(p.lupta?.variante || {})]) {
      if (v.atac?.poza) adauga(`combat/${v.poze || p.id}_${v.atac.poza}.png`, `Luptă: ${p.nume}${v.nume ? `, ${v.nume}` : ''} (aruncă; aceeași pânză 2:3 ca celelalte poze)`, true);
      if (v.atac?.proiectil) adauga(v.atac.proiectil, `Luptă: ${p.nume}, ${v.atac.numeProiectil || 'arma aruncată'} (512 × 512, fundal transparent; rotirea o face jocul)`);
    }
  // Toiagul celor 23 (lupta finală): poza lui Vale când îl ridică; până e încărcată, poza lui de atac
  for (const o of Object.values(date.items.obiecte)) {
    if (o.luptaFinala?.poza) adauga(o.luptaFinala.poza, `Luptă: Vale ridică ${o.nume} (lupta finală, aceeași pânză 2:3 ca celelalte poze)`, true);
    // În echipamentul tatei (cerut de autor): aceeași poză, cu Vale în armura lui Edwin
    if (o.luptaFinala?.pozaTata) adauga(o.luptaFinala.pozaTata, `Luptă: Vale, în echipamentul tatălui, ridică ${o.nume} (lupta finală, 2:3)`, true);
  }
  // Imaginile muncii și ale somnului (câmpul, vacile, moara, lemnele, apa, patul): pe tot ecranul cât durează,
  // ca la vânătoare. Doar muncile care chiar au un loc pe hartă (ferma de porci nu mai există)
  grup = 'Munca și somnul';
  const muncileFolosite = new Set(date.locations.zone.flatMap((z) => (z.locuri || []).map((l) => l.actiune)).filter(Boolean));
  for (const [id, m] of Object.entries(date.config.munca || {})) if (m.imagine && muncileFolosite.has(id)) adauga(m.imagine, `Muncă: ${m.nume} (pe tot ecranul cât lucrează Vale, 1920 × 1080)`);
  for (const z of date.locations.zone)
    for (const a of [...(z.actiuni || []), ...(z.locuri || []).flatMap((l) => l.actiuni || [])]) {
      if (a.imagine) adauga(a.imagine, `${a.nume} (pe tot ecranul cât durează, 1920 × 1080)`);
      if (a.imagineZi) adauga(a.imagineZi, `${a.nume}, ziua (când se culcă și afară e încă lumină, 1920 × 1080)`);
      for (const v of a.varianteImagine || []) {
        if (v.imagine) adauga(v.imagine, `${a.nume} (${v.nume}, 1920 × 1080)`, true);
        if (v.imagineZi) adauga(v.imagineZi, `${a.nume}, ziua (${v.nume}, 1920 × 1080)`, true);
      }
    }
  // Schițele din cartea personajelor (pagina din dreapta)
  grup = 'Cartea personajelor';
  for (const p of date.npcs.personaje) if (p.carte) adauga(fisierCarte(p.id), `Carte: ${p.nume} (schiță în cerneală sau cărbune, 4:5, de exemplu 1024 × 1280, fundal transparent)`);
  // Jocul de zaruri: fundalul cu buturuga și orcii la masă (stă, amestecă zarurile, se gândește)
  grup = 'Jocul de zaruri';
  adauga('locations/zaruri_masa.png', 'Zaruri: masa văzută prin ochii lui Vale, cu buturuga în față, fără orci (1920 × 1080)');
  for (const j of date.config.jocZaruri?.jucatori || []) {
    adauga(`sprites/zaruri_${j.id}.png`, `Zaruri: ${j.nume}, stă la masă (fundal transparent)`);
    adauga(`sprites/zaruri_${j.id}_amesteca.png`, `Zaruri: ${j.nume}, amestecă zarurile în pahar`, true);
    adauga(`sprites/zaruri_${j.id}_gandeste.png`, `Zaruri: ${j.nume}, se gândește`, true);
  }
  // Paharul și zarurile sunt elemente de interfață, dar stau aici, lângă restul jocului, ca să fie ușor de găsit
  adauga(fisierUi('pahar_zaruri'), 'Zaruri: paharul, răsturnat cu gura în jos (256 × 256, fundal transparent)', true);
  for (let f = 1; f <= 6; f++) adauga(fisierUi(`zar_${f}`), `Zaruri: zarul cu fața ${f} (128 × 128, fundal transparent)`, true);
  // Masa regelui: masa de sub tablă (cerut de autor); opțională, fiindcă fără ea se vede taverna
  grup = 'Masa regelui (tavernă)';
  adauga(IMAGINE_MASA_TAFL, 'Masa regelui: masa din fața tavernei văzută drept de sus, goală la mijloc, unde stă tabla (1920 × 1080)', true);
  // Harta Aldenorului (decis de autor): prima pagină a cronicii din prolog, cu numele scrise chiar pe imagine
  grup = 'Prologul';
  if (date.prolog?.harta?.imagine) adauga(date.prolog.harta.imagine, 'Prologul: harta Aldenorului, cu numele scrise pe ea (1920 × 1080)');
  // Cartea prologului pe masă (cerut de autor): masa din spate și coperta închisă; până se încarcă, sunt din CSS
  adauga(IMAGINI_PROLOG.masa, 'Prologul: masa pe care stă cartea, văzută de sus, cu locul gol la mijloc (1920 × 1080)', true);
  adauga(IMAGINI_PROLOG.coperta, 'Prologul: coperta cărții închise, fără niciun scris (4:5, de exemplu 1024 × 1280; titlul îl scrie jocul)', true);
  adauga(IMAGINI_PROLOG.muzica, 'Prologul: butonul muzicii, cât merge muzica (apeși ca s-o oprești; fundal transparent)', true);
  adauga(IMAGINI_PROLOG.faraMuzica, 'Prologul: butonul muzicii, cu muzica oprită (apeși ca s-o pornești; fundal transparent)', true);
  adauga(IMAGINI_PROLOG.panouMeniu, 'Meniul principal: fundalul panoului din stânga, cu butoanele (opțional; 900 × 1080, marginea din dreapta se stinge singură spre masă)', true);
  // Iconița jocului (cerut de autor): a .exe-ului, a ferestrei și a filei din browser
  grup = 'Iconița jocului';
  adauga('ui/ui_icon_joc.png', 'Iconița jocului: a fișierului .exe, a ferestrei și a filei din browser (pătrată, 1024 × 1024, fundal transparent; se vede și la 16 px, deci o formă simplă)', true);
  grup = 'Obiecte';
  for (const [id, o] of Object.entries(date.items?.obiecte || {})) adauga(`items/${id}.png`, `Iconiță: ${o.nume}`);
  grup = 'Interfață';
  for (const el of ELEMENTE_UI) {
    // Piesele inventarului stau împreună, la grupul lor, ca să fie ușor de găsit
    grup = el.grup || 'Interfață';
    adauga(fisierUi(el.id), `${el.grup ? '' : 'Interfață: '}${el.nume} (${el.marime})`, true);
  }
  // Sunetele (MP3): toate opționale, fiindcă un sunet lipsă e doar liniște
  const sunete = date.sunete || {};
  grup = 'Sunete: locurile';
  for (const [id, scop] of Object.entries(sunete.fisiereAmbianta || {})) adauga(caleSunet('ambianta', id), `Sunet de fundal: ${scop} (MP3, se repetă)`, true);
  grup = 'Sunete: efecte';
  for (const [id, scop] of Object.entries(sunete.efecte || {})) adauga(caleSunet('efecte', id), `Efect: ${scop} (MP3, scurt)`, true);
  grup = 'Sunete: muzică';
  for (const [id, scop] of Object.entries(sunete.muzica || {})) adauga(caleSunet('muzica', id), `Muzică: ${scop} (MP3)`, true);
  return [...rezultat.values()];
}
