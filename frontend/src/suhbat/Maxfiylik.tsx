/** Suhbat maxfiylik sozlamalari (Telegram: Privacy & Security). Barcha qoidalar serverda ijro etiladi (t2_suhbat_*_v1); bu yerda faqat tahrirlash. */
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { t } from '../i18n/til';
import { toast } from '../umumiy/ui/Toast';
import type { Profil } from './holat';
import { suhbatApi, type Qoida, type Rejim, type Sozlama, type SozlamaKalit } from './api';

type Qator = { kalit: SozlamaKalit; sarlavha: string; rejimlar: Rejim[]; istisno: boolean };
const QATORLAR: Qator[] = [
  { kalit: 'yozish', sarlavha: 'Kim menga yoza oladi', rejimlar: ['hamma', 'kontakt', 'hech'], istisno: true },
  { kalit: 'guruh', sarlavha: 'Kim meni guruhga qo‘sha oladi', rejimlar: ['hamma', 'kontakt', 'hech'], istisno: true },
  { kalit: 'telefon_topish', sarlavha: 'Kim meni telefon raqami bo‘yicha topa oladi', rejimlar: ['hamma', 'kontakt'], istisno: false },
  { kalit: 'telefon_korish', sarlavha: 'Kim telefon raqamimni ko‘radi', rejimlar: ['hamma', 'kontakt', 'hech'], istisno: true },
  { kalit: 'faollik', sarlavha: 'Oxirgi faollik va onlayn holat', rejimlar: ['hamma', 'kontakt', 'hech'], istisno: true },
  { kalit: 'rasm', sarlavha: 'Profil rasmi va to‘liq ism', rejimlar: ['hamma', 'kontakt'], istisno: false },
];
const REJIM_NOM: Record<Rejim, string> = { hamma: 'Hamma', kontakt: 'Kontaktlarim va hamkasblarim', hech: 'Hech kim' };

/** `ichki` — oyna emas, sahifa ichida (Sozlama → Men → Maxfiylik): overlay va yopish tugmasi yo'q. */
export function MaxfiylikOynasi({ onYop, ichki = false }: { onYop?: () => void; ichki?: boolean }) {
  const [s, setS] = useState<Sozlama | null>(null);
  const [bloklangan, setBloklangan] = useState<Profil[]>([]);
  const [kontaktlar, setKontaktlar] = useState<Profil[]>([]);
  const [xato, setXato] = useState(false);

  useEffect(() => {
    void suhbatApi.sozlama().then(r => {
      if (r.ok) { setS(r.sozlama); setBloklangan(r.bloklangan); setKontaktlar(r.kontaktlar); } else setXato(true);
    });
  }, []);

  const saqla = async (kalit: SozlamaKalit, q: Qoida) => {
    if (!s) return;
    const eski = s;
    setS({ ...s, [kalit]: q });
    const r = await suhbatApi.sozlamaYoz({ [kalit]: q });
    if (!r.ok) { setS(eski); toast(t('Amal bajarilmadi.'), 'danger'); }
  };
  const ochir = async (id: number, tur: 'blok' | 'kontakt') => {
    const r = await (tur === 'blok' ? suhbatApi.blok(id, false) : suhbatApi.kontakt(id, false));
    if (!r.ok) { toast(t('Amal bajarilmadi.'), 'danger'); return; }
    if (tur === 'blok') setBloklangan(b => b.filter(p => p.id !== id)); else setKontaktlar(b => b.filter(p => p.id !== id));
  };
  // Istisna ro'yxatidan odam olib tashlash (qo'shish — kontaktlar/blok ro'yxatidan tanlash orqali emas, kontakt kartasidan; bu yerda faqat boshqarish).
  const istisnoOlib = (kalit: SozlamaKalit, tur: 'doim' | 'hech', id: number) => {
    const q = s?.[kalit]; if (!q) return;
    void saqla(kalit, { ...q, [tur]: (q[tur] ?? []).filter(x => x !== id) });
  };

  const yop = onYop ?? (() => undefined);
  return (
    <div className={ichki ? '' : 'fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4'} role={ichki ? undefined : 'dialog'} aria-modal={ichki ? undefined : true} aria-label={t('Maxfiylik')} onClick={ichki ? undefined : yop} data-testid="maxfiylik-bolim">
      <div className={ichki ? 'w-full max-w-lg' : 'max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-lg bg-surface p-4 shadow-xl'} onClick={e => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2">
          <h2 className="flex-1 font-semibold">{t('Suhbat maxfiyligi')}</h2>
          {!ichki && <button aria-label={t('Yopish')} onClick={yop}><X size={18} /></button>}
        </div>
        {xato && <p className="text-sm text-red-600">{t('Amal bajarilmadi.')}</p>}
        {!s && !xato && <p className="text-sm text-slate-500">{t('Yuklanmoqda…')}</p>}
        {s && QATORLAR.map(q => (
          <div key={q.kalit} className="mb-3 border-b border-border pb-3">
            <label className="mb-1 block text-sm font-medium" htmlFor={'mx-' + q.kalit}>{t(q.sarlavha)}</label>
            <select id={'mx-' + q.kalit} className="w-full rounded-md border border-border bg-surface-2 px-2 py-1.5 text-sm"
              value={s[q.kalit].m} onChange={e => void saqla(q.kalit, { ...s[q.kalit], m: e.target.value as Rejim })}>
              {q.rejimlar.map(m => <option key={m} value={m}>{t(REJIM_NOM[m])}</option>)}
            </select>
            {q.istisno && (['doim', 'hech'] as const).map(tur => {
              const idlar = s[q.kalit][tur] ?? [];
              if (!idlar.length) return null;
              return (
                <div key={tur} className="mt-1 flex flex-wrap items-center gap-1 text-xs text-slate-500">
                  <span>{tur === 'doim' ? t('Doim ruxsat') : t('Hech qachon')}:</span>
                  {idlar.map(id => <span key={id} className="flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5">#{id}<button aria-label={t('Olib tashlash')} onClick={() => istisnoOlib(q.kalit, tur, id)}><X size={10} /></button></span>)}
                </div>
              );
            })}
          </div>
        ))}
        {s && (
          <>
            <Royxat sarlavha={t('Bloklangan foydalanuvchilar')} bosh={t('Hech kim bloklanmagan.')} royxat={bloklangan} tugma={t('Blokdan chiqarish')} onOlib={id => void ochir(id, 'blok')} />
            <Royxat sarlavha={t('Kontaktlarim')} bosh={t('Kontaktlar yo‘q.')} royxat={kontaktlar} tugma={t('Olib tashlash')} onOlib={id => void ochir(id, 'kontakt')} />
          </>
        )}
      </div>
    </div>
  );
}

function Royxat({ sarlavha, bosh, royxat, tugma, onOlib }: { sarlavha: string; bosh: string; royxat: Profil[]; tugma: string; onOlib: (id: number) => void }) {
  return (
    <div className="mb-3">
      <h3 className="mb-1 text-sm font-medium">{sarlavha}</h3>
      {royxat.length === 0 && <p className="text-xs text-slate-500">{bosh}</p>}
      <ul>
        {royxat.map(p => (
          <li key={p.id} className="flex items-center gap-2 py-1 text-sm">
            <span className="flex-1">{p.ism}{p.username ? <span className="text-slate-400"> @{p.username}</span> : null}</span>
            <button className="text-xs text-blue-600 underline" onClick={() => onOlib(p.id)}>{tugma}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
