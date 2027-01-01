/**
 * «Mashina ishi»: ijara aktlari va reyslar obyekt tannarxiga kirganmi, kirmagani qancha, va buxgalter uni shu yerdan yozadi (docs/REAL_TANNARX.md).
 * Hisob serverda (20270304110000). Shubhali hujjat (ikki marta sanalishi mumkin) sababi ko'rsatilib, alohida tasdiq bilan yoziladi.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { t } from '../../i18n/til';
import { hajmMatni } from '../../lib/format-yagona';
import type { IerarxiyaManba } from '../../lib/obyekt-ierarxiya';
import { mashinaXarajatYoz, useMashinaTannarx } from '../../api/t2-mashina-tannarx';
import { mashinaXulosa, mashinaYigma, shubhaMatni, turMatni, yetishmaydiMatni, yozsaBoladi, type MashinaHujjat, type MashinaXom } from '../../lib/real-tannarx/mashina';
import { som } from '../../lib/real-tannarx/xulosa';
import { oyNomi, sana } from '../taminot-nazorat/matn';
import { KorinishHolati } from '../pul-va-zarar/Holat';
import { Xulosa } from '../nazorat-2/Umumiy';
import { toast } from '../../umumiy/ui/Toast';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { pulXarajatBekor } from '../../api/t2-pul-tahlil';
import { Blok, Daraxt, Pul, Qator, Royxat } from './Qismlar';

const TARIF = (b: string | null) => ({ soat: t('soat'), smena: t('smena'), kun: t('kun'), km: t('km') } as Record<string, string>)[b ?? ''] ?? '';
const hujjatIzohi = (h: MashinaHujjat) => [turMatni(h), h.tur === 'ijara' || h.tur === 'ijara_kun' ? oyNomi(h.oy.slice(0, 7)) : sana(h.sana), h.raqam, h.egasi && !h.oz ? h.egasi : null,
  h.miqdor != null ? `${hajmMatni(h.miqdor)} ${TARIF(h.birlik)}` : h.soat != null ? `${hajmMatni(h.soat)} ${t('soat')}` : null, h.narx != null ? `${som(h.narx)} / ${TARIF(h.birlik)}` : null].filter(Boolean).join(' · ');

/** Bitta hujjat: yozish tugmasi; shubha bo'lsa avval sabablari, keyin ikkinchi tasdiq. */
function HujjatQatori({ h, yozish, kid, onYozildi }: { h: MashinaHujjat; yozish: boolean; kid: number; onYozildi: () => void }) {
  const [shubha, setShubha] = useState<string[] | null>(null), [band, setBand] = useState(false);
  const kodlar = shubha ?? h.shubha, soraladi = shubha != null;
  const yoz = async () => {
    if (!soraladi && kodlar.length > 0) { setShubha(kodlar); return; }
    setBand(true); const r = await mashinaXarajatYoz(kid, h, kodlar); setBand(false);
    if (r.ok) { setShubha(null); toast(t('Obyekt xarajatiga yozildi'), 'ok'); onYozildi(); return; }
    if (r.code === 'SHUBHA' && r.shubha?.length) { setShubha(r.shubha); return; }
    toast(t(r.error), 'danger');
  };
  const bekor = async () => {
    if (!(await tasdiqSora({ matn: t('Shu hujjat obyekt xarajatidan olib tashlansinmi? Hujjatning o‘zi qoladi.'), xavfli: true }))) return;
    setBand(true); const r = await pulXarajatBekor({ kompaniyaId: kid, id: h.xarajat_id as number }); setBand(false);
    if (!r.ok) { toast(t(r.error || 'Bekor qilib bo‘lmadi'), 'danger'); return; }
    toast(t('Xarajatdan olib tashlandi'), 'ok'); onYozildi();
  };
  return <li>
    <Qator nom={h.nom ?? turMatni(h)} izoh={hujjatIzohi(h)} asosiy={<Pul v={h.summa} />} />
    {kodlar.length > 0 && <ul className="m-0 mb-2 list-none p-0 text-[12.5px] text-text-dim" data-testid="shubha">{kodlar.map((k) => <li key={k}>{shubhaMatni(k)}{k === 'TOLIQ_EMAS' && h.yetishmaydi.length > 0 && `: ${h.yetishmaydi.map(yetishmaydiMatni).join(', ')}`}</li>)}</ul>}
    {yozsaBoladi(h) && yozish && <div className="mb-2 flex flex-wrap gap-2">
      <button type="button" className={`fz-btn min-h-[40px] ${soraladi ? 'fz-btn--primary' : ''}`} disabled={band} onClick={() => void yoz()}>{soraladi ? t('Tekshirdim, baribir yozish') : t('Xarajatga yozish')}</button>
      {soraladi && <button type="button" className="fz-btn min-h-[40px]" disabled={band} onClick={() => setShubha(null)}>{t('Bekor')}</button>}
    </div>}
    {h.holat === 'yozilgan' && h.xarajat_id != null && yozish && <button type="button" className="fz-btn mb-2 min-h-[40px]" disabled={band} onClick={() => void bekor()}>{t('Xarajatdan olib tashlash')}</button>}
    {h.holat === 'yozilmagan' && h.tur === 'yuk' && <a className="fz-btn mb-2 inline-flex min-h-[40px] items-center" href="/admin/yuk-birjasi">{t('Yuk sahifasidan yoziladi')}</a>}
  </li>;
}

