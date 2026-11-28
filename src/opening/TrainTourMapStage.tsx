import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  GeoJSONSourceSpecification,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { KING_OF_GLORY_INVITE, VENUE_FOOTPRINT } from '../invite/kingOfGloryInvite.ts';
import { playCinematicSoftTouch } from '../lib/sound.ts';

const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const PAPER_BACKGROUND = '#f4ede1';

export type TrainTourCameraMode = 'station-tour' | 'drone-chase' | 'cockpit-ride';

export interface TrainStationStop {
  id: string;
  code: '01' | '02' | '03' | '04';
  name: string;
  subtitle: string;
  highlight: string;
  giftTag: string;
  lngLat: [number, number];
  trackProgress: number; // 0..1 position along the railway polyline
  camera: {
    center: [number, number];
    zoom: number;
    pitch: number;
    bearing: number;
  };
  towerPolygon: ReadonlyArray<[number, number]>;
  towerHeight: number;
  towerColor: string;
}

/**
 * High-detail railway corridor through Johor Bahru (Taman Abad / Jalan Dato Abdullah Tahir)
 * into Menara Zurich so 3D extruded buildings surround the track at every stop.
 */
export const JB_RAILWAY_COORDINATES: ReadonlyArray<[number, number]> = [
  [103.7556, 1.4848], // Stop 01 approach
  [103.7564, 1.4839], // Station 01: KSL / Taman Abad North
  [103.7573, 1.4831],
  [103.7582, 1.4824], // Station 02: Grand Paragon Junction
  [103.7588, 1.4816],
  [103.7591, 1.4808], // Station 03: Jalan Dato Abdullah Tahir Boulevard
  [103.75925, 1.4801],
  [103.7593321, 1.4795313], // Station 04: Menara Zurich (Level 8 · Auditorium 3)
];

function makeBoxFootprint(lng: number, lat: number, dLng = 0.00024, dLat = 0.00022): [number, number][] {
  return [
    [lng - dLng, lat - dLat],
    [lng + dLng, lat - dLat],
    [lng + dLng, lat + dLat],
    [lng - dLng, lat + dLat],
    [lng - dLng, lat - dLat],
  ];
}

export const TRAIN_TOUR_STATIONS: readonly TrainStationStop[] = [
  {
    id: 'stop-01',
    code: '01',
    name: 'Taman Abad Express',
    subtitle: 'Thu, 24 Dec · Boarding',
    highlight: 'Gift Carriage #1 Loaded',
    giftTag: '🎁 Joy & Peace Parcel',
    lngLat: [103.7564, 1.4839],
    trackProgress: 0.14,
    camera: {
      center: [103.7571, 1.4832],
      zoom: 16.1,
      pitch: 60,
      bearing: 135,
    },
    towerPolygon: makeBoxFootprint(103.75615, 1.48415, 0.00026, 0.00022),
    towerHeight: 54,
    towerColor: '#e09a7e',
  },
  {
    id: 'stop-02',
    code: '02',
    name: 'Dato Tahir Junction',
    subtitle: 'Thu, 24 Dec · 7:15 PM',
    highlight: 'Family & Friends Pick-Up',
    giftTag: '🎁 Love & Hope Parcel',
    lngLat: [103.7582, 1.4824],
    trackProgress: 0.44,
    camera: {
      center: [103.7584, 1.4819],
      zoom: 16.35,
      pitch: 62,
      bearing: 150,
    },
    towerPolygon: makeBoxFootprint(103.75855, 1.48255, 0.00025, 0.00024),
    towerHeight: 62,
    towerColor: '#e09a7e',
  },
  {
    id: 'stop-03',
    code: '03',
    name: 'Royal Avenue Gate',
    subtitle: 'Thu, 24 Dec · 7:20 PM',
    highlight: 'Carols & Blessing Gifts',
    giftTag: '🎁 Royal Crown Parcel',
    lngLat: [103.7591, 1.4808],
    trackProgress: 0.72,
    camera: {
      center: [103.7592, 1.4803],
      zoom: 16.65,
      pitch: 64,
      bearing: 162,
    },
    towerPolygon: makeBoxFootprint(103.75875, 1.48085, 0.00024, 0.0002),
    towerHeight: 48,
    towerColor: '#e09a7e',
  },
  {
    id: 'stop-04',
    code: '04',
    name: 'Menara Zurich',
    subtitle: 'Thu, 24 Dec · 7:30 PM',
    highlight: 'Level 8 · Auditorium 3',
    giftTag: '👑 King of Glory Celebration',
    lngLat: [KING_OF_GLORY_INVITE.venue.lng, KING_OF_GLORY_INVITE.venue.lat],
    trackProgress: 1.0,
    camera: {
      center: [KING_OF_GLORY_INVITE.venue.lng, KING_OF_GLORY_INVITE.venue.lat],
      zoom: 17.1,
      pitch: 66,
      bearing: -25,
    },
    towerPolygon: VENUE_FOOTPRINT,
    towerHeight: 78,
    towerColor: '#f0b443',
  },
];

