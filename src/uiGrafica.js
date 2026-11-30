import { urlImagine } from './imagini.js';
import { SLOTURI, NUME_SLOTURI } from './inventar.js';

// Lățimea chenarului de dialog pe scenă; celelalte piese ale dialogului se micșorează cu același factor ca el
const LATIME_DIALOG = 1640;
// Butoanele de pe panoul mic își păstrează forma imaginii (decis de autor: întinse arătau turtite): late de 300 px,
// câte două pe rând; textul lung trece pe două rânduri. La fel pe panourile Masei regelui (cerut de autor: lungite,
// arătau turtite), afară de „?”-ul rotund de lângă titlu
const SELECTOR_BUTON_PANOU =
  '.panou-actiune .buton.buton-mic-meniu,.panou-anunt .buton.buton-mic-meniu,' +
  '.panou-tafl-miza .buton.buton-mic-meniu:not(.buton-intrebare),.panou-tafl .buton.buton-mic-meniu';
const LATIME_BUTON_PANOU = 300;
// Și butoanele meniului principal (cerut de autor: întinse arătau turtite), puțin mai late, iar „English / Română” mai mic
// (câte două pe rând, cu limba în ultima căsuță, deci toate la fel de late)
const SELECTOR_MENIU_PRINCIPAL = '.meniu-principal .buton.buton-meniu-principal';
const FORME_PERGAMENT = [
  [SELECTOR_BUTON_PANOU, LATIME_BUTON_PANOU, 24],
  [SELECTOR_MENIU_PRINCIPAL, 310, 27],
];
const SELECTOR_FORMA_PERGAMENT = FORME_PERGAMENT.map(([sel]) => sel).join(',');
function butonPanou(url, img) {
  return FORME_PERGAMENT.map(
    ([selector, latime, font]) =>
      `${selector}{width:${latime}px;height:auto;aspect-ratio:${img.naturalWidth} / ${img.naturalHeight};flex:none;` +
      `padding:0 ${latime * 0.12}px;display:flex;align-items:center;justify-content:center;text-align:center;white-space:normal;` +
      `font-size:${font}px;line-height:1.15;background:url("${url}") center / 100% 100% no-repeat}`,
  ).join('');
}

// Lățimea maximă a panoului mic pe scenă (dacă imaginea e mai mare, se micșorează cu tot cu proporții)
const LATIME_PANOU = 860;
const marimeDialog = (px) => `calc(${px}px * var(--scala-dialog, 1))`;

