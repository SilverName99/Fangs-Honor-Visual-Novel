// Valurile cu număr de orci la întâmplare (cerut de autor: în Groapă, 3–5 orci pe val la mediu și 4–6 la greu).
// „completeaza: { min, max, cu: [id, ...] }” la o luptă din lupte.json: valul scris în date rămâne baza, cu locurile
// lui, iar orcii în plus, aleși la întâmplare din „cu”, intră pe locurile libere. Cei care lovesc de aproape merg
// întâi în față, cei de departe și toboșarul întâi în spate, ca formația să arate ca una pe care ar face-o orcii.
// Același cod îl folosește și simulatorul (tools/simulator_lupta.mjs), ca cifrele de echilibru să fie ale jocului.
const LOCURI = 3 * 2;

export function completeazaVal(lista, def, inamici, aleator = Math.random) {
  const c = def?.completeaza;
  if (!c) return lista;
  const val = lista.map((x) => ({ ...x }));
  const cate = Math.min(LOCURI, c.min + Math.floor(aleator() * (c.max - c.min + 1)));
  const ocupat = (linie, rand) => val.some((x) => x.linie === linie && x.rand === rand);
  while (val.length < cate) {
    // Un singur toboșar pe val: doi ar bate toba pentru aceiași orci
    const pot = c.cu.filter((id) => !(inamici[id]?.toba && val.some((x) => inamici[x.id]?.toba)));
    if (!pot.length) break;
    const id = pot[Math.floor(aleator() * pot.length)];
    const d = inamici[id];
    const inSpate = d.toba || d.atac?.tip === 'distanta';
    const randuri = inSpate ? ['spate', 'fata'] : ['fata', 'spate'];
    // Liniile la întâmplare, ca orcii în plus să nu stea mereu pe aceeași parte
    const linii = [0, 1, 2].sort(() => aleator() - 0.5);
    let loc = null;
    for (const rand of randuri) {
      const linie = linii.find((l) => !ocupat(l, rand));
      if (linie !== undefined) {
        loc = { linie, rand };
        break;
      }
    }
    if (!loc) break;
    val.push({ id, ...loc });
  }
  return val;
}
