import { useCallback, useEffect, useState } from 'react';
import { boshqaruvOqi, boshqaruvYoz } from '../../../api/t2-boshqaruv';
import { yangiOperationId } from '../../../api/supabase';
import { matnSora } from '../../../umumiy/ui/Tasdiq';
import { toast } from '../../../umumiy/ui/Toast';
import { t } from '../../../i18n/til';

export type ShubhaliQator = {
  foydalanuvchi_id: number; login: string | null; ism: string | null; holat: 'kutmoqda' | 'berildi' | 'rad' | 'bekor'; sabab: string | null; shubha: string[];
  ip_belgi: string | null; ip_hisoblar: number; telefon_tasdiqlangan: boolean; kompaniya_id: number | null; bonus_berilgan: boolean; balans: number | null; miqdor: number; yaratildi: string;
};
export type SinovSozlama = { kalit: string; qiymat: number; izoh: string; placeholder: boolean };
type Royxat = { qatorlar: ShubhaliQator[]; sozlama: SinovSozlama[] };

const HOLAT_NOMI: Record<string, string> = { kutmoqda: 'Kutmoqda', berildi: 'Berilgan', rad: 'Rad (telefon band)', bekor: 'Bekor qilingan' };
const SABAB_NOMI: Record<string, string> = { ip_takror: 'Bir IP dan takroriy ro‘yxat', telefon_band: 'Telefon boshqa hisobda bonus olgan', telefon_kerak: 'Telefon tasdiqlanmagan', superadmin: 'Superadmin qarori' };

/** Superadmin: «Shubhali ro'yxatlar» — bir IP dan takroriy ro'yxat / band telefon; bonusni bekor qilish yoki berish (mavjud daftar funksiyalari + audit) va himoya sozlamalari. */
export function ShubhaliRoyxatlar() {
  const [d, setD] = useState<Royxat | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const yukla = useCallback(async () => {
    const r = await boshqaruvOqi<Royxat>('sinov_shubhali');
    if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.error);
  }, []);
  useEffect(() => { void yukla(); }, [yukla]);

  const amal = async (q: ShubhaliQator, bonusAmal: 'bekor' | 'ber') => {
    const s = await matnSora({ matn: bonusAmal === 'bekor' ? t('Bonusni bekor qilish sababi (auditga yoziladi)') : t('Bonusni berish sababi (auditga yoziladi)'), yorliq: t('Sabab'), majburiy: true, tasdiqMatni: t('Davom etish') });
    if (!s?.trim()) return;
    const r = await boshqaruvYoz('sinov_amal', { foydalanuvchi_id: q.foydalanuvchi_id, bonus_amal: bonusAmal, sabab: s.trim(), operation_id: yangiOperationId() });
    toast(r.xabar, r.ok ? 'ok' : 'danger'); if (r.ok) void yukla();
  };
  const sozlamaYoz = async (s: SinovSozlama) => {
    const v = await matnSora({ matn: s.izoh, yorliq: t('Qiymat'), boshlangich: String(s.qiymat), majburiy: true, tasdiqMatni: t('Saqlash') });
    if (!v?.trim() || !Number.isFinite(Number(v))) return;
    const r = await boshqaruvYoz('sinov_sozlama_saqla', { kalit: s.kalit, qiymat: Number(v), operation_id: yangiOperationId() });
    toast(r.xabar, r.ok ? 'ok' : 'danger'); if (r.ok) void yukla();
  };

  const tugma = 'fz-btn fz-btn--sm fz-btn--ghost';
  return (
    <div className="space-y-4" data-testid="shubhali-royxatlar">
      {xato && <p className="text-sm text-danger">{xato}</p>}
      {d && d.qatorlar.length === 0 && <p className="text-sm text-text-dim">{t('Shubhali ro‘yxatlar yo‘q')}</p>}
      <ul className="space-y-2">
        {d?.qatorlar.map((q) => (
          <li key={q.foydalanuvchi_id} className="rounded-xl border border-border p-3 text-sm" data-testid={`shubhali-${q.foydalanuvchi_id}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className="min-w-0"><b>#{q.foydalanuvchi_id}</b> · {q.ism ?? q.login ?? '—'}<br />
                <span className="text-text-dim">{t(SABAB_NOMI[q.sabab ?? ''] ?? 'Shubhali')} · IP: {q.ip_belgi ?? '—'} ({q.ip_hisoblar}) · {t('Telefon')}: {q.telefon_tasdiqlangan ? t('tasdiqlangan') : t('yo‘q')}</span></span>
              <span className="shrink-0 font-semibold">{t(HOLAT_NOMI[q.holat])}{q.bonus_berilgan && q.balans != null ? ` · ${t('balans')} ${q.balans}` : ''}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {q.bonus_berilgan && q.holat !== 'bekor' && <button data-sorovli="" type="button" className={tugma} onClick={() => void amal(q, 'bekor')}>{t('Bonusni bekor qilish')}</button>}
              {(q.holat === 'kutmoqda' || q.holat === 'rad') && !q.bonus_berilgan && <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => void amal(q, 'ber')}>{t('Bonusni berish')} ({q.miqdor})</button>}
            </div>
          </li>
        ))}
      </ul>
      <div className="rounded-xl border border-border p-3" data-testid="sinov-sozlama">
        <h4 className="mb-2 text-sm font-semibold">{t('Bonus himoyasi sozlamalari')}</h4>
        <ul className="space-y-1 text-sm">
          {d?.sozlama.map((s) => (
            <li key={s.kalit} className="flex items-center justify-between gap-2">
              <span>{s.izoh}{s.placeholder && <em className="ml-1 text-warn">({t('placeholder — belgilang')})</em>}</span>
              <button type="button" className={tugma} onClick={() => void sozlamaYoz(s)}>{s.qiymat}</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
