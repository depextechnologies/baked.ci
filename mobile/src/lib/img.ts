import { Dimensions, PixelRatio } from 'react-native';

import { API_URL } from './config';

// Low-RAM phones decode every pixel: ask image CDNs for roughly the on-screen size (≤2x density).
const DENSITY = Math.min(PixelRatio.get(), 2);
const SCREEN_W = Dimensions.get('window').width;

export function sizedUri<T>(uri: T, dp: number = SCREEN_W): T {
  if (typeof uri === 'string' && uri.startsWith('/api/')) return `${API_URL.slice(0, -4)}${uri}` as T;
  if (typeof uri !== 'string' || !/^https:\/\/images\.(unsplash|pexels)\.com\//.test(uri)) return uri;
  const px = Math.min(1080, Math.ceil((dp * DENSITY) / 80) * 80);
  const u = uri.split('?');
  const q = new URLSearchParams(u[1] || '');
  const w = Number(q.get('w')), h = Number(q.get('h'));
  if (w && w <= px) return uri as T;
  if (w && h) q.set('h', String(Math.round((h * px) / w)));
  q.set('w', String(px));
  if (uri.includes('unsplash')) { q.set('auto', 'format'); q.set('q', q.get('q') || '60'); }
  else q.set('auto', 'compress');
  return `${u[0]}?${q.toString()}` as T;
}

// Shared FlatList windowing for long grids on 2 GB phones: render less up front, recycle off-screen rows.
export const LIST_PERF = {
  initialNumToRender: 6,
  maxToRenderPerBatch: 6,
  updateCellsBatchingPeriod: 60,
  windowSize: 7,
  removeClippedSubviews: true,
} as const;
