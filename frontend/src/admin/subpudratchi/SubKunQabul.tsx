/**
 * Bosh pudratchi PTO'si: subpudratchining kunlik yozuvlarini QABUL / RAD qilish (maker-checker) + oylik sub-akt xulosasi.
 * Qabul qilingan yozuvlar sub-aktga tushadi; akt yuborilgach fakt mavjud oqim (t2_sub_akt_qaror_v1 -> t2_fakt_yoz_v2) orqali yoziladi.
 * Pul bu yerda hisoblanmaydi: xulosa summasi serverdan (QQS siz, yagona yaxlitlash); noma'lum = «—».
 */
import { bugungiOyToshkent } from '../../lib/aosr-sana';
import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { FaqatBoshqaruv } from '../subpudrat/FaqatBoshqaruv';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { subKunAktOl, subKunNavbatOl, subKunQaror, subOyXulosaOl, type SubKunAktQisqa, type SubKunQator, type SubKunQaror, type SubOyAkt, type SubOyPudratchi } from '../../api/t2-sub';
import { t } from '../../i18n/til';
import { hajmKorsat, pulKorsat } from './sub-ui';

const QAROR_YORLIQ: Record<SubKunQaror, string> = { kutilmoqda: 'Kutilmoqda', qabul: 'Qabul qilindi', rad: 'Rad etildi', dalil: 'Dalil' };
const bugungiOy = () => `${bugungiOyToshkent()}-01`;

