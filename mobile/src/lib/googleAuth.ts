import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { api } from './api';
import { API_URL } from './config';
import type { Customer } from '@/state/SessionContext';

const KEY = 'baked_google_redirect';
type AuthOut = { access_token: string; customer: Customer };

// BAKED's own Google OAuth client: the backend runs the Google flow and returns `#access_token=` to `return_to`.
// REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
const startUrl = (back: string) => `${API_URL}/auth/google/mobile/start?return_to=${encodeURIComponent(back)}`;

export async function startGoogle(redirect: string): Promise<AuthOut | null> {
  if (Platform.OS === 'web') {
    window.sessionStorage.setItem(KEY, redirect);
    window.location.href = startUrl(window.location.origin + window.location.pathname);
    return null;
  }
  const back = Linking.createURL('login');
  const res = await WebBrowser.openAuthSessionAsync(startUrl(back), back);
  if (res.type !== 'success') return null;
  return finish(res.url);
}

async function finish(url: string): Promise<AuthOut | null> {
  const frag = new URLSearchParams(url.split('#')[1] || '');
  const token = frag.get('access_token');
  if (!token) {
    if (frag.get('error') && frag.get('error') !== 'cancelled' && frag.get('error') !== 'access_denied') throw new Error(frag.get('error') || 'google');
    return null;
  }
  return { access_token: token, customer: await me(token) };
}

const me = (token: string) => api<Customer>('/auth/me', { token });

// Web callback: `#access_token=` lands on /login; consume it once and clear the fragment.
export async function consumeWebCallback(): Promise<{ out: AuthOut; redirect: string } | null> {
  if (Platform.OS !== 'web' || !/access_token=|error=/.test(window.location.hash)) return null;
  const url = window.location.href;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  const redirect = window.sessionStorage.getItem(KEY) || '/';
  window.sessionStorage.removeItem(KEY);
  const out = await finish(url);
  return out ? { out, redirect } : null;
}
