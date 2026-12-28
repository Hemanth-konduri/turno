'use client';

import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import styles from './business-onboarding.module.css';

type Point = { lat: number; lon: number };
type Place = Point & { name: string; label: string };
type Feature = {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; street?: string; housenumber?: string; district?: string; city?: string; state?: string; postcode?: string; country?: string; type?: string };
};

const customEndpoint = (process.env.NEXT_PUBLIC_TURNO_GEOCODER_URL || '').trim().replace(/\/$/, '');
const geocodeUrl = (path: 'api/' | 'reverse', params: URLSearchParams) =>
  customEndpoint ? `${customEndpoint}/${path}?${params}` : `/api/geocode?${params}`;
const tileSize = 256;
function project(point: Point, zoom: number) {
  const scale = tileSize * 2 ** zoom;
  const sin = Math.sin(point.lat * Math.PI / 180);
  return { x: (point.lon + 180) / 360 * scale, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale };
}
function coordinates(x: number, y: number, zoom: number): Point {
  const scale = tileSize * 2 ** zoom;
  return { lon: ((x / scale * 360) % 360 + 360) % 360 - 180,
    lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * Math.max(0, Math.min(scale, y)) / scale))) * 180 / Math.PI };
}

export function BusinessLocation({ city, address, pin, onChange }: {
  city: string; address: string; pin: Point | null;
  onChange: (city: string, address: string, pin: Point | null) => void;
}) {
  const [query,setQuery] = useState(city);
  const [places,setPlaces] = useState<Place[]>([]);
  const [center,setCenter] = useState<Point | null>(pin);
  const [zoom,setZoom] = useState(14);
  const [notice,setNotice] = useState('');
  const [searching,setSearching] = useState(false);
  const [reverse,setReverse] = useState<Point | null>(null);

  useEffect(() => {
    if (query.trim().length < 3 || query === city) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setNotice('');
      try {
        const params = new URLSearchParams({ q:query.trim(), limit:'10', layer:'city' });
        const response = await fetch(geocodeUrl('api/', params), { signal:controller.signal });
        if (!response.ok) throw new Error();
        const data: { features:Feature[] } = await response.json();
        const results = data.features.filter((item) => item.properties.name).map(({geometry,properties}) => ({
          name: properties.name!, label:[properties.name,properties.state,properties.country].filter(Boolean).join(', '),
          lon:geometry.coordinates[0], lat:geometry.coordinates[1],
        }));
        if (!controller.signal.aborted) {
          setPlaces(results);
          if (!results.length) setNotice('No cities found. Try another spelling.');
        }
      } catch {
        if (!controller.signal.aborted) setNotice('City search is unavailable. Please try again.');
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    },350);
    return () => { clearTimeout(timer); controller.abort(); };
  },[query,city]);

  useEffect(() => {
    if (!reverse) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ lat:String(reverse.lat), lon:String(reverse.lon), limit:'1' });
    fetch(geocodeUrl('reverse', params), { signal:controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const data: { features:Feature[] } = await response.json();
      if (controller.signal.aborted) return;
      const p = data.features[0]?.properties;
      const roadName = p?.street || (p?.type === 'street' ? p?.name : undefined);
      const street = p && [[p.housenumber,roadName].filter(Boolean).join(' '),p.district,p.city || city,p.state,p.postcode].filter(Boolean).join(', ');
      if (street && roadName) { onChange(city,street,reverse); setNotice('Address found. Check it before continuing.'); }
      else setNotice('Pin saved. Enter the street address below.');
    }).catch(() => {
      if (!controller.signal.aborted) setNotice('Pin saved. Address lookup is unavailable, so enter the address below.');
    });
    return () => controller.abort();
  },[reverse,city,onChange]);

  function pickPin(point: Point) {
    onChange(city,'',point);
    setNotice('Looking up the address…');
    setReverse(point);
  }

  const pixels = center && project(center,zoom);
  const pinPixels = pin && project(pin,zoom);
  return <>
    <label className={styles.inputLabel}>Search for your city
      <input value={query} placeholder="e.g. Rajamundry" autoComplete="off" onChange={(event) => {
        setQuery(event.target.value); setPlaces([]); setCenter(null); setReverse(null); setSearching(false); setNotice('');
        onChange('','',null);
      }} />
    </label>
    {searching && <p role="status">Searching cities…</p>}
    {!!places.length && <ul className={styles.cityResults} aria-label="City suggestions">{places.map((place,index) =>
      <li key={place.label + index}><button type="button" onClick={() => {
        setQuery(place.name); setCenter(place); setPlaces([]); setZoom(14); setNotice('Tap the map to place your pin.');
        onChange(place.name,'',null);
      }}>{place.label}</button></li>)}</ul>}
    {pixels && <>
      <div className={styles.map} aria-label="Business location map">
        <button type="button" className={styles.mapSurface} aria-label="Place pin at map center, or click a point on the map"
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            const point = event.detail === 0 ? coordinates(pixels.x,pixels.y,zoom)
              : coordinates(pixels.x + event.clientX - box.left - box.width / 2,pixels.y + event.clientY - box.top - box.height / 2,zoom);
            pickPin(point);
          }}>
          {Array.from({length:25},(_,index) => {
            const x = Math.floor(pixels.x / tileSize) + index % 5 - 2;
            const y = Math.floor(pixels.y / tileSize) + Math.floor(index / 5) - 2;
            const count = 2 ** zoom;
            if (y < 0 || y >= count) return null;
            return <img key={zoom + '/' + x + '/' + y} alt="" draggable={false}
              src={'https://tile.openstreetmap.org/' + zoom + '/' + ((x % count + count) % count) + '/' + y + '.png'}
              style={{left:'calc(50% + ' + (x * tileSize - pixels.x) + 'px)',top:'calc(50% + ' + (y * tileSize - pixels.y) + 'px)'}} />;
          })}
          {pinPixels && <MapPin className={styles.mapPin} size={32} style={{left:'calc(50% + ' + (pinPixels.x - pixels.x) + 'px)',top:'calc(50% + ' + (pinPixels.y - pixels.y) + 'px)'}} />}
        </button>
        <div className={styles.mapControls}>
          <button type="button" aria-label="Zoom in" disabled={zoom >= 19} onClick={() => setZoom(zoom+1)}>+</button>
          <button type="button" aria-label="Zoom out" disabled={zoom <= 8} onClick={() => setZoom(zoom-1)}>−</button>
          {([[0,-150,'↑','north'],[0,150,'↓','south'],[-150,0,'←','west'],[150,0,'→','east']] as const).map(([x,y,label,direction]) =>
            <button type="button" key={direction} aria-label={'Move map ' + direction} onClick={() => setCenter(coordinates(pixels.x+x,pixels.y+y,zoom))}>{label}</button>)}
        </div>
        <a className={styles.mapCredit} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
      </div>
      {pin && <label className={styles.inputLabel}>Business address
        <input value={address} required maxLength={300} autoComplete="street-address" onChange={(event) => {
          setReverse(null); onChange(city,event.target.value,pin);
        }} />
      </label>}
    </>}
    {notice && <p className={styles.description} role="status">{notice}</p>}
  </>;
}
