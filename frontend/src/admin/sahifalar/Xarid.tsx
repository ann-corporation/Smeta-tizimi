import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, PackageCheck, Plus, RefreshCw, ShoppingCart, Wallet, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { sbT2ObyektlarOlKomp, type T2Obyekt } from '../../api/supabase';
import {
  materialSora, navbatJami, xaridBekor, xaridKeldi, xaridNavbatOl, xaridOldim, xaridTolandi, zayavkaTasdiq,
  type MenikiQator, type SotibQator, type TasdiqQator, type XaridNavbat, type XaridQator, type YozNatija,
} from '../../api/t2-xarid';

/**
 * Xarid (egasi 2026-12-13: «Bugalterda ham, oddiy ishchida ham Telegram bor va ikkalasining ishi bitadi — platforma ham shunday sodda bo'lsin»).
 * Bitta sahifa, har kim faqat o'z navbatini ko'radi; har qatorda bitta asosiy tugma:
 *   Material kerak -> Tasdiqlash -> Sotib oldim -> Keldi -> To'landi.
 * Kim nimani ko'rishi serverdagi ruxsatdan (imkon), tekshiruvlar ham serverda. Narx QQS siz; noma'lum narx — «—» (0 emas).
 */
const fmt = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '—' : x.toLocaleString('ru-RU', { maximumFractionDigits: 3 }));
const pul = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '—' : Math.round(x).toLocaleString('ru-RU'));
const sanaKor = (s: string | null | undefined) => (s ? s.slice(0, 10).split('-').reverse().join('.') : '');
const sonOl = (s: string): number | null => { const v = Number(String(s).replace(/\s/g, '').replace(',', '.')); return s.trim() !== '' && Number.isFinite(v) ? v : null; };

/** So'rov holati — oddiy so'z bilan (mening so'rovlarim uchun). */
const HOLAT_MATN: Readonly<Record<string, string>> = {
  draft: 'Qoralama', submitted: 'Tasdiq kutilmoqda', approved: 'Tasdiqlandi, sotib olinadi', procurement: 'Sotib olinmoqda',
  ordered: 'Sotib olindi, kelishi kutilmoqda', partially_delivered: 'Qisman keldi', delivered: 'Keldi', closed: 'Yopildi', cancelled: 'Rad etildi',
};

type YozFn = { (): Promise<YozNatija> };
type Bajar = { (fn: YozFn, ok: string): Promise<boolean> };

function natijaXabar(r: YozNatija, ok: string): boolean {
  if (r.ok) { toast(t(ok), 'ok'); return true; }
  toast(t(r.xato), 'warn');
  return false;
}

