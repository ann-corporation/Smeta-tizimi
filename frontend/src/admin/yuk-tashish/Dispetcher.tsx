/**
 * /admin/yuk-dispetcher — logistika firmasi dispetcheri: (1) kelgan buyurtmalar (ochiq lenta), (2) tanlash → O'Z mashinasi va haydovchisini biriktirish
 * (sig'im — mavjud moslik funksiyasi, faqat o'qiladi), (3) firmaning barcha reyslari va hujjat holati, har reysdan «Hujjatlar» ekraniga o'tish.
 * Qabul — mavjud `qabul` amali (tashuvchi_id + mashina_id), tayinlash — mavjud `tayinla` amali. Narx QQS siz; narxsiz yukda taklif narxi so'raladi.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { SkeletKartalar } from '../../umumiy/ui/Yuza';
import { t } from '../../i18n/til';
import { havolaBandlari, nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { yukMoslik, type Moslik } from '../../lib/yuk-tashish/moslik';
import { reysHujjatQisqa } from '../../lib/yuk-tashish/bitim-hujjat';
import { YT_XATO, ytPark, ytReys, ytTayinla, type MashinaQator, type MenikiBron, type ParkHaydovchi } from '../../api/t2-yuk-tashish';
import { serverYoq, yhLenta, yhQabul, yhXato, type LentaYuk } from '../../api/t2-yuk-hujjat';
import { toast } from '../../umumiy/ui/Toast';
import { TashuvchiBosh } from './TashuvchiBosh';
import { kunHolatlari, MeningTransportim, useTransport } from './MeningTransportim';
import { yhOl } from '../../api/t2-yuk-hujjat';
import { kechikish, KECHIKISH_MATN, sigimTartib, tayinlashTosiqi, type Kechikish } from '../../lib/yuk-tashish/park';
import { bugunToshkent } from '../../lib/aosr-sana';

const TUGMA = 'min-h-[44px] rounded-lg px-3 text-[14px] font-semibold disabled:opacity-50';
const SIGIM_NOM: Record<Moslik['sigim'], string> = { mos: 'Sig‘adi', yetmaydi: 'Sig‘maydi', nomalum: 'Sig‘im noma’lum' };
export const KEYINGI_NOM: Record<string, string> = {
  haydovchi_tayinlash: 'Haydovchi tayinlang', haydovchi_keldi: 'Haydovchi yuklash joyiga kelishi kerak', yuklash: 'Yuklash', yetkazish: 'Yo‘lda — yetkazish',
  yuk_egasi_tasdigi: 'Yuk egasining tasdig‘i kutilmoqda', tugadi: 'Yopildi',
};

/** Yuk uchun mashinalar sig'im bo'yicha tartiblangan: mos → noma'lum → sig'maydi. */
export function mashinaTanlov(y: Pick<LentaYuk, 'tonna' | 'hajm_m3'>, mashinalar: readonly MashinaQator[]) {
  const tartib: Record<Moslik['sigim'], number> = { mos: 0, nomalum: 1, yetmaydi: 2 };
  return mashinalar.filter((m) => m.holat !== 'arxiv')
    .map((m) => ({ m, moslik: yukMoslik({ tonna: y.tonna, hajm_m3: y.hajm_m3 }, [m], null, 0) }))
    .sort((a, b) => tartib[a.moslik.sigim] - tartib[b.moslik.sigim] || a.m.id - b.m.id);
}

type Park = { tashuvchi_id: number; tur: 'yakka' | 'firma'; haydovchilar: ParkHaydovchi[]; mashinalar: MashinaQator[] };

