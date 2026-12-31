import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ClipboardCheck, PackageCheck, Route, UserCheck, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { yangiOperationId } from '../../api/supabase';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { useKompaniyaAzolari } from '../../api/t2-men';
import {
  mjshAktQabul, mjshHolatOl, mjshKirimTasdiq, mjshTayinla, navbatimOl, spisaniyaBugalter, spisaniyaMjsh, spisaniyaPto,
  type KirimQator, type MjshAkt, type MjshHolat, type Navbat, type Spisaniya, type YozNatija,
} from '../../api/t2-sklad-mjsh';
import { M29PartiyaIzi } from './M29PartiyaIzi';
import { OmborHujjatTugma } from '../../components/ombor/OmborHujjatTugma';
import { spisaniyaAktiModeli } from '../../lib/ombor-hujjat/model';

/**
 * Material izi 2-bosqich (egasi 2026-12-13): moddiy javobgar shaxs (MJSh) va spisaniya zanjiri.
 * Soddalik qoidasi (egasi: «Telegramday sodda»): har kim faqat o'z navbatini va bitta keyingi qadamni ko'radi.
 * Prorab spisaniyani yuboradi -> PTO normani tekshiradi -> MJSh imzolaydi (shu paytda ombordan chiqim) -> bugalter qabul qiladi.
 * Ruxsat va shaxs qoidalari serverda; bu yerda faqat kim nimani ko'rishi. Son yo'q — «—» (0 emas).
 */
const fmt = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '—' : x.toLocaleString('ru-RU', { maximumFractionDigits: 3 }));

function natijaXabar(r: YozNatija, ok: string): boolean {
  if (r.ok) { toast(t(ok), 'ok'); return true; }
  const yetmaydi = r.code === 'CHIQIM_YOZILMADI' && r.sabab?.code === 'QOLDIQ_YETMAYDI'
    ? ' ' + t('Omborda yetarli qoldiq yo‘q: avval kirimni tasdiqlang.') : '';
  toast(t(r.xato) + yetmaydi, 'warn');
  return false;
}

/* Funksiya turlari chaqiruv imzosi bilan yozilgan: til qo'riqchisi strelkali tur yozuvini ochiq matn deb o'qimasin. */
type YozFn = { (): Promise<YozNatija> };
type RadFn = { (izoh: string): Promise<YozNatija> };
type Bajar = { (fn: YozFn, ok: string): Promise<void> };

const BOSQICHLAR = ['Prorab', 'PTO', 'MJSh', 'Bugalter'] as const;
const bosqichRaqam = (h: Spisaniya['holat']) => ({ pto_kutmoqda: 1, mjsh_kutmoqda: 2, bugalter_kutmoqda: 3, qabul_qilindi: 4, rad_etildi: -1, bugalter_rad: -1 }[h]);
const RAD_BOSQICH: Readonly<Record<string, string>> = { pto: 'PTO', mjsh: 'MJSh', bugalter: 'Bugalter' };

