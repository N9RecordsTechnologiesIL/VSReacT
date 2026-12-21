/** @type {import('next').NextConfig} */
const nextConfig = {
  // Directory indexes let GitHub Pages serve deep links with or without a slash.
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
}

export default nextConfig
