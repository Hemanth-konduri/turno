import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

type GeoFeature = {
  geometry: { coordinates: [number, number] };
  properties: {
    name?: string;
    street?: string;
    housenumber?: string;
    district?: string;
    city?: string;
    state?: string;
    postcode?: string;
    country?: string;
    type?: string;
  };
};

const PHOTON_BASE = (
  process.env.TURNO_GEOCODER_URL ||
  process.env.NEXT_PUBLIC_TURNO_GEOCODER_URL ||
  'https://photon.komoot.io'
).replace(/\/$/, '');

const HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'Turno/1.0 (business-onboarding)',
};

async function fetchJson<T>(url: string, timeoutMs = 5000): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: HEADERS,
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function searchOpenMeteo(query: string): Promise<GeoFeature[]> {
  const params = new URLSearchParams({
    name: query,
    count: '10',
    language: 'en',
    format: 'json',
  });
  const data = await fetchJson<{
    results?: Array<{
      name?: string;
      admin1?: string;
      country?: string;
      latitude?: number;
      longitude?: number;
    }>;
  }>(`https://geocoding-api.open-meteo.com/v1/search?${params}`);

  return (data?.results ?? [])
    .filter(
      (r): r is Required<Pick<typeof r, 'name' | 'latitude' | 'longitude'>> & typeof r =>
        Boolean(r.name) && typeof r.latitude === 'number' && typeof r.longitude === 'number',
    )
    .map((r) => ({
      geometry: { coordinates: [r.longitude, r.latitude] },
      properties: { name: r.name, state: r.admin1, country: r.country },
    }));
}

async function searchNominatim(query: string): Promise<GeoFeature[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'geojson',
    addressdetails: '1',
    limit: '10',
  });
  const data = await fetchJson<{
    features?: Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        name?: string;
        address?: {
          city?: string;
          town?: string;
          village?: string;
          municipality?: string;
          state?: string;
          country?: string;
        };
      };
    }>;
  }>(`https://nominatim.openstreetmap.org/search?${params}`);

  const seen = new Set<string>();
  const out: GeoFeature[] = [];
  for (const item of data?.features ?? []) {
    const coords = item.geometry?.coordinates;
    const addr = item.properties?.address;
    const name =
      addr?.city ||
      addr?.town ||
      addr?.village ||
      addr?.municipality ||
      item.properties?.name;
    if (!coords || coords.length < 2 || !name) continue;
    const key = `${name}|${addr?.state ?? ''}|${addr?.country ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      geometry: { coordinates: [coords[0], coords[1]] },
      properties: { name, state: addr?.state, country: addr?.country },
    });
  }
  return out;
}

async function reverseNominatim(lat: number, lon: number): Promise<GeoFeature[]> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    format: 'geojson',
    addressdetails: '1',
  });
  const data = await fetchJson<{
    features?: Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        address?: {
          house_number?: string;
          road?: string;
          neighbourhood?: string;
          suburb?: string;
          city?: string;
          town?: string;
          village?: string;
          state?: string;
          postcode?: string;
          country?: string;
        };
      };
    }>;
  }>(`https://nominatim.openstreetmap.org/reverse?${params}`);

  const first = data?.features?.[0];
  const addr = first?.properties?.address;
  const coords = first?.geometry?.coordinates;
  if (!addr || !coords || coords.length < 2) return [];
  return [
    {
      geometry: { coordinates: [coords[0], coords[1]] },
      properties: {
        housenumber: addr.house_number,
        street: addr.road,
        district: addr.neighbourhood || addr.suburb,
        city: addr.city || addr.town || addr.village,
        state: addr.state,
        postcode: addr.postcode,
        country: addr.country,
      },
    },
  ];
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latRaw = searchParams.get('lat');
  const lonRaw = searchParams.get('lon');

  if (latRaw !== null && lonRaw !== null) {
    const lat = Number(latRaw);
    const lon = Number(lonRaw);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return NextResponse.json({ error: 'Invalid coordinates.' }, { status: 400 });
    }
    const photon = await fetchJson<{ features?: GeoFeature[] }>(
      `${PHOTON_BASE}/reverse?${new URLSearchParams({ lat: String(lat), lon: String(lon), limit: '1' })}`,
    );
    if (photon?.features) {
      return NextResponse.json({ type: 'FeatureCollection', features: photon.features });
    }
    const fallback = await reverseNominatim(lat, lon);
    return NextResponse.json({ type: 'FeatureCollection', features: fallback });
  }

  const q = (searchParams.get('q') ?? '').trim();
  if (q.length < 2 || q.length > 120) {
    return NextResponse.json({ type: 'FeatureCollection', features: [] });
  }

  const photon = await fetchJson<{ features?: GeoFeature[] }>(
    `${PHOTON_BASE}/api/?${new URLSearchParams({ q, limit: '10', layer: 'city' })}`,
  );
  if (photon?.features && photon.features.length > 0) {
    return NextResponse.json({ type: 'FeatureCollection', features: photon.features });
  }

  const openMeteo = await searchOpenMeteo(q);
  if (openMeteo.length > 0) {
    return NextResponse.json({ type: 'FeatureCollection', features: openMeteo });
  }

  const nominatim = await searchNominatim(q);
  return NextResponse.json({ type: 'FeatureCollection', features: nominatim });
}