/** Kompaniya bo'yicha «Sizdan kutilmoqda»: faqat shu odamning navbati; har qatorda bitta tugma. */
export function MaterialNavbat({ kompaniyaId, kalit, onTanla }: { kompaniyaId: number; kalit: number; onTanla: (obyektId: number, davr?: string) => void }) {
  const [n, setN] = useState<Navbat | null>(null);
  useEffect(() => {
    let faol = true;
    void navbatimOl(kompaniyaId).then((r) => { if (faol) setN(r.ok ? r.natija : null); });
    return () => { faol = false; };
  }, [kompaniyaId, kalit]);
  if (!n) return null;
  const qatorlar: Array<{ kalit: string; matn: string; obyektId: number; davr?: string }> = [
    ...n.aktlar.map((a) => ({ kalit: 'a' + a.akt_id, matn: t('{o}: obyektni qabul qilib oling ({n} ta material)', { o: a.obyekt_nom ?? '—', n: a.material_soni }), obyektId: a.obyekt_id })),
    ...n.pto_kutmoqda.map((s) => ({ kalit: 'p' + s.id, matn: t('{o} · {d}: spisaniya normasini tekshiring', { o: s.obyekt_nom ?? '—', d: s.davr }), obyektId: s.obyekt_id, davr: s.davr })),
    ...n.mjsh_kutmoqda.map((s) => ({ kalit: 'm' + s.id, matn: t('{o} · {d}: spisaniyani imzolang', { o: s.obyekt_nom ?? '—', d: s.davr }), obyektId: s.obyekt_id, davr: s.davr })),
    ...n.bugalter_kutmoqda.map((s) => ({ kalit: 'b' + s.id, matn: t('{o} · {d}: spisaniyani qabul qiling', { o: s.obyekt_nom ?? '—', d: s.davr }), obyektId: s.obyekt_id, davr: s.davr })),
    ...n.qaytgan.map((s) => ({ kalit: 'q' + s.id, matn: t('{o} · {d}: spisaniya qaytarildi', { o: s.obyekt_nom ?? '—', d: s.davr }), obyektId: s.obyekt_id, davr: s.davr })),
  ];
  const kirimSoni = n.kirimlar.length;
  const kirimObyekt = n.kirimlar[0]?.obyekt_id;
  if (!qatorlar.length && !kirimSoni) return null;
  return (
    <section className="fz-card space-y-1.5 p-3 text-[13px]" aria-label={t('Sizdan kutilmoqda')} data-testid="material-navbat">
      <div className="font-medium">{t('Sizdan kutilmoqda: {n} ta', { n: qatorlar.length + (kirimSoni ? 1 : 0) })}</div>
      {qatorlar.map((q) => (
        <div key={q.kalit} className="flex items-center gap-2">
          <span className="flex-1">{q.matn}</span>
          <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0 fz-btn--primary" onClick={() => onTanla(q.obyektId, q.davr)}>{t('Ochish')}</button>
        </div>
      ))}
      {kirimSoni > 0 && kirimObyekt != null && (
        <div className="flex items-center gap-2">
          <span className="flex-1">{t('{n} ta kirimni haqiqiy miqdor bilan tasdiqlang', { n: kirimSoni })}</span>
          <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0 fz-btn--primary" onClick={() => onTanla(kirimObyekt)}>{t('Ochish')}</button>
        </div>
      )}
    </section>
  );
}

/** Obyekt bo'yicha: MJSh, kirim tasdig'i, shu davr spisaniyasi va partiya izi. */
export function ObyektMaterial({ kompaniyaId, obyektId, obyektNom, davr, kalit, onHolat, onYangilandi }: {
  kompaniyaId: number; obyektId: number; obyektNom?: string; davr: string; kalit: number;
  onHolat: (h: { ochiqSpisaniya: boolean; yoqilmagan: boolean }) => void; onYangilandi: () => void;
}) {
  const [h, setH] = useState<MjshHolat | null | undefined>(undefined);
  const [yoqilmagan, setYoqilmagan] = useState(false);
  const [rollar, setRollar] = useState<{ pto: boolean; bugalter: boolean }>({ pto: false, bugalter: false });
  const [band, setBand] = useState(false);
  const [izi, setIzi] = useState(false);

  const yukla = useCallback(async () => {
    const [r, nv] = await Promise.all([mjshHolatOl({ kompaniyaId, obyektId }), navbatimOl(kompaniyaId)]);
    if (nv.ok) setRollar({ pto: nv.natija.pto, bugalter: nv.natija.bugalter });
    if (r.ok) { setH(r.natija); setYoqilmagan(false); return; }
    setH(null); setYoqilmagan(r.code === 'MATERIAL_ZANJIR_YOQILMAGAN');
  }, [kompaniyaId, obyektId]);
  useEffect(() => { setH(undefined); void yukla(); }, [yukla, kalit]);

  const davrSp = useMemo(() => h?.spisaniyalar.find((s) => s.davr === davr) ?? null, [h, davr]);
  const ochiq = [1, 2, 3].includes(davrSp ? bosqichRaqam(davrSp.holat) : -1);
  useEffect(() => { onHolat({ ochiqSpisaniya: ochiq, yoqilmagan }); }, [ochiq, yoqilmagan, onHolat]);

  const bajar: Bajar = async (fn, ok) => {
    setBand(true);
    try { if (natijaXabar(await fn(), ok)) { await yukla(); onYangilandi(); } }
    finally { setBand(false); }
  };

  if (h === undefined) return null;
  if (h === null) {
    return yoqilmagan ? <section className="fz-note fz-note--info text-[12.5px]">{t('Moddiy javobgar shaxs va spisaniya zanjiri bu bazada hali yoqilmagan.')}</section> : null;
  }
  return (
    <section className="fz-card space-y-3 p-3 text-[13px]" aria-label={t('Material javobgarligi')} data-testid="obyekt-material">
      <MjshQator kompaniyaId={kompaniyaId} obyektId={obyektId} h={h} band={band} bajar={bajar} />
      {h.mjsh?.men && h.kirimlar.length > 0 && <KirimTasdiq kompaniyaId={kompaniyaId} kirimlar={h.kirimlar} band={band} bajar={bajar} />}
      {!h.mjsh?.men && h.tasdiqlanmagan_kirim > 0 && h.mjsh && (
        <p className="text-text-dim">{t('{n} ta kirim moddiy javobgar shaxs tasdig‘ini kutmoqda.', { n: h.tasdiqlanmagan_kirim })}</p>
      )}
      {davrSp && <SpisaniyaKarta kompaniyaId={kompaniyaId} obyektNom={obyektNom} sp={davrSp} h={h} rollar={rollar} band={band} bajar={bajar} />}
      <div className="flex justify-end">
        <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0" onClick={() => setIzi((x) => !x)}><Route />{izi ? t('Yopish') : t('Partiya izi')}</button>
      </div>
      {izi && <M29PartiyaIzi kompaniyaId={kompaniyaId} obyektId={obyektId} />}
    </section>
  );
}


