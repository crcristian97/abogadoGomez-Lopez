/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    domains: ['res.cloudinary.com'],
  },
  async headers() {
    return [
            {
          source: '/',
          headers: [
              {
                  key: 'Link',
                  value: '</sitemap.xml>; rel="sitemap"; type="application/xml"',
              },
          ],
      },
    ];
  },
};

export default nextConfig;
