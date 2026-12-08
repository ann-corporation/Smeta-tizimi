import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('kompaniya taklif havolasi marshruti', () => {
  const app = readFileSync(resolve(process.cwd(), 'src', 'App.tsx'), 'utf8');
  it('/kompaniya-taklif/:kod lazy KompaniyaTaklifSahifa ga ulangan (ommaviy, kirishsiz)', () => {
    expect(app).toContain("const KompaniyaTaklifSahifa = lazy(() => import('./kirish/KompaniyaTaklifSahifa'));");
    expect(app).toContain('<Route path="/kompaniya-taklif/:kod" element={<Suspense fallback={<SahifaYuklanmoqda />}><KompaniyaTaklifSahifa /></Suspense>} />');
  });
});
