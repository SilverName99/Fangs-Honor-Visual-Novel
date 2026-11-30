import { t, limbaJoc } from './limba.js';
import { ziSaptamana } from './timp.js';

const NUME_ZILE = { luni: 'Luni', marti: 'Marți', miercuri: 'Miercuri', joi: 'Joi', vineri: 'Vineri', sambata: 'Sâmbătă', duminica: 'Duminică' };

// „{zi:ziua_linei+3}” într-un text din date (cerut de autor): ziua din calendar la atâtea zile după marcaj, pe nume și
// cu numărul ei din ceas („joi (ziua 15)”), ca jucătorul să știe exact când să meargă, nu doar „peste trei zile”.
// Fără marcaj încă (Finn tocmai o spune, iar marcajul se pune la răspuns), se socotește de azi
export function puneZilele(text, stare) {
  if (typeof text !== 'string' || !text.includes('{zi:')) return text;
  return text.replace(/\{zi:([a-z0-9_]+)\+(\d+)\}/g, (_, id, n) => {
    const la = stare?.marcaje?.[id] ?? stare?.minute ?? 0;
    const zi = Math.floor(la / 1440) + 1 + Number(n);
    const nume = t(NUME_ZILE[ziSaptamana(zi)]);
    // În română, ziua în mijlocul frazei se scrie cu literă mică; în engleză, cu mare
    return t('{zi} (ziua {n})', { zi: limbaJoc() === 'ro' ? nume.toLowerCase() : nume, n: zi });
  });
}