const GURUHLAR: { holat: MashinaHujjat['holat']; nom: () => string; izoh: () => string }[] = [
  { holat: 'yozilmagan', nom: () => t('Tasdiqlangan, xarajatga yozilmagan'), izoh: () => t('Bu summa hali obyekt tannarxiga kirmagan') },
  { holat: 'tasdiqlanmagan', nom: () => t('Akti hali qabul qilinmagan'), izoh: () => t('Akt qabul qilingach xarajatga yozish mumkin bo‘ladi') },
  { holat: 'aktsiz', nom: () => t('Soati imzolangan, akti tuzilmagan'), izoh: () => t('Summa oylik ijara akti tuzilgach ma’lum bo‘ladi') },
  { holat: 'narxsiz', nom: () => t('Summasi noma’lum'), izoh: () => t('Stavka yoki narx kiritilmagan, hisobga qo‘shilmaydi') },
  { holat: 'yozilgan', nom: () => t('Xarajatga yozilgan'), izoh: () => t('Bu summa obyekt tannarxi ichida') },
];

export function MashinaObyektTanasi({ d, kid, onYozildi }: { d: MashinaXom; kid: number; onYozildi: () => void }) {
  const y = mashinaYigma(d.obyektlar), gap = mashinaXulosa(y), hs = d.hujjatlar ?? [], qolda = d.qolda ?? [];
  return <>
    <Xulosa testId="mashina-xulosa" bosh={gap.bosh} ikkinchi={gap.ikkinchi} izohlar={gap.izohlar} birinchi={null} />
    {GURUHLAR.map((g) => { const xs = hs.filter((h) => h.holat === g.holat); return xs.length > 0 && <Blok key={g.holat} nom={g.nom()} izoh={g.izoh()} testId={`mashina-${g.holat}`}><Royxat>{xs.map((h) => <HujjatQatori key={`${h.tur}|${h.id}|${h.oy}`} h={h} yozish={d.yozish} kid={kid} onYozildi={onYozildi} />)}</Royxat></Blok>; })}
    {qolda.length > 0 && <Blok nom={t('Qo‘lda yozilgan mashina xarajati')} izoh={t('Akt yoki reysga bog‘lanmagan, tannarx ichida')} testId="mashina-qolda"><Royxat>{qolda.map((x) => <li key={x.id}><Qator nom={x.izoh || x.hujjat_ref || t('Izohsiz')} izoh={[sana(x.sana), x.izoh ? x.hujjat_ref : null].filter(Boolean).join(' · ')} asosiy={<Pul v={x.summa} />} /></li>)}</Royxat></Blok>}
    {(d.smeta_mash != null || d.f2_mash != null) && <Blok nom={t('Smetadagi mashina bilan taqqoslash')} izoh={t('Smeta va F-2 summasi tannarxga qo‘shilmaydi, faqat yonma-yon turadi')} testId="mashina-smeta"><Royxat>
      <li><Qator nom={t('Smetada mashina')} asosiy={<Pul v={d.smeta_mash} />} /></li><li><Qator nom={t('F-2 da yopilgan mashina')} asosiy={<Pul v={d.f2_mash} />} /></li></Royxat></Blok>}
    <p className="text-[12.5px] text-text-mute">{t('Hamma summa QQS siz.')}</p>
  </>;
}