// Toate elementele de interfață care pot primi grafică. Până se încarcă imaginea, rămâne stilul CSS implicit.
// tip: „9-slice” (ramă care se întinde), „fundal” (imagine întinsă pe tot elementul), „textura” (se repetă pe orizontală),
// „cursor”, „imagine” (folosită direct, de exemplu figura lui Vale)
export const ELEMENTE_UI = [
  // Piesele dialogului își păstrează proporțiile între ele, cum le-a generat autorul. Toate se micșorează cu același
  // factor, ales ca chenarul să fie lat de 1640 px pe scena de 1920 × 1080 (--scala-dialog); textul îl scrie jocul.
  // Chenarul: doar rama aurie, cu interiorul transparent; umplerea întunecată și străvezie e din cod. E un strat întins
  // până aproape de linia ramei; ca să stea sub ramă dar peste portrete, portretele coboară un strat (-2) și umplerea
  // stă între ele și chenar (-1). Rombul și plăcuța numelui stau pe linia de sus a ramei (--margine-dialog).
  // Marginea nu poate fi cu minus aici (0 = imaginea întreagă)
  { id: 'dialog', nume: 'Chenarul de dialog (rama aurie, interiorul transparent)', marime: 'lat (de exemplu 1640 × 300 px), fundal transparent', tip: '9-slice', margine: 40, faraMinus: true, selector: '.caseta',
    extra: (url, margine, img) => {
      const k = LATIME_DIALOG / img.naturalWidth;
      const m = margine * k;
      return (
        `.dialog{--scala-dialog:${k}}` +
        // Centrat fără transform: un transform ar face din chenar un strat separat, iar umplerea ar ajunge peste ramă
        `.caseta{--margine-dialog:${m}px;left:calc(50% - ${LATIME_DIALOG / 2}px);right:auto;width:${LATIME_DIALOG}px;min-height:${img.naturalHeight * k}px;border-width:${m}px;border-image-width:${m}px}` +
        `.dialog .loc-portret{z-index:-2}.caseta::before{content:'';position:absolute;inset:${6 - m}px;border-radius:16px;background:rgba(18,12,7,0.72);z-index:-1;pointer-events:none}`
      );
    } },
  { id: 'dialog_ornament', nume: 'Rombul auriu de pe marginea de sus a chenarului', marime: 'pe măsura chenarului, fundal transparent', tip: 'fundal', selector: '.ornament-dialog',
    extra: (url, m, img) => `.ornament-dialog{display:block;width:${marimeDialog(img.naturalWidth)};height:${marimeDialog(img.naturalHeight)};top:calc(4px - var(--margine-dialog, 0px))}` },
  { id: 'nume', nume: 'Plăcuța cu numele vorbitorului (panglica albastră)', marime: 'pe măsura chenarului, fundal transparent', tip: '9-slice', margine: 16, faraMinus: true, selector: '.nume-vorbitor',
    extra: (url, m, img) =>
      `.nume-vorbitor{width:${marimeDialog(img.naturalWidth)};height:${marimeDialog(img.naturalHeight)};border-width:${marimeDialog(m)};border-image-width:${marimeDialog(m)};padding:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;white-space:nowrap}` +
      `.caseta .nume-vorbitor{top:calc(-1 * var(--margine-dialog, 0px) - ${marimeDialog(img.naturalHeight / 2)})}` },
  // Fără rama generală de buton și fără fundalul ferestrelor (decis de autor): butoanele sunt pergamentul din meniu,
  // iar în spatele panourilor se vede scena întunecată. Alegerile din dialog au rama lor; hover-ul schimbă doar imaginea
  { id: 'alegere', nume: 'Alegerea din dialog (rândul subțire)', marime: '1400 × 64 px, fundal transparent', tip: '9-slice', margine: 16, faraMinus: true, selector: '.alegere',
    extra: (url, m, img) =>
      `.alegere{width:${marimeDialog(img.naturalWidth)};height:${marimeDialog(img.naturalHeight)};border-width:${marimeDialog(m)};border-image-width:${marimeDialog(m)};padding:0 24px;box-sizing:border-box;display:flex;align-items:center}` },
  // Hover-ul are mărimea lui (imaginea cu strălucire are de obicei spațiu gol în jur): stă centrat peste alegere,
  // micșorat cu același factor ca restul dialogului, în loc să fie strâns în cutia alegerii (ar părea mai mic).
  // E un strat sub text (alegerea devine strat propriu, ca stratul să rămână sub scris, dar peste chenar)
  { id: 'alegere_hover', nume: 'Alegerea din dialog, cu mouse-ul deasupra (cu strălucire)', marime: 'pe măsura alegerii, fundal transparent', tip: 'strat', selector: '.alegere:hover',
    extra: (url, m, img) =>
      `.alegere{position:relative;z-index:0}.alegere:hover{border-image-source:none;background:none;box-shadow:none}` +
      `.alegere:hover::after{content:'';position:absolute;left:50%;top:50%;width:${marimeDialog(img.naturalWidth)};height:${marimeDialog(img.naturalHeight)};` +
      `transform:translate(-50%,-50%);background:url("${url}") center / 100% 100% no-repeat;z-index:-1;pointer-events:none}` },
  { id: 'dialog_sageata', nume: 'Săgeata „continuă” din colțul chenarului de dialog', marime: 'pe măsura chenarului, fundal transparent', tip: 'fundal', selector: '.continua', // Pe jumătate față de restul pieselor (cerut de autor)
    extra: (url, m, img) => `.continua{width:${marimeDialog(img.naturalWidth * 0.5)};height:${marimeDialog(img.naturalHeight * 0.5)};color:transparent}` },
  // Panoul mic (Dormi, Muncă, anunțurile): tabla cu banda titlului, întreagă, cu forma imaginii (fără să se turtească);
  // titlul stă pe banda albastră, iar butoanele sunt pergamentul din meniu. Restul panourilor îl folosesc ca ramă (9-slice)
  { id: 'panou', nume: 'Panoul mic (Dormi, Muncă, anunțuri): tabla cu banda titlului, goală', marime: '900 × 700 px, fundal transparent', tip: '9-slice', margine: 40, selector: '.hud, .panou-meniu, .panou-inv',
    extra: (url, m, img) => {
      const k = Math.min(1, LATIME_PANOU / img.naturalWidth);
      const w = img.naturalWidth * k;
      const h = img.naturalHeight * k;
      const p = '.panou-actiune,.panou-anunt';
      return (
        `${p}{position:relative;box-sizing:border-box;width:${w}px;min-width:0;max-width:none;min-height:${h}px;max-height:none;overflow:visible;` +
        // Rând cu trecere la rândul următor: butoanele stau câte două, textele (informații, mesaje) pe tot rândul
        `padding:${h * 0.25}px ${w * 0.12}px ${h * 0.12}px;flex-direction:row;flex-wrap:wrap;align-content:center;justify-content:center;gap:14px;border:none;border-image:none;border-radius:0;box-shadow:none;` +
        `background:url("${url}") center / 100% 100% no-repeat;color:#2a1a0e}` +
        `.panou-actiune .titlu-meniu{position:absolute;left:50%;top:${h * 0.105}px;transform:translate(-50%,-50%);margin:0;white-space:nowrap;font:700 34px Georgia,serif;color:#f3dfae;text-shadow:0 2px 4px #000}` +
        // Și textul Groapei (intro, cine intră): închis la culoare pe pergament, ca să se citească
        `.panou-actiune .text-anunt,.panou-anunt .text-anunt,.panou-actiune .text-panou-groapa{color:#2a1a0e;font-size:28px;text-align:center}` +
        `${p.split(',').map((x) => `${x} > :not(.buton)`).join(',')}{flex-basis:100%}`
      );
    } },
  // Interfața de pe ecran (designul autorului). Stau după butoane și panouri, ca să le înlocuiască pe acelea acolo unde sunt amândouă
  // Marginea implicită 0: panoul are o mărime aproape fixă, iar cu ramă tăiată în 9 bucăți apăreau linii fine între ele
  // (scena e scalată să încapă în fereastră și bucățile nu se mai lipesc perfect)
  { id: 'hud_panou', nume: 'Panoul lui Vale (stânga-sus), gol', marime: '900 × 600 px', tip: '9-slice', margine: 0, selector: '.hud' },
  { id: 'hud_nume', nume: 'Plăcuța cu numele lui Vale, goală', marime: '600 × 120 px', tip: '9-slice', margine: 30, selector: '.nume-hud' },
  { id: 'hud_ceas', nume: 'Banda de sus, la mijloc (numele locului), goală', marime: '1200 × 140 px', tip: '9-slice', margine: 60, selector: '.titlu-scena' },
  // Butonul pătrat e o ramă cu margine (0 = imaginea întinsă întreagă). Hover-ul are marginea lui: cu minus, imaginea
  // iese în afara butonului, ca rama din imaginea cu strălucire (care are spațiu gol în jur) să rămână cât cea normală
  { id: 'hud_buton', nume: 'Butonul pătrat din dreapta-sus, gol', marime: '256 × 256 px', tip: '9-slice', margine: 0, selector: '.buton.buton-hud', extra: '.buton.buton-hud,.buton.buton-hud:hover{box-shadow:none;border-radius:0}' },
  { id: 'hud_buton_hover', nume: 'Butonul pătrat, cu mouse-ul deasupra', marime: '256 × 256 px', tip: '9-slice', margine: -10, selector: '.buton.buton-hud:hover' },
  { id: 'hud_placuta', nume: 'Plăcuța de jos (ceasul și „Înapoi”), goală', marime: '700 × 120 px', tip: '9-slice', margine: 40, selector: '.ceas-hud, .buton.placuta-hud' },
  // Meniul: tabla atârnată (cu banda titlului goală) și butoanele de pergament; textul îl scrie jocul
  { id: 'meniu_panou', nume: 'Meniul: tabla de lemn cu lanțuri, lampa, steagul și banda titlului (goală)', marime: '1600 × 1000 px, fundal transparent', tip: 'fundal', selector: '.panou-meniu-nou', extra: '.panou-meniu-nou{border:none;border-radius:0;box-shadow:none}.panou-meniu-nou .titlu-meniu-nou{background:none;border:none}' },
  // Pe panoul mic, butoanele lungi nu se întind cu totul (s-ar turti): capetele de lemn rămân cu forma lor
  // (câte 9% din lățimea imaginii), doar mijlocul de pergament se lungește
  { id: 'meniu_buton', nume: 'Meniul: butonul de pergament, gol', marime: '700 × 220 px, fundal transparent', tip: 'fundal', selector: '.buton.buton-meniu, .buton.buton-mic-meniu',
    extra: (url, m, img) =>
      '.buton.buton-meniu,.buton.buton-meniu:hover,.buton.buton-mic-meniu,.buton.buton-mic-meniu:hover{border:none;border-image:none;border-radius:0;box-shadow:none}' + butonPanou(url, img) },
  { id: 'meniu_buton_hover', nume: 'Meniul: butonul de pergament, cu mouse-ul deasupra', marime: '700 × 220 px, fundal transparent', tip: 'fundal', selector: '.buton.buton-meniu:hover, .buton.buton-mic-meniu:hover, .buton.buton-mic-meniu.ales',
    extra: (url) => `${SELECTOR_FORMA_PERGAMENT.split(',').map((x) => `${x}:hover`).join(',')}{background-image:url("${url}")}` },
  // Iconițele: până se încarcă, rămâne simbolul din text (care se ascunde când apare imaginea)
  ...[
    ['vale', 'Iconița lui Vale (butonul care deschide panoul lui)'],
    ['inventar', 'Iconița Inventar (rucsac)'],
    ['personaje', 'Iconița Personaje (carte)'],
    ['meniu', 'Iconița Meniu'],
    ['ecran', 'Iconița Ecran complet'],
    ['monede', 'Iconița monedelor'],
    ['incredere', 'Iconița încrederii (la recompensele misiunilor: „+1”)'],
    ['reputatie', 'Iconița reputației în sat (panoul lui Vale, lângă monede și taxă)'],
    ['inapoi', 'Iconița Înapoi (săgeată)'],
    ['continua', 'Meniu: iconița Continuă (ușa)'],
    ['salveaza', 'Meniu: iconița Salvează (pana)'],
    ['incarca', 'Meniu: iconița Încarcă (cufărul)'],
    ['joc_nou', 'Meniu: iconița Joc nou (răsăritul)'],
    ['galerie', 'Meniu: iconița Galerie (tabloul)'],
    ['optiuni', 'Meniu: iconița Opțiuni (rotițele și cheia)'],
    ['ochi', 'Dialog: ochiul din colțul stânga-jos (ascunde dialogul, ca să se vadă toată imaginea)'],
    ['harta', 'Dialog: harta soldatului, lângă ochi (în „Drumul trezirii”)'],
  // Cu imaginea încărcată, simbolul din text e transparent; fără umbră, altfel umbra lui rămâne ca o pată neagră
  // „contain”: iconița își păstrează forma în căsuța ei, oricât de lată ar fi imaginea (decis: să nu fie turtite)
  ].map(([id, nume]) => ({ id: `icon_${id}`, nume, marime: '256 × 256 px, fundal transparent', tip: 'fundal', selector: `.icon-hud.icon-${id}`, extra: `.icon-hud.icon-${id}{color:transparent;text-shadow:none;background-size:contain;background-position:center}` })),
  // Inventarul (designul autorului): în galerie, la grupul „Inventarul”
  { id: 'inventar_fundal', grup: 'Inventarul', nume: 'Fundalul ecranului de inventar (cu piedestalul lui Vale)', marime: '1920 × 1080 px', tip: 'fundal', selector: '.ecran-inventar',
    // Imaginea are fundal transparent (decis de autor): ecranul stă peste locația în care ești, întunecată și estompată, ca la meniu
    extra: (url) => `.ecran-inventar{background:url("${url}") center / 100% 100% no-repeat, rgba(0, 0, 0, 0.6)}` },
  // Magazinul: fundal propriu (transparent, ca al inventarului); foile și căsuțele sunt cele de la inventar
  { id: 'magazin_fundal', grup: 'Magazinul', nume: 'Fundalul magazinului (transparent, peste scena estompată)', marime: '1920 × 1080 px, fundal transparent', tip: 'fundal', selector: '.ecran-magazin',
    extra: (url) => `.ecran-magazin{background:url("${url}") center / 100% 100% no-repeat, rgba(0, 0, 0, 0.6)}` },
  { id: 'vale_apoza', grup: 'Inventarul', nume: 'Vale în A-pose (ecranul de echipament)', marime: '700 × 1000 px, fundal transparent', tip: 'imagine' },
  { id: 'inventar_foaie', grup: 'Inventarul', nume: 'Foaia de pergament a inventarului, goală', marime: '900 × 1250 px, fundal transparent', tip: 'fundal', selector: '.foaie-inv', extra: '.foaie-inv{border:none;border-radius:0;box-shadow:none}' }, // și foaia cu regulile zarurilor
  { id: 'inventar_semn', grup: 'Inventarul', nume: 'Semnul de carte („Obiecte de poveste”), gol', marime: '240 × 360 px, fundal transparent', tip: 'fundal', selector: '.semn-inv', // Forma de panglică din CSS (tăiată jos) e doar pentru când lipsește imaginea; cu imaginea, nu se mai taie nimic
    extra: '.semn-inv{border:none;border-radius:0;box-shadow:none;clip-path:none}' },
  { id: 'slot_echipament', grup: 'Inventarul', nume: 'Slotul de echipament (rama de lângă Vale)', marime: '256 × 256 px, fundal transparent', tip: 'fundal', selector: '.slot', extra: (url, m, img) => '.slot,.slot:hover,.slot.selectata{border:none;border-radius:0;box-shadow:none}' + deschidereRama(img, '.slot > *') },
  { id: 'slot_echipament_hover', grup: 'Inventarul', nume: 'Slotul de echipament, cu mouse-ul deasupra', marime: '256 × 256 px, fundal transparent', tip: 'fundal', selector: '.slot:hover, .slot.selectata' },
  { id: 'slot', grup: 'Inventarul', nume: 'Căsuța din inventar (pe foaie)', marime: '128 × 128 px', tip: 'fundal', selector: '.celula', extra: '.celula,.celula:hover,.celula.selectata,.celula.goala:hover{border:none;border-radius:0;box-shadow:none}' },
  { id: 'slot_hover', grup: 'Inventarul', nume: 'Căsuța din inventar, cu mouse-ul deasupra', marime: '128 × 128 px', tip: 'fundal', selector: '.celula:hover, .celula.selectata' },
  // Simbolul din slotul gol (coiful, pieptarul...); până se încarcă, în slot scrie numele lui
  ...SLOTURI.map((id) => ({ id: `slot_${id}`, grup: 'Inventarul', nume: `Simbolul slotului gol: ${NUME_SLOTURI[id]}`, marime: '256 × 256 px, fundal transparent', tip: 'fundal', selector: `.slot-gol.slot-gol-${id}`, extra: `.slot-gol.slot-gol-${id}{color:transparent}` })),
  { id: 'bara_rama', nume: 'Rama barelor (viață, stamina...)', marime: '300 × 24 px', tip: '9-slice', margine: 8, selector: '.bara-nevoie .cale, .bara-lupta' },
  { id: 'bara_viata', nume: 'Umplerea barei de viață', marime: '64 × 16 px, textură care se repetă', tip: 'textura', selector: '.viata .umplere, .bara-lupta.viata .umplere' },
  { id: 'bara_stamina', nume: 'Umplerea barei de stamina', marime: '64 × 16 px, textură care se repetă', tip: 'textura', selector: '.stamina .umplere, .bara-lupta.stamina .umplere' },
  { id: 'bara_foame', nume: 'Umplerea barei de foame', marime: '64 × 16 px, textură care se repetă', tip: 'textura', selector: '.foame .umplere' },
  { id: 'bara_sete', nume: 'Umplerea barei de sete', marime: '64 × 16 px, textură care se repetă', tip: 'textura', selector: '.sete .umplere' },
  { id: 'cursor', nume: 'Cursorul mouse-ului', marime: '32 × 32 px (maximum 64 × 64); vârful săgeții în colțul stânga-sus', tip: 'cursor' },
  { id: 'cursor_click', nume: 'Cursorul, cât timp apeși', marime: '32 × 32 px (maximum 64 × 64)', tip: 'cursor', apasat: true },
  { id: 'carte', nume: 'Cartea personajelor (cartea deschisă, două pagini goale)', marime: '1600 × 1000 px', tip: 'fundal', selector: '.carte', extra: (url) =>
      // Foaia care se întoarce e chiar hârtia din imagine: fiecare față arată bucata din imagine peste care stă (dreapta: de la 800 px, stânga: de la 40 px)
      `.carte{box-shadow:none;border-radius:0}.carte .pagina{background:none;box-shadow:none}` +
      `.carte .foaie .pagina{background:url("${url}") no-repeat;background-size:1600px 1000px}` +
      `.foaie.spre-stanga .fata-foaie .pagina,.foaie.spre-dreapta .spate-foaie .pagina{background-position:-800px -34px}` +
      `.foaie.spre-stanga .spate-foaie .pagina,.foaie.spre-dreapta .fata-foaie .pagina{background-position:-40px -34px}` +
      // Foaia care se întoarce e doar hârtia (cerut de autor): se taie marginile foilor de dedesubt și pielea copertei,
      // care altfel se întorceau și ele odată cu pagina (dreapta: foile și coperta sunt la marginea din afară)
      `.foaie.spre-stanga .fata-foaie .pagina,.foaie.spre-dreapta .spate-foaie .pagina{clip-path:inset(3px 80px 22px 5px round 10px)}` +
      `.foaie.spre-stanga .spate-foaie .pagina,.foaie.spre-dreapta .fata-foaie .pagina{clip-path:inset(3px 5px 22px 80px round 10px)}`,
  },
  // Săgețile cărții: o singură imagine, cu vârful spre dreapta; cea din stânga e aceeași, întoarsă din cod
  // Imaginea își păstrează forma (contain), oricât de lată ar fi generată
  { id: 'sageata', nume: 'Săgeata de răsfoit din carte, folosită și la schimburile lui Elian (cu vârful spre dreapta; cea spre stânga e aceeași, întoarsă)', marime: '256 × 256 px, fundal transparent', tip: 'fundal', selector: '.buton.inapoi-carte, .buton.inainte-carte, .sageata-schimb',
    extra: '.buton.inapoi-carte,.buton.inainte-carte,.buton.inapoi-carte:hover,.buton.inainte-carte:hover,.buton.inapoi-carte:active,.buton.inainte-carte:active{width:150px;height:150px;padding:0;color:transparent;border:none;border-image:none;border-radius:0;box-shadow:none}' +
      '.sageata-schimb{color:transparent;background-size:contain;background-repeat:no-repeat;background-position:center}' +
      '.buton.inapoi-carte,.buton.inainte-carte{background-size:contain}.buton.inapoi-carte{transform:translateY(-50%) scaleX(-1)}.buton.inapoi-carte:hover,.buton.inainte-carte:hover{filter:brightness(1.15) drop-shadow(0 0 10px rgba(255,210,120,.8))}' },
  // Ecranul de luptă (designul autorului, „sat sărac, dar îngrijit”): în galerie la grupul „Luptă: interfața”.
  // Piesele lungi (bara de sus, jurnalul, tabla de acțiuni) își păstrează forma imaginii: înălțimea e cea aleasă
  // în editor (Aranjare → „Ecranul de luptă: interfața”), lățimea urmează din forma imaginii
  ...[
    ['lupta_bara_sus', 'Bara de sus (rândul turelor), goală', '1600 × 220', '.ordine-lupta'],
    ['lupta_jurnal', 'Fâșia jurnalului, goală', '1000 × 90', '.jurnal-lupta'],
    ['lupta_actiuni', 'Tabla de acțiuni de jos, goală', '1400 × 220', '.lupta-meniu'],
  ].map(([id, nume, marime, selector]) => ({
    id,
    grup: 'Luptă: interfața',
    nume,
    marime: `${marime} px, fundal transparent`,
    tip: 'fundal',
    selector,
    extra: (url, m, img) => `${selector}{width:auto;aspect-ratio:${img.naturalWidth} / ${img.naturalHeight};border:none;border-radius:0;background-color:transparent}`,
  })),
  // Rama stă fix pe marginea medalionului; fața umple exact fereastra ei (găsită din imagine, vezi fereastraRama)
  ...[
    ['lupta_rama', 'aliat', 'Rama portretului din rândul de sus (aliat), interiorul transparent'],
    ['lupta_rama_inamic', 'inamic', 'Rama portretului din rândul de sus (inamic)'],
  ].map(([id, tabara, nume]) => ({
    id,
    grup: 'Luptă: interfața',
    nume,
    marime: '256 × 256 px, fundal transparent',
    tip: 'fundal',
    selector: `.medalion.${tabara} .rama-medalion`,
    extra: (url, m, img) => `.medalion.${tabara} .rama-medalion{border:none;border-radius:0}.medalion.${tabara}{--fereastra-rama:${fereastraRama(img)}}`,
  })),
  { id: 'lupta_eticheta', grup: 'Luptă: interfața', nume: 'Eticheta de pânză (numele sub portret și numele butonului la hover), goală', marime: '300 × 70 px, fundal transparent', tip: 'fundal', selector: '.eticheta-medalion, .eticheta-lupta, .nume-luptator', extra: '.eticheta-medalion,.eticheta-lupta,.nume-luptator{border:none;background-color:transparent}' },
  { id: 'lupta_bara_verticala', grup: 'Luptă: interfața', nume: 'Rama barei verticale de viață / stamina (interiorul transparent)', marime: '48 × 260 px, fundal transparent', tip: 'fundal', selector: '.bara-v .rama-v', extra: (url, m, img) => '.bara-v .rama-v{border:none;border-radius:0;box-shadow:none}' + deschidereBara(img) },
  { id: 'lupta_buton', grup: 'Luptă: interfața', nume: 'Butonul pătrat de lemn (acțiunile, viteza), gol', marime: '200 × 200 px, fundal transparent', tip: 'fundal', selector: '.buton-lupta, .buton.viteza-joc, .buton.intrebare-tafl',
    extra: '.buton-lupta,.buton-lupta:hover,.buton.viteza-joc,.buton.viteza-joc:hover,.buton.intrebare-tafl,.buton.intrebare-tafl:hover{border:none;border-image:none;border-radius:0;box-shadow:none}.buton.viteza-joc{width:96px;height:96px;padding:0}' },
  // Hover-ul are loc de strălucire în jur, deci întins pe buton ar face lemnul mai mic: iese în afara butonului
  // cu atâția pixeli cât e marginea (cu minus), reglabilă în editor, ca la butoanele din dreapta-sus
  { id: 'lupta_buton_hover', grup: 'Luptă: interfața', nume: 'Butonul pătrat, cu mouse-ul deasupra (cu strălucire)', marime: '200 × 200 px, fundal transparent', tip: '9-slice', margine: -8, selector: '.buton-lupta:hover:not(:disabled), .buton.viteza-joc:hover, .buton.intrebare-tafl:hover' },
  { id: 'lupta_inel', grup: 'Luptă: interfața', nume: 'Inelul de pe jos (sub cel care e la rând și pe locurile libere, la formație)', marime: '600 × 200 px, fundal transparent', tip: 'fundal', selector: '.luptator .inel-lupta, .locuri-lupta .loc-liber',
    extra: '.luptator .inel-lupta,.locuri-lupta .loc-liber{border:none;border-radius:0;box-shadow:none;background-size:100% 100%}' },
  { id: 'lupta_inel_tinta', grup: 'Luptă: interfața', nume: 'Inelul roșu de pe jos (ținta de sub mouse)', marime: '600 × 200 px, fundal transparent', tip: 'fundal', selector: '.luptator.inamic.tinta-valida.sub-mouse .inel-lupta', extra: '.luptator.inamic.tinta-valida.sub-mouse .inel-lupta{border:none;box-shadow:none}' },
  // Iconițele acțiunilor; puterile au iconița după id-ul lor (golesteBara → ui_icon_goleste_bara.png)
  ...[
    ['atac', 'Atac (sabia)'],
    ['aparare', 'Apărare (scutul)'],
    ['obiect', 'Obiect (sticluța)'],
    ['schimba', 'Schimbă locul (săgețile)'],
    ['schimba_arma', 'Schimbă arma (doar Vale; arma cu săgeți în cerc)'],
    ['fugi', 'Fugi (cizma)'],
    ['vindecare', 'Puterea preotului: Vindecare'],
    ['goleste_bara', 'Puterea preotului: golește bara inamicului (clepsidra)'],
    ['scut_lumina', 'Puterea preotului: Scutul de lumină'],
    ['lovitura_ciocan', 'Atacul special al lui Bram: Lovitura de ciocan (doi inamici, unul deasupra celuilalt)'],
    ['strapungere', 'Atacul special al lui Roderick: Străpungerea (doi inamici, unul în spatele celuilalt)'],
    ['cutit_aruncat', 'Atacul de la distanță al lui Finn: cuțitul aruncat (lupta finală, după fluier)'],
  ].map(([id, nume]) => ({ id: `icon_${id}`, grup: 'Luptă: interfața', nume: `Iconiță: ${nume}`, marime: '256 × 256 px, fundal transparent', tip: 'fundal', selector: `.icon-hud.icon-${id}`, extra: `.icon-hud.icon-${id}{color:transparent;text-shadow:none;background-size:contain;background-position:center}` })),
  // Masa regelui din tavernă (cerut de autor): cu imaginile încărcate, lemnul, liniile și cercurile din cod nu se mai văd
  { id: 'tafl_tabla', grup: 'Masa regelui (tavernă)', nume: 'Masa regelui: tabla (11 × 11 pătrate, văzută drept de sus)', marime: '1024 × 1024 px', tip: 'fundal', selector: '.tabla-tafl',
    extra: '.tabla-tafl{border:none;box-shadow:none;border-radius:0}.grila-tafl .celula-tafl{border-color:transparent}.grila-tafl .celula-tafl.tron::after,.grila-tafl .celula-tafl.colt::after{display:none}' },
  ...[
    ['atacator', 'piesa atacatorilor (24 pe tablă)'],
    ['aparator', 'piesa apărătorilor (12 pe tablă)'],
    ['rege', 'regele apărătorilor'],
  ].map(([id, nume]) => ({
    id: `tafl_${id}`,
    grup: 'Masa regelui (tavernă)',
    nume: `Masa regelui: ${nume}, văzută de sus`,
    marime: '256 × 256 px, fundal transparent',
    tip: 'fundal',
    selector: `.piesa-tafl.${id}`,
    extra: `.piesa-tafl.${id}{background-size:contain;background-position:center}.piesa-tafl.${id} .forma{display:none}`,
  })),
  // Al doilea set (cerut de autor): tabla 2 și piesele ei, alese din panoul „?” al jocului; până se încarcă, rămâne
  // primul set
  { id: 'tafl_tabla_2', grup: 'Masa regelui (tavernă)', nume: 'Masa regelui, al doilea set: tabla (11 × 11 pătrate, văzută drept de sus)', marime: '1024 × 1024 px', tip: 'fundal', selector: '.ecran-tafl.set-2 .tabla-tafl',
    extra: '.ecran-tafl.set-2 .tabla-tafl{border:none;box-shadow:none;border-radius:0}.ecran-tafl.set-2 .grila-tafl .celula-tafl{border-color:transparent}.ecran-tafl.set-2 .grila-tafl .celula-tafl.tron::after,.ecran-tafl.set-2 .grila-tafl .celula-tafl.colt::after{display:none}' },
  ...[
    ['atacator', 'piesa atacatorilor'],
    ['aparator', 'piesa apărătorilor'],
    ['rege', 'regele apărătorilor'],
  ].map(([id, nume]) => ({
    id: `tafl_${id}_2`,
    grup: 'Masa regelui (tavernă)',
    nume: `Masa regelui, al doilea set: ${nume}, văzută de sus`,
    marime: '256 × 256 px, fundal transparent',
    tip: 'fundal',
    selector: `.ecran-tafl.set-2 .piesa-tafl.${id}`,
    extra: `.ecran-tafl.set-2 .piesa-tafl.${id}{background-size:contain;background-position:center}.ecran-tafl.set-2 .piesa-tafl.${id} .forma{display:none}`,
  })),
  { id: 'pahar_zaruri', nume: 'Paharul de zaruri (răsturnat, cu gura în jos)', marime: '256 × 256 px, fundal transparent', tip: 'fundal', selector: '.pahar-zar', extra: '.pahar-zar{border:none;border-radius:0;box-shadow:none}' },
  ...[1, 2, 3, 4, 5, 6].map((f) => ({
    id: `zar_${f}`,
    nume: `Zarul cu fața ${f}`,
    marime: '128 × 128 px, fundal transparent',
    tip: 'fundal',
    selector: `.zar[data-f="${f}"]`,
    // Cu imaginea încărcată, punctele desenate din cod nu se mai văd
    extra: `.zar[data-f="${f}"]{border:none;border-radius:0;box-shadow:none}.zar[data-f="${f}"] .punct{display:none}`,
  })),
];

