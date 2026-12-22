/**
 * ZAMENA ZANJIRI VA O'ZGARISH REESTRI (WP-14; Z-09, Z-10, Z-11, Z-13) — faqat O'QISH.
 * Asl → zamena → keyingi zamena BITTA ekranda: har qadamning smeta va F-2 ta'siri, oldingi qadamga farq, nom ogohi,
 * asos (hujjat/qaror) va holat. Hisob — `lib/ozgarish-reestr/zanjir.ts` (mavjud hisob-yadro va zamena-qoldiq funksiyalari).
 * Reestr jadvali hali qo'llanmagan bo'lsa ham ekran ishlaydi: har zamena «asos kiritilmagan» ko'rinadi.
 */
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { T2Qator } from '../../api/supabase';
import { ozgarishReestriOl, zanjirF2Ol } from '../../api/t2-ozgarish-reestr';
import { zanjirlarQur, type ReestrYozuv, type ZanjirF2, type ZanjirHolat, type ZanjirManba, type ZanjirQadam } from '../../lib/ozgarish-reestr/zanjir';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';

const holatNomi = (h: ZanjirHolat) => ({
  qoralama: t('Zamena: qoralama'), kelishilgan: t('Zamena: kelishilgan'), tasdiqlangan: t('Zamena: tasdiqlangan'),
  bekor: t('Zamena: bekor qilingan'), asossiz: t('Zamena: asos kiritilmagan'),
})[h];
const HOLAT_RANG: Record<ZanjirHolat, string> = { qoralama: 'text-warn', kelishilgan: 'text-accent', tasdiqlangan: 'text-success', bekor: 'text-text-mute', asossiz: 'text-danger' };

function QadamQator({ q, birinchi }: { q: ZanjirQadam; birinchi: boolean }) {
  return (
    <tr className="border-t border-border/50 align-top" data-testid="zanjir-qadam">
      <td data-label={t('Qadam')} className="px-2 py-1 whitespace-nowrap">{birinchi ? t('Asl qator') : t('Zamena {n}', { n: String(q.tartib - 1) })}</td>
      <td data-label={t('Nomi')} className="px-2"><div className="min-w-0">
        {q.kod ? <b>{q.kod} </b> : null}{q.nom}
        {q.nomOgoh && <div role="alert" className="flex items-center gap-1 text-[11px] text-warn" data-testid="zanjir-nom-ogoh"><AlertTriangle size={12} /> {t('Nomi aslidan jiddiy farq qiladi — tekshiring')}</div>}
      </div></td>
      <td data-label={t('Hajm × narx')} className="px-2 text-right tabular-nums"><div className="min-w-0"><FmtN val={q.hajm} kasr={3} /> {q.birlik ?? ''} × <FmtN val={q.narx} /></div></td>
      <td data-label={t('Smeta summasi')} className="px-2 text-right tabular-nums"><FmtN val={q.smeta} /></td>
      <td data-label={t('Smeta farqi')} className="px-2 text-right tabular-nums">{q.smetaFarq == null ? '—' : <span className={q.smetaFarq < 0 ? 'text-danger' : q.smetaFarq > 0 ? 'text-success' : ''}><FmtN val={q.smetaFarq} /></span>}</td>
      <td data-label={t('F-2 (tasdiqlangan)')} className="px-2 text-right tabular-nums"><FmtN val={q.f2Summa} /></td>
      <td data-label={t('F-2 farqi')} className="px-2 text-right tabular-nums">{q.f2Farq == null ? '—' : <span className={q.f2Farq < 0 ? 'text-danger' : q.f2Farq > 0 ? 'text-success' : ''}><FmtN val={q.f2Farq} /></span>}</td>
      <td data-label={t('Almashtirilgan hajm')} className="px-2 text-right tabular-nums">{q.almashtirilgan > 0 ? <FmtN val={q.almashtirilgan} kasr={3} /> : '—'}</td>
      <td data-label={t('Asos')} className="px-2"><div className="min-w-0">{birinchi ? '—' : q.asos ? <><span className="text-text-mute">{q.asos.asos_tur === 'hujjat' ? t('Hujjat') : t('Qaror')}:</span> {q.asos.asos_matn}
        {(q.asos.kelishgan_kim || q.asos.chizma_varaq) && <div className="text-[10px] text-text-mute">{[q.asos.kelishgan_kim, q.asos.chizma_varaq].filter(Boolean).join(' · ')}</div>}</> : <span className="text-danger">{t('Asos kiritilmagan')}</span>}</div></td>
      <td data-label={t('Holat')} className={`px-2 ${birinchi ? 'text-text-mute' : HOLAT_RANG[q.holat]}`}>{birinchi ? t('Asl smeta') : holatNomi(q.holat)}</td>
    </tr>
  );
}

