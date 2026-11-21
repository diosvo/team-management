import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { createMDX } from 'fumadocs-mdx/next';

/**
 * Sent on every response. Framing stays same-origin (the registration preview
 * frames a blob PDF); HSTS only takes effect over https. No full CSP yet:
 * Next's inline scripts and Chakra's inline styles would need nonces.
 */
const SECURITY_HEADERS = [
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains',
  },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
];

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (see Dockerfile).
  output: 'standalone',
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
  devIndicators: {
    position: 'bottom-right',
  },
  experimental: {
    authInterrupts: true,
    optimizePackageImports: ['@chakra-ui/react'],
    serverActions: {
      // Image uploads go through server actions: 10 MB plus multipart overhead.
      bodySizeLimit: '11mb',
    },
  },
  images: {
    // sm(640), md(768), lg(1024), xl(1280), 2xl(1536)
    deviceSizes: [640, 768, 1024, 1280, 1536, 1920],
    // Common thumbnail/avatar sizes in the design system
    imageSizes: [32, 48, 64, 96, 128, 192, 256],
    // Allowlist quality values
    qualities: [50, 75, 85, 100],
    localPatterns: [
      {
        pathname: '/assets/images/**',
        search: '',
      },
      // Small header logo on phones and tablets
      { pathname: '/icon.png', search: '' },
    ],
    formats: ['image/webp', 'image/avif'],
  },
  serverExternalPackages: ['puppeteer-core', '@sparticuz/chromium-min'],
};

// Docs (/docs) are Fumadocs pages compiled from content/docs via fumadocs-mdx.
const withMDX = createMDX();

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(withMDX(nextConfig));