/** Interpolates position [lng, lat] and heading angle in degrees along JB_RAILWAY_COORDINATES for t in [0, 1]. */
function sampleRailwayTrack(tRaw: number): { lngLat: [number, number]; angleDeg: number } {
  const t = Math.max(0, Math.min(1, tRaw));
  const pts = JB_RAILWAY_COORDINATES;
  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dy = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    totalLen += len;
  }
  const targetDist = t * totalLen;
  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (acc + segLen >= targetDist || i === segLengths.length - 1) {
      const localT = segLen > 0 ? (targetDist - acc) / segLen : 0;
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const lng = p0[0] + (p1[0] - p0[0]) * localT;
      const lat = p0[1] + (p1[1] - p0[1]) * localT;
      // Compass bearing in degrees (0 = north, 90 = east)
      const dLng = p1[0] - p0[0];
      const dLat = p1[1] - p0[1];
      const angleDeg = (Math.atan2(dLng, dLat) * 180) / Math.PI;
      return { lngLat: [lng, lat], angleDeg };
    }
    acc += segLen;
  }
  return { lngLat: pts[pts.length - 1], angleDeg: 165 };
}

function buildTrackGeoJson(): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: JB_RAILWAY_COORDINATES.map(([lng, lat]) => [lng, lat]),
        },
      },
    ],
  };
}

function buildHighlightTowersGeoJson(): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: TRAIN_TOUR_STATIONS.map((st) => ({
      type: 'Feature' as const,
      properties: {
        color: st.towerColor,
        height: st.towerHeight,
        code: st.code,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [st.towerPolygon.map(([lng, lat]) => [lng, lat])],
      },
    })),
  };
}

function createStationPinElement(
  station: TrainStationStop,
  onSelect: (station: TrainStationStop) => void
): HTMLElement {
  const wrapper = document.createElement('button');
  wrapper.type = 'button';
  wrapper.className = `ttm-station-pin ttm-station-pin--${station.code}`;
  wrapper.setAttribute('aria-label', `Station ${station.code}: ${station.name}`);
  wrapper.addEventListener('click', (e) => {
    e.stopPropagation();
    onSelect(station);
  });

  const pulse = document.createElement('span');
  pulse.className = 'ttm-station-pin__pulse';

  const badge = document.createElement('span');
  badge.className = 'ttm-station-pin__badge';
  const inner = document.createElement('span');
  inner.className = 'ttm-station-pin__inner';
  inner.textContent = station.code;
  badge.appendChild(inner);

  const card = document.createElement('span');
  card.className = 'ttm-station-pin__card';

  const title = document.createElement('strong');
  title.className = 'ttm-station-pin__title';
  title.textContent = station.name;

  const sub = document.createElement('span');
  sub.className = 'ttm-station-pin__sub';
  sub.textContent = station.subtitle;

  const accent = document.createElement('span');
  accent.className = 'ttm-station-pin__accent';
  accent.textContent = station.highlight;

  card.append(title, sub, accent);
  wrapper.append(pulse, badge, card);
  return wrapper;
}