export function LentaKarta({ y, park, onQabul, band }: { y: LentaYuk; park: Park; onQabul: (mashinaId: number, narx: number | null) => void; band: boolean }) {
  const variantlar = useMemo(() => mashinaTanlov(y, park.mashinalar), [y, park.mashinalar]);
  const [mashina, setMashina] = useState<number | null>(variantlar.find((v) => v.moslik.sigim !== 'yetmaydi')?.m.id ?? null);
  const [narx, setNarx] = useState('');
  const narxKerak = y.narx_taklif_qqs_siz == null;
  const narxSon = narx.trim() === '' ? null : Number(narx.replace(/\s/g, '').replace(',', '.'));
  return (
    <li className="rounded-xl border border-border p-3">
      <div className="font-semibold">{y.nom}</div>
      <div className="text-[14px]">{y.a_nom ?? '—'} → {y.b_nom ?? '—'}{y.masofa_km != null ? ` · ${y.masofa_km} km` : ''}</div>
      <div className="text-[13px] text-text-mute">
        {y.tonna != null ? `${y.tonna} t` : t('og‘irlik noma’lum')}{y.hajm_m3 != null ? ` · ${y.hajm_m3} m³` : ''}
        {' · '}{y.narx_taklif_qqs_siz != null ? `${t('Narx (QQS siz)')}: ${y.narx_taklif_qqs_siz.toLocaleString('ru-RU')}` : t('Narx taklif qilinadi')}
      </div>
      <fieldset className="mt-2">
        <legend className="text-[13px] font-semibold">{t('O‘z mashinangiz')}</legend>
        {variantlar.length === 0 && <p className="text-[13px] text-text-mute">{t('Parkda mashina yo‘q — avval «Reyslarim» bo‘limida mashina qo‘shing')}</p>}
        <div className="mt-1 flex flex-col gap-1">
          {variantlar.map(({ m, moslik }) => (
            <label key={m.id} className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-2 text-[14px] ${mashina === m.id ? 'border-accent' : 'border-border'}`}>
              <input type="radio" name={`mashina-${y.id}`} checked={mashina === m.id} onChange={() => setMashina(m.id)} />
              <span>{m.davlat_raqami} · {m.turi}{m.yuk_t != null ? ` · ${m.yuk_t} t` : ''}</span>
              <span className={`ml-auto text-[12px] ${moslik.sigim === 'yetmaydi' ? 'text-danger' : 'text-text-mute'}`}>{t(SIGIM_NOM[moslik.sigim])}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {narxKerak && (
        <label className="mt-2 block text-[13px]">{t('Taklif narxi (QQS siz)')}
          <MoneyInput className="mt-1 w-full rounded-lg border border-border bg-surface px-2 py-2" value={narx} onValueChange={setNarx} />
        </label>
      )}
      <button type="button" className={`${TUGMA} mt-2 w-full bg-accent text-bg`}
        disabled={band || mashina == null || (narxKerak && (narxSon == null || !Number.isFinite(narxSon) || narxSon <= 0))}
        onClick={() => mashina != null && onQabul(mashina, narxKerak ? narxSon : null)}>
        {narxKerak ? t('Taklif yuborish') : t('Qabul qilish')}
      </button>
    </li>
  );
}

/** Bo‘sh haydovchi va unga biriktirilgan mashina: bitta bosishda tayinlash. */
export type Tezkor = { haydovchiId: number; ism: string; mashinaId: number | null; raqam: string | null };

export function ReysQator({ b, park, onTayinla, band, tezkor = [], kechikdi, tosiq }: { b: MenikiBron; park: Park; onTayinla: (haydovchiId: number, mashinaId?: number) => void; band: boolean; tezkor?: Tezkor[]; kechikdi?: Kechikish | null; tosiq?: (haydovchiId: number, mashinaId: number | null) => string | null }) {
  const q = reysHujjatQisqa({ holat: b.holat, qadam: b.qadam, haydovchi_id: b.haydovchi_id });
  const [hayd, setHayd] = useState<number | ''>('');
  const [mash, setMash] = useState<number | ''>('');
  const mashinalar = park.mashinalar.filter((m) => m.holat === 'faol');
  /* Server faqat yuk ortilgunga qadar tayinlaydi — boshqa holatda tanlov ko‘rsatilmaydi. */
  const tayinlanadi = b.holat === 'bron' && (b.qadam === 'bron' || b.qadam === 'keldi');
  /* Saqlashdan oldingi tekshiruv: muddati o‘tgan hujjat yoki sig‘im yetmasa tayinlanmaydi. */
  const toxtatdi = hayd === '' || !tosiq ? null : tosiq(hayd, mash === '' ? null : mash);
  const navigate = useNavigate();
  const { bog, menyu } = useKontekstMenyu();
  const yol = `/admin/yuk-reys?bron=${b.id}`;
  const bandlar = () => [
    { nom: t('Hujjatlar'), bos: () => navigate(yol) },
    ...havolaBandlari(yol),
    nusxaBandi(t('Raqamni nusxalash'), `ЮТ-${b.id}`),
  ];
  const faol = park.haydovchilar.filter((h) => h.holat === 'faol');
  return (
    <li className="rounded-xl border border-border p-3 hover:bg-surface-2" {...bog(bandlar, { nom: `ЮТ-${b.id}`, yol })}>
      {menyu}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><b>ЮТ-{b.id}</b> · {b.yuk}</div>
        <span className="text-[12px] text-text-mute">{t('Hujjatlar')}: {q.tayyor}/{q.jami}</span>
      </div>
      <div className="text-[14px]">{b.a_nom ?? '—'} → {b.b_nom ?? '—'}</div>
      <div className="text-[13px]">{t('Haydovchi')}: {b.haydovchi ?? <span className="text-warn">{t('tayinlanmagan')}</span>} · {t(KEYINGI_NOM[q.keyingi] ?? q.keyingi)}</div>
      {kechikdi && <p className="m-0 mt-1 text-[13px] font-semibold text-danger" role="status">{t(KECHIKISH_MATN[kechikdi])}</p>}
      {tayinlanadi && tezkor.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('Bo‘sh haydovchilar')}>
          {tezkor.map((x, i) => (
            <button key={x.haydovchiId} type="button" disabled={band} className={`${TUGMA} border border-accent`} onClick={() => { if (x.mashinaId == null) onTayinla(x.haydovchiId); else onTayinla(x.haydovchiId, x.mashinaId); }}>
              {i === 0 && x.raqam ? `${t('Tavsiya')}: ` : ''}{x.ism}{x.raqam ? ` · ${x.raqam}` : ''}
            </button>
          ))}
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {tayinlanadi && faol.length === 0 && <p className="m-0 w-full text-[13px] text-text-mute">{t('Haydovchi yo‘q: pastdagi «Mening transportim»da qo‘shing va loginini bog‘lang.')}</p>}
        {tayinlanadi && faol.length > 0 && (
          <>
            <label className="sr-only" htmlFor={`hayd-${b.id}`}>{t('Haydovchi')}</label>
            <select id={`hayd-${b.id}`} className="min-h-[44px] rounded-lg border border-border bg-surface px-2" value={hayd} onChange={(e) => setHayd(e.target.value ? Number(e.target.value) : '')}>
              <option value="">{t('Haydovchini tanlang')}</option>
              {faol.map((h) => <option key={h.foydalanuvchi_id} value={h.foydalanuvchi_id}>{h.ism}</option>)}
            </select>
            {mashinalar.length > 0 && <select aria-label={t('Mashina')} className="min-h-[44px] rounded-lg border border-border bg-surface px-2" value={mash} onChange={(e) => setMash(e.target.value ? Number(e.target.value) : '')}>
              <option value="">{t('Mashina (o‘zgarmaydi)')}</option>
              {mashinalar.map((m) => <option key={m.id} value={m.id}>{m.davlat_raqami}</option>)}
            </select>}
            <button type="button" className={`${TUGMA} border border-border`} disabled={band || hayd === '' || !!toxtatdi} onClick={() => { if (hayd === '') return; if (mash === '') onTayinla(hayd); else onTayinla(hayd, mash); }}>{t('Tayinlash')}</button>
            {toxtatdi && <p className="m-0 w-full text-[13px] text-danger" role="alert">{t(toxtatdi)}</p>}
          </>
        )}
        <Link className={`${TUGMA} inline-flex items-center border border-border`} to={`/admin/yuk-reys?bron=${b.id}`}>{t('Hujjatlar')} →</Link>
      </div>
    </li>
  );
}

export default function Dispetcher() {
  const [park, setPark] = useState<Park | null>(null);
  const [lenta, setLenta] = useState<LentaYuk[]>([]);
  const [reyslar, setReyslar] = useState<MenikiBron[]>([]);
  const [xato, setXato] = useState<string | null>(null);
  const [lentaYoq, setLentaYoq] = useState(false);
  const [band, setBand] = useState(false);
  /* Birinchi javob kelguncha «buyurtma yo‘q» deyilmaydi. */
  const [keldi, setKeldi] = useState(false);
  const yukla = useCallback(async () => {
    const [p, l, r] = await Promise.all([ytPark(), yhLenta(), ytReys()]);
    if (p.ok && Array.isArray(p.natija.mashinalar) && Array.isArray(p.natija.haydovchilar)) setPark(p.natija); else setXato(p.ok ? 'JAVOB_NOTOGRI' : p.code);
    if (l.ok) { setLenta(l.natija); setLentaYoq(false); } else if (serverYoq(l.code)) setLentaYoq(true); else setXato(l.code);
    if (r.ok) setReyslar(r.natija.bronlar);
    setKeldi(true);
  }, []);
  useEffect(() => { void yukla(); }, [yukla]);
  const xabar = (c: string) => t(YT_XATO[c] ?? yhXato(c));
  const qabul = async (y: LentaYuk, mashinaId: number, narx: number | null) => {
    if (!park) return;
    setBand(true); setXato(null); const r = await yhQabul(y, park.tashuvchi_id, mashinaId, narx); setBand(false);
    if (!r.ok) { setXato(r.code); toast(xabar(r.code), 'danger'); } else toast(narx == null ? t('Buyurtma qabul qilindi.') : t('Taklif yuborildi.'), 'ok');
    await yukla();
  };
  const tr = useTransport(park?.tur === 'firma');
  /* Kechikish: reja sanasi reys ro‘yxatida yo‘q, hujjat manbasidan olinadi (faol reyslar, ko‘pi bilan 12 ta). */
  const [sanalar, setSanalar] = useState<Record<number, { dan: string | null; gacha: string | null; tonna: number | null }>>({});
  const faolKalit = reyslar.filter((b) => b.holat === 'bron' || b.holat === 'yolda').slice(0, 12).map((b) => b.id).join(',');
  useEffect(() => {
    let tirik = true;
    for (const id of faolKalit ? faolKalit.split(',').map(Number) : []) void yhOl(id).then((r) => { if (tirik && r.ok) setSanalar((x) => ({ ...x, [id]: { dan: r.natija.yuk.sana_dan, gacha: r.natija.yuk.sana_gacha, tonna: r.natija.yuk.tonna ?? null } })); });
    return () => { tirik = false; };
  }, [faolKalit]);
  const bugun = bugunToshkent();
  const hujjatlar = tr.qayd?.hujjatlar ?? [];
  const mashinaTop = (id: number | null) => tr.oz?.mashinalar.find((m) => m.id === id) ?? null;
  /* Tayinlashdan oldingi to‘siq: haydovchi (akkaunti bo‘yicha) va tanlangan yoki biriktirilgan mashina. */
  const tosiq = (bronId: number) => (haydovchiId: number, mashinaId: number | null) => {
    const h = tr.oz?.haydovchilar.find((x) => x.foydalanuvchiId === haydovchiId);
    const q = tr.qayd?.haydovchilar.find((x) => x.karta === h?.karta);
    return tayinlashTosiqi({ tonna: sanalar[bronId]?.tonna, mashina: mashinaTop(mashinaId ?? q?.mashinaId ?? null), hujjatlar, guvohnomaMuddat: q?.guvohnomaMuddat, bugun });
  };
  /* Tavsiya: bo‘sh, hujjati yaroqli, yuk sig‘adigan — eng kichik mos mashina birinchi. */
  const tavsiya = (bronId: number): Tezkor[] => (tr.oz ? kunHolatlari(tr.oz, tr.qayd, reyslar, bugun) : [])
    .flatMap(({ h, q, holat }) => {
      if (holat !== 'bosh' || h.foydalanuvchiId == null || tosiq(bronId)(h.foydalanuvchiId, null)) return [];
      const m = mashinaTop(q?.mashinaId ?? null);
      return [{ tartib: sigimTartib(m?.yukT, !!m), x: { haydovchiId: h.foydalanuvchiId, ism: h.ism, mashinaId: q?.mashinaId ?? null, raqam: m?.raqam ?? null } }];
    }).sort((a, b) => a.tartib - b.tartib).map((v) => v.x);
  const tayinla = async (b: MenikiBron, haydovchiId: number, mashinaId?: number) => {
    setBand(true); setXato(null); const r = mashinaId == null ? await ytTayinla(b.id, haydovchiId) : await ytTayinla(b.id, haydovchiId, mashinaId); setBand(false);
    if (!r.ok) { setXato(r.code); toast(xabar(r.code), 'danger'); } else toast(t('Haydovchi tayinlandi.'), 'ok');
    await yukla();
  };
  const faol = reyslar.filter((b) => b.holat !== 'yopildi' && b.holat !== 'bekor');
  const yopiq = reyslar.filter((b) => b.holat === 'yopildi');
  return (
    <Sahifa sarlavha={t('Dispetcher')} tavsif={t('Kelgan buyurtmalar, o‘z mashina va haydovchini biriktirish, reyslar hujjati')}>
      {xato && <p className="mb-3 rounded-lg bg-warn/10 p-2 text-[14px]" role="alert">{xabar(xato)}</p>}
      {!keldi && <SkeletKartalar matn={t('Yuklanmoqda…')} />}
      {park && park.tur !== 'firma' &&<p className="mb-3 text-[14px] text-text-mute">{t('Bu bo‘lim logistika firmasi uchun. Yakka haydovchi «Reyslarim» bo‘limida ishlaydi.')}</p>}
      {park && park.tur === 'firma' && <TashuvchiBosh park={park} reyslar={reyslar} ochiq={lentaYoq ? null : lenta.length} />}
      {keldi && <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="lenta-s">
          <h2 id="lenta-s" className="mb-2 text-[16px] font-semibold">{t('Kelgan buyurtmalar')} ({lenta.length})</h2>
          {lentaYoq && <p className="text-[13px] text-text-mute">{t('Server hali yangilanmagan — bu bo‘lim keyinroq ishlaydi')}</p>}
          {!lentaYoq && lenta.length === 0 && <p className="text-[13px] text-text-mute">{t('Hozir ochiq buyurtma yo‘q')}</p>}
          {park && <ul className="space-y-2">{lenta.map((y) => <LentaKarta key={y.id} y={y} park={park} band={band} onQabul={(m, n) => qabul(y, m, n)} />)}</ul>}
        </section>
        <section aria-labelledby="reys-s">
          <h2 id="reys-s" className="mb-2 text-[16px] font-semibold">{t('Reyslarimiz')} ({faol.length})</h2>
          {faol.length === 0 && <p className="text-[13px] text-text-mute">{t('Faol reys yo‘q')}</p>}
          {park && <ul className="space-y-2">{faol.map((b) => <ReysQator key={b.id} b={b} park={park} band={band} tezkor={tavsiya(b.id)} tosiq={tosiq(b.id)} kechikdi={sanalar[b.id] ? kechikish({ qadam: b.qadam, sanaDan: sanalar[b.id].dan, sanaGacha: sanalar[b.id].gacha, bugun }) : null} onTayinla={(h, m) => tayinla(b, h, m)} />)}</ul>}
          {yopiq.length > 0 && (
            <details className="mt-3">
              <summary className="min-h-[44px] cursor-pointer text-[14px]">{t('Yopilgan reyslar')} ({yopiq.length})</summary>
              {park && <ul className="mt-2 space-y-2">{yopiq.map((b) => <ReysQator key={b.id} b={b} park={park} band={band} onTayinla={() => undefined} />)}</ul>}
            </details>
          )}
        </section>
      </div>}
      {park?.tur === 'firma' && <MeningTransportim tr={tr} reyslar={reyslar} />}
    </Sahifa>
  );
}