function MjshQator({ kompaniyaId, obyektId, h, band, bajar }: { kompaniyaId: number; obyektId: number; h: MjshHolat; band: boolean; bajar: Bajar }) {
  const [tanlash, setTanlash] = useState(false);
  /* Tayinlash — direktor yoki bugalter ishi (server ham shu ruxsatni talab qiladi): boshqalarga rad etiladigan tugma ko'rsatilmaydi. */
  const tayinlaydi = useRuxsat('accounting.approve');
  const azolar = useKompaniyaAzolari(tanlash ? kompaniyaId : null);
  const [kim, setKim] = useState('');
  const kAkt = h.kutilmoqda?.akt_id ? h.aktlar.find((a) => a.id === h.kutilmoqda?.akt_id) ?? null : null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <UserCheck size={15} className="text-text-mute" />
        {h.mjsh
          ? <span>{t('Moddiy javobgar shaxs: {ism}', { ism: h.mjsh.ism ?? '—' })}{h.mjsh.men ? ' · ' + t('siz') : ''}</span>
          : <span className="text-text-dim">{t('Moddiy javobgar shaxs tayinlanmagan — spisaniyani imzolaydigan odam yo‘q.')}</span>}
        {tayinlaydi && <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0 ml-auto" disabled={band} onClick={() => setTanlash((x) => !x)}>{tanlash ? t('Yopish') : h.mjsh ? t('Almashtirish') : t('Tayinlash')}</button>}
        {!tayinlaydi && !h.mjsh && !h.kutilmoqda && <span className="w-full text-text-dim">{t('Uni direktor yoki bugalter shu sahifada tayinlaydi.')}</span>}
      </div>
      {tanlash && (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label={t('Xodim')} value={kim} onChange={(e) => setKim(e.target.value)} className="h-11 min-w-[220px] px-2 sm:h-8">
            <option value="">{t('Xodimni tanlang')}</option>
            {(azolar.data ?? []).filter((a) => a.holat === 'faol').map((a) => <option key={a.foydalanuvchi_id} value={a.foydalanuvchi_id}>{a.ism || a.login}</option>)}
          </select>
          <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0 fz-btn--primary" disabled={band || !kim}
            onClick={() => void bajar(() => mjshTayinla({ kompaniyaId, obyektId, foydalanuvchiId: Number(kim) }), 'Tayinlandi. Xodim topshirish aktini qabul qilgach javobgarlik unga o‘tadi.').then(() => setTanlash(false))}>
            {t('Tayinlash')}
          </button>
        </div>
      )}
      {h.kutilmoqda && !h.kutilmoqda.men && <p className="text-text-dim">{t('{ism} obyektni qabul qilishi kutilmoqda.', { ism: h.kutilmoqda.ism ?? '—' })}</p>}
      {h.kutilmoqda?.men && kAkt && <AktQabul kompaniyaId={kompaniyaId} akt={kAkt} band={band} bajar={bajar} />}
    </div>
  );
}