function createLiveTrainMarkerElement(onCatchTrain: () => void): HTMLElement {
  const root = document.createElement('div');
  root.className = 'ttm-train-marker';
  root.setAttribute('role', 'button');
  root.setAttribute('tabIndex', '0');
  root.setAttribute('aria-label', 'Catch Your Christmas Train Now');
  root.addEventListener('click', (e) => {
    e.stopPropagation();
    onCatchTrain();
  });

  root.innerHTML = `
    <div class="ttm-train-marker__callout">
      <span class="ttm-train-marker__callout-dot"></span>
      <span>TAP TRAIN TO BOARD 🎟️</span>
    </div>
    <div class="ttm-train-marker__consist">
      <div class="ttm-train-marker__steam">
        <span></span><span></span><span></span>
      </div>
      <div class="ttm-train-marker__headlight"></div>
      <svg class="ttm-train-marker__svg" viewBox="0 0 240 84" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Rear Gift Carriage -->
        <g transform="translate(6, 22)">
          <rect x="8" y="-12" width="18" height="16" rx="3" fill="#10b981" stroke="#fde68a" stroke-width="1.5"/>
          <rect x="28" y="-16" width="20" height="20" rx="3" fill="#dc2626" stroke="#fde68a" stroke-width="1.5"/>
          <rect x="2" y="2" width="54" height="24" rx="5" fill="#7f1d1d" stroke="#f5b841" stroke-width="2.5"/>
          <circle cx="15" cy="30" r="7" fill="#18181b" stroke="#f5b841" stroke-width="2.5"/>
          <circle cx="43" cy="30" r="7" fill="#18181b" stroke="#f5b841" stroke-width="2.5"/>
          <rect x="56" y="14" width="10" height="4" fill="#f5b841"/>
        </g>
        <!-- Middle VIP Gift Carriage -->
        <g transform="translate(70, 22)">
          <rect x="6" y="-14" width="18" height="18" rx="3" fill="#3b82f6" stroke="#fde68a" stroke-width="1.5"/>
          <rect x="26" y="-18" width="22" height="22" rx="3" fill="#f59e0b" stroke="#fffbeb" stroke-width="1.5"/>
          <rect x="2" y="2" width="54" height="24" rx="5" fill="#991b1b" stroke="#f5b841" stroke-width="2.5"/>
          <circle cx="15" cy="30" r="7" fill="#18181b" stroke="#f5b841" stroke-width="2.5"/>
          <circle cx="43" cy="30" r="7" fill="#18181b" stroke="#f5b841" stroke-width="2.5"/>
          <rect x="56" y="14" width="10" height="4" fill="#f5b841"/>
        </g>
        <!-- Front Royal Steam Locomotive -->
        <g transform="translate(134, 10)">
          <!-- Cabin -->
          <rect x="2" y="10" width="32" height="38" rx="4" fill="#991b1b" stroke="#f5b841" stroke-width="2.5"/>
          <rect x="8" y="16" width="20" height="14" rx="3" fill="#fef08a"/>
          <!-- Boiler -->
          <rect x="34" y="20" width="46" height="28" rx="5" fill="#b91c1c" stroke="#f5b841" stroke-width="2.5"/>
          <rect x="46" y="20" width="4" height="28" fill="#f5b841"/>
          <rect x="62" y="20" width="4" height="28" fill="#f5b841"/>
          <!-- Chimney -->
          <path d="M66 20 L62 4 L76 4 L72 20 Z" fill="#7f1d1d" stroke="#f5b841" stroke-width="2"/>
          <!-- Cowcatcher -->
          <path d="M80 38 L96 48 L80 48 Z" fill="#f5b841"/>
          <!-- Headlamp -->
          <circle cx="83" cy="28" r="5" fill="#fffbeb"/>
          <!-- Wheels -->
          <circle cx="18" cy="52" r="10" fill="#18181b" stroke="#f5b841" stroke-width="3"/>
          <circle cx="44" cy="52" r="10" fill="#18181b" stroke="#f5b841" stroke-width="3"/>
          <circle cx="68" cy="54" r="7.5" fill="#18181b" stroke="#f5b841" stroke-width="2.5"/>
        </g>
      </svg>
    </div>
  `;

  return root;
}