export const fisierUi = (id) => `ui/ui_${id}.png`;

// Fereastra unei rame pătrate (unde se vede portretul), citită din transparența imaginii: pe mijlocul laturilor,
// de la margine spre centru, se trece peste golul din afară și peste ramă; pe diagonală se află cât de rotunjite
// sunt colțurile ferestrei. Fața se taie cu 1% mai mare, ca să intre puțin sub ramă și să nu rămână fantă
function fereastraRama(img) {
  try {
    const n = img.naturalWidth;
    const h = img.naturalHeight;
    const c = Object.assign(document.createElement('canvas'), { width: n, height: h });
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const date = ctx.getImageData(0, 0, n, h).data;
    const opac = (x, y) => date[(y * n + x) * 4 + 3] >= 128;
    const treci = (pas) => {
      let i = 0;
      while (i < 400 && pas(i) !== null && !pas(i)) i++;
      while (i < 400 && pas(i) !== null && pas(i)) i++;
      return i;
    };
    const pe = (lim, f) => (i) => (i >= lim ? null : f(i));
    const stanga = treci(pe(n / 2, (i) => opac(i, h >> 1))) / n;
    const dreapta = treci(pe(n / 2, (i) => opac(n - 1 - i, h >> 1))) / n;
    const sus = treci(pe(h / 2, (i) => opac(n >> 1, i))) / h;
    const jos = treci(pe(h / 2, (i) => opac(n >> 1, h - 1 - i))) / h;
    const diag = treci(pe(Math.min(n, h) / 2, (i) => opac(i, Math.round((i * h) / n)))) / n;
    const b = Math.max(stanga, sus);
    const raza = Math.max(0, Math.min(0.5, (diag - b) / (1 - Math.SQRT1_2)));
    const pr = (x) => `${Math.max(0, x * 100 - 1).toFixed(1)}%`;
    return `inset(${pr(sus)} ${pr(dreapta)} ${pr(jos)} ${pr(stanga)} round ${(raza * 100).toFixed(1)}%)`;
  } catch {
    return 'inset(7% round 12%)';
  }
}

