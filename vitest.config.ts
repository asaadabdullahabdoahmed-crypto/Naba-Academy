import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: [
      'src/components/academic/**/*.test.tsx',
      'src/components/ui/**/*.test.tsx',
      'src/utils/**/*.test.ts',
      'src/i18n/**/*.test.ts',
      'src/components/layout/**/*.test.tsx',
      'src/data/**/*.test.ts',
      'src/contracts/**/*.test.ts',
      'src/services/**/*.test.ts',
      'src/views/admin/**/*.test.tsx',
      'src/views/alumni/**/*.test.tsx',
      'src/views/auth/**/*.test.tsx',
      'src/views/department/**/*.test.tsx',
      'src/views/instructor/**/*.test.tsx',
      'src/views/student/**/*.test.tsx',
    ],
    clearMocks: true,
    restoreMocks: true,
  },
});
