/**
 * Subpudratchi uchun «kim qancha qarz»: imzolangan har kelishuv bo'yicha yuborilgan / qabul / to'langan / qarz — bitta rasm,
 * ostida aktlar muddati. Javob kutayotgan takliflar ham shu yerda (bosh sahifa «tayyor» demasin). Faqat o'qish.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { sanaMatn } from '../../umumiy/ui/tizim';
import { hisobKitobOl, qamrovOl, qamrovlarOl, type Qamrov } from './api';
import { jarayonHisobi, versiyaQqsBilan, type Jarayon } from './jarayonHisob';
import JarayonChizigi from './JarayonChizigi';

/** Men (subpudratchi) javob berishim kerak bo'lgan takliflar. */
export function useKutayotganTakliflar(kid: number | null): Qamrov[] {
  const [x, setX] = useState<Qamrov[]>([]);
  useEffect(() => {
    setX([]);
    if (kid == null) return;
    let bekor = false;
    void qamrovlarOl(kid).then((r) => { if (!bekor && r.ok) setX(r.natija.filter((q) => q.tomon === 'sp' && q.holat === 'taklif')); });
    return () => { bekor = true; };
  }, [kid]);
  return x;
}

export function TaklifKutayapti({ takliflar }: { takliflar: Qamrov[] }) {
  if (!takliflar.length) return null;
  return (
    <section className="fz-panel flex flex-col gap-2" data-testid="taklif-kutayapti" aria-label={t('Javobingiz kutilmoqda')}>
      <h3 className="m-0 text-[14px] font-semibold">{t('Javobingiz kutilmoqda')} ({takliflar.length})</h3>
      {takliflar.map((q) => (
        <div key={q.id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span>{q.bp_nom} · {q.obyekt_nom}</span>
          <Link className="fz-btn fz-btn--sm fz-btn--primary" to={`/admin/subpudrat?bolim=kelishuv&id=${q.id}`}>{t('Ochish')}</Link>
        </div>
      ))}
    </section>
  );
}

type Satr = { q: Qamrov; j: Jarayon; muddatlar: Array<{ id: number; oy: string; muddat: string | null }> };

export default function SpHisoblar({ kid }: { kid: number }) {
  const [satrlar, setSatrlar] = useState<Satr[] | null>(null);
  const [xato, setXato] = useState(false);
  const [kalit, setKalit] = useState(0);
  useEffect(() => {
    let bekor = false;
    setSatrlar(null); setXato(false);
    void qamrovlarOl(kid).then(async (r) => {
      if (!r.ok) { if (!bekor) setXato(true); return; }
      const x = await Promise.all(r.natija.filter((q) => q.tomon === 'sp' && q.holat === 'imzolangan').map(async (q) => {
        const [h, a] = await Promise.all([hisobKitobOl(kid, q.id), qamrovOl(kid, q.id)]);
        const v = a.ok ? a.natija.versiyalar.find((y) => y.raqam === a.natija.qamrov.versiya) : undefined;
        if (!h.ok || !v) return null;
        return { q, j: jarayonHisobi(versiyaQqsBilan(v, q.usul, q.qqs_foiz), h.natija.aktlar, h.natija.tolangan),
          muddatlar: h.natija.aktlar.filter((akt) => akt.holat === 'qabul').map((akt) => ({ id: akt.id, oy: akt.oy, muddat: akt.muddat })) };
      }));
      if (!bekor) { setSatrlar(x.filter((s): s is Satr => s != null)); setXato(x.some((s) => s == null)); }
    });
    return () => { bekor = true; };
  }, [kid, kalit]);

  return (
    <div className="flex flex-col gap-3" data-testid="sp-hisoblar">
      {xato && <p className="fz-note m-0 flex flex-wrap items-center gap-2" role="alert">{t('Hisob-kitobni o‘qib bo‘lmadi.')}<button type="button" className="fz-btn fz-btn--sm" onClick={() => setKalit((k) => k + 1)}>{t('Qayta urinish')}</button></p>}
      {satrlar?.map(({ q, j, muddatlar }) => (
        <div key={q.id} className="flex flex-col gap-1 text-[13px]">
          <Link className="font-medium underline" to={`/admin/subpudrat?bolim=kelishuv&id=${q.id}`}>{q.bp_nom} · {q.obyekt_nom}</Link>
          <JarayonChizigi j={j} tomon="sp" />
          {muddatlar.map((m) => <span key={m.id} className="text-[12px] text-text-mute">{m.oy.slice(0, 7)} · {m.muddat ? t('To‘lov muddati: {sana}', { sana: sanaMatn(m.muddat) }) : t('To‘lov muddati belgilanmagan')}</span>)}
        </div>
      ))}
    </div>
  );
}