// Golul din rama barei verticale de luptă, de la centru spre fiecare margine, până la primul pixel opac: umplerea
// (viața, armura, bara de acțiune) stă doar acolo (cerut de autor: roșul și galbenul intrau sub capetele ramei, iar
// armura mică, de sus, se ascundea cu totul sub capătul de sus). Cu mijlocul pictat (opac), rămân marginile din CSS
function deschidereBara(img) {
  try {
    const n = img.naturalWidth;
    const h = img.naturalHeight;
    const c = Object.assign(document.createElement('canvas'), { width: n, height: h });
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const date = ctx.getImageData(0, 0, n, h).data;
    const opac = (x, y) => date[(y * n + x) * 4 + 3] >= 128;
    const cx = n >> 1;
    const cy = h >> 1;
    if (opac(cx, cy)) return '';
    const mergi = (dx, dy) => {
      let x = cx;
      let y = cy;
      while (x > 0 && y > 0 && x < n - 1 && y < h - 1 && !opac(x, y)) (x += dx), (y += dy);
      return [x, y];
    };
    const p = (v) => `${(v * 100).toFixed(2)}%`;
    const stanga = (mergi(-1, 0)[0] + 1) / n;
    const dreapta = 1 - mergi(1, 0)[0] / n;
    const sus = (mergi(0, -1)[1] + 1) / h;
    const jos = 1 - mergi(0, 1)[1] / h;
    return `.bara-v{--bara-sus:${p(sus)};--bara-jos:${p(jos)};--bara-stanga:${p(stanga)};--bara-dreapta:${p(dreapta)}}`;
  } catch {
    return '';
  }
}

