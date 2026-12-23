/** Google manzil takliflari (yozayotganda, 300 ms kutib). Tanlangan joy xaritani o'sha yerga suradi — nuqtani odam xaritada bosib tasdiqlaydi:
 *  Google qidiruvidan kelgan koordinata saqlanmaydi (shart: 30 kundan ortiq saqlash mumkin emas). */
import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { t } from '../../i18n/til';
import { qidiruvSeansi, type Taklif } from '../../lib/xarita/google';

export default function ManzilTakliflari({ matn, onJoy }: { matn: string; onJoy: (p: { lat: number; lng: number }, nom: string) => void }) {
  const [seans] = useState(() => qidiruvSeansi());
  const [r, setR] = useState<{ q: string; takliflar: Taklif[]; xato: boolean } | null>(null);
  const tanlandi = useRef('');
  const q = matn.trim();
  useEffect(() => {
    if (q.length < 3 || q === tanlandi.current) return;
    let tirik = true;
    const kut = setTimeout(() => {
      seans(q).then((takliflar) => { if (tirik) setR({ q, takliflar, xato: false }); }, () => { if (tirik) setR({ q, takliflar: [], xato: true }); });
    }, 300);
    return () => { tirik = false; clearTimeout(kut); };
  }, [q, seans]);
  if (q.length < 3 || r?.q !== q) return null;
  if (r.xato) return <p role="alert" className="m-0 text-[13px] text-text-mute">{t('Manzil qidirilmadi. Joyni xaritadan ko‘rsating.')}</p>;
  if (!r.takliflar.length) return <p className="m-0 text-[13px] text-text-mute">{t('Topilmadi. Joyni xaritadan ko‘rsating.')}</p>;
  const tanla = (x: Taklif) => void x.joy().then((p) => { if (!p) return; tanlandi.current = q; setR(null); onJoy(p, x.matn); }, () => setR({ q, takliflar: [], xato: true }));
  return (
    <div className="shrink-0 overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
      <ul className="m-0 max-h-60 list-none divide-y divide-border overflow-auto p-0">
        {r.takliflar.map((x) => (
          <li key={x.id}>
            <button type="button" className="flex min-h-[48px] w-full items-center gap-3 px-3 py-2 text-left text-[14px] hover:bg-surface-2" onClick={() => tanla(x)}>
              <MapPin className="h-4 w-4 shrink-0 text-text-mute" aria-hidden />{x.matn}
            </button>
          </li>
        ))}
      </ul>
      <p className="m-0 px-3 py-1 text-right text-[11px] text-text-mute" translate="no">{t('Google Maps')}</p>
    </div>
  );
}
