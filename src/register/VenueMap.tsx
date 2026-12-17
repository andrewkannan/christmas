import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  GeoJSONSourceSpecification,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
} from 'maplibre-gl';
// Vite emits the self-contained MapLibre worker as a hashed static asset and gives us its URL.
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import {
  ARRIVAL_TOUR,
  KING_OF_GLORY_INVITE,
  NEARBY_LANDMARKS,
  VENUE_DRIVE_ROUTE,
  VENUE_ENTRANCE_LNG_LAT,
  VENUE_FOOTPRINT,
} from '../invite/kingOfGloryInvite.ts';
import {
  SG_ARRIVAL_TOUR,
  SG_MRT_EXIT_LNG_LAT,
  SG_NEARBY_LANDMARKS,
  SG_VENUE_CENTER,
  SG_VENUE_FOOTPRINT,
  SG_WALK_ROUTE,
  SINGAPORE_INVITE,
} from '../invite/singaporeInvite.ts';
import { ArrowRightIcon, MapPinIcon } from '../components/Icons.tsx';

/** Free, key-less vector tiles (OpenFreeMap · OpenMapTiles · OpenStreetMap data). */
const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const VENUE_LNG_LAT: [number, number] = [KING_OF_GLORY_INVITE.venue.lng, KING_OF_GLORY_INVITE.venue.lat];
const PAPER_BACKGROUND = '#f6efe2';
const GOLD = '#f0b443';
const GOLD_BRIGHT = '#f8c957';
const EMERALD = '#10b981';
const SLATE = '#64748b';
const CHARCOAL_SHELL = '#2d2723';
const FALLBACK_TOWER_HEIGHT_M = 60;

const LIFT_FLOORS = ['L4', 'L5', 'L6', 'L7', 'L8'] as const;

type MapLang = 'en' | 'ta';
type MapCampus = 'jb' | 'sg';

const TA_STOP_COPY: Record<
  (typeof ARRIVAL_TOUR)[number]['id'],
  { label: string; title: string; detail: string; callout: string }
> = {
  area: {
    label: 'செல்லும் சாலை',
    title: 'Jalan Dato Abdullah Tahir வழியாக வரவும்',
    detail:
      'Menara Zurich, Taman Abad, Johor Bahru-இல் உள்ளது — KSL City Mall-இலிருந்து 1 கி.மீ-க்கும் குறைவான தூரம். DNP Plaza மற்றும் Banafee Village-ஐக் கடந்து நேராக வரவும்.',
    callout: 'DNP Plaza & Banafee Village-ஐக் கடந்து Menara Zurich நோக்கிச் செல்லவும்',
  },
  'drive-in': {
    label: 'உள்ளே செல்ல',
    title: 'Menara Zurich கார் பார்க்கிங்கில் திரும்பவும்',
    detail:
      'Jalan Dato Abdullah Tahir சாலையிலிருந்து நேராக Menara Zurich பிரதான நுழைவாயிலில் திரும்பவும். Grab-இல் வந்தால் “Menara Zurich Main Lobby”-இல் இறங்கவும்.',
    callout: 'Menara Zurich நுழைவாயிலில் திரும்பவும் · Grab: Main Lobby-இல் இறங்கவும்',
  },
  parking: {
    label: 'தளம் 4+ பார்க்கிங்',
    title: 'தளம் 3-ஐத் தாண்டி · தளம் 4 & மேல் நிறுத்தவும்',
    detail:
      'கார் பார்க்கிங் சாய்வுப் பாதையில் தளம் 1–3-ஐத் தாண்டி மேலே ஓட்டிச் சென்று, தளம் 4 அல்லது அதற்கு மேல் (பச்சை நிற பகுதி) வாகனத்தை நிறுத்தவும்.',
    callout: 'தளம் 1–3-ஐத் தாண்டி → தளம் 4 & அதற்கு மேல் (பச்சை பகுதி) நிறுத்தவும்',
  },
  level8: {
    label: 'லிஃப்ட் → தளம் 8',
    title: 'கார் பார்க் லிஃப்டில் தளம் 8, Auditorium 3-க்கு வரவும்',
    detail:
      'கார் பார்க்கிங்கிலிருந்து பார்க்கிங் லிஃப்டில் நேராக தளம் 8-க்குச் சென்று கிறிஸ்துமஸ் வழிகாட்டிப் பலகைகளைப் பின்பற்றி Auditorium 3-க்கு வரவும். இரவு 7:15 மணிக்குள் வருகை தரவும்!',
    callout: 'பார்க்கிங் லிஃப்ட் → தளம் 8 அழுத்தவும் → Auditorium 3 வழிகாட்டியைப் பின்பற்றவும்',
  },
};