// Deschiderea unei rame de slot (partea goală din mijloc): de la centru spre fiecare margine, până la primul pixel
// opac. Iconița se mută pe mijlocul deschiderii, nu al pătratului, ca să stea centrată și când rama e mai groasă
// într-o parte (decis de autor: rucsacul și gluga nu stăteau la mijloc). Cu mijlocul pictat (opac), rămâne regula din CSS
function deschidereRama(img, selector) {
  try {
    const n = img.naturalWidth;
    const h = img.naturalHeight;
    const c = Object.assign(document.createElement('canvas'), { width: n, height: h });
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const date = ctx.getImageData(0, 0, n, h).data;
    const opac = (x, y) => date[(y * n + x) * 4 + 3] >= 128;
    const cx = n >> 1;
    const cy = h >> 1;
    if (opac(cx, cy)) return '';
    const mergi = (dx, dy) => {
      let x = cx;
      let y = cy;
      while (x > 0 && y > 0 && x < n - 1 && y < h - 1 && !opac(x, y)) (x += dx), (y += dy);
      return [x, y];
    };
    const stanga = mergi(-1, 0)[0] / n;
    const dreapta = 1 - (mergi(1, 0)[0] + 1) / n;
    const sus = mergi(0, -1)[1] / h;
    const jos = 1 - (mergi(0, 1)[1] + 1) / h;
    // Mutarea spre mijlocul deschiderii: simbolurile ramelor goale stau la 22% de margini, ca până acum, iar obiectele
    // echipate la 24,5% și urcate cu 10% din ramă (cerut de autor: mai mari și mai sus; simbolurile, pe loc)
    const dx = (stanga - dreapta) / 2;
    const dy = (sus - jos) / 2;
    const inset = (baza, urca) => {
      const p = (v) => `${((baza + v) * 100).toFixed(1)}%`;
      return `inset:${p(dy - urca)} ${p(-dx)} ${p(-dy + urca)} ${p(dx)}`;
    };
    return `${selector}{${inset(0.22, 0)}}${selector.replace('*', '.iconita')}{${inset(0.245, 0.1)}}`;
  } catch {
    return '';
  }
}

