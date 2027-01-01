/**
 * Subpudrat shartnomasining uch sharti: ushlanma foizi, aktdan ayiriladigan avans foizi va kafolat muddati. Bosh pudratchi tomonda, faqat shartnoma
 * pulini o'zgartira oladigan odamga (`financial.write`; server ham shuni tekshiradi). Yozuvchi bitta: t2_shartnoma_tolov_param_v1 (shartnoma kartasi bilan umumiy).
 * Bo'sh maydon = yozilmagan (0 emas). Qabul qilingan akt eski foizda qoladi (bazadagi muhr).
 */
import { useRef, useState } from 'react';
import { toast } from '../../umumiy/ui/Toast';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { t } from '../../i18n/til';
import { foizSaqla, yangiOperationId, type FoizParam, type HisobKitob, type Shartlar } from './api';
import { xatoMatni } from './matn';

const KALITLAR = ['retention_foiz', 'avans_zachet_foiz', 'kafolat_oy'] as const;
type Kalit = (typeof KALITLAR)[number];
type Shakl = Record<Kalit, string>;
const NOM: Record<Kalit, () => string> = {
  retention_foiz: () => t('Kafolat ushlanmasi, %'), avans_zachet_foiz: () => t('Har aktdan ayiriladigan avans, %'), kafolat_oy: () => t('Kafolat muddati, oy'),
};
const boshla = (s: Shartlar): Shakl => ({ retention_foiz: String(s.retention_foiz ?? ''), avans_zachet_foiz: String(s.avans_zachet_foiz ?? ''), kafolat_oy: String(s.kafolat_oy ?? '') });

/** Faqat o'zgargan maydonlar; noto'g'ri qiymat bo'lsa o'sha maydon nomi. */
export function foizFarqi(s: Shartlar, f: Shakl): FoizParam | Kalit {
  const p: FoizParam = {};
  for (const k of KALITLAR) {
    const m = f[k].trim().replace(',', '.');
    const v = m === '' ? null : Number(m);
    if (v != null && (!/^\d+(\.\d+)?$/.test(m) || v > (k === 'kafolat_oy' ? 240 : 100) || (k === 'kafolat_oy' && !Number.isInteger(v)))) return k;
    if (v !== s[k]) p[k] = v;
  }
  return p;
}

export function useFoizYozadi(): boolean {
  const { joriy, superadmin } = useKompaniya();
  return superadmin || !!joriy?.permissions?.includes('financial.write');
}

export default function FoizTahrir({ kid, hk, yangila }: { kid: number; hk: HisobKitob; yangila: () => void }) {
  const yozadi = useFoizYozadi();
  const [f, setF] = useState<Shakl | null>(null);
  const [band, setBand] = useState(false);
  const op = useRef<{ yuk: string; id: string } | null>(null);
  const s = hk.shartlar, sh = hk.shartnoma;
  if (hk.tomon !== 'bp' || !s || !sh) return null;
  if (!yozadi) return s.retention_foiz == null || s.avans_zachet_foiz == null
    ? <p className="m-0 text-[12.5px] text-text-mute">{t('Foizlarni buxgalter yoki direktor yozadi.')}</p> : null;
  if (!f) return <div><button type="button" className="fz-btn fz-btn--sm min-h-[44px]" onClick={() => setF(boshla(s))}>{s.retention_foiz == null && s.avans_zachet_foiz == null ? t('Foizlarni kiritish') : t('Foizlarni o‘zgartirish')}</button></div>;

  const farq = foizFarqi(s, f);
  const xato = typeof farq === 'string' ? farq : null;
  // Foizi hali yozilmagan shartnomada birinchi yozuv qabul qilingan aktlarga ham kuchga kiradi, keyin ular o'zgarmaydi.
  const eskiAkt = hk.aktlar.filter((a) => a.holat === 'qabul').length;
  const birinchi = eskiAkt > 0 && typeof farq !== 'string' && ((s.retention_foiz == null && farq.retention_foiz != null) || (s.avans_zachet_foiz == null && farq.avans_zachet_foiz != null));

  async function saqla() {
    if (typeof farq === 'string' || band || !sh) return;
    const yuk = JSON.stringify([sh, farq]);
    if (op.current?.yuk !== yuk) op.current = { yuk, id: yangiOperationId() }; // javob kelmay qayta bosilsa ikkinchi yozuv bo'lmaydi
    setBand(true);
    const r = await foizSaqla(kid, { shartnomaId: sh.id, versiya: sh.versiya, param: farq, operationId: op.current.id });
    setBand(false);
    if (!r.ok) { toast(xatoMatni(r), 'danger'); if (r.code === 'STALE_VERSION') { setF(null); yangila(); } return; }
    toast(t('Saqlandi'), 'ok'); setF(null); yangila();
  }

  return (
    <form className="flex flex-col gap-2 text-[13px]" data-testid="foiz-tahrir" onSubmit={(e) => { e.preventDefault(); void saqla(); }}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {KALITLAR.map((k) => (
          <label key={k} className="flex min-w-0 flex-col gap-1">{NOM[k]()}
            <input className="min-h-[44px] w-full px-2" inputMode={k === 'kafolat_oy' ? 'numeric' : 'decimal'} value={f[k]} placeholder={t('yozilmagan')} aria-invalid={xato === k} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </label>))}
      </div>
      {xato && <p role="alert" className="m-0 text-danger">{t('{nom}: qiymat noto‘g‘ri', { nom: NOM[xato]() })}</p>}
      <p className="m-0 text-[12px] text-text-mute">{t('Bo‘sh qoldirsangiz, noma‘lum bo‘lib turadi. Shartnomada yo‘q bo‘lsa 0 yozing. Qabul qilingan aktlar eski foizda qoladi.')}</p>
      {birinchi && <p className="m-0 text-warn" data-testid="foiz-birinchi">{t('Bu foiz qabul qilingan {n} ta aktga ham yoziladi va keyin ularda o‘zgarmaydi. Shartnoma bilan solishtirib saqlang.', { n: eskiAkt })}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="fz-btn fz-btn--primary min-h-[44px]" disabled={band || typeof farq === 'string' || !Object.keys(farq).length}>{t('Saqlash')}</button>
        <button type="button" className="fz-btn min-h-[44px]" disabled={band} onClick={() => setF(null)}>{t('Bekor qilish')}</button>
      </div>
    </form>
  );
}
