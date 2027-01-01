/**
 * SHARTNOMA PRETENZIYALARI — shartnoma kartasidagi bo'lim: reestr (biz bergan / bizga kelgan), javob muddati, holat bo'yicha jami va yangi qayd.
 * Dangasa: ochilmaguncha so'rov yo'q. Jami faqat ma'lum summalar, noma'lumlari alohida sanaladi; yo'nalishlar ham, QQS bilan va QQS siz summalar ham qo'shilmaydi.
 * Hujjat yozish yoki moliya huquqi yo'q odamga bo'lim chizilmaydi (so'rov ham yo'q); havola bilan kelgan bo'lsa — sababi aytiladi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Scale } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { sanaKorinish } from '../../lib/shartnoma-hujjat-korinish';
import { pretenziyaManbaOl, pretenziyaYarat, pretenziyalarOl, type PretenziyaNatija } from '../../api/t2-pretenziya';
import { BOSH_SHAKL, MAVZU_NOMI, NATIJA_NOMI, YONALISHLAR, YONALISH_NOMI, holatNomi, qarshiTomonlar, shaklYuk, yagonaQarshi, type PretenziyaJami, type PretenziyaManba, type PretenziyaQator, type PretenziyaRoyxat } from '../../lib/pretenziya/model';
import type { PretenziyaXat } from '../../lib/pretenziya/xat';
import { useAmalId } from '../shartnoma-liniya/useAmalId';
import { PretenziyaForma } from './PretenziyaForma';
import { PretenziyaKarta } from './PretenziyaKarta';
import { jamiMatnlari, summaMatni, tugma, usePretenziyaOqiy, xatoMatni } from './umumiy';

export function MuddatBelgi({ q }: { q: Pick<PretenziyaQator, 'kechikkan' | 'yaqin' | 'javobMuddati' | 'holat'> }) {
  if (q.holat !== 'ochiq') return null;
  if (!q.javobMuddati) return <span className="fz-chip" data-testid="muddat">{t('javob muddati belgilanmagan')}</span>;
  return <span className={`fz-chip ${q.kechikkan ? 'fz-chip--danger' : q.yaqin ? 'fz-chip--warn' : ''}`} data-testid="muddat">{q.kechikkan ? t('javob muddati o‘tgan: {sana}', { sana: sanaKorinish(q.javobMuddati) }) : t('javob muddati: {sana}', { sana: sanaKorinish(q.javobMuddati) })}</span>;
}

function Jami({ jami, summa }: { jami: PretenziyaJami[]; summa: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="pretenziya-jami">
      {YONALISHLAR.filter((y) => jami.some((j) => j.yonalish === y)).map((y) => (
        <div key={y}><b>{t(YONALISH_NOMI[y])}</b>
          {jami.filter((j) => j.yonalish === y).map((j) => (
            <div key={j.holat} className="flex flex-wrap justify-between gap-x-3 border-t border-border/40 py-1" data-testid={`jami-${y}-${j.holat}`}>
              <span>{t(holatNomi(j.holat, y))} · {j.soni}</span>
              {summa && <span className="text-right">{jamiMatnlari(j.talab).length === 0 ? <span className="text-text-mute">{t('summa noma‘lum')}</span> : <>{jamiMatnlari(j.talab).map((x) => <b key={x} className="block tabular-nums">{x}</b>)}{j.talabNomalum > 0 && <span className="block text-[11.5px] text-warn">{t('yana {n} tasida summa noma‘lum', { n: j.talabNomalum })}</span>}</>}
                {jamiMatnlari(j.qabul).length > 0 && <span className="block text-[11.5px] text-text-mute">{t('tan olingan')}: {jamiMatnlari(j.qabul).join('; ')}{j.qabulNomalum > 0 && ` (${t('yana {n} tasida noma‘lum', { n: j.qabulNomalum })})`}</span>}</span>}
            </div>))}
        </div>))}
      {summa && <p className="m-0 text-[11.5px] text-text-mute sm:col-span-2">{t('Summalar qo‘lda kiritilganicha qo‘shilgan: QQS bilan va QQS siz alohida. Ular qarz, to‘lov va buxgalteriya hisobiga kirmaydi.')}</p>}
    </div>
  );
}

export function PretenziyaQatori({ q, summa, onOch, shartnomali = false }: { q: PretenziyaQator; summa: boolean; onOch: () => void; shartnomali?: boolean }) {
  return (
    <li><button type="button" onClick={onOch} className="min-h-[44px] w-full rounded-md border border-border px-3 py-2 text-left hover:border-accent/50" data-testid="pretenziya-qator">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="min-w-0 break-words">{t(MAVZU_NOMI[q.mavzu])} · {q.tomon}</b><span className="fz-chip">{t(YONALISH_NOMI[q.yonalish])}</span><span className="fz-chip">{t(holatNomi(q.holat, q.yonalish))}</span><MuddatBelgi q={q} /></span>
      <span className="mt-0.5 line-clamp-2 block break-words text-text-dim">{q.matn}</span>
      <span className="block text-[11.5px] text-text-mute">{[shartnomali && q.shartnomaRaqam ? `№ ${q.shartnomaRaqam}` : null, q.raqam && `${t('xat')} ${q.raqam}`, q.sana && sanaKorinish(q.sana), q.obyekt, q.masul, t('{n} ta dalil', { n: q.dalilSoni }),
        q.natija && t(NATIJA_NOMI[q.natija]), summa ? (q.talab == null ? t('summa noma‘lum') : summaMatni(q.talab, q.talabQqs)) : null].filter(Boolean).join(' · ')}</span>
    </button></li>
  );
}

type BolimProps = Parameters<typeof PretenziyaBolimi>[0];
export function ShartnomaPretenziya(p: BolimProps) {
  if (usePretenziyaOqiy()) return <PretenziyaBolimi {...p} />;
  return p.ochiqId == null ? null : <p className="fz-note m-0 text-[12.5px]" data-testid="pretenziya-ruxsatsiz">{t('Pretenziyani shartnomani yuritadigan yoki moliya huquqi bor xodim ko‘radi.')}</p>;
}

function PretenziyaBolimi({ kompaniyaId, shartnomaId, bugun, ochiqId = null, onXat, onOzgardi }: {
  kompaniyaId: number; shartnomaId: number; bugun: string;
  /** Bildirishnoma yoki muddat ro'yxatidan: shu qayd darhol ochiladi. */
  ochiqId?: number | null; onXat?: (x: PretenziyaXat) => void;
  /** Holat yoki muddat o'zgardi: sahifadagi muddatlar ro'yxati yangilansin. */
  onOzgardi?: () => void;
}) {
  const [ochildi, setOchildi] = useState(ochiqId != null);
  const [r, setR] = useState<PretenziyaNatija<PretenziyaRoyxat> | null>(null);
  const [tanlangan, setTanlangan] = useState<number | null>(ochiqId);
  const [yangi, setYangi] = useState<PretenziyaManba | null>(null);
  const [band, setBand] = useState(false);
  const navbat = useRef(0);
  const quti = useRef<HTMLDetailsElement>(null);
  const op = useAmalId();
  const yukla = useCallback(async () => {
    const men = ++navbat.current;
    const x = await pretenziyalarOl(kompaniyaId, shartnomaId);
    if (navbat.current === men) setR(x);
  }, [kompaniyaId, shartnomaId]);
  useEffect(() => { if (ochiqId != null) quti.current?.scrollIntoView?.({ block: 'start' }); }, [ochiqId]);
  useEffect(() => { if (!ochildi) return undefined; setR(null); void yukla(); return () => { navbat.current += 1; }; }, [ochildi, yukla]);

  const yangiOch = async () => {
    setBand(true); const x = await pretenziyaManbaOl(kompaniyaId, { shartnomaId }); setBand(false);
    if (!x.ok) { toast(xatoMatni(x), 'danger'); return; }
    if (!x.data.shartnomalar.length) { toast(xatoMatni({ code: 'SHARTNOMA_NOT_FOUND' }), 'danger'); return; }
    if (x.data.shartnomalar[0].bekor) { toast(xatoMatni({ code: 'SHARTNOMA_BEKOR' }), 'warn'); return; }
    if (!qarshiTomonlar(x.data.shartnomalar[0]).length) { toast(t('Shartnomada qarshi tomon yozilmagan: avval pastdagi «Tomonlar» ga qo‘shing.'), 'warn'); return; }
    setTanlangan(null); setYangi(x.data);
  };
  const d = r?.ok ? r.data : null;
  const kechikkan = d?.qatorlar.filter((q) => q.kechikkan).length ?? 0;

  return (
    <details ref={quti} open={ochildi} onToggle={(e) => setOchildi((e.currentTarget as HTMLDetailsElement).open)} className="fz-panel text-[12.5px]" data-testid="shartnoma-pretenziya">
      <summary className="min-h-[44px] cursor-pointer py-2 text-[13px] font-semibold"><Scale size={14} className="mr-1.5 inline text-text-mute" aria-hidden />{t('Pretenziyalar (da‘volar)')}{d && ` · ${d.soni}`}{kechikkan > 0 && <span className="fz-chip fz-chip--danger ml-2">{t('{n} ta muddati o‘tgan', { n: kechikkan })}</span>}</summary>
      {ochildi && (
        <div className="flex flex-col gap-3">
          {!r && <div className="skel h-24 rounded-md" aria-busy="true" />}
          {r && !r.ok && <p role="alert" className="m-0 text-text-dim">{xatoMatni(r)}</p>}
          {d && <>
            {d.jami.length > 0 && <Jami jami={d.jami} summa={d.summaKorinadi} />}
            {d.yozish && !yangi && <button type="button" className={`${tugma} self-start fz-btn--primary`} disabled={band} onClick={() => void yangiOch()}>{t('Pretenziya qo‘shish')}</button>}
            {yangi && <PretenziyaForma shartnoma={yangi.shartnomalar[0]} manba={yangi} bosh={{ ...BOSH_SHAKL, tomonNom: yagonaQarshi(yangi.shartnomalar[0])?.nom ?? '' }} joriy={null} bugun={bugun} band={band} onYop={() => setYangi(null)}
              onSaqla={(f, rol) => { const yuk = { shartnomaId, malumot: shaklYuk(f, rol, null) }; setBand(true); void pretenziyaYarat({ kompaniyaId, ...yuk, operationId: op(yuk) }).then((x) => { setBand(false);
                if (!x.ok) { toast(xatoMatni(x), 'danger'); return; }
                op.tozala(); toast(t('Pretenziya saqlandi'), 'ok'); setYangi(null); setTanlangan(x.id ?? null); void yukla(); onOzgardi?.(); }); }} />}
            {tanlangan != null && <PretenziyaKarta key={tanlangan} kompaniyaId={kompaniyaId} id={tanlangan} bugun={bugun} onOzgardi={() => { void yukla(); onOzgardi?.(); }} onYop={() => setTanlangan(null)} onXat={onXat} />}
            {d.yopiqSoni > 0 && <p className="fz-note fz-note--info m-0" data-testid="pretenziya-yopiq">{t('Yana {n} ta pretenziya sizga biriktirilmagan obyektlarda: ro‘yxat va jamiga kirmagan.', { n: d.yopiqSoni })}</p>}
            {d.qatorlar.length === 0 ? d.yopiqSoni > 0 ? null : <p className="m-0 text-text-mute">{t('Bu shartnoma bo‘yicha pretenziya yozilmagan.')}</p>
              : <ul className="m-0 flex list-none flex-col gap-2 p-0">{d.qatorlar.filter((q) => q.id !== tanlangan).map((q) => <PretenziyaQatori key={q.id} q={q} summa={d.summaKorinadi} onOch={() => { setYangi(null); setTanlangan(q.id); }} />)}</ul>}
            {d.kesilgan && <p className="m-0 text-warn">{t('Oxirgi {n} tasi ko‘rsatildi, jami {jami} ta.', { n: d.qatorlar.length, jami: d.soni })}</p>}
          </>}
        </div>)}
    </details>
  );
}