function regula(el, url, margine) {
  switch (el.tip) {
    case '9-slice':
      // Varianta (hover, apăsat) schimbă doar imaginea; rama și marginile rămân ale butonului de bază
      if (el.ca) return `${el.selector}{border-image-source:url("${url}");}`;
      // Margine cu minus: imaginea se întinde întreagă și iese în afara elementului cu atâția pixeli
      // (când imaginea are spațiu gol în jur și rama ar părea prea mică pe lângă text)
      if (margine < 0)
        return `${el.selector}{border-style:solid;border-color:transparent;border-width:0;border-image:url("${url}") 0 fill / 0 / ${-margine}px stretch;background:none;border-radius:0;box-shadow:none;}`;
      return `${el.selector}{border-style:solid;border-color:transparent;border-width:${margine}px;border-image:url("${url}") ${margine} fill / ${margine}px stretch;background:none;border-radius:0;box-shadow:none;}`;
    case 'fundal':
      return `${el.selector}{background:url("${url}") center / 100% 100% no-repeat;border-color:transparent;}`;
    case 'textura':
      return `${el.selector}{background-image:url("${url}");background-repeat:repeat-x;background-size:auto 100%;}`;
    case 'cursor':
      // !important: butoanele și zonele clicabile au „cursor: pointer” în stil, care altfel ar pune mânuța browserului
      return el.apasat ? `body:active, body *:active{cursor:url("${url}") 0 0, auto !important;}` : `body, body *{cursor:url("${url}") 0 0, auto !important;}`;
    default:
      return '';
  }
}

