/**
 * «Brigada va naryad»: brigada tarkibi → smetadan tayyor naryad → a'zolar o'rtasida taqsimot (3 variant yonma-yon) → bepul ko'rinish.
 * Yozuvlar faqat mavjud amallar bilan (brigada: maydon_*; naryad: naryad_yoz_v1). Taqsimot (usul, KTU, ulushlar) serverda saqlanadi: buxgalter va ishchi hisob varaqasida shuni ko'radi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Plus, UserPlus } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { toast } from '../../umumiy/ui/Toast';
import { tasdiqSora } from '../../umumiy/ui/tasdiq-yadro';
import { HrKorish } from './HrKorish';
import type { Qayta } from './yukla';
import { sbOqi, yangiOperationId } from '../../api/supabase';
import { brigadaAzo, brigadaSaqla, brigadalarOl, davomatOl, naryadTaqsimYoz, KOD_MATNI } from '../../api/t2-maydon';
import { naryadOl, naryadYarat, naryadlarOl } from '../../api/t2-naryad';
import { kartalarOl, qatorlarOl, type IshKarta } from '../../api/t2-ish-kartasi';
import { hrTaqsimOl, type HrTaqsim, type HrXodimlarJavob } from '../../api/t2-hr';
import { naryadJami, ustaNarxTaklif, HOLAT_NOMI, type Naryad } from '../../lib/naryad';
import {
  brigadaSigimi, davrSoati, naryadOyi, naryadTakliflari, naryaddagiHajm, taklifHajmi, taqsimVariantlari, taqsimotYoz, taqsimotlarOl, TAQSIM_NOMI,
  type NaryadTaklif, type TaklifRejim, type TaqsimUsul,
} from '../../lib/hr/zanjir';
import type { MBrigada, MDavomat, MKadr } from '../../lib/quruvchi/maydon';
import { bugunToshkent } from '../../lib/aosr-sana';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

const maydonXato = (r: { code: string; xato?: string }) => t(KOD_MATNI[r.code] ?? r.xato ?? r.code);
const kirit = 'input h-11 px-2 text-[13px]';
const USULLAR: TaqsimUsul[] = ['teng', 'soat', 'ktu'];
/** Hozir a'zo: chiqarilganda `gacha` shu kun yoki kecha bo'ladi (server o'qishida shu kun ham qaytadi). */
const faolmi = (a: { gacha: string | null }, bugun: string) => !a.gacha || a.gacha > bugun;
const kecha = (sana: string) => new Date(Date.parse(`${sana}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

export function HrBrigada({ kid, oy, d }: { kid: number; oy: string; d: HrXodimlarJavob }) {
  const yozadi = useRuxsat('hr.tabel.write');
  /* Naryad smetadan quriladi va smeta.read so'raydi: kadrlar xodimi faqat brigada tarkibini yuritadi. */
  const naryadOqiydi = useRuxsat('smeta.read');
  const [brigadalar, setBrigadalar] = useState<MBrigada[] | null>(null);
  const [kadrlar, setKadrlar] = useState<MKadr[]>([]);
  const [xato, setXato] = useState('');
  const [tanlanganId, setTanlanganId] = useState<number | null>(null);
  const [yangiNom, setYangiNom] = useState('');
  const [yangiBrigadir, setYangiBrigadir] = useState('');
  const [naryadlar, setNaryadlar] = useState<Naryad[] | null>(null);
  const [naryadXato, setNaryadXato] = useState(false);
  const [band, setBand] = useState(false);
  /** Serverdagi taqsimotlar. undefined - o'qilmoqda yoki o'qilmadi (saqlash yopiq), null - server hali yangilanmagan (eskicha, shu qurilmada). */
  const [taqsimlar, setTaqsimlar] = useState<HrTaqsim[] | null | undefined>(undefined);
  const [taqsimXato, setTaqsimXato] = useState(false);
  const [pulKoradi, setPulKoradi] = useState(false);

  const yukla = useCallback(async () => {
    const r = await brigadalarOl(kid, { sana: bugunToshkent() });
    if (!r.ok) { setXato(maydonXato(r)); setBrigadalar([]); return; }
    setXato(''); setBrigadalar(r.brigadalar.filter((b) => b.holat === 'faol')); setKadrlar(r.kadrlar);
  }, [kid]);
  const naryadYukla = useCallback(async () => {
    if (!naryadOqiydi) return;
    const royxat = await naryadlarOl(kid, { limit: 60 });
    if (!royxat) { setNaryadXato(true); setNaryadlar([]); return; }
    const hammasi = await Promise.all(royxat.filter((n) => n.holat !== 'bekor').map((n) => naryadOl(kid, n.id)));
    setNaryadXato(hammasi.some((n) => !n));
    setNaryadlar(hammasi.filter((n): n is Naryad => !!n));
  }, [kid, naryadOqiydi]);
  const taqsimYukla = useCallback(async () => {
    const r = await hrTaqsimOl(kid);
    if (r.ok === false) { const yoq = (r as { code?: string }).code === 'FUNKSIYA_YOQ'; setTaqsimlar(yoq ? null : undefined); setTaqsimXato(!yoq); return; }
    setTaqsimXato(false); setTaqsimlar(r.taqsimlar); setPulKoradi(r.hammasi);
  }, [kid]);
  useEffect(() => { void yukla(); void naryadYukla(); void taqsimYukla(); }, [yukla, naryadYukla, taqsimYukla]);

  const b = brigadalar?.find((x) => x.id === tanlanganId) ?? brigadalar?.[0] ?? null;
  const faolAzolar = b ? b.azolar.filter((a) => faolmi(a, bugunToshkent())) : [];

  const brigadaQosh = async () => {
    setBand(true);
    const r = await brigadaSaqla({ kompaniyaId: kid, nom: yangiNom.trim(), brigadirKadrId: yangiBrigadir ? Number(yangiBrigadir) : null });
    setBand(false);
    if (!r.ok) { toast(maydonXato(r), 'danger'); return; }
    toast(t('Brigada yaratildi'), 'ok'); setYangiNom(''); setYangiBrigadir(''); if (typeof r.id === 'number') setTanlanganId(r.id); await yukla();
  };
  const azo = async (kadrId: number, amal: 'qosh' | 'chiqar') => {
    if (!b) return;
    const bugun = bugunToshkent();
    const a = b.azolar.find((x) => x.kadr_id === kadrId);
    let sana = bugun;
    if (amal === 'chiqar') {
      if (!a) return;
      const tasdiq = await tasdiqSora({
        sarlavha: t('Brigadadan chiqarish'), matn: t('{ism} «{nom}» brigadasidan chiqarilsinmi? Tabel va naryad tarixi saqlanadi.', { ism: a.ism, nom: b.nom }),
        tasdiqMatni: t('Chiqarish'), bekorMatni: t('Bekor qilish'), xavfli: true,
      });
      if (!tasdiq) return;
      /* Server «shu sanagacha a'zo» deb yozadi: oldin qo'shilgan bo'lsa oxirgi kun — kecha. */
      if (a.dan < bugun) sana = kecha(bugun);
    }
    setBand(true);
    const r = await brigadaAzo({ kompaniyaId: kid, brigadaId: b.id, kadrId, amal, sana });
    setBand(false);
    if (!r.ok) { toast(maydonXato(r), 'danger'); return; }
    if (amal === 'chiqar') toast(t('{ism} brigadadan chiqarildi', { ism: a!.ism }), 'ok');
    else if (a && !faolmi(a, bugun)) toast(t('{ism} bugun chiqarilgan: shu brigadaga ertadan qayta qo‘shish mumkin.', { ism: a.ism }), 'warn');
    await yukla();
  };
  const yopish = async () => {
    if (!b) return;
    const tasdiq = await tasdiqSora({
      sarlavha: t('Brigadani yopish'), matn: t('«{nom}» brigadasi ro‘yxatdan olinsinmi? A’zoliklar yopiladi, naryad va tabel tarixi saqlanadi.', { nom: b.nom }),
      tasdiqMatni: t('Yopish'), bekorMatni: t('Bekor qilish'), xavfli: true,
    });
    if (!tasdiq) return;
    setBand(true);
    const r = await brigadaSaqla({ kompaniyaId: kid, brigadaId: b.id, kutilganVersiya: b.versiya, nom: b.nom, brigadirKadrId: b.brigadir_kadr_id, holat: 'yopilgan' });
    setBand(false);
    if (!r.ok) { toast(maydonXato(r), 'danger'); return; }
    toast(t('Brigada yopildi'), 'ok'); setTanlanganId(null); await yukla();
  };

  const brigadaNaryadlari = useMemo(() => (b ? (naryadlar ?? []).filter((n) => n.brigada === b.nom) : []), [naryadlar, b]);

  return (
    <div className="flex flex-col gap-3" data-testid="hr-brigada">
      {xato && <div className="rounded-md border border-danger p-2 text-[13px] text-danger" role="alert">{xato}</div>}
      <div className="flex flex-wrap gap-2">
        {(brigadalar ?? []).map((x) => (
          <button key={x.id} type="button" aria-pressed={b?.id === x.id} onClick={() => setTanlanganId(x.id)}
            className={`min-h-14 rounded-md border px-3 py-1 text-left ${b?.id === x.id ? 'border-accent bg-surface' : 'border-border'}`}>
            <div className="text-[13px] font-semibold text-text">{x.nom}</div>
            <div className="text-[11.5px] text-text-mute">{x.brigadir ?? t('brigadirsiz')} · {t('{n} kishi', { n: x.azolar.filter((a) => faolmi(a, bugunToshkent())).length })}</div>
          </button>
        ))}
        {brigadalar == null && <span className="text-[13px] text-text-mute">{t('Yuklanmoqda…')}</span>}
        {brigadalar?.length === 0 && !xato && <span className="self-center text-[13px] text-text-dim">{t('Brigada hali yo‘q — birinchisini shu yerda yarating.')}</span>}
      </div>
      {yozadi && (
        <div className="flex flex-wrap items-center gap-2">
          <input className={`${kirit} w-44`} value={yangiNom} onChange={(e) => setYangiNom(e.target.value)} placeholder={t('Yangi brigada nomi')} aria-label={t('Yangi brigada nomi')} />
          <select className={kirit} value={yangiBrigadir} onChange={(e) => setYangiBrigadir(e.target.value)} aria-label={t('Brigadir')}>
            <option value="">{t('— brigadir —')}</option>{d.xodimlar.map((x) => <option key={x.kadr_id} value={x.kadr_id}>{x.ism}</option>)}
          </select>
          <button type="button" className="fz-btn min-h-11" disabled={band || !yangiNom.trim()} onClick={() => void brigadaQosh()}><Plus size={14} /> {t('Brigada yaratish')}</button>
        </div>
      )}
      {b && (
        <>
          <section className="rounded-md border border-border bg-surface p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="m-0 text-[14px] font-semibold text-text">{t('Tarkib')} · {b.nom}</h3>
              {yozadi && <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => void yopish()}>{t('Brigadani yopish')}</button>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {faolAzolar.map((a) => (
                <span key={a.azo_id} className="fz-chip flex items-center gap-1">{a.ism}
                  {yozadi && <button type="button" className="min-h-8 min-w-8" aria-label={t('{ism}ni brigadadan chiqarish', { ism: a.ism })} disabled={band} onClick={() => void azo(a.kadr_id, 'chiqar')}>×</button>}
                </span>
              ))}
              {yozadi && (
                <label className="flex items-center gap-1 text-[12px] text-text-mute"><UserPlus size={14} />
                  <select className={kirit} value="" disabled={band} onChange={(e) => { if (e.target.value) void azo(Number(e.target.value), 'qosh'); }} aria-label={t('A’zo qo‘shish')}>
                    <option value="">{t('A’zo qo‘shish')}</option>{kadrlar.filter((k) => !faolAzolar.some((a) => a.kadr_id === k.kadr_id)).map((k) => <option key={k.kadr_id} value={k.kadr_id}>{k.ism}</option>)}
                  </select>
                </label>
              )}
            </div>
          </section>
          {naryadOqiydi && <YangiNaryad key={`n${b.id}`} kid={kid} oy={oy} d={d} b={b} naryadlar={naryadlar} naryadXato={naryadXato} onYaratildi={naryadYukla} />}
          {naryadOqiydi && <section className="flex flex-col gap-2">
            <h3 className="text-[14px] font-semibold text-text">{t('Naryadlar va taqsimot')}</h3>
            {naryadXato && <div className="text-[12px] text-warn">{t('Ba’zi naryadlar o‘qilmadi: ro‘yxat to‘liq emas.')}</div>}
            {naryadlar && brigadaNaryadlari.length === 0 && <div className="text-[13px] text-text-dim">{t('Bu brigadaga naryad hali yo‘q.')}</div>}
            {taqsimXato && <div className="text-[12px] text-warn">{t('Saqlangan taqsimotlar o‘qilmadi: hozir saqlab bo‘lmaydi. Sahifani yangilang.')}</div>}
            {taqsimlar !== undefined || taqsimXato ? brigadaNaryadlari.map((n) => { const s = taqsimlar?.find((x) => x.naryad_id === n.id); return <Taqsimot key={`${n.id}:${s?.versiya ?? 0}`} kid={kid} n={n} b={b} saqlangan={s} rejim={taqsimlar === null ? 'qurilma' : taqsimXato ? 'yopiq' : yozadi && pulKoradi ? 'server' : 'yopiq'} onSaqlandi={taqsimYukla} obyektNom={d.obyektlar.find((o) => o.id === n.obyekt_id)?.nom ?? n.obyekt_nom ?? ''} />; }) : null}
          </section>}
        </>
      )}
    </div>
  );
}

type Narx = 'smeta' | 'karta' | 'keyin';
const NARX_NOMI: Record<Narx, string> = { smeta: 'Smeta mehnati narxida', karta: 'Ish kartasidagi usta narxida', keyin: 'Narxni keyin kelishamiz' };

function YangiNaryad({ kid, oy, d, b, naryadlar, naryadXato, onYaratildi }: {
  kid: number; oy: string; d: HrXodimlarJavob; b: MBrigada; naryadlar: Naryad[] | null; naryadXato: boolean; onYaratildi: () => unknown;
}) {
  const yozadi = useRuxsat('smeta.write');
  const [obyektId, setObyektId] = useState(() => (d.obyektlar.length === 1 ? String(d.obyektlar[0].id) : ''));
  const [rejim, setRejim] = useState<TaklifRejim>('qolgan');
  const [narx, setNarx] = useState<Narx>('smeta');
  const bugun = bugunToshkent();
  const [dan, setDan] = useState(bugun.startsWith(oy) ? bugun : `${oy}-01`);
  const [gacha, setGacha] = useState(() => { const [y, m] = oy.split('-').map(Number); return `${oy}-${new Date(y, m, 0).getDate()}`; });
  const [qidiruv, setQidiruv] = useState('');
  const [takliflar, setTakliflar] = useState<NaryadTaklif[] | null>(null);
  /** Hajmi qolgan, lekin smetada mehnat (ЧЕЛ) resursi yo'q ishlar: taklif qilinmaydi, soni aytiladi. */
  const [mehnatsiz, setMehnatsiz] = useState(0);
  const [kartalar, setKartalar] = useState<IshKarta[]>([]);
  const [tanlov, setTanlov] = useState<Record<number, boolean>>({});
  const [kesildi, setKesildi] = useState(false);
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  const operatsiya = useRef<string | null>(null);

  const taklifQil = async () => {
    const oid = Number(obyektId);
    if (!oid || !naryadlar) return;
    setBand(true); setXato(''); setTakliflar(null); setTanlov({}); setHajmlar({}); operatsiya.current = null;
    try {
      const [ishlar, holat, k] = await Promise.all([
        sbOqi<{ id: number; kod: string | null; nom: string | null; tartib: number | null }>({ jadval: 't2_qator', filtr: `obyekt_id=eq.${oid}&tur=eq.bl`, ustunlar: 'id,kod,nom,tartib', tartib: 'id.asc', limit: 5000 }),
        sbOqi<{ qator_id: number; fakt_hajm: number | null; smeta_hajm: number | null }>({ jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${oid}&tur=eq.bl`, ustunlar: 'qator_id,fakt_hajm,smeta_hajm', limit: 5000 }),
        kartalarOl(kid),
      ]);
      if (!ishlar.ok || !holat.ok || !Array.isArray(ishlar.qatorlar) || !Array.isArray(holat.qatorlar)) { setXato(t('Smeta ishlari o‘qilmadi.')); return; }
      const son = (x: unknown) => (x == null || x === '' ? null : Number(x));
      const fakt = new Map(holat.qatorlar.map((h) => [Number(h.qator_id), { fakt_hajm: son(h.fakt_hajm), smeta_hajm: son(h.smeta_hajm) }]));
      const naryadda = naryaddagiHajm(naryadlar.filter((n) => n.obyekt_id === oid));
      const soz = qidiruv.trim().toLowerCase();
      const nomzod = ishlar.qatorlar.filter((q) => {
        if (soz && !`${q.kod ?? ''} ${q.nom ?? ''}`.toLowerCase().includes(soz)) return false;
        const f = fakt.get(q.id);
        if (rejim === 'bajarilgan') return (f?.fakt_hajm ?? 0) - (naryadda.get(q.id)?.jami ?? 0) > 0;
        return (f?.smeta_hajm ?? 0) - (f?.fakt_hajm ?? 0) - (naryadda.get(q.id)?.ochiq ?? 0) > 0;
      }).sort((a, c) => (a.tartib ?? 0) - (c.tartib ?? 0));
      setKesildi(nomzod.length > 200);
      const toliq = nomzod.length ? await qatorlarOl(kid, nomzod.slice(0, 200).map((q) => q.id)) : { qatorlar: [] };
      if (!toliq) { setXato(t('Smeta resurslari o‘qilmadi.')); return; }
      setKartalar(k?.kartalar ?? []);
      const topildi = naryadTakliflari(toliq.qatorlar, fakt, naryadda, rejim);
      setMehnatsiz(Math.max(0, toliq.qatorlar.length - topildi.length)); setTakliflar(topildi.slice(0, 40));
    } finally { setBand(false); }
  };

  const [hajmlar, setHajmlar] = useState<Record<number, string>>({});
  const hajmli = (x: NaryadTaklif) => taklifHajmi(x, Number((hajmlar[x.q.id] ?? '').replace(',', '.')), rejim);
  const tanlangan = (takliflar ?? []).filter((x) => tanlov[x.q.id]).map(hajmli);
  const chelSoat = tanlangan.reduce((s, x) => s + (x.normaSoat ?? 0), 0);
  const kishi = Math.max(1, b.azolar.filter((a) => faolmi(a, bugun)).length);
  const sigim = dan && gacha ? brigadaSigimi(kishi, dan, gacha) : 0;
  const narxi = (x: NaryadTaklif): number | null => (narx === 'smeta' ? x.mehnatBirlik : narx === 'karta' ? ustaNarxTaklif(x.q.id, kartalar) : null);
  const yarat = async () => {
    if (!tanlangan.length) return;
    setBand(true);
    operatsiya.current ??= yangiOperationId();
    const r = await naryadYarat({
      kompaniyaId: kid, operationId: operatsiya.current, obyektId: Number(obyektId), ustaNom: b.brigadir ?? b.nom,
      ustaFoydalanuvchiId: d.xodimlar.find((x) => x.kadr_id === b.brigadir_kadr_id)?.foydalanuvchi_id ?? null,
      brigada: b.nom, davrDan: dan || null, davrGacha: gacha || null,
      qatorlar: tanlangan.map((x) => ({ qator_id: x.q.id, hajm: x.hajm, usta_narx: narxi(x), norma_chel_soat: x.normaSoat, smeta_mehnat_birlik: x.mehnatBirlik, fakt_boshida: x.faktBoshida })),
    });
    setBand(false);
    if (!r.ok) { toast(`${t('Naryad yaratilmadi')}: ${r.error ?? r.code ?? ''}`, 'danger'); return; }
    toast(t('Naryad {raqam} yaratildi', { raqam: r.raqam ?? '' }), 'ok');
    operatsiya.current = null; setTakliflar(null); setTanlov({});
    await onYaratildi();
  };

  if (!yozadi) return <p className="m-0 text-[12px] text-text-mute">{t('Naryad berish uchun smetaga yozish ruxsati kerak.')}</p>;
  return (
    <section className="rounded-md border border-border bg-surface p-3" data-testid="hr-yangi-naryad">
      <h3 className="mb-2 text-[14px] font-semibold text-text">{t('Smetadan naryad')}</h3>
      <div className="flex flex-wrap items-center gap-2">
        <select className={`${kirit} max-w-full`} value={obyektId} onChange={(e) => { setObyektId(e.target.value); setTakliflar(null); }} aria-label={t('Obyekt')}>
          <option value="">{t('— obyekt —')}</option><ObyektOptionlari yordamchi obyektlar={d.obyektlar} />
        </select>
        {(['qolgan', 'bajarilgan'] as const).map((k) => <button key={k} type="button" aria-pressed={rejim === k} className={`fz-chip min-h-11 ${rejim === k ? 'fz-chip--accent' : ''}`} onClick={() => { setRejim(k); setTakliflar(null); }}>{k === 'qolgan' ? t('Qolgan ish') : t('Bajarilgan, naryadsiz')}</button>)}
        <input className={`${kirit} w-40`} value={qidiruv} onChange={(e) => setQidiruv(e.target.value)} placeholder={t('Ish nomi (ixtiyoriy)')} aria-label={t('Ish nomi (ixtiyoriy)')} />
        <button type="button" className="fz-btn fz-btn--primary min-h-11" disabled={band || !obyektId || !naryadlar} onClick={() => void taklifQil()}>{t('Taklif qilish')}</button>
      </div>
      {xato && <p className="mb-0 mt-2 text-[13px] text-danger" role="alert">{xato}</p>}
      {takliflar && (
        <div className="mt-2 flex flex-col gap-2">
          {naryadXato && <p className="m-0 text-[12px] text-warn">{t('Ba’zi naryadlar o‘qilmadi: hajm takrorlanishi mumkin, tekshiring.')}</p>}
          {kesildi && <p className="m-0 text-[12px] text-text-mute">{t('Ishlar ko‘p: birinchi 200 tasi ko‘rildi. Nom bilan qidiring.')}</p>}
          {takliflar.length === 0 && <p className="m-0 text-[13px] text-text-dim">{t('Mehnat resursli mos ish topilmadi.')}</p>}
          {mehnatsiz > 0 && <p className="m-0 text-[13px] text-text-dim" data-testid="taklif-mehnatsiz">{t('Smetada mehnati yo‘q ishlar: {n} ta. Ularga naryadni o‘zingiz tuzasiz:', { n: mehnatsiz })} <Link className="inline-flex min-h-11 items-center underline" to="/admin/naryad">{t('Naryadlar sahifasi')}</Link></p>}
          <div className="max-h-[46vh] overflow-auto">
            {takliflar.map((asl) => {
              const x = hajmli(asl);
              return (
                <div key={x.q.id} className="border-t border-border py-1 text-[13px]">
                  <label className="flex min-h-12 items-start gap-2">
                    <input type="checkbox" className="mt-1 h-5 w-5" checked={!!tanlov[x.q.id]} onChange={(e) => { operatsiya.current = null; setTanlov((s) => ({ ...s, [x.q.id]: e.target.checked })); }} />
                    <span className="min-w-0 flex-1"><span className="block text-text">{x.q.nom}</span>
                      <span className="text-[11.5px] text-text-mute">{x.q.kod} · {x.hajm} {x.q.birlik} · {t('chel-soat')}: {x.normaSoat ?? '—'}</span></span>
                    <span className="whitespace-nowrap font-semibold tabular-nums"><FmtN val={x.mehnat} /></span>
                  </label>
                  {!!tanlov[x.q.id] && (
                    <label className="ml-7 flex flex-wrap items-center gap-2 text-[11.5px] text-text-mute">{t('Naryad hajmi ({b}), ko‘pi bilan {n}', { b: x.q.birlik ?? '', n: asl.hajm })}
                      <input className="input h-9 w-28 px-2 text-[13px]" inputMode="decimal" value={hajmlar[x.q.id] ?? String(asl.hajm)} onChange={(e) => { operatsiya.current = null; setHajmlar((s) => ({ ...s, [x.q.id]: e.target.value })); }} />
                    </label>
                  )}
                </div>
              );
            })}
          </div>
          {sigim > 0 && chelSoat > sigim && (
            <p className="fz-note fz-note--warn m-0 text-[12px]" role="status" data-testid="naryad-sigim">
              {t('Tanlangan ish {h} chel-soat. {k} kishi bu davrda taxminan {s} chel-soat ishlaydi (8 soatlik kun, yakshanbasiz): hajmni kamaytiring yoki muddatni uzaytiring.', { h: Math.round(chelSoat), k: kishi, s: sigim })}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {(Object.keys(NARX_NOMI) as Narx[]).map((k) => <button key={k} type="button" aria-pressed={narx === k} className={`fz-chip min-h-11 ${narx === k ? 'fz-chip--accent' : ''}`} onClick={() => { operatsiya.current = null; setNarx(k); }}>{t(NARX_NOMI[k])}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-text-mute">
            <label>{t('Dan')} <input type="date" className={kirit} value={dan} onChange={(e) => { operatsiya.current = null; setDan(e.target.value); }} /></label>
            <label>{t('Gacha')} <input type="date" className={kirit} value={gacha} onChange={(e) => { operatsiya.current = null; setGacha(e.target.value); }} /></label>
            <button type="button" className="fz-btn fz-btn--primary ml-auto min-h-11" disabled={band || !tanlangan.length} onClick={() => void yarat()}>{t('Naryad berish ({n} ish)', { n: tanlangan.length })}</button>
          </div>
        </div>
      )}
    </section>
  );
}

function Taqsimot({ kid, n, b, obyektNom, saqlangan, rejim, onSaqlandi }: { kid: number; n: Naryad; b: MBrigada; obyektNom: string; saqlangan?: HrTaqsim; rejim: 'server' | 'qurilma' | 'yopiq'; onSaqlandi: Qayta }) {
  const [ochiq, setOchiq] = useState(false);
  const [asos, setAsos] = useState<'narx' | 'smeta'>(saqlangan?.asos ?? 'narx');
  const [usul, setUsul] = useState<TaqsimUsul | null>(() => saqlangan?.usul ?? (rejim === 'qurilma' ? taqsimotlarOl(kid)[String(n.id)]?.usul ?? null : null));
  const [ktu, setKtu] = useState<Record<number, string>>(() => Object.fromEntries((saqlangan?.qatorlar ?? []).map((x) => [x.kadr_id, String(x.ktu ?? 1)])));
  const [band, setBand] = useState(false);
  const amal = useRef<{ shakl: string; id: string }>({ shakl: '', id: '' });
  const [davomat, setDavomat] = useState<MDavomat[] | null>(null);
  const [soatXato, setSoatXato] = useState('');
  const [bytes, setBytes] = useState<{ b: Uint8Array; nom: string } | null>(null);
  const j = useMemo(() => naryadJami(n.qatorlar, n.holat === 'berildi' ? 'reja' : 'amalda'), [n]);
  const jami = asos === 'narx' ? (j.narxsizSoni ? null : j.ustaSumma) : (j.smetasizSoni ? null : j.smetaMehnat);
  const dan = n.davr_dan ?? n.yaratildi.slice(0, 10);
  const gacha = n.davr_gacha ?? bugunToshkent();
  const azolar = b.azolar.filter((a) => { return a.dan <= gacha && (!a.gacha || dan <= a.gacha); });
  const soatlar = useMemo(() => davrSoati(davomat ?? [], dan, gacha), [davomat, dan, gacha]);
  const qatorlar = azolar.map((a) => ({ kadr_id: a.kadr_id, ism: a.ism, soat: davomat && soatlar.has(a.kadr_id) ? soatlar.get(a.kadr_id)! : null, ktu: Number((ktu[a.kadr_id] ?? '1').replace(',', '.')) || 0 }));
  const v = taqsimVariantlari(jami, qatorlar);

  useEffect(() => {
    if (!ochiq || davomat) return;
    void davomatOl(kid, n.obyekt_id, dan, gacha).then((r) => { if (r.ok) setDavomat(r.qatorlar); else { setDavomat([]); setSoatXato(maydonXato(r)); } });
  }, [ochiq, davomat, kid, n.obyekt_id, dan, gacha]);

  const tanla = (u: TaqsimUsul) => {
    if (v[u].some((x) => x == null)) return;
    setUsul(u);
    if (rejim !== 'qurilma') return;
    const ulush: Record<string, number> = Object.fromEntries(qatorlar.map((a, i) => [String(a.kadr_id), v[u][i] as number]));
    /* Brigadir a'zo bo'lmasa: naryad puli a'zolarga bo'lingan, unga qayta yozilmaydi. */
    if (b.brigadir_kadr_id != null) ulush[String(b.brigadir_kadr_id)] ??= 0;
    taqsimotYoz(kid, n.id, { oy: naryadOyi(n), usul: u, raqam: n.raqam, ulush });
    toast(t('Variant tanlandi: hisob varaqalarida ko‘rinadi'), 'ok');
  };
  /** Serverga: brigadir a'zo bo'lmasa u 0 ulush bilan yoziladi (naryad puli a'zolarga bo'lingan, unga qayta sanalmaydi). */
  const saqla = async () => {
    if (!usul || band || v[usul].some((x) => x == null)) return;
    const yuk = qatorlar.map((a, i) => ({ kadr_id: a.kadr_id, ktu: a.ktu, soat: a.soat, summa: v[usul][i] as number }));
    if (b.brigadir_kadr_id != null && !yuk.some((x) => x.kadr_id === b.brigadir_kadr_id)) yuk.push({ kadr_id: b.brigadir_kadr_id, ktu: 0, soat: null, summa: 0 });
    const shakl = JSON.stringify([usul, asos, yuk]);
    if (amal.current.shakl !== shakl) amal.current = { shakl, id: yangiOperationId() };
    setBand(true);
    const r = await naryadTaqsimYoz({ kompaniyaId: kid, naryadId: n.id, kutilganVersiya: saqlangan?.versiya ?? 0, usul, asos, jami: Math.round(yuk.reduce((s, x) => s + Math.round(x.summa * 100), 0)) / 100, qatorlar: yuk, operationId: amal.current.id });
    setBand(false);
    if (!r.ok) { const kim = (r as { odamlar?: unknown }).odamlar; toast(maydonXato(r) + (Array.isArray(kim) && kim.length ? ` ${kim.join(', ')}` : ''), 'danger'); return; }
    toast(t('Taqsimot saqlandi: buxgalter va ishchilar hisob varaqasida shuni ko‘radi'), 'ok');
    await onSaqlandi();
  };
  const eskirgan = saqlangan?.eskirgan === true || saqlangan?.jami != null && jami != null && saqlangan.asos === asos && Math.round(saqlangan.jami * 100) !== Math.round(jami * 100);
  const korNaryad = async () => {
    const { naryadHujjat } = await import('../../lib/naryad/hujjat');
    setBytes({ b: naryadHujjat(n, { obyektNom }).bytes, nom: `${t('Naryad')} ${n.raqam}` });
  };
  const korTaqsim = async () => {
    if (!usul) return;
    const { taqsimotHujjat } = await import('../../lib/hr/zanjir-hujjat');
    const ru: Record<TaqsimUsul, string> = { teng: 'поровну', soat: 'по отработанным часам', ktu: v.ktuSoatBilan ? 'по КТУ × часы' : 'по КТУ' };
    setBytes({ nom: `${t('Taqsimot')} ${n.raqam}`, b: taqsimotHujjat({ raqam: n.raqam, brigada: b.nom, obyekt: obyektNom, davr: `${dan} — ${gacha}`, usul: ru[usul], jami, azolar: qatorlar.map((a, i) => ({ ism: a.ism, soat: a.soat, ktu: a.ktu, summa: v[usul][i] })) }) });
  };

  return (
    <article className="rounded-md border border-border bg-surface p-3" data-testid={`naryad-${n.id}`}>
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <b className="text-text">{n.raqam}</b><span className="fz-chip">{t(HOLAT_NOMI[n.holat])}</span><span className="text-text-mute">{obyektNom}</span>{saqlangan?.usul && <span className="fz-chip">{t('Bo‘lingan: {u}', { u: t(TAQSIM_NOMI[saqlangan.usul]) })}</span>}
        <span className="ml-auto text-[16px] font-semibold tabular-nums"><FmtN val={jami} /></span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="fz-btn fz-btn--primary min-h-11" aria-expanded={ochiq} onClick={() => setOchiq((x) => !x)}>{t('Taqsimlash')}</button>
        <button type="button" className="fz-btn min-h-11" onClick={() => void korNaryad()}><Eye size={14} /> {t('Naryadni ko‘rish')}</button>
        <Link className="fz-btn min-h-11 no-underline" to={`/admin/naryad?id=${n.id}`}>{t('Qabul va hisoblash')}</Link>
      </div>
      {ochiq && (
        <div className="mt-2 flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {(['narx', 'smeta'] as const).map((k) => <button key={k} type="button" aria-pressed={asos === k} className={`fz-chip min-h-11 ${asos === k ? 'fz-chip--accent' : ''}`} onClick={() => setAsos(k)}>{k === 'narx' ? t('Kelishilgan narx') : t('Smeta mehnati')}</button>)}
          </div>
          {jami == null && <p className="m-0 text-[12px] text-warn">{asos === 'narx' ? t('Narxi kelishilmagan ish bor: summa noma’lum. «Smeta mehnati» ni tanlang yoki narxni kiriting.') : t('Smeta mehnati noma’lum ish bor.')}</p>}
          {soatXato && <p className="m-0 text-[12px] text-warn">{soatXato}</p>}
          {davomat && !v.ktuSoatBilan && <p className="m-0 text-[12px] text-text-mute">{t('Bu davrda obyekt tabelida soat yo‘q: soat bo‘yicha variant hisoblanmaydi.')}</p>}
          {azolar.length === 0 && <p className="m-0 text-[13px] text-text-dim">{t('Brigadada a’zo yo‘q.')}</p>}
          <div className="grid grid-cols-3 gap-1 text-[11.5px]">
            {USULLAR.map((u) => <button key={u} type="button" aria-pressed={usul === u} disabled={!qatorlar.length || v[u].some((x) => x == null)} onClick={() => tanla(u)} className={`fz-btn h-auto min-h-11 min-w-0 justify-center whitespace-normal break-words text-center leading-tight ${usul === u ? 'fz-btn--primary' : ''}`}>{t(TAQSIM_NOMI[u])}</button>)}
          </div>
          {qatorlar.map((a, i) => (
            <div key={a.kadr_id} className="border-t border-border pt-1" data-testid="taqsim-azo">
              <div className="flex items-center gap-2 text-[13px]"><span className="flex-1 text-text">{a.ism}</span>
                <span className="text-[11.5px] text-text-mute">{t('{n} soat', { n: a.soat ?? '—' })}</span>
                <label className="flex items-center gap-1 text-[11.5px] text-text-mute">{t('KTU')}<input className="input h-9 w-16 px-2 text-[13px]" inputMode="decimal" value={ktu[a.kadr_id] ?? '1'} onChange={(e) => setKtu((s) => ({ ...s, [a.kadr_id]: e.target.value }))} /></label>
              </div>
              <div className="grid grid-cols-3 gap-1 text-right text-[13px] tabular-nums">
                {USULLAR.map((u) => <span key={u} className={`rounded-sm px-1 ${usul === u ? 'bg-surface-2 font-semibold' : ''}`}><FmtN val={v[u][i]} /></span>)}
              </div>
            </div>
          ))}
          {eskirgan && <p className="m-0 text-[12px] text-warn">{t('Naryad summasi saqlangan taqsimotdan keyin o‘zgargan: qayta saqlang. Ungacha ulushlar daromadga kirmaydi.')}</p>}
          {rejim === 'server' && (n.holat === 'berildi' || n.holat === 'bajarildi') && <p className="m-0 text-[12px] text-text-dim">{t('Ulushlar naryad qabul qilingach daromadga qo‘shiladi.')}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {rejim === 'server' && <button type="button" className="fz-btn fz-btn--primary min-h-11" disabled={band || !usul || v[usul].some((x) => x == null)} onClick={() => void saqla()}>{band ? t('Saqlanmoqda…') : t('Taqsimotni saqlash')}</button>}
            <button type="button" className="fz-btn min-h-11" disabled={!usul || v[usul].some((x) => x == null)} onClick={() => void korTaqsim()}><Eye size={14} /> {t('Taqsimot varag‘i')}</button>
          </div>
        </div>
      )}
      {bytes && <HrKorish bytes={bytes.b} sarlavha={bytes.nom} onClose={() => setBytes(null)} />}
    </article>
  );
}
