/**
 * Buyurtmachi qarzi tarkibi: qatorlar yig'indisi HAR DOIM `qarz(p).qiymat` ga teng (ishorali; manfiy — avans).
 * Sarlavha hisobi o'zgarmaydi — bu faqat tushuntirish: tasdiqlangan/qabul qilingan F-2, − to'lovlar, − shartnoma avanslari.
 * Shartnomalarga ajralmagan qoldiq ham alohida qator bo'ladi, shuning uchun hech narsa jimgina ayrilmaydi.
 */
import { t } from '../../i18n/til';
import { ayirma2, yaxlit2N, yigindi2, yigindi2Qatiy } from '../hisob-yadro/yaxlit';
import { qabulOqi, qarz } from './index';
import type { RahbarPanel } from '../../api/t2-rahbar-panel';

export type QarzQatori = { kalit: string; nom: string; summa: number };

const YOL_NOMI = (s: RahbarPanel['shartnomalar'][number]) =>
  (s.raqam ? `№ ${s.raqam}${s.nom ? ` · ${s.nom}` : ''}` : s.nom ?? `#${s.id}`);

export function qarzTarkibi(p: RahbarPanel): QarzQatori[] {
  const q = qarz(p);
  if (q.qiymat == null) return [];
  const qabul = q.asos === 'qabul' ? qabulOqi(p) : null;
  const x: QarzQatori[] = [];
  const qosh = (kalit: string, nom: string, summa: number | null) => { if (summa != null && summa !== 0) x.push({ kalit, nom, summa }); };
  const hujjatlar: number[] = [], tolovlar: number[] = [];
  for (const s of p.shartnomalar ?? []) {
    const hujjat = yaxlit2N(qabul
      ? yigindi2Qatiy(s.obyektlar.map((id) => qabul.obyektlar.find((o) => o.obyekt_id === id)?.qabul ?? 0))
      : s.f2_qqs_bilan);
    const tolangan = yaxlit2N(s.tolangan);
    if (hujjat == null || tolangan == null) continue; // noma'lum — pastdagi qoldiq qatoriga tushadi
    hujjatlar.push(hujjat);
    tolovlar.push(tolangan);
    const nom = YOL_NOMI(s);
    const avans = tolangan > hujjat ? ayirma2(tolangan, hujjat) : null;
    qosh(`f2:${s.id}`, t('{sh} · F-2 (QQS bilan)', { sh: nom }), hujjat);
    qosh(`tolov:${s.id}`, t('{sh} · to‘lovlar', { sh: nom }), -(avans == null ? tolangan : hujjat));
    if (avans != null) qosh(`avans:${s.id}`, t('{sh} · avans (shartnoma bo‘yicha)', { sh: nom }), -avans);
  }
  const boshqaHujjat = ayirma2(yaxlit2N(q.hujjat), yigindi2(hujjatlar));
  const boshqaTolov = ayirma2(yaxlit2N(q.tolangan), yigindi2(tolovlar));
  qosh('f2:boshqa', t('Shartnomalarga ajratilmagan F-2 (tuzatma)'), boshqaHujjat);
  qosh('tolov:boshqa', t('Shartnomalarga ajratilmagan to‘lovlar (tuzatma)'), boshqaTolov == null ? null : -boshqaTolov);
  // Server paketida hujjat/to'lov summasi bo'lmasa ham qatorlar jami sarlavhaga teng chiqsin.
  const qoldiq = ayirma2(yaxlit2N(q.qiymat), yigindi2(x.map((r) => r.summa)));
  qosh('boshqa', t('Ajratib bo‘lmagan qism'), qoldiq);
  return x;
}
