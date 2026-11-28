import type { NextConfig } from 'next'
import { mergeContentSecurityPolicy } from './lib/simulations/csp'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: mergeContentSecurityPolicy(),
          },
        ],
      },
    ]
  },
}

export default nextConfig
