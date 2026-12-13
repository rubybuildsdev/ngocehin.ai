import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Ngocehin — Teman Ngoceh Bahasa Inggris',
    short_name: 'Ngocehin',
    description: 'Latihan ngomong bahasa Inggris santai bareng AI, tanpa takut salah.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F8FAFC',
    theme_color: '#0284C7',
    orientation: 'portrait',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };
}
