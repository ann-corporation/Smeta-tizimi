/**
 * Subpudratchi uchun «kim qancha qarz»: imzolangan har kelishuv bo'yicha yuborilgan / qabul / to'langan / qarz — bitta rasm,
 * ostida aktlar muddati. Javob kutayotgan takliflar ham shu yerda (bosh sahifa «tayyor» demasin). Faqat o'qish.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { sanaMatn } from '../../umumiy/ui/tizim';
import { hisobKitobOl, qamrovOl, qamrovlarOl, type HisobKitob, type Qamrov } from './api';
import { jarayonHisobi, versiyaQqsBilan, type Jarayon } from './jarayonHisob';
import AktTuzatish from './AktTuzatish';
import JarayonChizigi, { tolovSababMatni } from './JarayonChizigi';
import { tolovSorashYoli, xatoMatni } from './matn';
import { AktUshlanma, ShartlarXulosa } from './UshlanmaAvans';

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

type Satr = { q: Qamrov; j: Jarayon; h: HisobKitob };


export default function SpHisoblar({ kid }: { kid: number }) {
  const [satrlar, setSatrlar] = useState<Satr[] | null>(null);
  const [xato, setXato] = useState(false);
  const [yopiq, setYopiq] = useState(false);
  const [kalit, setKalit] = useState(0);
  useEffect(() => {
    let bekor = false;
    setSatrlar(null); setXato(false); setYopiq(false);
    void qamrovlarOl(kid).then(async (r) => {
      if (!r.ok) { if (!bekor) setXato(true); return; }
      const x = await Promise.all(r.natija.filter((q) => q.tomon === 'sp' && q.holat === 'imzolangan').map(async (q) => {
        const [h, a] = await Promise.all([hisobKitobOl(kid, q.id), qamrovOl(kid, q.id)]);
        const v = a.ok ? a.natija.versiyalar.find((y) => y.raqam === a.natija.qamrov.versiya) : undefined;
        if ([h, a].some((r2) => !r2.ok && r2.code === 'PUL_YOPIQ')) return 'yopiq' as const;
        if (!h.ok || !v) return null;
        return { q, j: jarayonHisobi(versiyaQqsBilan(v, q.usul, q.qqs_foiz), h.natija.aktlar, h.natija.tolangan), h: h.natija };
      }));
      if (!bekor) { setSatrlar(x.filter((s): s is Satr => s != null && s !== 'yopiq')); setXato(x.some((s) => s == null)); setYopiq(x.includes('yopiq')); }
    });
    return () => { bekor = true; };
  }, [kid, kalit]);

  return (
    <div className="flex flex-col gap-3" data-testid="sp-hisoblar">
      {xato && <p className="fz-note m-0 flex flex-wrap items-center gap-2" role="alert">{t('Hisob-kitobni o‘qib bo‘lmadi.')}<button type="button" className="fz-btn fz-btn--sm" onClick={() => setKalit((k) => k + 1)}>{t('Qayta urinish')}</button></p>}
      {yopiq && <p className="fz-note m-0" role="status">{xatoMatni({ code: 'PUL_YOPIQ', error: '' })}</p>}
      {satrlar?.map(({ q, j, h }) => (
        <div key={q.id} className="flex flex-col gap-1 text-[13px]">
          <Link className="font-medium underline" to={`/admin/subpudrat?bolim=kelishuv&id=${q.id}`}>{q.bp_nom} · {q.obyekt_nom}</Link>
          <JarayonChizigi j={j} tomon="sp" />
          {h.tolov_sabab && <span className="text-[12px] text-text-mute">{tolovSababMatni(h.tolov_sabab, 'sp')}</span>}
          <ShartlarXulosa s={h.shartlar} />
          {h.aktlar.filter((a) => a.holat === 'qabul').map((m) => (
            <span key={m.id} className="flex flex-col text-[12px] text-text-mute">
              <span>{(m.oy ?? '').slice(0, 7)} · {m.muddat ? t('To‘lov muddati: {sana}', { sana: sanaMatn(m.muddat) }) : t('To‘lov muddati belgilanmagan')}</span>
              <AktUshlanma a={m} s={h.shartlar} />
              <AktTuzatish kid={kid} a={m} tomon="sp" yangila={() => setKalit((k) => k + 1)} />
            </span>
          ))}
          <Link className="fz-btn fz-btn--sm self-start" data-testid={`tolov-sorash-${q.id}`} to={tolovSorashYoli(q)}>{t('To‘lov holatini so‘rash')}</Link>
        </div>
      ))}
    </div>
  );
}
