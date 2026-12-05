import { defineConfig } from 'vitest/config';

// Testlar runtime'siz: yadro va xizmat `node:sqlite` bilan (DO SQLite bilan bir xil SQL), DO o'ramlari import qilinmaydi.
export default defineConfig({ test: { include: ['test/**/*.test.ts'], environment: 'node' } });
