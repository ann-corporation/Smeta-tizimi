/**
 * F2Bayroqlar.tsx — buyurtmachi uchun «F-2 qizil bayroq» paneli (V3 S4): qaror kutayotgan F-2 taqdimlari bo'yicha
 * texnadzor tekshiruvi xulosasi bitta ro'yxatda — qaysi hujjatda yashirin ish АОСР siz, АОСР kutmoqda yoki hajm faktdan katta.
 * Mavjud: `t2_nazorat_f2_tekshiruv_v1` (/api/tomon `f2_tekshiruv`, `f2TekshiruvOl`) va taqdim ichidagi `F2Tekshiruvi` paneli —
 * bu yerda faqat bir nechta taqdimni yig'ib ko'rsatamiz; yangi hisob YO'Q, ruxsat va fakt granti serverda.
 * Qator bosilsa — hujjat qaror sahifasida ochiladi (to'liq jadval `F2Tekshiruvi` da).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { TaqdimQisqa } from '../../api/t2-tomon';
import { f2TekshiruvOl, type F2Tekshiruv } from '../../api/t2-nazorat';
import { t } from '../../i18n/til';
import { bayroqHisob, f2KutayotganTaqdimlar, F2_BAYROQ_CHEGARA, type BayroqHisob } from './f2-bayroq-yordam';
import F2BayroqAi from './F2BayroqAi';

type Natija = { taqdim: TaqdimQisqa; hisob: BayroqHisob | null; tekshiruv: F2Tekshiruv | null; xato: string | null };

export default function F2Bayroqlar({ kompaniyaId, taqdimlar }: { kompaniyaId: number; taqdimlar: TaqdimQisqa[] }) {
  const tanlov = useMemo(() => f2KutayotganTaqdimlar(taqdimlar), [taqdimlar]);
  const kalit = tanlov.map((x) => x.id).join(',');
  const [natija, setNatija] = useState<Natija[] | null>(null);

  useEffect(() => {
    if (tanlov.length === 0) { setNatija([]); return; }
    let bekor = false;
    setNatija(null);
    void Promise.all(tanlov.map((q) => f2TekshiruvOl(kompaniyaId, { taqdimId: q.id }).then((r): Natija => (
      r.ok && r.natija?.xulosa ? { taqdim: q, hisob: bayroqHisob(r.natija as F2Tekshiruv), tekshiruv: r.natija as F2Tekshiruv, xato: null } : { taqdim: q, hisob: null, tekshiruv: null, xato: r.ok ? null : r.error }
    )))).then((n) => { if (!bekor) setNatija(n); });
    return () => { bekor = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tanlov kaliti (id lar) bo'yicha
  }, [kompaniyaId, kalit]);

  if (tanlov.length === 0) return null;
  const qizil = natija?.filter((x) => x.hisob && x.hisob.jami > 0).length ?? 0;

  return (
    <section className={`fz-panel ${qizil ? 'border-danger/40' : ''}`} data-testid="f2-bayroqlar" aria-label={t('F-2 qizil bayroq')}>
      <div className="fz-panel__h">
        <span>{t('F-2 qizil bayroq: qaror kutayotgan aktlar tekshiruvi')}</span>
        {natija && qizil > 0 && <F2BayroqAi kompaniyaId={kompaniyaId} natijalar={natija} />}
        {natija && <span className={qizil ? 'text-danger' : 'text-ok'}>{qizil ? t('{n} ta aktda ogohlantirish', { n: qizil }) : `✓ ${t('Ogohlantirish yo‘q')}`}</span>}
      </div>
      {!natija ? <div className="skel h-12 rounded-xl" aria-label={t('Yuklanmoqda…')} /> : (
        <ul className="divide-y divide-border">{natija.map(({ taqdim: q, hisob: h, xato }) => (
          <li key={q.id} className="flex flex-wrap items-center gap-2 py-1.5 text-[13px]" data-testid="f2-bayroq-qator">
            <Link to={`/admin/taqdimlar?id=${q.id}`} className="font-medium text-accent underline">{q.nom}</Link>
            {q.obyekt_nom && <span className="text-text-dim">{q.obyekt_nom}</span>}
            <span className="ml-auto flex flex-wrap gap-1">
              {xato ? <span className="fz-chip">{t('Tekshiruv ochilmadi')}</span>
                : !h ? <span className="text-text-mute">—</span>
                : h.jami === 0 ? <span className="text-ok">✓ {t('toza')}</span>
                : <>
                  {h.akt_yoq > 0 && <span className="fz-chip fz-chip--danger">{t('АОСР yo‘q')}: {h.akt_yoq}</span>}
                  {h.akt_kutmoqda > 0 && <span className="fz-chip fz-chip--warn">{t('АОСР kutmoqda')}: {h.akt_kutmoqda}</span>}
                  {h.hajm_oshgan != null && h.hajm_oshgan > 0 && <span className="fz-chip fz-chip--warn">{t('hajmi faktdan katta')}: {h.hajm_oshgan}</span>}
                </>}
              {h && !h.fakt_korinadi && <span className="fz-chip" title={t('Pudratchi fakt hajmini ko‘rishga ruxsat bermagan: faqat АОСР qamrovi tekshirildi.')}>{t('fakt yopiq')}</span>}
            </span>
          </li>))}</ul>)}
      {taqdimlar.filter((x) => x.resurs === 'f2' && (x.holat === 'yuborilgan' || x.holat === 'ko_rilmoqda')).length > F2_BAYROQ_CHEGARA && (
        <p className="text-[11px] text-text-mute">{t('Eng yangi {n} ta akt ko‘rsatildi.', { n: F2_BAYROQ_CHEGARA })}</p>)}
      <p className="text-[11px] text-text-mute">{t('Bu ogohlantirish, qaror bloklanmaydi.')}</p>
    </section>
  );
}