interface TrainTourMapStageProps {
  cameraMode: TrainTourCameraMode;
  onCameraModeChange: (mode: TrainTourCameraMode) => void;
  isBoarding: boolean;
  onCatchTrain: () => void;
}

export function TrainTourMapStage({
  cameraMode,
  onCameraModeChange,
  isBoarding,
  onCatchTrain,
}: TrainTourMapStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const trainMarkerRef = useRef<MapLibreMarker | null>(null);
  const progressRef = useRef<number>(0.08);
  const cameraModeRef = useRef<TrainTourCameraMode>(cameraMode);
  const isBoardingRef = useRef<boolean>(isBoarding);

  const [activeStationIdx, setActiveStationIdx] = useState<number>(0);
  const [mapReady, setMapReady] = useState<boolean>(false);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    isBoardingRef.current = isBoarding;
    // When boarding starts, fly the 3D camera directly down the track into Station 04 (Menara Zurich)
    if (isBoarding && mapRef.current) {
      const dest = TRAIN_TOUR_STATIONS[3];
      mapRef.current.flyTo({
        center: dest.lngLat,
        zoom: 17.6,
        pitch: 72,
        bearing: 160,
        duration: 2100,
        essential: true,
      });
    }
  }, [isBoarding]);

  const flyToStation = useCallback((station: TrainStationStop, index: number) => {
    setActiveStationIdx(index);
    progressRef.current = Math.max(0.02, station.trackProgress - 0.06);
    playCinematicSoftTouch(true);
    if (mapRef.current) {
      mapRef.current.flyTo({
        ...station.camera,
        duration: 1800,
        essential: true,
      });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let map: MapLibreMap | null = null;
    let rafId = 0;
    let lastTime = performance.now();

    (async () => {
      try {
        const [lib] = await Promise.all([
          import('maplibre-gl'),
          import('maplibre-gl/dist/maplibre-gl.css'),
        ]);
        if (cancelled || !containerRef.current) return;
        lib.setWorkerUrl(maplibreWorkerUrl);

        const initialStop = TRAIN_TOUR_STATIONS[0];
        map = new lib.Map({
          container: containerRef.current,
          style: MAP_STYLE_URL,
          ...initialStop.camera,
          attributionControl: { compact: true },
          maxPitch: 78,
        });
        mapRef.current = map;

        // Add the 4 numbered station pins (01, 02, 03, 04) matching the screenshot
        TRAIN_TOUR_STATIONS.forEach((station, idx) => {
          const pinEl = createStationPinElement(station, (st) => {
            flyToStation(st, idx);
          });
          new lib.Marker({ element: pinEl, anchor: 'top' })
            .setLngLat(station.lngLat)
            .addTo(map!);
        });

        // Add the live moving Christmas Gift Train marker on the railway track
        const trainEl = createLiveTrainMarkerElement(onCatchTrain);
        const initialSample = sampleRailwayTrack(progressRef.current);
        const trainMarker = new lib.Marker({
          element: trainEl,
          anchor: 'center',
        })
          .setLngLat(initialSample.lngLat)
          .addTo(map);
        trainMarkerRef.current = trainMarker;

        map.on('error', () => {
          // Ignore non-fatal tile warnings
        });

        map.once('load', () => {
          if (cancelled || !map) return;

          // Warm cream paper background matching the reference tour map
          for (const layer of map.getStyle().layers ?? []) {
            if (layer.type === 'background') {
              map.setPaintProperty(layer.id, 'background-color', PAPER_BACKGROUND);
            }
          }

          // 1. Highlighted 3D station buildings + 24k Gold Menara Zurich tower
          map.addSource('ttm-towers', {
            type: 'geojson',
            data: buildHighlightTowersGeoJson(),
          });
          map.addLayer({
            id: 'ttm-towers-3d',
            type: 'fill-extrusion',
            source: 'ttm-towers',
            paint: {
              'fill-extrusion-color': ['get', 'color'],
              'fill-extrusion-height': ['get', 'height'],
              'fill-extrusion-base': 0,
              'fill-extrusion-opacity': 0.92,
              'fill-extrusion-vertical-gradient': true,
            },
          });

          // 2. Triple-layer Railway Track (Black outer -> White middle -> Crimson red dashed center)
          map.addSource('ttm-railway', {
            type: 'geojson',
            data: buildTrackGeoJson(),
          });

          map.addLayer({
            id: 'ttm-railway-outer',
            type: 'line',
            source: 'ttm-railway',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#18181b',
              'line-width': ['interpolate', ['linear'], ['zoom'], 13, 7, 17, 14],
            },
          });

          map.addLayer({
            id: 'ttm-railway-inner',
            type: 'line',
            source: 'ttm-railway',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#ffffff',
              'line-width': ['interpolate', ['linear'], ['zoom'], 13, 4.5, 17, 9],
            },
          });

          map.addLayer({
            id: 'ttm-railway-dashes',
            type: 'line',
            source: 'ttm-railway',
            layout: {
              'line-cap': 'butt',
              'line-join': 'round',
            },
            paint: {
              'line-color': '#dc2626',
              'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 17, 3.5],
              'line-dasharray': [2.2, 2.2],
            },
          });

          setMapReady(true);
        });

        // 60fps animation loop moving the Christmas Gift Train along the 3D map railway
        const animateTrain = (now: number) => {
          if (cancelled) return;
          const dt = Math.min(0.06, (now - lastTime) / 1000);
          lastTime = now;

          const speed = isBoardingRef.current
            ? 0.42
            : cameraModeRef.current === 'cockpit-ride'
              ? 0.085
              : 0.065;

          progressRef.current += dt * speed;
          if (progressRef.current > 1) {
            progressRef.current = isBoardingRef.current ? 1 : 0.02;
          }

          const sample = sampleRailwayTrack(progressRef.current);
          trainMarkerRef.current?.setLngLat(sample.lngLat);

          // Update active station indicator as the train passes each stop
          const p = progressRef.current;
          const nextIdx =
            p >= 0.85 ? 3 : p >= 0.58 ? 2 : p >= 0.3 ? 1 : 0;
          setActiveStationIdx((prev) => (prev !== nextIdx ? nextIdx : prev));

          // In Drone Chase or Cockpit Ride mode, the 3D map camera glides along with the train!
          if (map && !isBoardingRef.current) {
            if (cameraModeRef.current === 'drone-chase') {
              map.jumpTo({
                center: sample.lngLat,
                zoom: 16.75,
                pitch: 65,
                bearing: sample.angleDeg - 22,
              });
            } else if (cameraModeRef.current === 'cockpit-ride') {
              map.jumpTo({
                center: sample.lngLat,
                zoom: 17.35,
                pitch: 74,
                bearing: sample.angleDeg,
              });
            }
          }

          rafId = window.requestAnimationFrame(animateTrain);
        };

        rafId = window.requestAnimationFrame(animateTrain);
      } catch {
        // Fallback already rendered underneath
      }
    })();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      trainMarkerRef.current = null;
      mapRef.current = null;
      map?.remove();
    };
  }, [flyToStation, onCatchTrain]);

  const currentStation = TRAIN_TOUR_STATIONS[activeStationIdx] ?? TRAIN_TOUR_STATIONS[0];

  return (
    <div
      className={`ttm-stage ${isBoarding ? 'ttm-stage--boarding' : ''} ${
        cameraMode === 'cockpit-ride' ? 'ttm-stage--cockpit' : ''
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Floating Camera Mode & Station Tour Bar */}
      <div className="ttm-hud-top">
        <div className="ttm-mode-pills" role="group" aria-label="3D Train Tour Camera Mode">
          <button
            type="button"
            className={`ttm-mode-pill ${cameraMode === 'station-tour' ? 'is-active' : ''}`}
            onClick={() => {
              onCameraModeChange('station-tour');
              flyToStation(TRAIN_TOUR_STATIONS[activeStationIdx], activeStationIdx);
            }}
          >
            🗺️ 3D Map Tour
          </button>
          <button
            type="button"
            className={`ttm-mode-pill ${cameraMode === 'drone-chase' ? 'is-active' : ''}`}
            onClick={() => onCameraModeChange('drone-chase')}
          >
            🚁 Drone Follow Train
          </button>
          <button
            type="button"
            className={`ttm-mode-pill ${cameraMode === 'cockpit-ride' ? 'is-active' : ''}`}
            onClick={() => onCameraModeChange('cockpit-ride')}
          >
            🚂 First-Person Cockpit Ride
          </button>
        </div>

        <div className="ttm-station-strip" role="tablist" aria-label="Christmas Train Stations">
          {TRAIN_TOUR_STATIONS.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              role="tab"
              aria-selected={idx === activeStationIdx}
              className={`ttm-station-chip ${idx === activeStationIdx ? 'is-active' : ''}`}
              onClick={() => {
                onCameraModeChange('station-tour');
                flyToStation(st, idx);
              }}
            >
              <span className="ttm-station-chip__code">{st.code}</span>
              <span className="ttm-station-chip__name">{st.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* MapLibre 3D Canvas Container */}
      <div ref={containerRef} className="ttm-map-canvas" />

      {/* Cockpit First-Person Locomotive Hood & Bouncing Gifts Overlay when in Cockpit Ride Mode */}
      {cameraMode === 'cockpit-ride' && (
        <div className="ttm-cockpit-hud" aria-hidden="true">
          <div className="ttm-cockpit-hud__beam" />
          <div className="ttm-cockpit-hud__gifts">
            <span className="ttm-cockpit-gift ttm-cockpit-gift--1">🎁</span>
            <span className="ttm-cockpit-gift ttm-cockpit-gift--2">👑</span>
            <span className="ttm-cockpit-gift ttm-cockpit-gift--3">🎁</span>
          </div>
        </div>
      )}

      {/* Instant Vector Preview Banner while 3D Tiles Stream In */}
      {!mapReady && (
        <div className="ttm-loading-badge" aria-live="polite">
          <span>Loading 3D Johor Bahru Railway Tour Map…</span>
        </div>
      )}

      {/* Bottom Floating Live Train Status + "Catch Your Christmas Train Now" Boarding Dock */}
      <div className="ttm-hud-bottom">
        <div className="ttm-live-card">
          <div className="ttm-live-card__badge">
            <span className="ttm-live-card__num">{currentStation.code}</span>
          </div>
          <div className="ttm-live-card__info">
            <span className="ttm-live-card__eyebrow">
              NEXT STOP · {currentStation.giftTag}
            </span>
            <strong className="ttm-live-card__title">
              {currentStation.name} — {currentStation.highlight}
            </strong>
            <span className="ttm-live-card__sub">
              Final Terminal: Menara Zurich, Level 8 (Auditorium 3) · Thu, 24 Dec · 7:30 PM
            </span>
          </div>
        </div>

        <button
          type="button"
          className="ttm-board-btn"
          onClick={onCatchTrain}
        >
          <span className="ttm-board-btn__icon" aria-hidden="true">
            🚂
          </span>
          <span className="ttm-board-btn__copy">
            <strong>Catch Your Christmas Train Now</strong>
            <small>Tap to board &amp; open your Christmas Celebration invitation</small>
          </span>
          <span className="ttm-board-btn__ticket" aria-hidden="true">
            BOARD →
          </span>
        </button>
      </div>
    </div>
  );
}
