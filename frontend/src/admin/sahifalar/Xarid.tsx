import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, MessageCircleQuestion, PackageCheck, Plus, RefreshCw, ShoppingCart, Wallet, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { sorovHavolasi } from '../../lib/bozor/havola';
import { t, raqamFormatla } from '../../i18n/til';
import { useChegara } from '../../components/ombor/OmborOgohlar';
import { narxSakrashi } from '../../lib/ombor-prixod/tekshiruv';
import { toast } from '../../umumiy/ui/Toast';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { sbOqi, sbT2ObyektlarOlKomp, type T2Obyekt } from '../../api/supabase';
import { t2ToliqOqi } from '../../api/t2-toliq-oqish';
import { usePTOWorkspace } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { boshObyekt, materialVariantlari, oxirgiObyektOl, oxirgiObyektSaqla, skladTanla, type HolatMat, type MaterialVariant, type ObyektManba } from '../../lib/xarid-avto';
import { sbSkladlarOl } from '../../api/t2-resurs';
import { useSahifaKontekst } from '../../lib/jarvis/useSahifaKontekst';
import { sahifaHolati } from '../../lib/jarvis/sahifa-kontekst';
import { HujjatdanToldirish } from '../../components/ombor/HujjatdanToldirish';
import { OmborHujjatTugma } from '../../components/ombor/OmborHujjatTugma';
import { TolanganXaridlar } from '../../components/ombor/TolanganXaridlar';
import { KelganXaridlar } from '../../components/ombor/KelganXaridlar';
import { XaridZanjir } from '../../components/ombor/XaridZanjir';
import { buyurtmaModeli, zayavkaModeli } from '../../lib/ombor-hujjat/model';
import { menikidanZayavka, sotibdanBuyurtma, tasdiqdanZayavka, xariddanBuyurtma } from '../../lib/ombor-hujjat/manba';
import { xaridTaklifOl, type XaridTaklif } from '../../lib/xarid-taklif';
import {
  materialSora, navbatJami, xaridBekor, xaridKeldi, xaridNavbatOl, xaridOldim, xaridTolandi, zayavkaTasdiq,
  type MenikiQator, type SotibQator, type TasdiqQator, type XaridNavbat, type XaridQator, type YozNatija,
} from '../../api/t2-xarid';
import { SOROV_HOLATI } from '../../lib/sorov-holati';
import { sbZayavkaHolatYoz, sbZayavkalarOl } from '../../api/t2-zayavka';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { GuruhliBandlar } from '../../umumiy/ui/GuruhliTbody';
import { nusxaBandi, useKontekstMenyu, type Band } from '../../umumiy/ui/KontekstMenyu';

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

  /* AI sahifa konteksti: faqat «material so'rovi formasi ochiq» filtri. Xarid navbati uchun AI o'quvchisi yo'q — son belgilanmaydi, noma'lum qoladi. */
  useSahifaKontekst(sahifaHolati({ kalit: 'xarid', kompaniyaId: kid, filtr: { forma_ochiq: yangi } }));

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
              <GuruhliBandlar kompaniyaId={kid} bandlar={n.tasdiqlash} obyektId={(z) => z.obyekt_id} band={(z) => <TasdiqKarta key={z.id} z={z} kompaniyaId={kid} band={band} bajar={bajar} />} />
            </Bolim>
          )}
          {n.imkon.xarid && n.sotib_olish.length > 0 && (
            <Bolim nom={t('Sotib olish')} soni={n.jami.sotib_olish}>
              <GuruhliBandlar kompaniyaId={kid} bandlar={n.sotib_olish} obyektId={(z) => z.obyekt_id} band={(z) => <SotibKarta key={z.id} z={z} kompaniyaId={kid} band={band} bajar={bajar} />} />
            </Bolim>
          )}
          {n.imkon.qabul && n.kelishi.length > 0 && (
            <Bolim nom={t('Kelishi kutilmoqda')} soni={n.jami.kelishi}>
              <GuruhliBandlar kompaniyaId={kid} bandlar={n.kelishi} obyektId={(x) => x.obyekt_id} band={(x) => <KeldiKarta key={x.id} x={x} kompaniyaId={kid} bekorQila={n.imkon.xarid} band={band} bajar={bajar} />} />
            </Bolim>
          )}
          {n.imkon.qabul && <KelganXaridlar kompaniyaId={kid} boglash={n.imkon.xarid} yangilash={n} onOzgardi={() => void yukla()} />}
          {n.imkon.tolov && n.tolash.length > 0 && (
            <Bolim nom={t('To‘lash')} soni={n.jami.tolash}>
              <TolashJami qatorlar={n.tolash} />
              {n.tolash.map((x) => <TolashKarta key={x.id} x={x} kompaniyaId={kid} band={band} bajar={bajar} />)}
            </Bolim>
          )}
          {n.imkon.tolov && <TolanganXaridlar kompaniyaId={kid} yangilash={n} onOzgardi={() => void yukla()} />}
          {n.meniki.length > 0 && (
            <Bolim nom={t('Mening so‘rovlarim')} soni={n.jami.meniki}>
              <GuruhliBandlar kompaniyaId={kid} bandlar={n.meniki} obyektId={(z) => z.obyekt_id} band={(z) => <MenikiKarta key={z.id} z={z} kompaniyaId={kid} boglash={n.imkon.xarid} xaridBor={[...n.kelishi, ...n.tolash].some((x) => x.zayavka_id === z.id)} band={band} bajar={bajar} />} />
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
  const ws = usePTOWorkspace();
  const ishJoyiObyekt = ws.scope?.objectId ?? null;
  const [obyektManba, setObyektManba] = useState<ObyektManba | null>(null);
  const [variantlar, setVariantlar] = useState<MaterialVariant[]>([]);
  const [variantYuk, setVariantYuk] = useState(false);
  const [tanlangan, setTanlangan] = useState<MaterialVariant | null>(null);
  useEffect(() => {
    let faol = true;
    void sbT2ObyektlarOlKomp(kompaniyaId).then((r) => {
      if (!faol) return;
      const q = r.qatorlar ?? [];
      setObyektlar(q);
      // Ish joyidagi obyekt, bo'lmasa oxirgi ishlatilgani (bir marta kiritilgan — qayta so'ralmaydi).
      const b = boshObyekt({ obyektIdlar: q.map((o) => o.id), ishJoyi: ishJoyiObyekt, oxirgi: oxirgiObyektOl(kompaniyaId) });
      if (b) { setObyekt(String(b.id)); setObyektManba(b.manba); }
    });
    return () => { faol = false; };
  }, [kompaniyaId, ishJoyiObyekt]);
  // Tanlangan obyektning smeta materiallari (qoldiq bilan) — nomni qo'lda yozmaslik uchun.
  useEffect(() => {
    setVariantlar([]); setTanlangan(null);
    if (!obyekt) return;
    let faol = true;
    setVariantYuk(true);
    void Promise.resolve(t2ToliqOqi<HolatMat>(sbOqi, { jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${Number(obyekt)}&tur=in.(mat,rs)`, ustunlar: 'qator_id,nom,birlik,kat,tur,smeta_hajm,qoldiq_hajm', limit: 50000 }, 'qator_id'))
      .then((r) => { if (faol && r?.ok && r.toliq !== false) setVariantlar(materialVariantlari(r.qatorlar ?? [])); })
      .catch(() => undefined)
      .finally(() => { if (faol) setVariantYuk(false); });
    return () => { faol = false; };
  }, [obyekt]);
  const variantTanla = (i: string) => {
    const v = i === '' ? null : variantlar[Number(i)] ?? null;
    setTanlangan(v);
    if (v) { setNomi(v.nomi); setBirligi(v.birligi); }
  };
  const m = sonOl(miqdor);
  const birliksiz = nomi.trim() !== '' && m != null && m > 0 && !birligi.trim();
  const tayyor = !!obyekt && nomi.trim() !== '' && m != null && m > 0 && !birliksiz;
  const yubor = async () => {
    if (!tayyor || m == null) return;
    const ok = await bajar(() => materialSora({ kompaniyaId, obyektId: Number(obyekt), nomi: nomi.trim(), miqdor: m, birligi: birligi.trim(),
      kerakSana: sana || null, izoh: izoh.trim() || null, usta }), 'So‘rov yuborildi.');
    if (ok) { oxirgiObyektSaqla(kompaniyaId, Number(obyekt)); onYop(); }
  };
  return (
    <section className="fz-card space-y-2 p-3" aria-label={t('Material kerak')} data-testid="material-forma">
      <div className="font-medium">{t('Qanday material kerak?')}</div>
      <select className="fz-input w-full" value={obyekt} onChange={(e) => { setObyekt(e.target.value); setObyektManba(null); }} aria-label={t('Obyekt')}>
        <option value="">{t('Obyektni tanlang')}</option>
        <ObyektOptionlari yordamchi obyektlar={obyektlar} />
      </select>
      {obyektManba && <p className="m-0 text-[11px] text-text-mute" data-testid="xarid-obyekt-manba">{obyektManba === 'ish_joyi' ? t('Obyekt: ish joyingizdagi obyekt') : obyektManba === 'oxirgi' ? t('Obyekt: oxirgi so‘rovdagi obyekt') : t('Obyekt: yagona obyekt')} · {t('o‘zgartirish mumkin')}</p>}
      {variantlar.length > 0 && (
        <select className="fz-input w-full" value={tanlangan ? String(variantlar.indexOf(tanlangan)) : ''} onChange={(e) => variantTanla(e.target.value)} aria-label={t('Smetadagi material')} data-testid="xarid-smeta-material">
          <option value="">{t('Smetadan tanlang…')}</option>
          {variantlar.map((v, i) => <option key={v.nomi + '|' + v.birligi} value={i}>{v.nomi}{v.birligi ? `, ${v.birligi}` : ''}{v.qoldiq != null ? ` — ${t('smetada qoldi: {n}', { n: fmt(v.qoldiq) })}` : ''}</option>)}
        </select>
      )}
      {variantYuk && <p className="m-0 text-[11px] text-text-mute">{t('Smeta materiallari yuklanmoqda…')}</p>}
      <input className="fz-input w-full" value={nomi} onChange={(e) => { setNomi(e.target.value); setTanlangan(null); }} placeholder={t('Material nomi (masalan: sement M400)')} aria-label={t('Material nomi')} />
      {tanlangan?.qoldiq != null && tanlangan.qoldiq > 0 && (
        <p className="m-0 text-[11px] text-text-mute" data-testid="xarid-smeta-qoldiq">
          {t('Smeta bo‘yicha qoldiq: {n} {b}', { n: fmt(tanlangan.qoldiq), b: tanlangan.birligi })}
          {' '}<button type="button" className="underline" onClick={() => setMiqdor(String(tanlangan.qoldiq))}>{t('shuncha yozish')}</button>
        </p>
      )}
      <div className="flex gap-2">
        <input className="fz-input w-32" inputMode="decimal" value={miqdor} onChange={(e) => setMiqdor(e.target.value)} placeholder={t('Miqdor')} aria-label={t('Miqdor')} />
        <input className="fz-input w-24" value={birligi} onChange={(e) => setBirligi(e.target.value)} placeholder={t('Birlik')} aria-label={t('Birlik')} />
        <input className="fz-input w-40" type="date" value={sana} onChange={(e) => setSana(e.target.value)} aria-label={t('Qachon kerak')} />
      </div>
      {birliksiz && <p role="alert" className="m-0 text-[12px] font-semibold text-warn">{t('Birlikni kiriting (masalan: t, m3, dona): birliksiz zayavka saqlanmaydi.')}</p>}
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
  const tasdiqla = () => void bajar(() => zayavkaTasdiq({ kompaniyaId, zayavkaId: z.id, qaror: 'tasdiq' }), 'Tasdiqlandi.');
  // O'z so'rovi (20270303133000): boshqa tasdiqlovchi bo'lsa tugma o'rniga kim tasdiqlashi; bo'lmasa o'zi tasdiqlaydi va bu yozilib qoladi.
  const oziniki = z.ozSorovi != null, yopiq = !!z.ozSorovi?.length;
  const { bog, menyu } = useKontekstMenyu();
  const bandlar = (): Band[] => [
    ...(band || yopiq ? [] : [{ nom: t('Tasdiqlash'), belgi: <Check size={16} />, tasdiq: t('«{nom}» tasdiqlansinmi?', { nom: z.nomi }), bos: tasdiqla }]),
    nusxaBandi(t('Nomni nusxalash'), z.nomi),
    ...(band ? [] : [{ nom: t('Rad etish'), belgi: <X size={16} />, xavfli: true, bos: () => void rad() }]),
  ];
  return (<>
    {menyu}
    <div {...bog(bandlar, { nom: z.nomi })} className="fz-card flex flex-wrap items-center gap-2 p-3" data-testid="tasdiq-karta">
      <Qator z={z} />
      <OmborHujjatTugma kompaniyaId={kompaniyaId} obyektId={z.obyekt_id} qur={() => zayavkaModeli(tasdiqdanZayavka(z))} manba={{ jadval: 't2_erp_taminot', id: z.id }} />
      <button type="button" className="fz-btn fz-btn--ghost" disabled={band} onClick={() => void rad()} aria-label={t('Rad etish')}><X /></button>
      {!yopiq && <button type="button" className="fz-btn fz-btn--primary" disabled={band}
        onClick={tasdiqla}><Check />{t('Tasdiqlash')}</button>}
      {oziniki && <p className="m-0 w-full text-[12px] text-text-dim" data-testid="oz-sorovi">{yopiq
        ? t('Bu so‘rovni o‘zingiz yuborgansiz. Tasdiqlashi mumkin: {kim}.', { kim: z.ozSorovi!.slice(0, 5).join(', ') + (z.ozSorovi!.length > 5 ? '…' : '') })
        : t('Bu so‘rovni o‘zingiz yuborgansiz. Boshqa tasdiqlovchi yo‘q, shuning uchun o‘zingiz tasdiqlaysiz va bu so‘rov tarixiga yoziladi.')}</p>}
    </div>
  </>);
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
  // Taklif: omborning kirim tarixidan (OmborKiritish bilan BIR XIL manba). Bo'sh maydonlar o'zi to'ladi, manbasi ko'rsatiladi; «O'zgartirish» — qo'lda.
  const [taklif, setTaklif] = useState<XaridTaklif | null>(null);
  useEffect(() => {
    if (!ochiq) return;
    let faol = true;
    void xaridTaklifOl(kompaniyaId, z.obyekt_id ?? null, z.nomi, z.birligi ?? '').then((r) => { if (faol) setTaklif(r); }).catch(() => undefined);
    return () => { faol = false; };
  }, [ochiq, kompaniyaId, z.obyekt_id, z.nomi, z.birligi]);
  const kimdanRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!taklif) return;
    if (taklif.kimdan) setKimdan((v) => v || taklif.kimdan!);
    // QQS foizi to'ldirilmaydi: yetkazuvchi QQS hisoblagan-hisoblamagani xaridda aniq bilinadi (ombor formasi ham QQS holatini taxmin qilmaydi).
    if (taklif.narxSiz != null) setNarx((v) => v || String(taklif.narxSiz));
  }, [taklif]);
  const chegara = useChegara(kompaniyaId, ochiq && nx != null);
  const sakrash = nx != null ? narxSakrashi(nx, taklif?.narxSiz ?? null, chegara.narxFoiz) : null;
  const yubor = async () => {
    if (!tayyor || m == null) return;
    const ok = await bajar(() => xaridOldim({ kompaniyaId, zayavkaId: z.id, miqdor: m, narx: nx, qqsFoiz: q, yetkazuvchi: kimdan.trim(), birligi: birlikKerak ? birligi.trim() : null }), 'Sotib olindi deb yozildi.');
    if (ok) setOchiq(false);
  };
  const qisman = z.qolgan < z.miqdor;
  const { bog, menyu } = useKontekstMenyu();
  const bandlar = (): Band[] => [
    ...(!ochiq && !band ? [{ nom: t('Sotib oldim'), belgi: <ShoppingCart size={16} />, bos: () => setOchiq(true) }] : []),
    nusxaBandi(t('Nomni nusxalash'), z.nomi),
  ];
  return (<>
    {menyu}
    <div {...bog(bandlar, { nom: z.nomi })} className="fz-card space-y-2 p-3" data-testid="sotib-karta">
      <div className="flex items-center gap-2">
        <Qator z={z} tepa={qisman ? ' · ' + t('qoldi: {n}', { n: fmt(z.qolgan) }) : null} />
        {!ochiq && <OmborHujjatTugma kompaniyaId={kompaniyaId} obyektId={z.obyekt_id} qur={() => buyurtmaModeli(sotibdanBuyurtma(z))} />}
        {!ochiq && <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => setOchiq(true)}><ShoppingCart />{t('Sotib oldim')}</button>}
      </div>
      {!ochiq && <XaridZanjir kompaniyaId={kompaniyaId} zayavkaId={z.id} boglash />}
      {!ochiq && <Link className="dz-havola" to={sorovHavolasi({ nom: z.nomi, birlik: z.birligi ?? '', hajm: z.qolgan, zayavka_id: z.id, obyekt_id: z.obyekt_id })}><MessageCircleQuestion size={16} aria-hidden="true" />{t('Bozordan narx so‘rash')}</Link>}
      {ochiq && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <input className="fz-input w-28" inputMode="decimal" value={miqdor} onChange={(e) => setMiqdor(e.target.value)} aria-label={t('Qancha olindi')} placeholder={t('Miqdor')} />
            {birlikKerak && <input className="fz-input w-20" value={birligi} onChange={(e) => setBirligi(e.target.value)} aria-label={t('Birlik')} placeholder={t('Birlik')} />}
            <MoneyInput className="fz-input w-36" inputMode="decimal" value={narx} onValueChange={setNarx} aria-label={t('Narxi (QQS siz, 1 birlik)')} placeholder={t('Narxi, QQS siz')} />
            <input className="fz-input w-24" inputMode="decimal" value={qqs} onChange={(e) => setQqs(e.target.value)} aria-label={t('QQS foizi')} placeholder={t('QQS %')} />
          </div>
          {taklif && (taklif.kimdan || taklif.narxQatori) && (
            <div className="rounded-md border border-border p-2 text-[12px] text-text-dim" data-testid="xarid-taklif">
              <div>{t('Ombor kirimi tarixidan to‘ldirildi')}:</div>
              {taklif.kimdan && <div>{t('Yetkazuvchi')}: <b>{taklif.kimdan}</b>{taklif.kimdanSana ? ` · ${taklif.kimdanSana}` : ''}</div>}
              {taklif.narxQatori && <div>{taklif.narxQatori}</div>}
              <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm mt-1" onClick={() => { setKimdan(''); setNarx(''); kimdanRef.current?.focus(); }}>{t('O‘zgartirish')}</button>
            </div>
          )}
          <input ref={kimdanRef} className="fz-input w-full" value={kimdan} onChange={(e) => setKimdan(e.target.value)} aria-label={t('Kimdan olindi')} placeholder={t('Kimdan olindi (do‘kon yoki firma)')} />
          {sakrash != null && <div className="fz-note fz-note--warn" role="alert" data-testid="xarid-narx-ogoh">{t('Narx oxirgi kirimdan {f}% qimmat.', { f: raqamFormatla(sakrash, { maximumFractionDigits: 1 }) })}</div>}
          {summa != null && <div className="text-text-dim">{t('Jami: {s} so‘m (QQS siz)', { s: pul(summa) })}</div>}
          {m != null && m > z.qolgan && <div className="text-[12px] text-danger">{t('So‘ralganidan ko‘p sotib olib bo‘lmaydi.')}</div>}
          <div className="flex justify-end gap-2">
            <button type="button" className="fz-btn fz-btn--ghost" onClick={() => setOchiq(false)}>{t('Bekor')}</button>
            <button type="button" className="fz-btn fz-btn--primary" disabled={!tayyor || band} onClick={() => void yubor()}>{t('Saqlash')}</button>
          </div>
        </div>
      )}
    </div>
  </>);
}

function KeldiKarta({ x, kompaniyaId, bekorQila, band, bajar }: { x: XaridQator; kompaniyaId: number; bekorQila: boolean; band: boolean; bajar: Bajar }) {
  const [ochiq, setOchiq] = useState(false);
  const [miqdor, setMiqdor] = useState(String(x.miqdor));
  const [hujjatBelgi, setHujjatBelgi] = useState<string | null>(null);
  // Ombor (alias eslab qolish uchun): obyektga bog'langan ombor, bo'lmasa birinchisi — xaridTaklifOl bilan bir xil tanlov.
  const [skladId, setSkladId] = useState<number | null>(null);
  useEffect(() => {
    let faol = true;
    void sbSkladlarOl(kompaniyaId).then((r) => { if (faol && r.ok) setSkladId(skladTanla(r.qatorlar ?? [], x.obyekt_id ?? null)); }).catch(() => undefined);
    return () => { faol = false; };
  }, [kompaniyaId, x.obyekt_id]);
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
  const { bog, menyu } = useKontekstMenyu();
  const bandlar = (): Band[] => [
    ...(!ochiq && !band ? [{ nom: t('Keldi'), belgi: <PackageCheck size={16} />, bos: () => setOchiq(true) }] : []),
    nusxaBandi(t('Nomni nusxalash'), x.nomi),
    nusxaBandi(t('Yetkazuvchini nusxalash'), x.yetkazuvchi),
    ...(bekorQila && !ochiq && !band ? [{ nom: t('Xaridni bekor qilish'), belgi: <X size={16} />, xavfli: true, bos: () => void bekor() }] : []),
  ];
  return (<>
    {menyu}
    <div {...bog(bandlar, { nom: x.nomi })} className="fz-card space-y-2 p-3" data-testid="keldi-karta">
      <div className="flex items-center gap-2">
        <Qator z={x} tepa={' · ' + t('kimdan: {k}', { k: x.yetkazuvchi })} />
        {!ochiq && <OmborHujjatTugma kompaniyaId={kompaniyaId} obyektId={x.obyekt_id} qur={() => buyurtmaModeli(xariddanBuyurtma(x))} />}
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
      {hujjatBelgi && <div className="text-[12px] text-text-dim" data-testid="keldi-hujjat">{t('Hujjatdan to‘ldirildi: {h}. Tekshirib «Tasdiqlash» ni bosing.', { h: hujjatBelgi })}</div>}
      {!ochiq && <HujjatdanToldirish kompaniyaId={kompaniyaId} rejim="xarid" skladId={skladId} xarid={{ nomi: x.nomi, birligi: x.birligi, miqdor: x.miqdor, obyektId: x.obyekt_id }}
        onXaridTanlandi={(r) => { setMiqdor(String(r.miqdor)); setHujjatBelgi(r.hujjat || t('hujjat')); setOchiq(true); }} />}
      {!ochiq && <XaridZanjir kompaniyaId={kompaniyaId} zayavkaId={x.zayavka_id} boglash={bekorQila} />}
    </div>
  </>);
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
  const toladi = () => void bajar(() => xaridTolandi({ kompaniyaId, xaridId: x.id }), 'To‘landi deb belgilandi.');
  const { bog, menyu } = useKontekstMenyu();
  const bandlar = (): Band[] => [
    ...(band ? [] : [{ nom: t('To‘landi'), belgi: <Wallet size={16} />, tasdiq: t('«{nom}» to‘landi deb belgilansinmi?', { nom: x.yetkazuvchi }), bos: toladi }]),
    nusxaBandi(t('Yetkazuvchini nusxalash'), x.yetkazuvchi),
    nusxaBandi(t('Nomni nusxalash'), x.nomi),
  ];
  return (<>
    {menyu}
    <div {...bog(bandlar, { nom: x.yetkazuvchi })} className="fz-card flex items-center gap-2 p-3" data-testid="tolash-karta">
      <div className="min-w-0 flex-1">
        <div className="font-medium">{x.yetkazuvchi} <span className="font-normal">{t('{s} so‘m', { s: pul(x.summa) })}</span></div>
        <div className="text-[12px] text-text-dim">
          {x.nomi} {fmt(x.miqdor)} {x.birligi} · {x.obyekt ?? '—'}
          {x.narx != null ? ' · ' + t('narxi {n}, QQS siz', { n: pul(x.narx) }) : ' · ' + t('narx yozilmagan')}
          {qqsBilan != null ? ' · ' + t('QQS bilan {s}', { s: pul(qqsBilan) }) : ''}
          {x.holat === 'olindi' ? ' · ' + t('hali kelmagan') : ''}
        </div>
      </div>
      <OmborHujjatTugma kompaniyaId={kompaniyaId} obyektId={x.obyekt_id} qur={() => buyurtmaModeli(xariddanBuyurtma(x))} />
      <button type="button" className="fz-btn fz-btn--primary" disabled={band}
        onClick={toladi}><Wallet />{t('To‘landi')}</button>
    </div>
  </>);
}

/* O'z so'rovini bekor qilish: mol kelmagan va xarid yozilmagan bo'lsa. Holat mashinasi va ruxsat serverda tekshiriladi. */
const BEKOR_HOLATLAR: ReadonlySet<string> = new Set(['draft', 'submitted', 'approved', 'procurement', 'ordered']);

async function zayavkaBekor(kompaniyaId: number, z: MenikiQator): Promise<YozNatija> {
  const r = await sbZayavkalarOl(kompaniyaId, z.obyekt_id ?? undefined);
  const s = r.qatorlar?.find((q) => q.id === z.id);
  if (!s) return { ok: false, xato: 'So‘rov topilmadi — sahifani yangilang.' };
  const y = await sbZayavkaHolatYoz(kompaniyaId, s, 'cancelled');
  return y.ok ? { ok: true, takror: false, javob: {} } : { ok: false, xato: 'So‘rovni bekor qilib bo‘lmadi (ruxsat yo‘q yoki holat o‘zgargan).' };
}

function MenikiKarta({ z, kompaniyaId, boglash, xaridBor, band, bajar }: { z: MenikiQator; kompaniyaId: number; boglash: boolean; xaridBor: boolean; band: boolean; bajar: Bajar }) {
  const bekorMumkin = BEKOR_HOLATLAR.has(z.holat) && !(z.yetkazildi != null && z.yetkazildi > 0) && !xaridBor;
  const bekor = async () => {
    if (await tasdiqSora({ matn: t('«{nom}» so‘rovi bekor qilinsinmi?', { nom: z.nomi }) })) await bajar(() => zayavkaBekor(kompaniyaId, z), 'So‘rov bekor qilindi.');
  };
  const holat = SOROV_HOLATI[z.holat] ?? z.holat;
  const yetdi = z.yetkazildi != null && z.yetkazildi > 0 && z.holat !== 'delivered' ? ' · ' + t('keldi: {n}', { n: fmt(z.yetkazildi) }) : '';
  const { bog, menyu } = useKontekstMenyu();
  return (<>
    {menyu}
    <div {...bog(() => [nusxaBandi(t('Nomni nusxalash'), z.nomi), ...(bekorMumkin && !band ? [{ nom: t('So‘rovni bekor qilish'), belgi: <X size={16} />, xavfli: true, bos: () => void bekor() }] : [])], { nom: z.nomi })} className="fz-card space-y-2 p-3" data-testid="meniki-karta">
      <div className="flex items-center gap-2">
        <Qator z={z} tepa={yetdi} />
        <OmborHujjatTugma kompaniyaId={kompaniyaId} obyektId={z.obyekt_id} qur={() => zayavkaModeli(menikidanZayavka(z))} manba={{ jadval: 't2_erp_taminot', id: z.id }} />
        <span className={`fz-stamp ${z.holat === 'delivered' ? 'fz-stamp--ok' : z.holat === 'cancelled' ? 'fz-stamp--danger' : 'fz-stamp--warn'}`}>{t(holat)}</span>
        {bekorMumkin && <button type="button" className="fz-btn fz-btn--ghost" disabled={band} onClick={() => void bekor()} aria-label={t('So‘rovni bekor qilish')}><X /></button>}
      </div>
      <XaridZanjir kompaniyaId={kompaniyaId} zayavkaId={z.id} boglash={boglash} />
    </div>
  </>);
}
