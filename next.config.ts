import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['three'],
  turbopack: { root: __dirname },
};

export default config;
