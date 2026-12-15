/**
 * «Google bilan kirish» tugmasi (egasi, 2026-10-02). Google Identity Services skripti faqat shu tugma kerak
 * bo'lganda yuklanadi; Client ID serverdan (`GET /api/kirish-google`) — sozlanmagan bo'lsa tugma umuman chiqmaydi.
 * Google bergan ID token serverda tekshiriladi (`POST /api/kirish-google`), sessiya cookie o'sha yerda beriladi.
 */
import { useEffect, useRef, useState } from 'react';
import { t, tilOl } from '../i18n/til';
import { manbaYuk } from '../lib/manba/manba-yuk';
import { rozilikYuk } from '../lib/huquqiy/rozilik-yuk';

type GoogleId = {
  accounts: { id: {
    initialize: (o: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: string; auto_select?: boolean }) => void;
    renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
  } };
};
declare global { interface Window { google?: GoogleId } }

let skript: Promise<void> | null = null;
function gsiYukla(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  skript ??= new Promise((ok, xato) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => { skript = null; xato(new Error('GSI')); };
    document.head.appendChild(s);
  });
  return skript;
}

/** Joriy sahifa manzili Google'da ro'yxatdan o'tgan origin'lardan birimi (aks holda Google "origin_mismatch" beradi). */
export function originRuxsatmi(joriy: string, originlar: readonly string[]): boolean {
  return originlar.some((o) => o.toLowerCase() === joriy.toLowerCase());
}

export type GoogleNatija = { ok: true; rol: string; yangi: boolean; demo: boolean; ulandi?: boolean } | { ok: false; xato: string };

export default function GoogleKirish({ matn, onNatija, onBoshlandi, onCredential }: {
  matn: 'signin_with' | 'signup_with' | 'continue_with';
  onNatija?: (n: GoogleNatija) => void;
  onBoshlandi?: () => void;
  /** «Ulash» rejimi (akkaunt markazi): ID token bilan KIRILMAYDI — credential shu funksiyaga beriladi (masalan `google_ulash`). */
  onCredential?: (credential: string) => unknown;
}) {
  const joy = useRef<HTMLDivElement>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  /** Ruxsat etilmagan manzil (preview deploy, boshqa domen): Google tugmasi o'rniga asosiy manzilga o'tish. */
  const [asosiy, setAsosiy] = useState<string | null>(null);
  const natijaRef = useRef<(n: GoogleNatija) => void>(() => undefined); natijaRef.current = onNatija ?? (() => undefined);
  const credRef = useRef(onCredential); credRef.current = onCredential;
  const boshRef = useRef(onBoshlandi); boshRef.current = onBoshlandi;

  useEffect(() => {
    let tirik = true;
    fetch('/api/kirish-google').then((r) => r.json()).then((d: { clientId?: string | null; originlar?: string[] }) => {
      if (!tirik || !d.clientId) return;
      const originlar = Array.isArray(d.originlar) ? d.originlar : [];
      // Ro'yxat berilmagan (eski server) — avvalgidek; berilgan va mos emas — Google'ga yubormaymiz (origin_mismatch bo'lardi).
      if (originlar.length && !originRuxsatmi(window.location.origin, originlar)) { setAsosiy(originlar[0]); return; }
      setClientId(d.clientId);
    }).catch(() => undefined);
    return () => { tirik = false; };
  }, []);

  useEffect(() => {
    if (!clientId || !joy.current) return;
    let tirik = true;
    gsiYukla().then(() => {
      const g = window.google?.accounts.id;
      if (!tirik || !g || !joy.current) return;
      g.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          if (!credential) { natijaRef.current({ ok: false, xato: 'Google javob bermadi' }); return; }
          boshRef.current?.();
          if (credRef.current) { await credRef.current(credential); return; }
          try {
            const r = await fetch('/api/kirish-google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential, manba: manbaYuk(), ...rozilikYuk() }) });
            const d = await r.json();
            natijaRef.current(d.ok ? { ok: true, rol: d.rol, yangi: !!d.yangi, demo: !!d.demo, ulandi: !!d.ulandi } : { ok: false, xato: d.xato || 'Google bilan kirib bo‘lmadi' });
          } catch { natijaRef.current({ ok: false, xato: 'Tarmoq xatosi' }); }
        },
      });
      g.renderButton(joy.current, { theme: 'filled_black', size: 'large', shape: 'pill', text: matn, width: joy.current.offsetWidth || 320, logo_alignment: 'center', locale: tilOl() === 'uz-Cyrl' ? 'uz' : tilOl() });
    }).catch(() => undefined);
    return () => { tirik = false; };
  }, [clientId, matn]);

  if (asosiy) {
    return (
      <div className="flex flex-col gap-3">
        <a href={asosiy + '/'} className="w-full rounded-full bg-surface-3 px-4 py-2.5 text-center text-[14px] font-medium text-text ring-1 ring-border-strong hover:bg-surface-2" data-testid="google-asosiy">
          {t('Google bilan kirish — asosiy manzilda')}
        </a>
        <div className="text-center text-[11px] text-text-mute">{t('Google bilan kirish faqat asosiy manzilda ishlaydi')}</div>
      </div>
    );
  }
  if (!clientId) return null;
  return (
    <div className="flex flex-col gap-3">
      {/* colorScheme: 'normal' — qorong'i sahifada Google iframe'i atrofidagi oq fon chiqmasligi uchun. */}
      <div ref={joy} className="w-full flex justify-center min-h-[44px]" style={{ colorScheme: 'normal' }} data-testid="google-kirish" />
      {!onCredential && (
        <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-text-mute">
          <span className="h-px flex-1 bg-border" />{t('yoki')}<span className="h-px flex-1 bg-border" />
        </div>
      )}
    </div>
  );
}
