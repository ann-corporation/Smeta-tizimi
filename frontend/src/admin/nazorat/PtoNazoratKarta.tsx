/**
 * PtoNazoratKarta.tsx — «PTO nazorat» kartasi (A11/A13 avtomatik tekshiruvi), /admin/hujjat-nazorat sahifasida obyekt bo'yicha.
 * Besh toifa: F-2 ≠ reestr, F-2 > fakt, yetim reestr qatori, narxsiz qator, dublikat gumon. Hammasi FAQAT KO'RISH:
 * hech narsa o'zi tuzatilmaydi, dublikat — «gumon». Noma'lum pul «—» (0 emas). Ro'yxat chegaralangan (server limit).
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { hajmMatni, pulMatni } from '../../lib/format-yagona';
import { usePtoNazorat, type PtoNazorat, type PtoNazoratBolim, type PtoNazoratBolimKalit } from '../../api/t2-document-control';

type Q = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const aktHavola = (obyektId: number, aktId: number | null | undefined) => `/admin/f2-tarix?obyekt=${obyektId}${aktId != null ? `&akt=${aktId}` : ''}`;
const num = (v: unknown) => (v == null || v === '' ? null : Number(v));

const BOLIMLAR: Array<{ kalit: PtoNazoratBolimKalit; nom: string; izoh: string }> = [
  { kalit: 'f2_reestr_farq', nom: 'F-2 ≠ reestr', izoh: 'Akt ustamali jami (QQSsiz) rasmiy reestrdagi jamidan farq qiladi.' },
  { kalit: 'f2_fakt_ortiqcha', nom: 'F-2 > fakt', izoh: 'Qator bo‘yicha F-2 hajmi faktdan oshgan.' },
  { kalit: 'reestr_yetim', nom: 'Yetim reestr qatori', izoh: 'Reestr qatorida akt yo‘q yoki akt bekor qilingan.' },
  { kalit: 'narxsiz', nom: 'Narxsiz qatorlar', izoh: 'Jamiga kirgan, lekin narxi yo‘q yoki nol qatorlar.' },
  { kalit: 'dublikat_gumon', nom: 'Dublikat gumoni', izoh: 'Bir xil kod, bo‘lim va hajm — faqat gumon, o‘zi tuzatilmaydi.' },
];

function Qator({ kalit, x, obyektId }: { kalit: PtoNazoratBolimKalit; x: Q; obyektId: number }) {
  const akt = (id: number | null | undefined, matn: string) => (id != null ? <Link className="underline text-accent" to={aktHavola(obyektId, id)}>{matn}</Link> : <>{matn}</>);
  switch (kalit) {
    case 'f2_reestr_farq':
      return <>{akt(x.akt_id, `№ ${x.akt_raqam ?? x.akt_id}`)} · {t('reestr')} № {x.reestr_raqam}: {pulMatni(num(x.reestr_qqssiz))} · {t('akt')}: {pulMatni(num(x.ustamali))} · {t('farq')}: <b>{pulMatni(num(x.farq))}</b></>;
    case 'f2_fakt_ortiqcha':
      return <>{x.kod ?? '—'} {x.nom} · F-2 {hajmMatni(num(x.f2_hajm))} / {t('fakt')} {hajmMatni(num(x.fakt_hajm))} {x.birlik ?? ''} · {t('ortiqcha')}: <b>{hajmMatni(num(x.ortiqcha_hajm))}</b> ({pulMatni(num(x.ortiqcha_summa))}) {(x.aktlar ?? []).map((id: number) => <span key={id} className="ml-1">{akt(id, `№ ${id}`)}</span>)}</>;
    case 'reestr_yetim':
      return <>{t('reestr')} № {x.raqam} · {pulMatni(num(x.qqssiz))} · <b>{x.sabab === 'akt_yoq' ? t('akt bog‘lanmagan') : x.sabab === 'akt_bekor' ? t('akt bekor') : t('akt topilmadi')}</b>
        {x.kop_obyektli ? <> · {t('shartnoma ko‘p obyektli')}</> : null}
        {(x.taxminiy_aktlar ?? []).length > 0 && <> · {t('taxminiy akt')}: {(x.taxminiy_aktlar as number[]).map((id) => <span key={id} className="ml-1">{akt(id, `№ ${id}`)}</span>)}</>}</>;
    case 'narxsiz':
      return <>{akt(x.akt_id, `№ ${x.akt_raqam ?? x.akt_id}`)} · {x.kod ?? '—'} {x.nom} · {hajmMatni(num(x.hajm))} {x.birlik ?? ''} · {t('narx')}: {pulMatni(num(x.narx))} · {t('summa')}: {pulMatni(num(x.summa))} · <b>{x.tur === 'narx_nol' ? t('narx nol') : t('narx yo‘q')}</b></>;
    case 'dublikat_gumon':
      return <><b>{t('gumon')}</b> · {x.kod} · {hajmMatni(num(x.hajm))} · {x.marta}× · {x.tur === 'bir_akt' ? t('bitta aktda') : t('aktlar orasida')}: {(x.aktlar ?? []).map((id: number) => <span key={id} className="ml-1">{akt(id, `№ ${id}`)}</span>)} · {t('summa')}: {pulMatni(num(x.summa))}</>;
  }
}

export function PtoNazoratKartaKorinish({ data }: { data: PtoNazorat }) {
  const [ochiq, setOchiq] = useState<PtoNazoratBolimKalit | null>(null);
  return (
    <section className="fz-card flex flex-col gap-2 p-3" aria-label={t('PTO nazorat')} data-testid="pto-nazorat">
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">{t('PTO nazorat')}</h3>
        <span className={`fz-chip ${data.jami > 0 ? 'fz-chip--warn' : ''}`} data-testid="pto-jami">{data.jami}</span>
        <span className="text-xs text-text-dim">{t('Faqat ko‘rish: hech narsa o‘zi tuzatilmaydi.')}</span>
      </header>
      <ul className="flex flex-col gap-1">
        {BOLIMLAR.map((b) => {
          const s: PtoNazoratBolim = data.bolimlar[b.kalit];
          const bosh = ochiq === b.kalit;
          return (
            <li key={b.kalit} className="rounded border border-border">
              <button type="button" aria-expanded={bosh} disabled={s.soni === 0} onClick={() => setOchiq(bosh ? null : b.kalit)}
                className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[13px]">
                <span className="flex-1" title={t(b.izoh)}>{t(b.nom)}</span>
                <span className={`fz-chip ${s.soni > 0 ? 'fz-chip--warn' : ''}`} data-testid={`pto-soni-${b.kalit}`}>{s.soni}</span>
              </button>
              {bosh && (
                <div className="border-t border-border px-2 py-1.5 text-[12.5px]">
                  <ol className="flex flex-col gap-1" data-testid={`pto-royxat-${b.kalit}`}>
                    {s.royxat.map((x, i) => <li key={i}><Qator kalit={b.kalit} x={x} obyektId={data.obyekt_id} /></li>)}
                  </ol>
                  {s.kesilgan && <p className="mt-1 text-text-dim">{t('Ro‘yxat qisqartirilgan: {n} dan {m} tasi ko‘rsatilmoqda.', { n: s.soni, m: s.royxat.length })}</p>}
                  {b.kalit === 'f2_reestr_farq' && (s.nomalum_soni > 0 || s.reestr_yoq_soni > 0) && (
                    <p className="mt-1 text-text-dim">{t('Jami noma‘lum (solishtirib bo‘lmadi): {a}; reestrsiz tasdiqlangan akt: {b}.', { a: s.nomalum_soni, b: s.reestr_yoq_soni })}</p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function PtoNazoratKarta({ kompaniyaId, obyektId }: { kompaniyaId: number | null | undefined; obyektId: number | null | undefined }) {
  const q = usePtoNazorat(kompaniyaId, obyektId);
  const kod = (q.error as { code?: string } | null)?.code;
  if (!kompaniyaId || !obyektId) return null;
  if (q.isLoading) return <p className="text-xs text-text-dim">{t('PTO nazorat yuklanmoqda…')}</p>;
  if (kod === 'HTTP_501') return null;
  if (kod === 'HTTP_403') return null;
  if (q.isError || !q.data) return <p role="alert" className="fz-note fz-note--danger">{t('PTO nazoratni yuklab bo‘lmadi.')}</p>;
  return <PtoNazoratKartaKorinish data={q.data} />;
}
