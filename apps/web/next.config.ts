import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  transpilePackages: ['@torch/sdk'],
  poweredByHeader: false,
}

export default nextConfig
