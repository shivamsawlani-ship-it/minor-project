import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MapContainer, TileLayer, GeoJSON, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { LayoutGroup, motion } from 'motion/react';
import { Play, Pause } from 'lucide-react';
import { getRiskMap, getReplay, getSummary } from '../api/client';
import {
  CATEGORY_COLORS,
  formatDate,
} from '../lib/risk';
import { DURATION, EASE_IN_OUT, getTransition } from '../lib/motion';
import useReducedMotion from '../hooks/useReducedMotion';
import WardSheet from '../components/WardSheet';

const AHMEDABAD_CENTER = [23.0225, 72.5714];
const AHMEDABAD_ZOOM = 11;

const REPLAY_DATES = [
  '2010-05-18',
  '2010-05-19',
  '2010-05-20',
  '2010-05-21',
  '2010-05-22',
  '2010-05-23',
  '2010-05-24',
  '2010-05-25',
  '2010-05-26',
];

function getFeatureStyleForProps(props, isSelected) {
  const cat = props?.category || 'Low';
  return {
    fillColor: CATEGORY_COLORS[cat] || '#BFD8D2',
    weight: isSelected ? 3 : 1,
    color: isSelected ? '#22303A' : '#C9D6DB',
    fillOpacity: 0.75,
  };
}

function buildTooltipHtml(props) {
  const score = Math.round(props?.risk_score || 0);
  return `<div style="font-family: 'Public Sans', sans-serif; font-size: 11px;">
    <strong>${props?.ward_name || ''}</strong> (Ward <span class="tabular-nums">${props?.ward_id || ''}</span>)<br/>
    Score: <span class="tabular-nums">${score}</span>, ${props?.category || ''}
  </div>`;
}

function MapInstanceBinder({ mapRef }) {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
  }, [map, mapRef]);
  return null;
}

