/**
 * QOBIQ F2 — Obyekt sahifasi so'rovlari. §5.3 byudjeti: har ekran ≤3 so'rov; HECH QAYSI polling/fokus-yangilash qilmaydi
 * (qo'lda «Yangilash» yoki ETag bilan qayta ochish). Og'ir (moliya) — faqat `yoqilgan` bo'lganda (karta bosilgach), keshdan.
 */
import { useQuery } from '@tanstack/react-query';
import { ogirQayta, ogirQaytaKechikish } from '../../lib/og-ir-rpc-navbat';
import { aosrBelgiOl, diskOl, moliyaKeshOl, paketXulosaOl, sarlavhaOl } from './api';

const JIM = {
  refetchOnWindowFocus: false, refetchOnReconnect: false, refetchInterval: false as const, refetchOnMount: false as const,
  retry: ogirQayta, retryDelay: ogirQaytaKechikish,
};
/** Sarlavha/paket: sessiya davomida keshdan (yangilash — qo'lda yoki ETag bilan paketning o'zi tekshiradi). */
const SESSIYA = { ...JIM, staleTime: 5 * 60_000 };
/** Hujjatlar: fonda hech qachon yangilanmaydi (staleTime cheksiz) — faqat tugma bilan. */
const FAQAT_QOLDA = { ...JIM, staleTime: Infinity };

export const obyektKalit = (...x: (string | number | null)[]) => ['qobiq-obyekt', ...x] as const;

export const useSarlavha = (kid: number | null, oid: number) =>
  useQuery({ queryKey: obyektKalit('sarlavha', kid, oid), enabled: kid != null, ...SESSIYA, queryFn: () => sarlavhaOl(kid as number, oid) });

/** Smeta va fakt + Fakt tablari BITTA natijani bo'lishadi. 5 daqiqadan keyin tab qayta ochilsa — ETag bilan tekshiriladi (304: qayta dekod yo'q). */
export const usePaket = (oid: number) =>
  useQuery({ queryKey: obyektKalit('paket', oid), ...SESSIYA, refetchOnMount: true, queryFn: () => paketXulosaOl(oid) });

export const useAosrBelgi = (oid: number) =>
  useQuery({ queryKey: obyektKalit('aosr', oid), ...FAQAT_QOLDA, queryFn: () => aosrBelgiOl(oid) });

export const useDisk = (kid: number | null) =>
  useQuery({ queryKey: obyektKalit('disk', kid), enabled: kid != null, ...FAQAT_QOLDA, queryFn: () => diskOl(kid as number) });

export const useMoliya = (kid: number | null, oid: number, yoqilgan: boolean) =>
  useQuery({ queryKey: obyektKalit('moliya', kid, oid), enabled: kid != null && yoqilgan, ...FAQAT_QOLDA, queryFn: () => moliyaKeshOl(kid as number, oid) });