type MapStatus = 'loading' | 'ready' | 'error';
type LocateState =
  | { kind: 'idle' }
  | { kind: 'locating' }
  | { kind: 'shown'; distanceKm: number }
  | { kind: 'error'; message: string };

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/** Great-circle distance in km (straight line, not driving distance). */
function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Scale the building polygon around its centroid so 3D extrusions wrap cleanly without z-fighting. */
function buildScaledFootprintRing(
  footprint: ReadonlyArray<[number, number]>,
  scale: number
): Array<[number, number]> {
  const pts = footprint.slice(0, -1);
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return footprint.map(([x, y]) => [cx + (x - cx) * scale, cy + (y - cy) * scale]);
}

function buildVenueGeoJson(
  footprint: ReadonlyArray<[number, number]>
): GeoJSONSourceSpecification['data'] {
  const pts = footprint.slice(0, -1);
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { role: 'tower' }, geometry: { type: 'Polygon', coordinates: [buildScaledFootprintRing(footprint, 1.04)] } },
      { type: 'Feature', properties: { role: 'slice' }, geometry: { type: 'Polygon', coordinates: [buildScaledFootprintRing(footprint, 1.09)] } },
      { type: 'Feature', properties: { role: 'glow' }, geometry: { type: 'Point', coordinates: [cx, cy] } },
    ],
  };
}

function buildDriveRouteGeoJson(
  route: ReadonlyArray<[number, number]>
): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: route.map(([lng, lat]) => [lng, lat]),
        },
      },
    ],
  };
}

/** Interpolate a coordinate at progress t ∈ [0, 1] along a polyline by Euclidean distance. */
function samplePolyline(points: ReadonlyArray<[number, number]>, t: number): [number, number] {
  if (points.length === 0) return VENUE_LNG_LAT;
  if (points.length === 1 || t <= 0) return points[0];
  if (t >= 1) return points[points.length - 1];

  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1][0] - points[i][0];
    const dy = points[i + 1][1] - points[i][1];
    const len = Math.hypot(dx, dy);
    lengths.push(len);
    total += len;
  }
  if (total === 0) return points[0];

  let target = t * total;
  for (let i = 0; i < lengths.length; i++) {
    if (target <= lengths[i] || i === lengths.length - 1) {
      const segT = lengths[i] > 0 ? target / lengths[i] : 0;
      return [
        points[i][0] + (points[i + 1][0] - points[i][0]) * segT,
        points[i][1] + (points[i + 1][1] - points[i][1]) * segT,
      ];
    }
    target -= lengths[i];
  }
  return points[points.length - 1];
}

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function buildVenuePin(campus: MapCampus): HTMLElement {
  const root = el('div', 'rg-pin');
  root.setAttribute('aria-hidden', 'true');
  const dot = el('span', 'rg-pin__dot', '★');
  const label = el('span', 'rg-pin__label');
  if (campus === 'sg') {
    label.append(
      el('strong', '', SINGAPORE_INVITE.venue.building),
      el('span', '', `12 Arumugam Rd · ${SINGAPORE_INVITE.venue.unit}`),
      el('em', '', `${SINGAPORE_INVITE.shortDateLabel} · ${SINGAPORE_INVITE.timeLabel}`)
    );
  } else {
    label.append(
      el('strong', '', KING_OF_GLORY_INVITE.venue.building),
      el('span', '', `${KING_OF_GLORY_INVITE.venue.floor} · ${KING_OF_GLORY_INVITE.venue.room}`),
      el('em', '', `${KING_OF_GLORY_INVITE.shortDateLabel} · ${KING_OF_GLORY_INVITE.timeLabel}`)
    );
  }
  root.append(dot, label);
  return root;
}

function buildEntrancePin(campus: MapCampus): HTMLElement {
  const root = el('div', 'rg-entrance-pin');
  root.setAttribute('aria-hidden', 'true');
  const badge = el('span', 'rg-entrance-pin__badge');
  if (campus === 'sg') {
    badge.append(el('span', 'rg-entrance-pin__arrow', '🚇'), el('span', '', 'MacPherson MRT · Exit B'));
  } else {
    badge.append(el('span', 'rg-entrance-pin__arrow', '↪'), el('span', '', 'Drive In · Car Park'));
  }
  const pulse = el('span', 'rg-entrance-pin__dot');
  root.append(badge, pulse);
  return root;
}

