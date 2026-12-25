/**
 * Variant A «Asboblar» katalogi (08 §1.7): 6 guruh, asboblar — `qobiq-reestr.json` `asbobKatalog` (yagona manba; Windows/Android
 * `AsbobKatalog.kt` bir xil guruh/asbob tarkibini ko'rsatadi). Ruxsat — MAVJUD menyu filtri (sahifaKalitKorinadi): asbobning
 * birinchi ko'rinadigan sahifasi ochiladi; hech biri ko'rinmasa asbob yashirin. Sahifasi yo'q (`keyin`) asboblar bosilmaydi.
 */
import {
  Archive, Bot, BookOpen, Calculator, CalendarCheck, Camera, CircleAlert, ClipboardCheck, ClipboardList, Coins, FileCheck, FileSignature, FileText, Gauge, HardHat, History,
  Landmark, ListChecks, Network, Package, Receipt, Replace, Scale, ShieldCheck, ShoppingCart, Sunrise, Table2, Tag, Truck, Users, Wallet, Warehouse,
  type LucideIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import type { NavKontekst } from '../lib/nav/navFiltr';
import reestrJson from './qobiq-reestr.json';
import { sahifaKalitKorinadi, type AsbobSahifa } from './reestr';

export type AsbobRang = 'accent' | 'ok' | 'warn' | 'danger' | 'dim';
export type KatalogGuruh = { kod: string; nom: string; ikon: string; rang: AsbobRang };
export type KatalogAsbob = { kod: string; guruh: string; nom: string; tavsif: string; ikon: string; sahifalar: string[]; keyin?: true; /** Sahifa ichidagi aniq bo'limga so'rov (masalan `panel=versiya`). */ sorov?: string; /** Qidiruv uchun qo'shimcha nomlar (ichki tugma nomi va h.k.). */ kalitlar?: string[]; /** `kalitlar` bo'yicha topilganda karta shu yo'lni ochadi (ichki sahifa). */ kalitYol?: string; /** Saytda birinchi sinaladigan sahifa (`sorov` shu sahifaga tegishli); ilovalar `sahifalar`ni o'qiydi. */ vebSahifa?: string; /** `vebSahifa` — o'z sahifa kaliti yo'q ichki sahifa (`/admin/<x>`): `sahifalar` faqat ruxsatni beradi. Ilovalar ham shuni ochadi. */ ichki?: true; /** Saytda `ichkiSahifa` o'rniga ochiladigan yangi qobiq yo'li. */ qobiqYol?: string };
type Katalog = { guruhlar: KatalogGuruh[]; asboblar: KatalogAsbob[] };

export const ASBOB_KATALOG = (reestrJson as unknown as { asbobKatalog: Katalog }).asbobKatalog;

const IKON: Readonly<Record<string, LucideIcon>> = {
  Archive, Bot, BookOpen, Calculator, CalendarCheck, Camera, CircleAlert, ClipboardCheck, ClipboardList, Coins, FileCheck, FileSignature, FileText, Gauge, HardHat, History,
  Landmark, ListChecks, Network, Package, Receipt, Replace, Scale, ShieldCheck, ShoppingCart, Sunrise, Table2, Tag, Truck, Users, Wallet, Warehouse,
};
export const katalogIkoni = (nom: string): LucideIcon => IKON[nom] ?? Package;

/** Guruh rangi — dizayn tokenlaridan (yumshoq fon + matn). Qiymatlar qobiq-a.css/tokens `--a-*`; qo'shimcha rang yaratilmaydi. */
export function rangUslubi(rang: AsbobRang): CSSProperties {
  if (rang === 'accent') return { background: 'var(--a-accent-soft)', color: 'var(--a-accent-text)' };
  if (rang === 'dim') return { background: 'var(--a-surface2)', color: 'var(--a-dim)' };
  return { background: `var(--a-${rang}-soft)`, color: `var(--a-${rang})` };
}

export type KorinadiAsbob = KatalogAsbob & { sahifa: AsbobSahifa | null };
export type KorinadiGuruh = KatalogGuruh & { asboblar: KorinadiAsbob[] };

/** Ko'rinadigan katalog: bo'sh guruh tushadi; `keyin` asbob (sahifasi yo'q) doim «Keyin» belgisi bilan. */
export function asbobKatalogi(nk: NavKontekst, katalog: Katalog = ASBOB_KATALOG): KorinadiGuruh[] {
  return katalog.guruhlar
    .map((g) => ({
      ...g,
      asboblar: katalog.asboblar.filter((a) => a.guruh === g.kod).flatMap((a): KorinadiAsbob[] => {
        if (a.keyin || a.sahifalar.length === 0) return [{ ...a, sahifa: null }];
        for (const k of a.vebSahifa && !a.ichki ? [a.vebSahifa, ...a.sahifalar] : a.sahifalar) { const s = sahifaKalitKorinadi(k, nk); if (s && a.ichki) return [{ ...a, sahifa: { kalit: a.kod, nom: a.nom, yol: `/admin/${a.vebSahifa}`, qobiqYol: a.qobiqYol ?? `/q/a/${a.vebSahifa}` } }]; if (s) return [{ ...a, sahifa: a.sorov && (!a.vebSahifa || k === a.vebSahifa) ? { ...s, qobiqYol: `${s.qobiqYol}?${a.sorov}` } : s }]; }
        return [];
      }),
    }))
    .filter((g) => g.asboblar.length > 0);
}

/** Karta faqat qo'shimcha nom bo'yicha topilgan bo'lsa — o'sha ichki sahifa yo'li, aks holda null. */
export function asbobKalitYoli(a: Pick<KatalogAsbob, 'nom' | 'tavsif' | 'kalitlar' | 'kalitYol'>, q: string, tr: (s: string) => string): string | null {
  return q.trim() && a.kalitYol && !asbobMos({ nom: a.nom, tavsif: a.tavsif }, q, tr) && asbobMos(a, q, tr) ? a.kalitYol : null;
}

/** Qidiruv: nom yoki tavsif (tarjima qilingan matn bo'yicha). */
export function asbobMos(a: Pick<KatalogAsbob, 'nom' | 'tavsif' | 'kalitlar'>, q: string, tr: (s: string) => string): boolean {
  const s = q.trim().toLowerCase();
  return !s || tr(a.nom).toLowerCase().includes(s) || tr(a.tavsif).toLowerCase().includes(s) || !!a.kalitlar?.some((k) => k.toLowerCase().includes(s));
}