/** Sof ko'rinish (testlanadi): tayyor ma'lumot bilan. */
export function ZamenaZanjiriKorinish({ qatorlar, f2, reestr }: { qatorlar: readonly ZanjirManba[]; f2: ReadonlyMap<number, ZanjirF2> | null; reestr: ReadonlyMap<number, ReestrYozuv> | null }) {
  const zanjirlar = useMemo(() => zanjirlarQur(qatorlar, f2, reestr), [qatorlar, f2, reestr]);
  if (!zanjirlar.length) return null;
  const asossiz = zanjirlar.reduce((s, z) => s + z.asossiz, 0);
  return (
    <section className="karta p-3 space-y-3" aria-label={t('Zamena zanjiri va o‘zgarish reestri')} data-testid="zamena-zanjiri">
      <h4 className="text-[13px] font-semibold">{t('Zamena zanjiri va o‘zgarish reestri')}</h4>
      <p className="text-[11px] text-text-mute">{t('Har zanjir: asl qator → zamena → keyingi zamena. Summalar QQS siz, ustamasiz; farq oldingi qadamga nisbatan. Asl smeta qatorlari o‘zgarmaydi.')}
        {asossiz > 0 && <b className="ml-1 text-danger" data-testid="zanjir-asossiz">{t('Asossiz zamenalar: {n}', { n: String(asossiz) })}</b>}</p>
      {zanjirlar.map((z) => (
        <div key={z.aslId} className="overflow-auto" data-testid="zanjir">
          <table className="w-full text-[12px] fz-table--karta">
            <thead className="bg-surface-2 text-text-mute"><tr>
              <th className="px-2 py-1 text-left">{t('Qadam')}</th><th className="px-2 text-left">{t('Nomi')}</th><th className="px-2 text-right">{t('Hajm × narx')}</th>
              <th className="px-2 text-right">{t('Smeta summasi')}</th><th className="px-2 text-right">{t('Smeta farqi')}</th>
              <th className="px-2 text-right">{t('F-2 (tasdiqlangan)')}</th><th className="px-2 text-right">{t('F-2 farqi')}</th>
              <th className="px-2 text-right">{t('Almashtirilgan hajm')}</th><th className="px-2 text-left">{t('Asos')}</th><th className="px-2 text-left">{t('Holat')}</th>
            </tr></thead>
            <tbody>{z.qadamlar.map((q, i) => <QadamQator key={q.id} q={q} birinchi={i === 0} />)}</tbody>
            <tfoot><tr className="border-t border-border font-semibold" data-testid="zanjir-jami">
              <td className="px-2 py-1" colSpan={3}>{t('Zanjir jami')}</td>
              <td className="px-2 text-right tabular-nums" colSpan={2}>{z.smetaFarqJami == null ? '—' : <><span className="text-text-mute font-normal">{t('oxirgi − asl')}: </span><FmtN val={z.smetaFarqJami} /></>}</td>
              <td className="px-2 text-right tabular-nums" colSpan={2}><span className="text-text-mute font-normal">{t('F-2 yig‘indisi')}: </span><FmtN val={z.f2Jami} /></td>
              <td className="px-2 text-[10.5px] font-normal text-warn" colSpan={3}>{z.f2Nomalum > 0 ? t('narxi noma’lum qadamlar: {n}', { n: String(z.f2Nomalum) }) : ''}{z.tarmoqli ? ` ${t('Zanjir tarmoqlangan: bir qatorning bir nechta zamenasi bor.')}` : ''}</td>
            </tr></tfoot>
          </table>
        </div>
      ))}
    </section>
  );
}

/** Obyekt qatorlari + F-2 + reestrni o'qib ko'rsatadi. Zamena yo'q bo'lsa — hech narsa chizmaydi. */
export function ZamenaZanjiri({ obyektId, joriyQatorlar }: { obyektId: number; joriyQatorlar: readonly T2Qator[] }) {
  const bor = useMemo(() => joriyQatorlar.some((q) => q.change_type === 'REPLACEMENT' && q.replaces_line_id != null), [joriyQatorlar]);
  const [f2, setF2] = useState<Map<number, ZanjirF2> | null>(null);
  const [reestr, setReestr] = useState<Map<number, ReestrYozuv> | null>(null);
  const [xato, setXato] = useState('');
  useEffect(() => {
    if (!bor) return;
    let tirik = true;
    setXato('');
    void Promise.all([zanjirF2Ol(obyektId), ozgarishReestriOl(obyektId)]).then(([a, b]) => { if (tirik) { setF2(a); setReestr(b); } })
      .catch(() => { if (tirik) setXato(t('Zamena zanjiri to‘liq o‘qilmadi — chala ma’lumot ustida hisoblanmaydi.')); });
    return () => { tirik = false; };
  }, [bor, obyektId]);
  if (!bor) return null;
  if (xato) return <p role="alert" className="flex items-center gap-1.5 text-danger text-[12px]"><AlertTriangle size={14} /> {xato}</p>;
  if (!f2) return <p role="status" className="text-[12px]">{t('Zamena zanjiri o‘qilmoqda…')}</p>;
  return <ZamenaZanjiriKorinish qatorlar={joriyQatorlar as unknown as ZanjirManba[]} f2={f2} reestr={reestr} />;
}