function buildCarMarker(campus: MapCampus): HTMLElement {
  const root = el('div', 'rg-car-marker');
  root.setAttribute('aria-hidden', 'true');
  const pill = el('span', 'rg-car-marker__dot');
  pill.innerHTML =
    campus === 'sg'
      ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2"/><path d="m10 22 2-7 3 3v4"/><path d="m9 11 3-2 3 2 2 2"/><path d="m9 14-2 5"/></svg>'
      : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14v-5l-2-5H7l-2 5v5Z"/><circle cx="7.5" cy="17" r="1.5"/><circle cx="16.5" cy="17" r="1.5"/></svg>';
  root.append(pill);
  return root;
}

function computeFloorBandHeights(towerH: number) {
  const h = Math.max(48, towerH);
  const lowTop = Math.round(h * 0.26);
  const parkBase = lowTop + 1;
  const parkTop = Math.round(h * 0.58);
  const l8Base = Math.round(h * 0.67);
  const l8Top = Math.round(h * 0.86);
  return { towerTop: h + 1.5, lowTop, parkBase, parkTop, l8Base, l8Top };
}

function applyStepVisuals(map: MapLibreMap, stopId: string | undefined) {
  const isParking = stopId === 'parking';
  const isLevel8 = stopId === 'level8';
  const isDriving = stopId === 'area' || stopId === 'drive-in' || stopId === 'mrt' || stopId === 'walk';

  if (map.getLayer('rg-drive-casing')) {
    const routeAlpha = isDriving ? 0.92 : 0.32;
    map.setPaintProperty('rg-drive-casing', 'line-opacity', isDriving ? 0.88 : 0.25);
    map.setPaintProperty('rg-drive-core', 'line-opacity', routeAlpha);
    map.setPaintProperty('rg-drive-dashes', 'line-opacity', isDriving ? 0.96 : 0.25);
  }

  if (map.getLayer('rg-venue-glow')) {
    map.setPaintProperty('rg-venue-glow', 'circle-color', isParking ? EMERALD : GOLD);
    map.setPaintProperty('rg-venue-glow', 'circle-opacity', isParking || isLevel8 || stopId === 'arrive' ? 0.55 : 0.42);
  }

  if (map.getLayer('rg-venue-tower')) {
    if (isParking || isLevel8) {
      map.setPaintProperty('rg-venue-tower', 'fill-extrusion-color', CHARCOAL_SHELL);
      map.setPaintProperty('rg-venue-tower', 'fill-extrusion-opacity', 0.82);
    } else {
      map.setPaintProperty('rg-venue-tower', 'fill-extrusion-color', GOLD);
      map.setPaintProperty('rg-venue-tower', 'fill-extrusion-opacity', 0.94);
    }
  }

  if (map.getLayer('rg-venue-floors-low')) {
    map.setPaintProperty('rg-venue-floors-low', 'fill-extrusion-opacity', isParking ? 0.88 : isLevel8 ? 0.45 : 0);
  }
  if (map.getLayer('rg-venue-floors-parking')) {
    map.setPaintProperty('rg-venue-floors-parking', 'fill-extrusion-opacity', isParking ? 0.96 : isLevel8 ? 0.35 : 0);
  }
  if (map.getLayer('rg-venue-floors-level8')) {
    map.setPaintProperty('rg-venue-floors-level8', 'fill-extrusion-opacity', isLevel8 ? 0.98 : isParking ? 0.5 : 0);
  }
}

