import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()], // For React component testing
  resolve: {
    tsconfigPaths: true, // Use tsconfig paths for module resolution
  },
  test: {
    environment: 'jsdom', // Simulate a browser environment
    pool: 'threads', // ~20% faster than the default forks pool on this suite
    setupFiles: ['./test/setup.ts'], // Reference a setup file
    globals: true, // Utilities functions (like describe, it, etc.)
    css: true, // CSS processing during tests
    exclude: [...configDefaults.exclude, 'e2e/**', '.next/**'],
    coverage: {
      // Count files no test imports as 0%
      include: ['src/**/*.{ts,tsx}'],
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
      reporter: ['text', 'html'],
      exclude: [
        'coverage/**',
        'test/**',
        '**/*.d.ts',
        '**/*.config.*',
        // Chakra UI components (already well-tested by Chakra)
        '**/components/ui/**',
        // Pure data/type definitions
        '**/utils/constants/**',
        '**/utils/enum.ts',
        // Drizzle ORM setup & schema definitions
        '**/drizzle/**',
        // Zod schema declarations
        '**/schemas/**',
        // Auth library setup
        '**/lib/auth.ts',
        '**/lib/auth-client.ts',
        // App wiring & config
        '**/routes.ts',
        '**/providers/**',
        // Fumadocs-powered docs site: generated/wired content, not app logic
        'src/app/docs/**',
        'src/app/llms.txt/**',
        'src/app/llms-full.txt/**',
        'src/app/llms.mdx/**',
        'src/app/api/search/**',
        // Thin re-export wiring a third-party lib's handler (no logic of ours)
        'src/app/api/auth/**',
      ],
    },
  },
});
