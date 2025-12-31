/** @type {import('next').NextConfig} */
const nextConfig = {
  // Enable static file serving for Godot game files
  async headers() {
    return [
      {
        // Required for SharedArrayBuffer (used by Godot threading)
        source: '/game/:path*',
        headers: [
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Cross-Origin-Embedder-Policy',
            value: 'require-corp',
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