// Încarcă grafica existentă și o aplică peste stilul implicit; ce lipsește rămâne cum e
// Barele colorate din panoul lui Vale: cât de groasă e umplerea și cât spațiu lasă față de ramă (din editor)
export const BARE_IMPLICIT = { grosime: 24, sus: 0, lateral: 0 };
export function aplicaBare(bare = {}) {
  const b = { ...BARE_IMPLICIT, ...bare };
  const r = document.documentElement.style;
  r.setProperty('--bara-grosime', `${b.grosime}px`);
  r.setProperty('--bara-sus', `${b.sus}px`);
  r.setProperty('--bara-lateral', `${b.lateral}px`);
}

// Mărimile meniului, reglate de autor în editor (Interfață → Meniul): [cheie, nume, valoare implicită în px, pas]
// Implicit, tabla ține tot ecranul pe înălțime (cerut de autor), cu forma imaginii (1600 × 1000)
export const REGLAJE_MENIU = [
  ['latime', 'Lățimea tablei', 1728, 10],
  ['inaltime', 'Înălțimea tablei', 1080, 10],
  ['sus', 'Unde încep butoanele (de sus)', 305, 5],
  ['jos', 'Spațiu jos', 127, 5],
  ['lateral', 'Spațiu stânga și dreapta', 250, 5],
  ['butonInaltime', 'Înălțimea butoanelor', 165, 5],
  ['butonInterior', 'Spațiul din buton (stânga și dreapta)', 46, 2],
  ['spatiuRanduri', 'Distanța dintre rânduri', 44, 2],
  ['spatiuColoane', 'Distanța dintre coloane', 46, 2],
  ['iconita', 'Mărimea iconițelor', 115, 5],
  ['iconitaText', 'Distanța dintre iconiță și scris', 160, 2],
  ['text', 'Mărimea textului din butoane', 34, 1],
  ['titluSus', 'Poziția titlului (de sus)', 107, 2],
  ['titlu', 'Mărimea titlului', 74, 2],
];
export function aplicaMeniu(meniu = {}) {
  const r = document.documentElement.style;
  for (const [k, , implicit] of REGLAJE_MENIU) r.setProperty(`--meniu-${k}`, `${meniu[k] ?? implicit}px`);
}

