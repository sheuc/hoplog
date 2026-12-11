import type { MetadataRoute } from 'next';
import { APP_NAME } from '@/config/app';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: 'Log the football matches you attend and map the grounds you have visited.',
    start_url: '/log',
    display: 'standalone',
    background_color: '#fafaf9',
    theme_color: '#14532d',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