export function VenueMap({ lang = 'en', campus = 'jb' }: { lang?: MapLang; campus?: MapCampus } = {}) {
  const isSg = campus === 'sg';
  const isTa = !isSg && lang === 'ta';
  const tour = isSg ? SG_ARRIVAL_TOUR : ARRIVAL_TOUR;
  const venueLngLat = isSg ? SG_VENUE_CENTER : VENUE_LNG_LAT;
  const venueFootprint = isSg ? SG_VENUE_FOOTPRINT : VENUE_FOOTPRINT;
  const routeLine = isSg ? SG_WALK_ROUTE : VENUE_DRIVE_ROUTE;
  const entranceLngLat = isSg ? SG_MRT_EXIT_LNG_LAT : VENUE_ENTRANCE_LNG_LAT;
  const landmarks = isSg ? SG_NEARBY_LANDMARKS : NEARBY_LANDMARKS;
  const buildingName = isSg ? SINGAPORE_INVITE.venue.building : KING_OF_GLORY_INVITE.venue.building;
  const fallbackTowerH = isSg ? 28 : FALLBACK_TOWER_HEIGHT_M;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const libRef = useRef<typeof import('maplibre-gl') | null>(null);
  const userMarkerRef = useRef<MapLibreMarker | null>(null);
  const carMarkerRef = useRef<MapLibreMarker | null>(null);
  const carElRef = useRef<HTMLElement | null>(null);
  const entranceElRef = useRef<HTMLElement | null>(null);
  const venuePinElRef = useRef<HTMLElement | null>(null);
  const activeRef = useRef<number>(0);

  const [status, setStatus] = useState<MapStatus>('loading');
  const [active, setActive] = useState<number>(0);
  const [liftFloorIdx, setLiftFloorIdx] = useState<number>(() => (prefersReducedMotion() ? LIFT_FLOORS.length - 1 : 0));
  const [locate, setLocate] = useState<LocateState>({ kind: 'idle' });

  activeRef.current = active;

  useEffect(() => {
    let cancelled = false;
    let map: MapLibreMap | null = null;
    setStatus('loading');
    setActive(0);

    (async () => {
      try {
        const [lib] = await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')]);
        if (cancelled || !containerRef.current) return;
        libRef.current = lib;
        lib.setWorkerUrl(maplibreWorkerUrl);

        const startStop = tour[0];
        map = new lib.Map({
          container: containerRef.current,
          style: MAP_STYLE_URL,
          ...startStop.camera,
          // One-finger swipes keep scrolling the page on phones; two fingers move the map.
          cooperativeGestures: true,
          attributionControl: { compact: true },
          maxPitch: 75,
        });
        mapRef.current = map;
        map.addControl(new lib.NavigationControl({ visualizePitch: true }), 'top-right');

        for (const lm of landmarks) {
          const tag = el('div', 'rg-landmark');
          tag.setAttribute('aria-hidden', 'true');
          tag.append(el('span', 'rg-landmark__dot'), el('span', 'rg-landmark__name', lm.name));
          new lib.Marker({ element: tag, anchor: 'left', offset: [-6, 0] }).setLngLat([lm.lng, lm.lat]).addTo(map);
        }

        const venuePinEl = buildVenuePin(campus);
        venuePinElRef.current = venuePinEl;
        new lib.Marker({ element: venuePinEl, anchor: 'top', offset: [0, -24] })
          .setLngLat(venueLngLat)
          .addTo(map);

        const entranceEl = buildEntrancePin(campus);
        entranceElRef.current = entranceEl;
        new lib.Marker({ element: entranceEl, anchor: 'bottom', offset: [0, -4] })
          .setLngLat(entranceLngLat)
          .addTo(map);

        const carEl = buildCarMarker(campus);
        carElRef.current = carEl;
        carMarkerRef.current = new lib.Marker({ element: carEl, anchor: 'center' })
          .setLngLat(samplePolyline(routeLine, 0.35))
          .addTo(map);

        let loaded = false;
        let towerHeight = fallbackTowerH;
        // Registering an error listener also stops MapLibre logging tile hiccups to the console.
        map.on('error', () => {
          if (!loaded && !cancelled) setStatus('error');
        });

        const syncTowerHeight = () => {
          if (!map?.getLayer('rg-venue-tower')) return;
          const baseLayer = map
            .getStyle()
            .layers?.find(
              (l) =>
                l.type === 'fill-extrusion' &&
                !l.id.startsWith('rg-venue-')
            );
          if (!baseLayer) return;
          const hit = map.queryRenderedFeatures(map.project(venueLngLat), { layers: [baseLayer.id] })[0];
          const h = Number(hit?.properties?.render_height);
          if (Number.isFinite(h) && h > 10 && Math.abs(h - towerHeight) > 1) {
            towerHeight = h;
            const bands = computeFloorBandHeights(towerHeight);
            map.setPaintProperty('rg-venue-tower', 'fill-extrusion-height', bands.towerTop);
            map.setPaintProperty('rg-venue-floors-low', 'fill-extrusion-height', bands.lowTop);
            map.setPaintProperty('rg-venue-floors-parking', 'fill-extrusion-base', bands.parkBase);
            map.setPaintProperty('rg-venue-floors-parking', 'fill-extrusion-height', bands.parkTop);
            map.setPaintProperty('rg-venue-floors-level8', 'fill-extrusion-base', bands.l8Base);
            map.setPaintProperty('rg-venue-floors-level8', 'fill-extrusion-height', bands.l8Top);
          }
        };

        map.once('load', () => {
          loaded = true;
          if (cancelled || !map) return;
          // Warm "paper" base to match the invitation card.
          for (const layer of map.getStyle().layers ?? []) {
            if (layer.type === 'background') map.setPaintProperty(layer.id, 'background-color', PAPER_BACKGROUND);
          }

          // Approach route (driving into Menara Zurich or 200 m walk from MacPherson MRT Exit B).
          map.addSource('rg-drive-route', { type: 'geojson', data: buildDriveRouteGeoJson(routeLine) });
          map.addLayer({
            id: 'rg-drive-casing',
            type: 'line',
            source: 'rg-drive-route',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#1b1714',
              'line-width': ['interpolate', ['linear'], ['zoom'], 14, 7, 17, 13],
              'line-opacity': 0.88,
            },
          });
          map.addLayer({
            id: 'rg-drive-core',
            type: 'line',
            source: 'rg-drive-route',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#d42020',
              'line-width': ['interpolate', ['linear'], ['zoom'], 14, 4, 17, 7.5],
              'line-opacity': 0.95,
            },
          });
          map.addLayer({
            id: 'rg-drive-dashes',
            type: 'line',
            source: 'rg-drive-route',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#fde68a',
              'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.8, 17, 3],
              'line-dasharray': [1.6, 2.2],
              'line-opacity': 0.96,
            },
          });

          // 3D venue building + stacked cutaway floor bands.
          const bands = computeFloorBandHeights(fallbackTowerH);
          map.addSource('rg-venue', { type: 'geojson', data: buildVenueGeoJson(venueFootprint) });
          map.addLayer({
            id: 'rg-venue-glow',
            type: 'circle',
            source: 'rg-venue',
            filter: ['==', ['get', 'role'], 'glow'],
            paint: {
              'circle-color': GOLD,
              'circle-opacity': 0.42,
              'circle-blur': 1,
              'circle-pitch-alignment': 'map',
              'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, 10, 18, 140],
            },
          });
          map.addLayer({
            id: 'rg-venue-tower',
            type: 'fill-extrusion',
            source: 'rg-venue',
            filter: ['==', ['get', 'role'], 'tower'],
            paint: {
              'fill-extrusion-color': GOLD,
              'fill-extrusion-height': bands.towerTop,
              'fill-extrusion-base': 0,
              'fill-extrusion-opacity': 0.94,
              'fill-extrusion-vertical-gradient': true,
            },
          });
          map.addLayer({
            id: 'rg-venue-floors-low',
            type: 'fill-extrusion',
            source: 'rg-venue',
            filter: ['==', ['get', 'role'], 'slice'],
            paint: {
              'fill-extrusion-color': SLATE,
              'fill-extrusion-base': 0,
              'fill-extrusion-height': bands.lowTop,
              'fill-extrusion-opacity': 0,
              'fill-extrusion-vertical-gradient': true,
            },
          });
          map.addLayer({
            id: 'rg-venue-floors-parking',
            type: 'fill-extrusion',
            source: 'rg-venue',
            filter: ['==', ['get', 'role'], 'slice'],
            paint: {
              'fill-extrusion-color': EMERALD,
              'fill-extrusion-base': bands.parkBase,
              'fill-extrusion-height': bands.parkTop,
              'fill-extrusion-opacity': 0,
              'fill-extrusion-vertical-gradient': false,
            },
          });
          map.addLayer({
            id: 'rg-venue-floors-level8',
            type: 'fill-extrusion',
            source: 'rg-venue',
            filter: ['==', ['get', 'role'], 'slice'],
            paint: {
              'fill-extrusion-color': GOLD_BRIGHT,
              'fill-extrusion-base': bands.l8Base,
              'fill-extrusion-height': bands.l8Top,
              'fill-extrusion-opacity': 0,
              'fill-extrusion-vertical-gradient': false,
            },
          });

          applyStepVisuals(map, tour[activeRef.current]?.id);
          map.on('idle', syncTowerHeight);
          setStatus('ready');
        });
      } catch {
        // WebGL unavailable, offline, or blocked tiles — show the text fallback instead.
        if (!cancelled) setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      userMarkerRef.current = null;
      carMarkerRef.current = null;
      carElRef.current = null;
      entranceElRef.current = null;
      venuePinElRef.current = null;
      mapRef.current = null;
      map?.remove();
    };
  }, [campus]);

  // Sync 3D building cutaways, markers, and animated route marker per active stop.
  useEffect(() => {
    const stopId = active >= 0 ? tour[active]?.id : undefined;
    const isDriving = stopId === 'area' || stopId === 'drive-in' || stopId === 'mrt' || stopId === 'walk';
    const isDriveIn = stopId === 'drive-in' || stopId === 'mrt';
    const isCompactPin = stopId === 'drive-in' || stopId === 'parking' || stopId === 'level8' || stopId === 'mrt';

    if (mapRef.current && status === 'ready') {
      applyStepVisuals(mapRef.current, stopId);
    }

    if (venuePinElRef.current) {
      venuePinElRef.current.classList.toggle('rg-pin--compact', isCompactPin);
    }
    if (entranceElRef.current) {
      entranceElRef.current.classList.toggle('rg-entrance-pin--hidden', !isDriveIn);
    }
    if (carElRef.current) {
      carElRef.current.classList.toggle('rg-car-marker--hidden', !isDriving);
    }

    if (!isDriving || status !== 'ready' || !carMarkerRef.current) return;

    const rangeStart = stopId === 'drive-in' ? 0.48 : 0.0;
    const rangeEnd = 1.0;

    if (prefersReducedMotion()) {
      carMarkerRef.current.setLngLat(samplePolyline(routeLine, stopId === 'drive-in' ? 0.85 : 0.45));
      return;
    }

    let rafId = 0;
    const durationMs = stopId === 'drive-in' || stopId === 'walk' ? 3200 : 5200;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - startTime) % (durationMs + 700);
      const raw = Math.min(1, elapsed / durationMs);
      // Smooth ease-in-out so the marker glides naturally along the route.
      const eased = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
      const t = rangeStart + (rangeEnd - rangeStart) * eased;
      carMarkerRef.current?.setLngLat(samplePolyline(routeLine, t));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, status, campus]);

  // Animate the Car Park Lift floor tracker when Step 4 (Level 8) is active (JB only).
  useEffect(() => {
    const stopId = active >= 0 ? tour[active]?.id : undefined;
    if (stopId !== 'level8') return;
    if (prefersReducedMotion()) {
      setLiftFloorIdx(LIFT_FLOORS.length - 1);
      return;
    }

    setLiftFloorIdx(0);
    let step = 0;
    const timer = window.setInterval(() => {
      step = (step + 1) % (LIFT_FLOORS.length + 2); // Hold briefly on L8 before looping
      setLiftFloorIdx(Math.min(step, LIFT_FLOORS.length - 1));
    }, 650);

    return () => window.clearInterval(timer);
  }, [active, campus]);

  const goToStop = useCallback(
    (index: number) => {
      const stop = tour[index];
      if (!stop) return;
      setActive(index);
      const map = mapRef.current;
      if (!map) return;

      map.stop();
      if (prefersReducedMotion()) {
        map.jumpTo({ ...stop.camera });
      } else {
        map.flyTo({ ...stop.camera, duration: 1650, curve: 1.25, essential: true });
      }
    },
    [tour]
  );

  const showMyLocation = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setLocate({ kind: 'error', message: 'Your browser can’t share location. Use Google Maps or Waze above instead.' });
      return;
    }
    setLocate({ kind: 'locating' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const map = mapRef.current;
        const lib = libRef.current;
        const user: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        if (map && lib) {
          if (!userMarkerRef.current) {
            const dot = el('div', 'rg-user-dot');
            dot.setAttribute('aria-hidden', 'true');
            userMarkerRef.current = new lib.Marker({ element: dot });
          }
          userMarkerRef.current.setLngLat(user).addTo(map);
          map.stop();
          map.fitBounds(new lib.LngLatBounds(user, user).extend(venueLngLat), {
            padding: { top: 90, bottom: 120, left: 60, right: 60 },
            maxZoom: 15.5,
            pitch: 35,
            bearing: 0,
            duration: 1600,
          });
        }
        setActive(-1);
        setLocate({ kind: 'shown', distanceKm: haversineKm(user, venueLngLat) });
      },
      (err) => {
        setLocate({
          kind: 'error',
          message:
            err.code === err.PERMISSION_DENIED
              ? 'Location is switched off — no problem. Tap Google Maps or Waze above for directions.'
              : 'I couldn’t find your location just now. Try again, or use Google Maps / Waze above.',
        });
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 }
    );
  }, [venueLngLat]);

  const activeStop = active >= 0 ? tour[active] : undefined;
  const activeCopy = activeStop
    ? isTa && activeStop.id in TA_STOP_COPY
      ? TA_STOP_COPY[activeStop.id as keyof typeof TA_STOP_COPY]
      : activeStop
    : undefined;
  const nextIndex = active >= 0 && active < tour.length - 1 ? active + 1 : 0;

  return (
    <div className="rg-tour-layout">
      <div className="rg-map-col">
        <div className="rg-map-frame">
          <div
            ref={containerRef}
            className="rg-map"
            role="region"
            aria-label={
              isSg
                ? `Interactive 3D map of ${SINGAPORE_INVITE.venue.building}, 12 Arumugam Road, Singapore 409958`
                : `Interactive 3D map of ${KING_OF_GLORY_INVITE.venue.building}, Jalan Dato Abdullah Tahir, Johor Bahru`
            }
          />

          {status === 'ready' && (
            <div className="rg-map-hud">
              <span className="rg-map-hud__text" aria-live="polite">
                {activeStop && activeCopy ? (
                  <>
                    <span className="rg-map-hud__count">
                      {isTa ? `நிறுத்தம் ${active + 1} / ${tour.length}` : `Stop ${active + 1} of ${tour.length}`}
                    </span>
                    <strong>{activeCopy.label}</strong>
                  </>
                ) : (
                  <strong>{isTa ? `நீங்கள் → ${buildingName}` : `You → ${buildingName}`}</strong>
                )}
              </span>
              <button type="button" className="rg-map-hud__next" onClick={() => goToStop(nextIndex)}>
                <span>
                  {nextIndex === 0
                    ? isTa
                      ? 'மீண்டும்'
                      : 'Replay tour'
                    : isTa
                      ? 'அடுத்து'
                      : 'Next stop'}
                </span>
                <ArrowRightIcon size={16} />
              </button>
            </div>
          )}

          {status === 'ready' && activeStop?.id === 'parking' && (
            <div className="rg-map-cutaway" aria-label="Car park floor guide: drive past Levels 1 to 3 and park on Level 4 and above">
              <span className="rg-map-cutaway__title">{isTa ? 'கார் பார்க்கிங்' : 'Car Park Ramp'}</span>
              <div className="rg-ramp-stack">
                <div className="rg-ramp-row rg-ramp-row--gold">
                  <span className="rg-ramp-row__lvl">L8</span>
                  <span className="rg-ramp-row__tag">Auditorium 3</span>
                </div>
                <div className="rg-ramp-row rg-ramp-row--park">
                  <span className="rg-ramp-row__lvl">L4+</span>
                  <span className="rg-ramp-row__tag">{isTa ? 'இங்கே நிறுத்தவும்' : 'PARK HERE'}</span>
                </div>
                <div className="rg-ramp-row rg-ramp-row--skip">
                  <span className="rg-ramp-row__lvl">L1–3</span>
                  <span className="rg-ramp-row__tag">{isTa ? 'தாண்டிச் செல்லவும் ↑' : 'Drive past ↑'}</span>
                </div>
              </div>
            </div>
          )}

          {status === 'ready' && activeStop?.id === 'level8' && (
            <div className="rg-map-cutaway" aria-label="Car park lift guide from Level 4 parking to Level 8 Auditorium 3">
              <span className="rg-map-cutaway__title">{isTa ? 'பார்க்கிங் லிஃப்ட்' : 'Car Park Lift'}</span>
              <div className="rg-lift-shaft">
                {[...LIFT_FLOORS].reverse().map((fl) => {
                  const floorIndex = LIFT_FLOORS.indexOf(fl);
                  const isCurrent = floorIndex === liftFloorIdx;
                  const isDest = fl === 'L8';
                  return (
                    <div
                      key={fl}
                      className={`rg-lift-row${isCurrent ? ' rg-lift-row--active' : ''}${isDest ? ' rg-lift-row--dest' : ''}`}
                    >
                      <span className="rg-lift-row__floor">{isDest ? '★ L8' : fl === 'L4' ? 'P · L4' : fl}</span>
                      <span className="rg-lift-row__note">
                        {isDest
                          ? 'Auditorium 3'
                          : fl === 'L4'
                            ? isTa
                              ? 'பார்க்கிங்'
                              : 'Car park'
                            : isCurrent
                              ? isTa
                                ? 'மேலே செல்கிறது ↑'
                                : 'Going up ↑'
                              : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {status === 'loading' && (
            <div className="rg-map-overlay" role="status">
              <span className="rg-spinner" aria-hidden="true" />
              <span>{isTa ? 'வரைபடம் ஏற்றப்படுகிறது…' : 'Loading your map…'}</span>
            </div>
          )}

          {status === 'error' && (
            <div className="rg-map-overlay rg-map-overlay--error" role="status">
              <MapPinIcon size={28} />
              <strong>{isTa ? 'தற்போது வரைபடத்தை ஏற்ற முடியவில்லை' : 'The map can’t load right now'}</strong>
              <span>
                {isTa
                  ? `மேலே உள்ள Google Maps மற்றும் Waze இணைப்புகள் உங்களை நேராக ${buildingName}-க்கு அழைத்துச் செல்லும்.`
                  : `Google Maps and Waze above will still take you straight to ${buildingName}.`}
              </span>
            </div>
          )}
        </div>

        {activeStop && activeCopy && (
          <div className={`rg-map-callout rg-map-callout--${activeStop.id}`} aria-live="polite">
            <span className="rg-map-callout__badge">{isTa ? `படி ${active + 1}` : `Step ${active + 1}`}</span>
            <p className="rg-map-callout__text">{activeCopy.callout}</p>
          </div>
        )}

        {status === 'ready' && (
          <div className="rg-locate">
            <button
              type="button"
              className="rg-btn rg-btn--ghost rg-btn--sm"
              onClick={showMyLocation}
              disabled={locate.kind === 'locating'}
            >
              <MapPinIcon size={16} />
              <span>
                {locate.kind === 'locating'
                  ? isTa
                    ? 'இடத்தைத் தேடுகிறது…'
                    : 'Finding you…'
                  : isTa
                    ? 'நான் எவ்வளவு தூரத்தில் உள்ளேன்?'
                    : 'How far am I?'}
              </span>
            </button>
            <p className="rg-locate__note" aria-live="polite">
              {locate.kind === 'shown'
                ? isTa
                  ? `நீங்கள் சுமார் ${locate.distanceKm < 1 ? locate.distanceKm.toFixed(1) : Math.round(locate.distanceKm)} கி.மீ தொலைவில் உள்ளீர்கள். ஓட்டிச் செல்லும் வழிக்கு Google Maps அல்லது Waze-ஐப் பயன்படுத்தவும்.`
                  : `You’re about ${locate.distanceKm < 1 ? locate.distanceKm.toFixed(1) : Math.round(locate.distanceKm)} km away as the crow flies. Google Maps or Waze will give you the driving route.`
                : locate.kind === 'error'
                  ? locate.message
                  : isTa
                    ? 'உங்கள் இருப்பிடம் உங்கள் தொலைபேசியிலேயே இருக்கும் — தூரத்தைக் காட்ட மட்டுமே பயன்படும்.'
                    : 'Your location stays on your phone — it’s only used to show where you are.'}
            </p>
          </div>
        )}
      </div>

      <ol className="rg-tour" role="list" aria-label={isTa ? 'வருகையின் 4 படிகள்' : 'Your arrival tour'}>
        {tour.map((stop, i) => {
          const stopCopy =
            isTa && stop.id in TA_STOP_COPY
              ? TA_STOP_COPY[stop.id as keyof typeof TA_STOP_COPY]
              : stop;
          return (
            <li key={stop.id}>
              <button
                type="button"
                className="rg-tour__stop"
                aria-current={i === active ? 'step' : undefined}
                onClick={() => goToStop(i)}
              >
                <span className="rg-tour__num" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="rg-tour__copy">
                  <strong>{stopCopy.title}</strong>
                  <span>{stopCopy.detail}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
