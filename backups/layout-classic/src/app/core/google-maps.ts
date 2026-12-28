import { signal } from '@angular/core';
import { GOOGLE_MAPS_KEY } from '../../environments/keys';

/** Set when Google rejects the key (wrong key, missing billing, or a website restriction). */
export const googleKeyFailed = signal(false);

let loading: Promise<any | null> | null = null;

export const hasGoogleKey = () => !!GOOGLE_MAPS_KEY.trim() && !googleKeyFailed();

/** Loads the Google Maps JavaScript API once. Resolves to window.google, or null when unavailable. */
export function loadGoogleMaps(): Promise<any | null> {
  if (!hasGoogleKey()) return Promise.resolve(null);
  if (loading) return loading;
  const w = window as any;
  loading = new Promise(resolve => {
    if (w.google?.maps?.Map) { resolve(w.google); return; }
    w.__kpaxMapsReady = () => resolve(w.google);
    w.gm_authFailure = () => {
      console.warn('Google Maps rejected the API key. Check billing and the key restrictions.');
      googleKeyFailed.set(true);
    };
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_KEY.trim())}&v=weekly&libraries=marker&loading=async&callback=__kpaxMapsReady`;
    s.async = true;
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return loading;
}

/** Compass bearing in degrees from point a to point b. */
export function bearing(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180, y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
