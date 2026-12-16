#!/usr/bin/env node
// Brauzerni (ko'rinadigan) ochadi: ODAM o'zi egasi hisobiga kiradi. Skript login/parol/kod KIRITMAYDI.
// Kirgach terminalda Enter bosiladi -> storageState .sessiya.json ga yoziladi (gitignore).
import readline from 'node:readline/promises';
import { chmodSync } from 'node:fs';
import { playwright, sozlama, baza, SESSIYA, faolKompaniya } from './lib.mjs';

const cfg = sozlama();
const { chromium } = playwright();
const brauzer = await chromium.launch({ headless: false });
const ctx = await brauzer.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
await page.goto(baza(cfg));
console.log("\nOchilgan oynada egasi (foydalanuvchi 183) hisobi bilan O'ZINGIZ kiring.\nKirib bo'lgach (/q/bosh ko'rinsa) shu yerda Enter bosing.");
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
await rl.question('Enter... ');
rl.close();
const f = await faolKompaniya(page);
console.log('Faol kompaniya id:', f?.id ?? "noma'lum", "(suratlar.mjs har stsenariy uchun o'zi 433..440 ga o'tadi)");
await ctx.storageState({ path: SESSIYA });
try { chmodSync(SESSIYA, 0o600); } catch { /* Windows */ }
console.log('Sessiya saqlandi:', SESSIYA, '(gitignore; hech qachon commit qilmang)');
await brauzer.close();