/** Topshirish akti: qoldiq ro'yxati; haqiqiy miqdor sukut bo'yicha hujjatdagi, farq bo'lsa o'zgartiriladi. */
function AktQabul({ kompaniyaId, akt, band, bajar }: { kompaniyaId: number; akt: MjshAkt; band: boolean; bajar: Bajar }) {
  const qoldiq = akt.qoldiq ?? [];
  const [haqiqiy, setHaqiqiy] = useState<Record<number, number>>({});
  const op = useMemo(() => yangiOperationId(), [akt.id]);
  const farqlar = qoldiq.flatMap((q, i) => (haqiqiy[i] != null && Math.abs(haqiqiy[i] - q.qoldiq) > 1e-9 ? [{ nomi: q.nomi, birligi: q.birligi, haqiqiy: haqiqiy[i] }] : []));
  return (
    <div className="space-y-2 rounded-lg border border-border p-2">
      <div className="font-medium">{t('Sizga obyekt topshirilmoqda: {n} ta material. Sanab, farq bo‘lsa haqiqiy miqdorni yozing.', { n: qoldiq.length })}</div>
      {qoldiq.length > 0 && (
        <div className="fz-table-wrap sm:max-h-[40vh]">
          <table className="fz-table fz-table--karta">
            <thead><tr><th>{t('Material')}</th><th className="fz-c-num">{t('Hujjatda')}</th><th className="fz-c-num">{t('Haqiqatda')}</th></tr></thead>
            <tbody>
              {qoldiq.map((q, i) => (
                <tr key={q.nomi + '|' + q.birligi}>
                  <td>{q.nomi}</td>
                  <td className="fz-c-num" data-label={t('Hujjatda')}>{fmt(q.qoldiq)} {q.birligi ?? ''}</td>
                  <td className="fz-c-num" data-label={t('Haqiqatda')}>
                    <input type="number" min={0} step="any" aria-label={t('Haqiqatda')} value={haqiqiy[i] ?? q.qoldiq}
                      onChange={(e) => { const v = Number(e.target.value); setHaqiqiy((s) => ({ ...s, [i]: Number.isFinite(v) && v >= 0 ? v : 0 })); }}
                      className="h-11 w-28 sm:h-7 px-2 text-right tabular-nums" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center justify-end gap-2">
        {farqlar.length > 0 && <span className="text-text-dim">{t('{n} ta materialda farq bor — aktga yoziladi.', { n: farqlar.length })}</span>}
        <button type="button" className="fz-btn fz-btn--primary min-h-[44px] sm:min-h-0" disabled={band}
          onClick={() => void bajar(() => mjshAktQabul({ kompaniyaId, aktId: akt.id, farqlar, operationId: op }), 'Akt qabul qilindi. Endi obyekt materiallari uchun siz javobgarsiz.')}>
          <Check />{t('Qabul qildim')}
        </button>
      </div>
    </div>
  );
}

/** MJSh: obyektga kelgan kirimlarni haqiqiy miqdor bilan tasdiqlash (sukut — hujjatdagi miqdor). */
function KirimTasdiq({ kompaniyaId, kirimlar, band, bajar }: { kompaniyaId: number; kirimlar: KirimQator[]; band: boolean; bajar: Bajar }) {
  const [haqiqiy, setHaqiqiy] = useState<Record<number, number>>({});
  return (
    <div className="space-y-1.5">
      <div className="inline-flex items-center gap-1.5 font-medium"><PackageCheck size={14} />{t('Kelgan materiallar — sanab tasdiqlang ({n} ta)', { n: kirimlar.length })}</div>
      <div className="fz-table-wrap sm:max-h-[40vh]">
        <table className="fz-table fz-table--karta">
          <thead><tr><th>{t('Sana')}</th><th>{t('Material')}</th><th className="fz-c-num">{t('Hujjatda')}</th><th className="fz-c-num">{t('Haqiqatda')}</th><th /></tr></thead>
          <tbody>
            {kirimlar.slice(0, 50).map((k) => (
              <tr key={k.sklad_harakat_id}>
                <td className="whitespace-nowrap" data-label={t('Sana')}>{String(k.sana).slice(0, 10)}</td>
                <td data-label={t('Material')}>{k.nomi}</td>
                <td className="fz-c-num" data-label={t('Hujjatda')}>{fmt(k.miqdor)} {k.birligi ?? ''}</td>
                <td className="fz-c-num" data-label={t('Haqiqatda')}>
                  <input type="number" min={0} step="any" aria-label={t('Haqiqatda')} value={haqiqiy[k.sklad_harakat_id] ?? k.miqdor}
                    onChange={(e) => { const v = Number(e.target.value); setHaqiqiy((s) => ({ ...s, [k.sklad_harakat_id]: Number.isFinite(v) && v >= 0 ? v : 0 })); }}
                    className="h-11 w-28 sm:h-7 px-2 text-right tabular-nums" />
                </td>
                <td className="text-right">
                  <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0 fz-btn--primary" disabled={band}
                    onClick={() => void bajar(() => mjshKirimTasdiq({ kompaniyaId, skladHarakatId: k.sklad_harakat_id, haqiqiy: haqiqiy[k.sklad_harakat_id] ?? k.miqdor }), 'Kirim tasdiqlandi.')}>
                    {t('Tasdiqlash')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Shu davr spisaniyasi: 4 bosqich chizig'i va faqat shu odamga tegishli bitta amal. */
function SpisaniyaKarta({ kompaniyaId, obyektNom, sp, h, rollar, band, bajar }: {
  kompaniyaId: number; obyektNom?: string; sp: Spisaniya; h: MjshHolat; rollar: { pto: boolean; bugalter: boolean }; band: boolean; bajar: Bajar;
}) {
  const [sabablar, setSabablar] = useState<Record<string, string>>({});
  const b = bosqichRaqam(sp.holat);
  const radSora = async () => (await matnSora({ matn: t('Spisaniya tuzuvchiga qaytariladi. Sababini yozing:'), majburiy: true, tasdiqMatni: 'Qaytarish' }))?.trim() || null;
  const ptoMen = sp.holat === 'pto_kutmoqda' && rollar.pto && !sp.men_tuzdim;
  const mjshMen = sp.holat === 'mjsh_kutmoqda' && !!h.mjsh?.men;
  const bugMen = sp.holat === 'bugalter_kutmoqda' && rollar.bugalter && !sp.men_tuzdim;
  const kalit = (n: { nomi: string; birligi: string | null }) => n.nomi + '|' + (n.birligi ?? '');
  const sababYetmaydi = sp.norma_ortiq.some((n) => !(sabablar[kalit(n)] ?? '').trim());

  const rad = async (fn: RadFn) => {
    const izoh = await radSora();
    if (!izoh) return;
    await bajar(() => fn(izoh), 'Spisaniya qaytarildi — tuzuvchi sababini ko‘radi.');
  };
  const kim = sp.holat === 'pto_kutmoqda' ? t('PTO normani tekshirishi kutilmoqda.')
    : sp.holat === 'mjsh_kutmoqda' ? (h.mjsh ? t('{ism} imzosi kutilmoqda.', { ism: h.mjsh.ism ?? '—' }) : t('Moddiy javobgar shaxs tayinlanmagan — imzolaydigan odam yo‘q.'))
      : sp.holat === 'bugalter_kutmoqda' ? t('Bugalter qabul qilishi kutilmoqda.') : '';

  return (
    <div className="space-y-2 rounded-lg border border-border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <ClipboardCheck size={15} className="text-text-mute" />
        <span className="font-medium">{t('Spisaniya · {d} · {n} ta material', { d: sp.davr, n: sp.material_soni })}</span>
        <OmborHujjatTugma kompaniyaId={kompaniyaId} obyektId={h.obyekt_id} qur={() => spisaniyaAktiModeli(sp, { obyektNom })} manba={{ jadval: 't2_m29_tasdiq', id: sp.id }} />
        <ol className="ml-auto flex gap-1 text-[11.5px]" aria-label={t('Bosqichlar')}>
          {BOSQICHLAR.map((nom, i) => (
            <li key={nom} className={`fz-stamp ${b < 0 ? 'fz-stamp--draft' : i < b ? 'fz-stamp--ok' : i === b ? 'fz-stamp--warn' : 'fz-stamp--draft'}`}>{t(nom)}</li>
          ))}
        </ol>
      </div>

      {sp.holat === 'qabul_qilindi' && <p className="text-text-dim">{t('Spisaniya yakunlandi: ombordan chiqim yozildi, bugalter qabul qildi.')}</p>}
      {sp.holat === 'rad_etildi' && (
        <p className="fz-note fz-note--warn">{t('{b} qaytardi: {s}', { b: t(RAD_BOSQICH[sp.rad_bosqich ?? ''] ?? '—'), s: sp.rad_sabab ?? '—' })}
          {sp.men_tuzdim ? ' ' + t('Tuzatib qayta yuboring.') : ''}</p>
      )}
      {sp.holat === 'bugalter_rad' && (
        <p className="fz-note fz-note--warn">{t('Bugalter qaytardi: {s}', { s: sp.rad_sabab ?? '—' })} {t('Ombordan chiqim allaqachon yozilgan — yuqoridagi «Bekor qilish» bilan qaytaring va qayta yuboring.')}</p>
      )}
      {kim && !ptoMen && !mjshMen && !bugMen && <p className="text-text-dim">{kim}</p>}

      {ptoMen && (
        <div className="space-y-2">
          {sp.norma_ortiq.length
            ? <p>{t('{n} ta material normadan oshgan yoki normasi yo‘q — har biriga sabab yozing:', { n: sp.norma_ortiq.length })}</p>
            : <p>{t('Hamma material normada.')}</p>}
          {sp.norma_ortiq.map((n) => (
            <label key={kalit(n)} className="flex flex-wrap items-center gap-2">
              <span className="min-w-[200px] flex-1">{n.nomi}: {fmt(n.miqdor)} {n.birligi ?? ''} · {n.norma == null ? t('norma noma’lum') : t('norma {x}', { x: fmt(n.norma) })}</span>
              <input type="text" aria-label={t('Sabab')} value={sabablar[kalit(n)] ?? ''} maxLength={500}
                onChange={(e) => setSabablar((s) => ({ ...s, [kalit(n)]: e.target.value }))} className="h-11 min-w-[240px] sm:h-7 flex-1 px-2" />
            </label>
          ))}
          <div className="flex justify-end gap-2">
            <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0" disabled={band} onClick={() => void rad((izoh) => spisaniyaPto({ kompaniyaId, tasdiqId: sp.id, qaror: 'rad', izoh }))}><X />{t('Qaytarish')}</button>
            <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0 fz-btn--primary" disabled={band || sababYetmaydi}
              onClick={() => void bajar(() => spisaniyaPto({ kompaniyaId, tasdiqId: sp.id, qaror: 'tasdiq',
                sabablar: sp.norma_ortiq.map((n) => ({ nomi: n.nomi, birligi: n.birligi, sabab: (sabablar[kalit(n)] ?? '').trim() })) }), 'Norma tekshirildi. Endi moddiy javobgar shaxs imzolaydi.')}>
              <Check />{t('Tasdiqlash')}
            </button>
          </div>
        </div>
      )}

      {mjshMen && (
        <div className="space-y-2">
          <p>{t('Imzolasangiz shu materiallar ombordan chiqim qilinadi:')}</p>
          <ul className="list-disc pl-5">
            {(sp.qatorlar ?? []).slice(0, 40).map((q) => <li key={q.nomi + '|' + q.birligi}>{q.nomi}: {fmt(q.miqdor)} {q.birligi ?? ''}</li>)}
          </ul>
          <div className="flex justify-end gap-2">
            <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0" disabled={band} onClick={() => void rad((izoh) => spisaniyaMjsh({ kompaniyaId, tasdiqId: sp.id, qaror: 'rad', izoh }))}><X />{t('Qaytarish')}</button>
            <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0 fz-btn--primary" disabled={band}
              onClick={() => void bajar(() => spisaniyaMjsh({ kompaniyaId, tasdiqId: sp.id, qaror: 'tasdiq' }), 'Imzolandi: materiallar ombordan chiqim qilindi.')}>
              <Check />{t('Imzolayman')}
            </button>
          </div>
        </div>
      )}

      {bugMen && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-text-dim">{t('Ombordan chiqim yozilgan; PTO va moddiy javobgar shaxs imzolagan.')}</span>
          <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0" disabled={band} onClick={() => void rad((izoh) => spisaniyaBugalter({ kompaniyaId, tasdiqId: sp.id, qaror: 'rad', izoh }))}><X />{t('Qaytarish')}</button>
          <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0 fz-btn--primary" disabled={band}
            onClick={() => void bajar(() => spisaniyaBugalter({ kompaniyaId, tasdiqId: sp.id, qaror: 'qabul' }), 'Spisaniya buxgalteriyada qabul qilindi.')}>
            <Check />{t('Qabul qilish')}
          </button>
        </div>
      )}
    </div>
  );
}