// Mărimea cursorului (decis de autor): se alege din Opțiuni și se ține minte în browser, nu în salvare.
// CSS nu poate mări un cursor, deci imaginea se redesenează pe un canvas la mărimea aleasă
const CHEIE_CURSOR = 'fh_marime_cursor';
export const MARIME_CURSOR = { min: 16, max: 96, implicit: 32 };
export function marimeCursor() {
  try {
    const v = Number(localStorage.getItem(CHEIE_CURSOR));
    return v >= MARIME_CURSOR.min && v <= MARIME_CURSOR.max ? v : MARIME_CURSOR.implicit;
  } catch {
    return MARIME_CURSOR.implicit;
  }
}
let refaCursoarele = () => {};
// Semnele misiunilor (! și ?) în scenă și pe hartă; se pot opri din Opțiuni, pentru cine vrea să descopere singur
const CHEIE_SEMNE = 'fh_semne_misiuni';
export function semneMisiuniPornite() {
  try {
    return localStorage.getItem(CHEIE_SEMNE) !== 'nu';
  } catch {
    return true;
  }
}
export function seteazaSemneMisiuni(da) {
  try {
    localStorage.setItem(CHEIE_SEMNE, da ? 'da' : 'nu');
  } catch {}
}
// Mini-jocurile de la muncă și de la cules (decis de autor); oprite, munca dă cât dădea înainte și culesul se face singur
const CHEIE_MINI = 'fh_mini_jocuri';
export function miniJocuriPornite() {
  try {
    return localStorage.getItem(CHEIE_MINI) !== 'nu';
  } catch {
    return true;
  }
}
export function seteazaMiniJocuri(da) {
  try {
    localStorage.setItem(CHEIE_MINI, da ? 'da' : 'nu');
  } catch {}
}
// Viața și stamina din luptă (cerut de autor): mereu lângă fiecare luptător sau doar la hover (barele de deasupra,
// cu numerele). Clasa stă pe tot documentul, ca alegerea să se vadă pe loc, chiar și cu o luptă deschisă
const CHEIE_BARE = 'fh_bare_lupta';
export function bareLuptaMereu() {
  try {
    return localStorage.getItem(CHEIE_BARE) !== 'hover';
  } catch {
    return true;
  }
}
export function seteazaBareLupta(mereu) {
  try {
    localStorage.setItem(CHEIE_BARE, mereu ? 'mereu' : 'hover');
  } catch {}
  document.documentElement.classList.toggle('bare-la-hover', !mereu);
}
document.documentElement.classList.toggle('bare-la-hover', !bareLuptaMereu());
// Butoanele de schimbat ora (decis de autor): rămân în joc, dar ascunse până le arăți din Opțiuni,
// ca sora autorului să nu dea peste ele; tot o clasă pe document, ca să apară sau să plece pe loc
const CHEIE_CEAS = 'fh_ceas_rapid';
export function ceasRapidVizibil() {
  try {
    return localStorage.getItem(CHEIE_CEAS) === 'da';
  } catch {
    return false;
  }
}
export function seteazaCeasRapid(da) {
  try {
    localStorage.setItem(CHEIE_CEAS, da ? 'da' : 'nu');
  } catch {}
  document.documentElement.classList.toggle('ceas-rapid-vizibil', da);
}
document.documentElement.classList.toggle('ceas-rapid-vizibil', ceasRapidVizibil());
export function seteazaMarimeCursor(px) {
  try {
    localStorage.setItem(CHEIE_CURSOR, String(px));
  } catch {}
  refaCursoarele();
}
// Încape în pătratul ales, cu forma lui; vârful rămâne în colțul stânga-sus, unde browserul face clicul
function cursorLaMarime(img) {
  const m = marimeCursor();
  const k = m / Math.max(img.naturalWidth, img.naturalHeight);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

// Chrome nu arată cursoarele mai mari de 32 px când ar ieși din pagină (marginea ferestrei, josul ecranului
// complet) și pune atunci săgeata lui. Peste 32 px, cursorul browserului se ascunde și jocul îl desenează el,
// ca imagine care urmează mouse-ul; până la 32 px rămâne cursorul adevărat (fără nicio întârziere)
const LIMITA_CURSOR = 32;
let cursorDom = null;
function pornesteCursorDom() {
  if (cursorDom) return cursorDom;
  const img = document.createElement('img');
  img.className = 'cursor-joc';
  img.alt = '';
  img.hidden = true;
  document.body.append(img);
  const st = { img, normal: '', apasat: '', jos: false };
  const pune = () => (img.src = (st.jos && st.apasat) || st.normal);
  addEventListener('pointermove', (e) => {
    img.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    img.hidden = !st.normal;
  }, { capture: true, passive: true });
  addEventListener('pointerdown', () => ((st.jos = true), pune()), { capture: true });
  addEventListener('pointerup', () => ((st.jos = false), pune()), { capture: true });
  // Când mouse-ul iese din fereastră, imaginea nu rămâne agățată la margine
  document.addEventListener('mouseout', (e) => !e.relatedTarget && (img.hidden = true));
  st.pune = pune;
  cursorDom = st;
  return st;
}

export function aplicaGraficaUi(aranjareUi = {}) {
  aplicaBare(aranjareUi.bare);
  aplicaMeniu(aranjareUi.meniu);
  const stil = document.createElement('style');
  document.head.append(stil);
  const reguli = new Map();
  const scrie = () => (stil.textContent = ELEMENTE_UI.map((x) => reguli.get(x.id) || '').join('\n'));
  const cursoare = new Map();
  refaCursoarele = () => {
    const mare = marimeCursor() > LIMITA_CURSOR;
    for (const [el, img] of cursoare) {
      const url = cursorLaMarime(img);
      if (!mare) {
        reguli.set(el.id, regula(el, url, 0));
        continue;
      }
      const c = pornesteCursorDom();
      c[el.apasat ? 'apasat' : 'normal'] = url;
      // Cursorul browserului dispare peste tot; imaginea jocului ține locul lui
      reguli.set(el.id, el.apasat ? '' : 'body, body *{cursor:none !important;}');
    }
    if (cursorDom) {
      if (!mare) cursorDom.img.hidden = true;
      cursorDom.activ = mare;
      if (!mare) cursorDom.normal = '';
      cursorDom.pune();
    }
    scrie();
  };
  for (const el of ELEMENTE_UI) {
    if (el.tip === 'imagine') continue;
    const img = new Image();
    img.onload = () => {
      if (el.tip === 'cursor') {
        cursoare.set(el, img);
        return refaCursoarele();
      }
      const baza = el.ca ? ELEMENTE_UI.find((x) => x.id === el.ca) : el;
      const ales = aranjareUi.margini?.[baza.id] ?? baza.margine ?? 0;
      // Piesele care stau la mărimea imaginii nu ies în afară (o margine cu minus ar mări rama peste mărimea ei)
      const margine = baza.faraMinus ? Math.max(0, ales) : ales;
      // „extra”: ce se mai schimbă când există imaginea (paginile cărții devin transparente, ca să se vadă hârtia din ea)
      reguli.set(el.id, regula(el, img.src, margine) + (typeof el.extra === 'function' ? el.extra(img.src, margine, img) : el.extra || ''));
      // Ordinea contează (hover după bază), deci regulile se scriu în ordinea din listă
      stil.textContent = ELEMENTE_UI.map((x) => reguli.get(x.id) || '').join('\n');
    };
    img.src = urlImagine(fisierUi(el.id));
  }
}