export default function Xarid() {
  const { joriy } = useKompaniya();
  const kid = joriy?.id ?? null;
  const [n, setN] = useState<XaridNavbat | null | undefined>(undefined);
  const [xato, setXato] = useState<{ code?: string; matn: string } | null>(null);
  const [band, setBand] = useState(false);
  const [yangi, setYangi] = useState(false);

  const yukla = useCallback(async () => {
    if (kid == null) return;
    const r = await xaridNavbatOl(kid);
    if (r.ok) { setN(r.natija); setXato(null); } else { setN(null); setXato({ code: r.code, matn: r.error }); }
  }, [kid]);
  useEffect(() => { setN(undefined); void yukla(); }, [yukla]);

  const bajar: Bajar = async (fn, ok) => {
    setBand(true);
    try { const r = await fn(); const b = natijaXabar(r, ok); if (b) await yukla(); return b; }
    finally { setBand(false); }
  };

  if (kid == null) return <div className="p-4 text-[13px] text-text-dim">{t('Avval kompaniyani tanlang.')}</div>;

  const jami = n ? navbatJami(n) : 0;
  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col gap-3 overflow-y-auto p-3 text-[13px]" data-testid="xarid-sahifa">
      <header className="flex items-center gap-2">
        <ShoppingCart className="h-5 w-5" />
        <h2 className="flex-1 text-[17px] font-semibold">{t('Xarid')}</h2>
        {n?.imkon.sorov && !yangi && (
          <button type="button" className="fz-btn fz-btn--primary" onClick={() => setYangi(true)} data-testid="material-kerak"><Plus />{t('Material kerak')}</button>
        )}
        <button type="button" className="fz-btn fz-btn--ghost" onClick={() => void yukla()} aria-label={t('Yangilash')}><RefreshCw /></button>
      </header>

      {n === undefined && <p className="text-text-dim">{t('Yuklanmoqda…')}</p>}
      {n === null && xato && (
        <section className={`fz-note ${xato.code === 'XARID_YOQILMAGAN' ? 'fz-note--info' : 'fz-note--warn'}`}>{t(xato.matn)}</section>
      )}

      {n && yangi && <MaterialForma kompaniyaId={kid} usta={!n.imkon.xarid} band={band} bajar={bajar} onYop={() => setYangi(false)} />}

      {n && (
        <>
          <p className="text-text-dim" data-testid="xarid-jami">
            {jami > 0 ? t('Sizdan kutilmoqda: {n} ta', { n: jami }) : t('Hozir sizdan hech narsa kutilmayapti.')}
          </p>
          {n.imkon.tasdiq && n.tasdiqlash.length > 0 && (
            <Bolim nom={t('Tasdiqlash')} soni={n.jami.tasdiqlash}>
              {n.tasdiqlash.map((z) => <TasdiqKarta key={z.id} z={z} kompaniyaId={kid} band={band} bajar={bajar} />)}
            </Bolim>
          )}
          {n.imkon.xarid && n.sotib_olish.length > 0 && (
            <Bolim nom={t('Sotib olish')} soni={n.jami.sotib_olish}>
              {n.sotib_olish.map((z) => <SotibKarta key={z.id} z={z} kompaniyaId={kid} band={band} bajar={bajar} />)}
            </Bolim>
          )}
          {n.imkon.qabul && n.kelishi.length > 0 && (
            <Bolim nom={t('Kelishi kutilmoqda')} soni={n.jami.kelishi}>
              {n.kelishi.map((x) => <KeldiKarta key={x.id} x={x} kompaniyaId={kid} bekorQila={n.imkon.xarid} band={band} bajar={bajar} />)}
            </Bolim>
          )}
          {n.imkon.tolov && n.tolash.length > 0 && (
            <Bolim nom={t('To‘lash')} soni={n.jami.tolash}>
              <TolashJami qatorlar={n.tolash} />
              {n.tolash.map((x) => <TolashKarta key={x.id} x={x} kompaniyaId={kid} band={band} bajar={bajar} />)}
            </Bolim>
          )}
          {n.meniki.length > 0 && (
            <Bolim nom={t('Mening so‘rovlarim')} soni={n.jami.meniki}>
              {n.meniki.map((z) => <MenikiKarta key={z.id} z={z} />)}
            </Bolim>
          )}
          {!n.imkon.sorov && !n.imkon.tasdiq && !n.imkon.xarid && !n.imkon.qabul && !n.imkon.tolov && (
            <section className="fz-note fz-note--info">{t('Sizning rolingizda xarid bo‘yicha ish yo‘q. Kerak bo‘lsa rahbar ruxsat beradi.')}</section>
          )}
        </>
      )}
    </div>
  );
}

function Bolim({ nom, soni, children }: { nom: string; soni: number; children: ReactNode }) {
  return (
    <section className="space-y-2" aria-label={nom}>
      <div className="flex items-baseline gap-2 font-medium"><span>{nom}</span><span className="text-text-dim">{soni}</span></div>
      {children}
    </section>
  );
}

function Qator({ z, tepa }: { z: { obyekt: string | null; nomi: string; miqdor: number; birligi: string | null; kerak_sana?: string | null; izoh?: string | null }; tepa?: ReactNode }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="font-medium">{z.nomi} <span className="font-normal">{fmt(z.miqdor)} {z.birligi ?? ''}</span></div>
      <div className="text-[12px] text-text-dim">
        {z.obyekt ?? '—'}{z.kerak_sana ? ' · ' + t('kerak: {d}', { d: sanaKor(z.kerak_sana) }) : ''}{tepa}
      </div>
      {z.izoh && <div className="text-[12px] text-text-dim">{z.izoh}</div>}
    </div>
  );
}

