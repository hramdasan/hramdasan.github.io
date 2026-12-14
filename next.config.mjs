/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static HTML export for GitHub Pages: `npm run build` writes the site to ./out
  output: 'export',
  images: { unoptimized: true },
  trailingSlash: true,
};

export default nextConfig;