export default function SubKunQabul() {
  const { joriy } = useKompaniya();
  const kid = joriy?.id ?? null;
  const [aktlar, setAktlar] = useState<SubKunAktQisqa[] | null>(null);
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [qatorlar, setQatorlar] = useState<SubKunQator[]>([]);
  const [oy, setOy] = useState(bugungiOy());
  const [xulosa, setXulosa] = useState<{ aktlar: SubOyAkt[]; subpudratchilar: SubOyPudratchi[] } | null>(null);
  const [radSabab, setRadSabab] = useState<{ qatorId: number; op: string; matn: string } | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const [kalit, setKalit] = useState(0);

  const yukla = useCallback(async () => {
    if (kid == null) return;
    const [n, x] = await Promise.all([subKunNavbatOl(kid), subOyXulosaOl(kid, oy)]);
    const e: string[] = [];
    if (n.ok) setAktlar(n.natija.aktlar.filter((a) => a.tomon === 'bosh_pudratchi')); else { setAktlar([]); e.push(n.error); }
    if (x.ok) setXulosa(x.natija); else { setXulosa(null); e.push(x.error); }
    if (tanlangan != null) {
      const d = await subKunAktOl(kid, tanlangan);
      if (d.ok) setQatorlar(d.natija.qatorlar); else e.push(d.error);
    }
    setXato(e[0] ?? null);
  }, [kid, oy, tanlangan]);
  useEffect(() => { void yukla(); }, [yukla, kalit]);

  if (!joriy) return <KompaniyaKerak nima="Subpudratchi kunlik yozuvlari" />;

  const qaror = async (qatorId: number, op: string, q: 'qabul' | 'rad', sabab?: string) => {
    setBand(true);
    const r = await subKunQaror(joriy.id, { qatorId, kunOperationId: op, qaror: q, sabab });
    setBand(false);
    if (!r.ok) { toast(t(r.error), 'danger'); return; }
    setRadSabab(null);
    setKalit((k) => k + 1);
  };

  return (
    <Sahifa
      sarlavha="Subpudratchi kunlik yozuvlari"
      tavsif="Subpudratchi kiritgan har bir kunlik hajmni qabul yoki rad eting. Qabul qilinganlargina aktga tushadi."
      amallar={<button type="button" className="fz-btn fz-btn--ghost" onClick={() => setKalit((k) => k + 1)}><RefreshCw /> {t('Yangilash')}</button>}
    >
      <div className="flex flex-col gap-4 overflow-auto" data-testid="sub-kun-qabul">
        {xato && <p className="fz-note" role="alert">{t(xato)}</p>}
        <section className="fz-panel flex flex-col gap-2" aria-label={t('Tekshiruv navbati')}>
          <h3 className="text-[14px] font-medium">{t('Tekshiruv navbati')}</h3>
          {aktlar && aktlar.length === 0 && <p className="text-[13px] text-text-mute">{t('Tekshiradigan kunlik yozuv yo‘q.')}</p>}
          {!!aktlar?.length && <FaqatBoshqaruv>{null}</FaqatBoshqaruv>}
          {(aktlar ?? []).map((a) => (
            <button key={a.sub_akt_id} type="button" className={`fz-btn w-full justify-between text-left ${tanlangan === a.sub_akt_id ? 'fz-btn--primary' : ''}`}
              onClick={() => setTanlangan(tanlangan === a.sub_akt_id ? null : a.sub_akt_id)}>
              <span>{a.sub_nom} · {a.obyekt_nom} · {a.oy.slice(0, 7)}</span>
              <span>{a.kutilmoqda} {t('kutilmoqda')}</span>
            </button>
          ))}
          {tanlangan != null && qatorlar.map((q) => (
            <div key={q.id} className="flex flex-col gap-1 border-t border-line pt-2">
              <div className="text-[13px] font-medium">{q.kod} {q.nom} ({q.birlik}) · {t('Qabul qilingan jami')}: {hajmKorsat(q.qabul_jami)}</div>
              {q.kunlar.map((k) => (
                <div key={k.operation_id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span>{k.sana} · {hajmKorsat(k.hajm)} {k.izoh ? `· ${k.izoh}` : ''}</span>
                  {k.qaror === 'kutilmoqda' || k.qaror === 'qabul' || k.qaror === 'rad' ? (
                    <span className="flex items-center gap-1">
                      <span className="text-text-mute">{t(QAROR_YORLIQ[k.qaror])}{k.sabab ? `: ${k.sabab}` : ''}</span>
                      <FaqatBoshqaruv jim>
                      <button type="button" className="fz-btn" disabled={band || k.qaror === 'qabul'} onClick={() => void qaror(q.id, k.operation_id, 'qabul')}>{t('Qabul')}</button>
                      <button type="button" className="fz-btn" disabled={band || k.qaror === 'rad'} onClick={() => setRadSabab({ qatorId: q.id, op: k.operation_id, matn: '' })}>{t('Rad')}</button>
                      </FaqatBoshqaruv>
                    </span>
                  ) : <span className="text-text-mute">{t(QAROR_YORLIQ[k.qaror])}</span>}
                  {radSabab && radSabab.op === k.operation_id && (
                    <span className="flex w-full gap-1">
                      <input className="flex-1 px-2 py-1" maxLength={500} placeholder={t('Rad etish sababi')} value={radSabab.matn} onChange={(e) => setRadSabab({ ...radSabab, matn: e.target.value })} />
                      <button type="button" className="fz-btn fz-btn--primary" disabled={band || radSabab.matn.trim().length < 3} onClick={() => void qaror(radSabab.qatorId, radSabab.op, 'rad', radSabab.matn)}>{t('Rad etish')}</button>
                    </span>
                  )}
                </div>
              ))}
            </div>
          ))}
        </section>
        <section className="fz-panel flex flex-col gap-2" aria-label={t('Oylik sub-akt xulosasi')}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-medium">{t('Oylik sub-akt xulosasi')}</h3>
            <input type="month" className="px-2 py-1 text-[13px]" value={oy.slice(0, 7)} onChange={(e) => setOy(`${e.target.value || bugungiOy().slice(0, 7)}-01`)} />
          </div>
          {xulosa && xulosa.subpudratchilar.length === 0 && <p className="text-[13px] text-text-mute">{t('Bu oyda sub-akt yo‘q.')}</p>}
          {(xulosa?.subpudratchilar ?? []).map((s) => (
            <div key={s.sub_kompaniya_id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span className="font-medium">{s.sub_nom}</span>
              <span>{s.akt_soni} {t('akt')} · {s.qabul} {t('qabul')} · {s.rad} {t('rad')} · {s.kutilmoqda} {t('kutilmoqda')}</span>
              <span className="tabular-nums">{pulKorsat(s.summa_qqs_siz)} {t('so‘m (QQS siz)')}</span>
            </div>
          ))}
        </section>
      </div>
    </Sahifa>
  );
}