function MaterialForma({ kompaniyaId, usta, band, bajar, onYop }: { kompaniyaId: number; usta: boolean; band: boolean; bajar: Bajar; onYop: () => void }) {
  const [obyektlar, setObyektlar] = useState<T2Obyekt[]>([]);
  const [obyekt, setObyekt] = useState('');
  const [nomi, setNomi] = useState('');
  const [miqdor, setMiqdor] = useState('');
  const [birligi, setBirligi] = useState('');
  const [sana, setSana] = useState('');
  const [izoh, setIzoh] = useState('');
  useEffect(() => {
    let faol = true;
    void sbT2ObyektlarOlKomp(kompaniyaId).then((r) => {
      if (!faol) return;
      const q = r.qatorlar ?? [];
      setObyektlar(q);
      if (q.length === 1) setObyekt(String(q[0].id));
    });
    return () => { faol = false; };
  }, [kompaniyaId]);
  const m = sonOl(miqdor);
  const tayyor = !!obyekt && nomi.trim() !== '' && m != null && m > 0;
  const yubor = async () => {
    if (!tayyor || m == null) return;
    const ok = await bajar(() => materialSora({ kompaniyaId, obyektId: Number(obyekt), nomi: nomi.trim(), miqdor: m, birligi: birligi.trim() || null,
      kerakSana: sana || null, izoh: izoh.trim() || null, usta }), 'So‘rov yuborildi.');
    if (ok) onYop();
  };
  return (
    <section className="fz-card space-y-2 p-3" aria-label={t('Material kerak')} data-testid="material-forma">
      <div className="font-medium">{t('Qanday material kerak?')}</div>
      <select className="fz-input w-full" value={obyekt} onChange={(e) => setObyekt(e.target.value)} aria-label={t('Obyekt')}>
        <option value="">{t('Obyektni tanlang')}</option>
        {obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
      </select>
      <input className="fz-input w-full" value={nomi} onChange={(e) => setNomi(e.target.value)} placeholder={t('Material nomi (masalan: sement M400)')} aria-label={t('Material nomi')} />
      <div className="flex gap-2">
        <input className="fz-input w-32" inputMode="decimal" value={miqdor} onChange={(e) => setMiqdor(e.target.value)} placeholder={t('Miqdor')} aria-label={t('Miqdor')} />
        <input className="fz-input w-24" value={birligi} onChange={(e) => setBirligi(e.target.value)} placeholder={t('Birlik')} aria-label={t('Birlik')} />
        <input className="fz-input w-40" type="date" value={sana} onChange={(e) => setSana(e.target.value)} aria-label={t('Qachon kerak')} />
      </div>
      <input className="fz-input w-full" value={izoh} onChange={(e) => setIzoh(e.target.value)} placeholder={t('Izoh (ixtiyoriy)')} aria-label={t('Izoh')} />
      <div className="flex justify-end gap-2">
        <button type="button" className="fz-btn fz-btn--ghost" onClick={onYop}>{t('Bekor')}</button>
        <button type="button" className="fz-btn fz-btn--primary" disabled={!tayyor || band} onClick={() => void yubor()}>{t('Yuborish')}</button>
      </div>
    </section>
  );
}

function TasdiqKarta({ z, kompaniyaId, band, bajar }: { z: TasdiqQator; kompaniyaId: number; band: boolean; bajar: Bajar }) {
  const rad = async () => {
    const sabab = await matnSora({ matn: t('Nega rad etiladi?'), majburiy: true });
    if (sabab) await bajar(() => zayavkaTasdiq({ kompaniyaId, zayavkaId: z.id, qaror: 'rad', izoh: sabab }), 'Rad etildi.');
  };
  return (
    <div className="fz-card flex items-center gap-2 p-3" data-testid="tasdiq-karta">
      <Qator z={z} />
      <button type="button" className="fz-btn fz-btn--ghost" disabled={band} onClick={() => void rad()} aria-label={t('Rad etish')}><X /></button>
      <button type="button" className="fz-btn fz-btn--primary" disabled={band}
        onClick={() => void bajar(() => zayavkaTasdiq({ kompaniyaId, zayavkaId: z.id, qaror: 'tasdiq' }), 'Tasdiqlandi.')}><Check />{t('Tasdiqlash')}</button>
    </div>
  );
}

function SotibKarta({ z, kompaniyaId, band, bajar }: { z: SotibQator; kompaniyaId: number; band: boolean; bajar: Bajar }) {
  const [ochiq, setOchiq] = useState(false);
  const [miqdor, setMiqdor] = useState(String(z.qolgan));
  const [narx, setNarx] = useState('');
  const [qqs, setQqs] = useState('');
  const [kimdan, setKimdan] = useState('');
  const [birligi, setBirligi] = useState('');
  const m = sonOl(miqdor);
  const nx = sonOl(narx);
  const q = sonOl(qqs);
  const birlikKerak = !z.birligi;
  const tayyor = m != null && m > 0 && m <= z.qolgan && kimdan.trim() !== '' && (narx.trim() === '' || (nx != null && nx >= 0))
    && (qqs.trim() === '' || (q != null && q >= 0 && q <= 100)) && (!birlikKerak || birligi.trim() !== '');
  const summa = m != null && nx != null ? m * nx : null;
  const yubor = async () => {
    if (!tayyor || m == null) return;
    const ok = await bajar(() => xaridOldim({ kompaniyaId, zayavkaId: z.id, miqdor: m, narx: nx, qqsFoiz: q, yetkazuvchi: kimdan.trim(), birligi: birlikKerak ? birligi.trim() : null }), 'Sotib olindi deb yozildi.');
    if (ok) setOchiq(false);
  };
  const qisman = z.qolgan < z.miqdor;
  return (
    <div className="fz-card space-y-2 p-3" data-testid="sotib-karta">
      <div className="flex items-center gap-2">
        <Qator z={z} tepa={qisman ? ' · ' + t('qoldi: {n}', { n: fmt(z.qolgan) }) : null} />
        {!ochiq && <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => setOchiq(true)}><ShoppingCart />{t('Sotib oldim')}</button>}
      </div>
      {ochiq && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <input className="fz-input w-28" inputMode="decimal" value={miqdor} onChange={(e) => setMiqdor(e.target.value)} aria-label={t('Qancha olindi')} placeholder={t('Miqdor')} />
            {birlikKerak && <input className="fz-input w-20" value={birligi} onChange={(e) => setBirligi(e.target.value)} aria-label={t('Birlik')} placeholder={t('Birlik')} />}
            <MoneyInput className="fz-input w-36" inputMode="decimal" value={narx} onValueChange={setNarx} aria-label={t('Narxi (QQS siz, 1 birlik)')} placeholder={t('Narxi, QQS siz')} />
            <input className="fz-input w-24" inputMode="decimal" value={qqs} onChange={(e) => setQqs(e.target.value)} aria-label={t('QQS foizi')} placeholder={t('QQS %')} />
          </div>
          <input className="fz-input w-full" value={kimdan} onChange={(e) => setKimdan(e.target.value)} aria-label={t('Kimdan olindi')} placeholder={t('Kimdan olindi (do‘kon yoki firma)')} />
          {summa != null && <div className="text-text-dim">{t('Jami: {s} so‘m (QQS siz)', { s: pul(summa) })}</div>}
          {m != null && m > z.qolgan && <div className="text-[12px] text-danger">{t('So‘ralganidan ko‘p sotib olib bo‘lmaydi.')}</div>}
          <div className="flex justify-end gap-2">
            <button type="button" className="fz-btn fz-btn--ghost" onClick={() => setOchiq(false)}>{t('Bekor')}</button>
            <button type="button" className="fz-btn fz-btn--primary" disabled={!tayyor || band} onClick={() => void yubor()}>{t('Saqlash')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function KeldiKarta({ x, kompaniyaId, bekorQila, band, bajar }: { x: XaridQator; kompaniyaId: number; bekorQila: boolean; band: boolean; bajar: Bajar }) {
  const [ochiq, setOchiq] = useState(false);
  const [miqdor, setMiqdor] = useState(String(x.miqdor));
  const m = sonOl(miqdor);
  const bekor = async () => {
    const sabab = await matnSora({ matn: t('Nega bekor qilinadi?'), majburiy: true });
    if (sabab) await bajar(() => xaridBekor({ kompaniyaId, xaridId: x.id, sabab }), 'Xarid bekor qilindi.');
  };
  const yubor = async () => {
    if (m == null || m <= 0) return;
    const ok = await bajar(() => xaridKeldi({ kompaniyaId, xaridId: x.id, miqdor: m }), 'Omborga kirim yozildi.');
    if (ok) setOchiq(false);
  };
  return (
    <div className="fz-card space-y-2 p-3" data-testid="keldi-karta">
      <div className="flex items-center gap-2">
        <Qator z={x} tepa={' · ' + t('kimdan: {k}', { k: x.yetkazuvchi })} />
        {bekorQila && !ochiq && <button type="button" className="fz-btn fz-btn--ghost" disabled={band} onClick={() => void bekor()} aria-label={t('Xaridni bekor qilish')}><X /></button>}
        {!ochiq && <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => setOchiq(true)}><PackageCheck />{t('Keldi')}</button>}
      </div>
      {ochiq && (
        <div className="flex items-center gap-2">
          <span className="flex-1 text-text-dim">{t('Haqiqatda qancha keldi?')}</span>
          <input className="fz-input w-28" inputMode="decimal" value={miqdor} onChange={(e) => setMiqdor(e.target.value)} aria-label={t('Kelgan miqdor')} />
          <span>{x.birligi}</span>
          <button type="button" className="fz-btn fz-btn--ghost" onClick={() => setOchiq(false)}>{t('Bekor')}</button>
          <button type="button" className="fz-btn fz-btn--primary" disabled={m == null || m <= 0 || band} onClick={() => void yubor()}>{t('Tasdiqlash')}</button>
        </div>
      )}
      {ochiq && m != null && m !== x.miqdor && m > 0 && <div className="text-[12px] text-text-dim">{t('Farq yoziladi: {f}', { f: fmt(m - x.miqdor) })}</div>}
    </div>
  );
}

function TolashJami({ qatorlar }: { qatorlar: XaridQator[] }) {
  const { jami, noma } = useMemo(() => qatorlar.reduce((a, x) => (x.summa == null ? { ...a, noma: a.noma + 1 } : { ...a, jami: a.jami + x.summa }), { jami: 0, noma: 0 }), [qatorlar]);
  return (
    <div className="text-text-dim">
      {t('To‘lanmagan: {s} so‘m (QQS siz)', { s: pul(jami) })}{noma > 0 ? ' · ' + t('{n} tasining narxi yozilmagan', { n: noma }) : ''}
    </div>
  );
}

function TolashKarta({ x, kompaniyaId, band, bajar }: { x: XaridQator; kompaniyaId: number; band: boolean; bajar: Bajar }) {
  const qqsBilan = x.summa != null && x.qqs_foiz != null ? x.summa * (1 + x.qqs_foiz / 100) : null;
  return (
    <div className="fz-card flex items-center gap-2 p-3" data-testid="tolash-karta">
      <div className="min-w-0 flex-1">
        <div className="font-medium">{x.yetkazuvchi} <span className="font-normal">{t('{s} so‘m', { s: pul(x.summa) })}</span></div>
        <div className="text-[12px] text-text-dim">
          {x.nomi} {fmt(x.miqdor)} {x.birligi} · {x.obyekt ?? '—'}
          {x.narx != null ? ' · ' + t('narxi {n}, QQS siz', { n: pul(x.narx) }) : ' · ' + t('narx yozilmagan')}
          {qqsBilan != null ? ' · ' + t('QQS bilan {s}', { s: pul(qqsBilan) }) : ''}
          {x.holat === 'olindi' ? ' · ' + t('hali kelmagan') : ''}
        </div>
      </div>
      <button type="button" className="fz-btn fz-btn--primary" disabled={band}
        onClick={() => void bajar(() => xaridTolandi({ kompaniyaId, xaridId: x.id }), 'To‘landi deb belgilandi.')}><Wallet />{t('To‘landi')}</button>
    </div>
  );
}

function MenikiKarta({ z }: { z: MenikiQator }) {
  const holat = HOLAT_MATN[z.holat] ?? z.holat;
  const yetdi = z.yetkazildi != null && z.yetkazildi > 0 && z.holat !== 'delivered' ? ' · ' + t('keldi: {n}', { n: fmt(z.yetkazildi) }) : '';
  return (
    <div className="fz-card flex items-center gap-2 p-3" data-testid="meniki-karta">
      <Qator z={z} tepa={yetdi} />
      <span className={`fz-stamp ${z.holat === 'delivered' ? 'fz-stamp--ok' : z.holat === 'cancelled' ? 'fz-stamp--danger' : 'fz-stamp--warn'}`}>{t(holat)}</span>
    </div>
  );
}