export default function MapPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const wardParam = searchParams.get('ward');
  const reducedMotion = useReducedMotion();

  const [mode, setMode] = useState('live'); // 'live' | 'replay'
  const [currentDay, setCurrentDay] = useState(0);
  const [replayDate, setReplayDate] = useState('2010-05-20');
  const [isPlaying, setIsPlaying] = useState(false);

  // dataset only updates on initial load or mode switch ('live' <-> 'replay')
  const [dataset, setDataset] = useState(null);
  const [latestGeoData, setLatestGeoData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Date labels for live mode scrubber
  const [liveDates, setLiveDates] = useState([]);

  // Selected ward for WardSheet
  const [selectedWardId, setSelectedWardId] = useState(wardParam || null);

  const mapRef = useRef(null);
  const geoJsonRef = useRef(null);
  const dayTabRefs = useRef([]);
  const selectedWardRef = useRef(selectedWardId);
  selectedWardRef.current = selectedWardId;
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const prevSelectedWardRef = useRef(selectedWardId);
  const prevDatasetKeyRef = useRef(null);

  // Sync ward from query param
  useEffect(() => {
    if (wardParam) {
      setSelectedWardId(wardParam);
    }
  }, [wardParam]);

  // Load live date range from summary for live scrubber labels
  useEffect(() => {
    getSummary()
      .then((s) => {
        if (s?.day_counts) {
          setLiveDates(s.day_counts.map((d) => d.date));
        }
      })
      .catch(() => {});
  }, []);

  // Fetch map data when mode, day, or replay date changes (keeps previous map visible)
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    const fetcher =
      mode === 'live'
        ? getRiskMap(currentDay)
        : getReplay('may-2010', replayDate);

    fetcher
      .then((data) => {
        if (!isMounted) return;
        setLatestGeoData(data);
        setDataset((prev) => {
          if (!prev || prev.key !== mode) {
            return { key: mode, initialData: data };
          }
          return prev;
        });
        setLoading(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err.message || 'Could not load map data.');
        setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [mode, currentDay, replayDate]);

  // Replay autoplay loop (1.2s per step, stops at end, never autoplays on load)
  useEffect(() => {
    if (mode !== 'replay' || !isPlaying) return undefined;

    const idx = REPLAY_DATES.indexOf(replayDate);
    if (idx === -1 || idx >= REPLAY_DATES.length - 1) {
      setIsPlaying(false);
      return undefined;
    }

    const timer = setTimeout(() => {
      const nextDate = REPLAY_DATES[idx + 1];
      setReplayDate(nextDate);
      if (idx + 1 >= REPLAY_DATES.length - 1) {
        setIsPlaying(false);
      }
    }, 1200);

    return () => clearTimeout(timer);
  }, [mode, isPlaying, replayDate]);

  const handleSelectWard = useCallback(
    (wardId) => {
      setSelectedWardId(wardId);
      if (wardId) {
        setSearchParams({ ward: wardId });
      } else {
        setSearchParams({});
      }
    },
    [setSearchParams],
  );

  const handleSelectWardRef = useRef(handleSelectWard);
  handleSelectWardRef.current = handleSelectWard;

  // Update GeoJSON layer styles & properties in place without remounting
  useEffect(() => {
    const geoJsonLayer = geoJsonRef.current;
    if (!geoJsonLayer || !latestGeoData?.features || !dataset) return;

    const byWardId = new Map();
    for (const feature of latestGeoData.features) {
      const wid = feature?.properties?.ward_id;
      if (wid) {
        byWardId.set(wid, feature.properties);
      }
    }

    const selectedWardChanged = prevSelectedWardRef.current !== selectedWardId;
    const datasetChanged = prevDatasetKeyRef.current !== dataset.key;
    prevSelectedWardRef.current = selectedWardId;
    prevDatasetKeyRef.current = dataset.key;

    let selectedLayerToRaise = null;
    let rafId = null;

    geoJsonLayer.eachLayer((layer) => {
      const currentProps = layer.feature?.properties;
      const wid = currentProps?.ward_id;
      const nextProps = (wid && byWardId.get(wid)) || currentProps;

      if (nextProps && nextProps !== currentProps) {
        layer.feature = { ...layer.feature, properties: nextProps };
        layer.setTooltipContent(buildTooltipHtml(nextProps));
      }

      const isSelected = Boolean(selectedWardId && wid === selectedWardId);
      const nextStyle = getFeatureStyleForProps(nextProps, isSelected);

      if (isSelected && (selectedWardChanged || datasetChanged)) {
        selectedLayerToRaise = { layer, nextStyle };
      } else {
        layer.setStyle(nextStyle);
      }
    });

    if (selectedLayerToRaise) {
      const { layer, nextStyle } = selectedLayerToRaise;
      // Bring to front before applying style on the next frame so DOM re-append
      // does not cancel the stroke-width CSS transition.
      layer.bringToFront();
      rafId = requestAnimationFrame(() => {
        layer.setStyle(nextStyle);
      });
    }

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [latestGeoData, selectedWardId, dataset]);

  const getInitialFeatureStyle = useCallback((feature) => {
    const wid = feature.properties?.ward_id;
    const isSelected = Boolean(
      selectedWardRef.current && wid === selectedWardRef.current,
    );
    return getFeatureStyleForProps(feature.properties, isSelected);
  }, []);

  const onEachFeature = useCallback((feature, layer) => {
    const props = feature.properties || {};
    layer.on({
      click: () => {
        handleSelectWardRef.current(props.ward_id);

        const map = mapRef.current;
        if (map && typeof layer.getBounds === 'function') {
          const centroid = layer.getBounds().getCenter();
          const size = map.getSize();
          const point = map.latLngToContainerPoint(centroid);
          const inCentralArea =
            point.x >= size.x * 0.25 &&
            point.x <= size.x * 0.75 &&
            point.y >= size.y * 0.25 &&
            point.y <= size.y * 0.75;

          if (!inCentralArea) {
            map.panTo(centroid, {
              animate: !reducedMotionRef.current,
              duration: reducedMotionRef.current ? 0 : 0.6,
            });
          }
        }
      },
    });

    layer.bindTooltip(buildTooltipHtml(props), { sticky: true });
  }, []);

  const handleModeSwitch = (nextMode) => {
    if (nextMode !== 'replay') {
      setIsPlaying(false);
    }
    setMode(nextMode);
  };

  const handleDayKeyDown = (e, dayIndex) => {
    let nextDay = null;
    if (e.key === 'ArrowRight') {
      nextDay = (dayIndex + 1) % 5;
    } else if (e.key === 'ArrowLeft') {
      nextDay = (dayIndex + 4) % 5;
    } else if (e.key === 'Home') {
      nextDay = 0;
    } else if (e.key === 'End') {
      nextDay = 4;
    }

    if (nextDay !== null) {
      e.preventDefault();
      setCurrentDay(nextDay);
      dayTabRefs.current[nextDay]?.focus();
    }
  };

  const handleToggleReplayPlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (replayDate === REPLAY_DATES[REPLAY_DATES.length - 1]) {
      setReplayDate(REPLAY_DATES[0]);
    }
    setIsPlaying(true);
  };

  return (
    <div className="relative h-[calc(100vh-80px)] w-full flex flex-col bg-paper -m-6">
      {/* Map Header Toolbar */}
      <div className="px-6 py-2 border-b border-river flex items-center justify-between text-xs z-20 bg-paper">
        {/* Mode Toggle */}
        <div className="flex items-center gap-2 select-none">
          <button
            type="button"
            onClick={() => handleModeSwitch('live')}
            className={`transition-colors duration-[120ms] ${
              mode === 'live'
                ? 'font-bold text-ink underline underline-offset-4'
                : 'text-slate hover:text-ink'
            }`}
          >
            Live forecast
          </button>
          <span className="text-river">/</span>
          <button
            type="button"
            onClick={() => handleModeSwitch('replay')}
            className={`transition-colors duration-[120ms] ${
              mode === 'replay'
                ? 'font-bold text-ink underline underline-offset-4'
                : 'text-slate hover:text-ink'
            }`}
          >
            Replay May 2010
          </button>
        </div>

        <div className="flex items-center gap-3">
          {loading && (
            <span
              role="status"
              aria-live="polite"
              className="text-slate text-xs"
            >
              Loading…
            </span>
          )}
          {error && <span className="text-risk-extreme">{error}</span>}
        </div>
      </div>

      {/* Replay Notice Line (Plain line so nobody mistakes it for a forecast) */}
      {mode === 'replay' && (
        <div className="px-6 py-1.5 bg-paper border-b border-river text-xs text-ink font-medium select-none z-10">
          Replay of May 2010 heatwave through the live pipeline
        </div>
      )}

      {/* Full-Height Leaflet Map */}
      <div className="flex-1 w-full relative z-0">
        <MapContainer
          center={AHMEDABAD_CENTER}
          zoom={AHMEDABAD_ZOOM}
          scrollWheelZoom={true}
          className="h-full w-full"
        >
          <MapInstanceBinder mapRef={mapRef} />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
            url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          />
          {dataset && (
            <GeoJSON
              key={dataset.key}
              ref={geoJsonRef}
              data={dataset.initialData}
              style={getInitialFeatureStyle}
              onEachFeature={onEachFeature}
            />
          )}
        </MapContainer>

        {/* Docked Risk Scale Legend (Level as text and colour) */}
        <div className="absolute top-4 left-4 z-[400] bg-paper border border-river p-2 text-xs select-none">
          <span className="text-[11px] text-slate block mb-1.5 font-medium">
            Risk level
          </span>
          <div className="flex flex-col gap-1">
            {[
              { label: 'Low', color: CATEGORY_COLORS.Low },
              { label: 'Moderate', color: CATEGORY_COLORS.Moderate },
              { label: 'High', color: CATEGORY_COLORS.High },
              { label: 'Extreme', color: CATEGORY_COLORS.Extreme },
            ].map((lvl) => (
              <div
                key={lvl.label}
                className="flex items-center gap-1.5 text-xs text-ink"
              >
                <span
                  className="inline-block w-2.5 h-2.5 shrink-0"
                  style={{ backgroundColor: lvl.color }}
                />
                <span>{lvl.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Docked Scrubber at the Bottom of the Map */}
        <div className="absolute bottom-4 left-4 z-[400] bg-paper border border-river p-1.5 flex flex-wrap items-center gap-1 text-xs select-none max-w-xl">
          <span className="text-slate text-[11px] px-2 font-medium">
            {mode === 'live' ? 'Day' : 'Replay date'}
          </span>

          {mode === 'live' ? (
            <LayoutGroup id="day-scrubber">
              <div
                role="tablist"
                aria-label="Forecast day"
                className="flex flex-wrap items-center gap-1"
              >
                {[0, 1, 2, 3, 4].map((d) => {
                  const isCurrent = currentDay === d;
                  const dateStr = liveDates[d];
                  const label = dateStr ? formatDate(dateStr) : `Day ${d}`;
                  return (
                    <button
                      key={d}
                      ref={(el) => {
                        dayTabRefs.current[d] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      tabIndex={isCurrent ? 0 : -1}
                      onClick={() => setCurrentDay(d)}
                      onKeyDown={(e) => handleDayKeyDown(e, d)}
                      className={`relative px-2.5 py-1 text-xs rounded-control transition-colors duration-[120ms] ${
                        isCurrent
                          ? 'text-paper font-medium'
                          : 'text-slate hover:text-ink'
                      }`}
                    >
                      {isCurrent && (
                        <motion.span
                          layoutId="day-scrubber-pill"
                          transition={getTransition(
                            { duration: DURATION.base, ease: EASE_IN_OUT },
                            reducedMotion,
                          )}
                          className="absolute inset-0 bg-ink rounded-control"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10 tabular-nums">{label}</span>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleReplayPlay}
                aria-label={isPlaying ? 'Pause replay' : 'Play replay'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-paper border border-river rounded-control text-xs text-ink hover:bg-river/20 transition-colors duration-[120ms]"
              >
                {isPlaying ? (
                  <>
                    <Pause size={14} strokeWidth={1.75} />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play size={14} strokeWidth={1.75} />
                    <span>Play</span>
                  </>
                )}
              </button>
              <select
                value={replayDate}
                onChange={(e) => {
                  setIsPlaying(false);
                  setReplayDate(e.target.value);
                }}
                aria-label="Replay date"
                className="px-2.5 py-1 bg-paper border border-river rounded-control text-xs text-ink cursor-pointer"
              >
                {REPLAY_DATES.map((dt) => (
                  <option key={dt} value={dt}>
                    {formatDate(dt)} ({dt})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Ward Sheet Panel that slides in over 250ms when a ward is selected */}
      <WardSheet
        wardId={selectedWardId}
        selectedDay={currentDay}
        onDayChange={(d) => setCurrentDay(d)}
        onClose={() => handleSelectWard(null)}
      />
    </div>
  );
}