export function MashinaKompaniyaTanasi({ d, manba, onTanla }: { d: MashinaXom; manba: IerarxiyaManba | null; onTanla: (id: number) => void }) {
  const gap = mashinaXulosa(mashinaYigma(d.obyektlar));
  return <>
    <Xulosa testId="mashina-xulosa" bosh={gap.bosh} ikkinchi={gap.ikkinchi} izohlar={gap.izohlar} birinchi={null} />
    {d.obyektlar.length > 0 && <Daraxt testId="mashina-daraxt" xs={d.obyektlar.map((o) => ({ ...o, id: o.obyekt_id }))} manba={manba} onTanla={onTanla} raqam={(xs) => { const y = mashinaYigma(xs), ichida = y.yozilgan == null && y.qolda == null ? null : (y.yozilgan ?? 0) + (y.qolda ?? 0);
      return { asosiy: ichida == null ? <span className="font-normal text-text-mute">{t('yozilmagan')}</span> : <Pul v={ichida} />, ost: y.yozilmaganSoni > 0 ? <span className="text-danger">{t('yozilmagan')}: <Pul v={y.yozilmagan} /></span> : null,
        izoh: [y.tasdiqlanmagan > 0 ? t('qabul qilinmagan akt: {n}', { n: y.tasdiqlanmagan }) : null, y.aktsiz > 0 ? t('akti tuzilmagan oy: {n}', { n: y.aktsiz }) : null, y.narxsiz > 0 ? t('summasi noma’lum: {n}', { n: y.narxsiz }) : null].filter(Boolean).join(' · ') || null }; }} />}
  </>;
}

export function MashinaBolimi({ kid, oid, manba, onTanla }: { kid: number; oid: number | null; manba: IerarxiyaManba | null; onTanla: (id: number) => void }) {
  const q = useMashinaTannarx(kid, oid), qc = useQueryClient();
  // Tannarx, foyda va zarar shu xarajatdan hisoblanadi: hammasi yangidan o'qiladi.
  const yozildi = () => { void qc.invalidateQueries({ predicate: (x) => ['mashina-tannarx-v1', 'pul-tannarx-v1', 'pul-tannarx-obyekt-v1', 'pul-zarar-v1', 'uch-foyda-v1'].includes(String(x.queryKey[0])) }); };
  if (!q.data) return <KorinishHolati kompaniyaYoq={false} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />;
  return oid == null ? <MashinaKompaniyaTanasi d={q.data} manba={manba} onTanla={onTanla} /> : <MashinaObyektTanasi d={q.data} kid={kid} onYozildi={yozildi} />;
}

/** «Aslida qancha turdi» ustidagi bitta gap: tannarxga kirmagan mashina ishi bor bo'lsa. O'qilmasa yoki hammasi joyida bo'lsa jim turadi: asosiy raqamga ta'sir qilmaydi. */
export function MashinaEslatma({ kid, oid, onOch }: { kid: number; oid: number | null; onOch: () => void }) {
  const q = useMashinaTannarx(kid, oid);
  const y = q.data ? mashinaYigma(q.data.obyektlar) : null;
  if (!y || y.yozilmaganSoni === 0) return null;
  return <div className="mb-3 flex flex-wrap items-center gap-2 text-[13.5px]" role="status" data-testid="mashina-eslatma">
    <span className="min-w-0 flex-1">{t('Bu yerga {pul} lik mashina ishi kirmagan: hujjati bor, xarajatga yozilmagan.', { pul: som(y.yozilmagan ?? 0) })}</span>
    <button type="button" className="fz-btn min-h-[40px]" onClick={onOch}>{t('Ko‘rish')}</button>
  </div>;
}
