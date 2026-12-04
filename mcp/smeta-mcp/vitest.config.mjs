import { defineConfig } from 'vitest/config';
import { ixtiyoriyYoli, nisbiyAbs, stubYoli } from './stubs.mjs';

// build.mjs dagi esbuild plagini bilan bir xil almashtirishlar (testda ham frontend sof mantig'i Node'da).
const stubPlagin = {
  name: 'smeta-stub',
  enforce: 'pre',
  resolveId(spec, importer) {
    if (spec.startsWith('@frontend-ixtiyoriy/')) return ixtiyoriyYoli(spec);
    const abs = nisbiyAbs(spec, importer);
    return abs ? stubYoli(abs) : null;
  },
};

// Jonli bazaga ulanadigan testlar (smoke-baza, *.live.test.ts) faqat QURAI_LIVE_DB=1 bo'lsa ishga tushadi.
export const JONLI_TESTLAR = ['test/smoke-baza.test.ts', 'test/**/*.live.test.ts'];
const jonli = process.env.QURAI_LIVE_DB === '1';

export default defineConfig({
  plugins: [stubPlagin],
  test: { include: ['test/**/*.test.ts'], exclude: jonli ? ['**/node_modules/**'] : ['**/node_modules/**', ...JONLI_TESTLAR], environment: 'node', server: { deps: { inline: [/frontend[\\/]src/] } } },
});
