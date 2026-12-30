import type { Plugin } from 'vite';
export const OCHIQ_SAHIFALAR: readonly string[];
export function guruhXaritasi(src: string, importlar: (id: string) => readonly string[] | null): Map<string, string>;
export function chunkGuruhi(ildiz: string): (id: string, ctx: { getModuleInfo(id: string): { importedIds: string[] } | null }) => string | null;
export function ilovaPreload(): Plugin;
