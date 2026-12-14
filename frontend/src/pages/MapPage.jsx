import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import L from 'leaflet';
import { MapContainer, TileLayer, GeoJSON, ZoomControl, useMap } from 'react-leaflet';
import { Play, Pause } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import { getRiskMap, getReplay, getSummary } from '../api/client';
import {
  CATEGORY_COLORS,
  CATEGORY_ORDER,
  CATEGORY_RANGES,
  formatDate,
  formatShortDay,
} from '../lib/risk';
import { useTheme } from '../context/ThemeContext';
import WardSheet from '../components/WardSheet';
import SlidingTabs from '../components/SlidingTabs';
import AnimatedNumber from '../components/AnimatedNumber';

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

const TILES = {
  dark: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
  light: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
};

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function wardStyle(props, selected, colors) {
  const cat = props?.category || 'Low';
  const extreme = cat === 'Extreme';
  return {
    fillColor: CATEGORY_COLORS[cat] || CATEGORY_COLORS.Low,
    fillOpacity: selected ? 0.92 : 0.7,
    color: selected ? colors.ink : extreme ? '#FF9AAA' : colors.paper,
    weight: selected ? 3 : extreme ? 1.8 : 1.2,
    opacity: 1,
  };
}

function tooltipHtml(props) {
  const score = Math.round(props.risk_score || 0);
  return `<div>
    <div style="font-weight:600;font-size:13px;font-family:'Bricolage Grotesque',sans-serif">${esc(props.ward_name)}</div>
    <div style="opacity:.65">Ward ${esc(props.ward_id)}</div>
    <div style="margin-top:3px">Score <b>${score}</b>, ${esc(props.category)}</div>
  </div>`;
}

/** Fly to a ward the first time it is selected, keeping it clear of the sheet. */
function FlyToWard({ wardId, features }) {
  const map = useMap();
  const doneFor = useRef(null);

  useEffect(() => {
    if (!wardId) {
      doneFor.current = null;
      return;
    }
    if (!features || doneFor.current === wardId) return;
    const feature = features.find((f) => f.properties?.ward_id === wardId);
    if (!feature) return;
    doneFor.current = wardId;
    try {
      const bounds = L.geoJSON(feature).getBounds();
      if (!bounds.isValid()) return;
      const wide = window.innerWidth >= 640;
      map.flyToBounds(bounds, {
        paddingTopLeft: [40, 110],
        paddingBottomRight: [wide ? 470 : 40, 130],
        maxZoom: 13,
        duration: 0.9,
      });
    } catch {
      // geometry problems should never break the page
    }
  }, [wardId, features, map]);

  return null;
}

export default function MapPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const wardParam = searchParams.get('ward');
  const { theme, colors } = useTheme();

  const [mode, setMode] = useState('live'); // 'live' | 'replay'
  const [currentDay, setCurrentDay] = useState(0);
  const [replayDate, setReplayDate] = useState('2010-05-20');
  const [playing, setPlaying] = useState(false);

  const [geoData, setGeoData] = useState(null);
  const [baseGeo, setBaseGeo] = useState(null); // mounts the layer once
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [liveDates, setLiveDates] = useState([]);
  const [selectedWardId, setSelectedWardId] = useState(wardParam || null);

  const layerRef = useRef(null);
  const replayDateRef = useRef(replayDate);
  replayDateRef.current = replayDate;
  const selectRef = useRef(null);

  useEffect(() => {
    if (wardParam) setSelectedWardId(wardParam);
  }, [wardParam]);

  useEffect(() => {
    getSummary()
      .then((s) => {
        if (s?.day_counts) setLiveDates(s.day_counts.map((d) => d.date));
      })
      .catch(() => {});
  }, []);

  // Fetch map data. The previous map stays on screen while this loads.
  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    const request =
      mode === 'live' ? getRiskMap(currentDay) : getReplay('may-2010', replayDate);
    request
      .then((data) => {
        if (!mounted) return;
        setGeoData(data);
        setBaseGeo((prev) => prev || data);
        setLoading(false);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err.message || 'Could not load map data.');
        setLoading(false);
        setPlaying(false);
      });
    return () => {
      mounted = false;
    };
  }, [mode, currentDay, replayDate]);

  // Replay autoplay: steps through the dates, stops at the end
  useEffect(() => {
    if (!playing || mode !== 'replay') return undefined;
    const id = setInterval(() => {
      const i = REPLAY_DATES.indexOf(replayDateRef.current);
      if (i < 0 || i >= REPLAY_DATES.length - 1) {
        setPlaying(false);
      } else {
        setReplayDate(REPLAY_DATES[i + 1]);
      }
    }, 1500);
    return () => clearInterval(id);
  }, [playing, mode]);

  const handleSelectWard = (wardId) => {
    setSelectedWardId(wardId);
    if (wardId) setSearchParams({ ward: wardId });
    else setSearchParams({});
  };
  selectRef.current = handleSelectWard;

  // Update ward styles in place instead of rebuilding the layer, so colours
  // can cross-fade through the CSS transition on .leaflet-interactive.
  useEffect(() => {
    const group = layerRef.current;
    if (!group || !geoData) return;
    const byId = {};
    (geoData.features || []).forEach((f) => {
      byId[f.properties?.ward_id] = f;
    });
    group.eachLayer((layer) => {
      const id = layer.feature?.properties?.ward_id;
      const next = byId[id];
      if (!next) return;
      layer.feature.properties = next.properties;
      layer.setStyle(wardStyle(next.properties, id === selectedWardId, colors));
      layer.setTooltipContent(tooltipHtml(next.properties));
      const el = layer.getElement && layer.getElement();
      if (el) el.classList.toggle('ward-extreme', next.properties.category === 'Extreme');
      if (id === selectedWardId) layer.bringToFront();
    });
  }, [geoData, selectedWardId, colors, baseGeo]);

  const onEachFeature = (feature, layer) => {
    layer.on({
      click: () => selectRef.current?.(layer.feature.properties.ward_id),
    });
    layer.bindTooltip(tooltipHtml(feature.properties || {}), {
      sticky: true,
      className: 'heat-tooltip',
      direction: 'top',
      opacity: 1,
    });
  };

  const counts = useMemo(() => {
    const c = { Low: 0, Moderate: 0, High: 0, Extreme: 0 };
    (geoData?.features || []).forEach((f) => {
      const cat = f.properties?.category;
      if (cat in c) c[cat] += 1;
    });
    return c;
  }, [geoData]);
  const highExtreme = counts.High + counts.Extreme;

  const liveTabs = [0, 1, 2, 3, 4].map((i) => ({
    value: i,
    label: i === 0 ? 'Today' : liveDates[i] ? formatShortDay(liveDates[i]) : `Day ${i}`,
  }));
  const replayTabs = REPLAY_DATES.map((d) => ({ value: d, label: formatShortDay(d) }));
  const modeTabs = [
    { value: 'live', label: 'Live forecast' },
    { value: 'replay', label: 'May 2010 replay' },
  ];

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (replayDate === REPLAY_DATES[REPLAY_DATES.length - 1]) {
      setReplayDate(REPLAY_DATES[0]);
    }
    setPlaying(true);
  };

  const dateLabel =
    mode === 'live'
      ? liveDates[currentDay]
        ? formatDate(liveDates[currentDay])
        : ''
      : formatDate(replayDate);

  return (
    <div className="relative h-full w-full bg-paper">
      {loading && <div className="progress-line" />}

      <MapContainer
        center={AHMEDABAD_CENTER}
        zoom={AHMEDABAD_ZOOM}
        zoomControl={false}
        scrollWheelZoom
        className="relative z-0 h-full w-full"
      >
        <TileLayer
          key={theme}
          url={TILES[theme]}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          subdomains="abcd"
          maxZoom={19}
        />
        {baseGeo && (
          <GeoJSON
            key="wards"
            ref={layerRef}
            data={baseGeo}
            style={(feature) =>
              wardStyle(feature.properties, feature.properties?.ward_id === selectedWardId, colors)
            }
            onEachFeature={onEachFeature}
          />
        )}
        <ZoomControl position="bottomright" />
        <FlyToWard wardId={selectedWardId} features={geoData?.features} />
      </MapContainer>

      {/* Top left: mode and legend */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex max-w-[calc(100%-2rem)] flex-col gap-3 md:left-6 md:top-6">
        <div className="pointer-events-auto glass inline-flex w-fit p-1.5">
          <SlidingTabs
            tabs={modeTabs}
            value={mode}
            onChange={(m) => {
              setPlaying(false);
              setMode(m);
            }}
            ariaLabel="Map data source"
            size="sm"
            className="!border-0 !bg-transparent"
          />
        </div>

        <div className="pointer-events-auto glass w-[250px] p-3.5">
          <div className="mb-2 text-xs text-slate">Risk score</div>
          <div className="flex h-2.5 overflow-hidden rounded-full">
            {CATEGORY_RANGES.map((r) => (
              <span
                key={r.label}
                className="h-full flex-1"
                style={{ backgroundColor: CATEGORY_COLORS[r.label] }}
              />
            ))}
          </div>
          <div className="mt-1.5 grid grid-cols-4 text-[11px] text-ink">
            {CATEGORY_RANGES.map((r) => (
              <span key={r.label}>{r.label}</span>
            ))}
          </div>
          <div className="mt-0.5 grid grid-cols-4 text-[10px] tabular-nums text-slate">
            {CATEGORY_RANGES.map((r) => (
              <span key={r.label}>
                {r.from}–{r.to}
              </span>
            ))}
          </div>
        </div>

        {mode === 'replay' && (
          <div className="slide-down pointer-events-auto glass max-w-[250px] p-3.5 text-xs leading-relaxed text-slate">
            Replay of the May 2010 heatwave, run through the live pipeline. This is not a forecast.
          </div>
        )}
      </div>

      {/* Top right: count for the day on screen */}
      <div className="pointer-events-none absolute right-4 top-4 z-10 hidden md:right-6 md:top-6 md:block">
        <div className="glass min-w-[190px] px-5 py-4">
          <div className="text-xs text-slate">{dateLabel || 'Selected day'}</div>
          <div className="mt-1 flex items-baseline gap-2">
            <AnimatedNumber
              value={highExtreme}
              className="font-heading text-5xl font-bold leading-none text-ink"
            />
            <span className="text-xs text-slate">wards at High or Extreme</span>
          </div>
          <div className="mt-3 flex gap-1">
            {CATEGORY_ORDER.map((c) => (
              <span
                key={c}
                title={`${c}: ${counts[c]}`}
                className="h-1.5 rounded-full transition-[flex-grow] duration-700 ease-emphasized"
                style={{ flexGrow: counts[c] || 0.0001, backgroundColor: CATEGORY_COLORS[c] }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Bottom: day scrubber */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-10 max-w-[calc(100%-2rem)] md:bottom-6 md:left-6">
        <div className="pointer-events-auto glass flex max-w-full items-center gap-2 overflow-x-auto p-2">
          {mode === 'replay' && (
            <button
              type="button"
              onClick={togglePlay}
              className="btn btn-primary !px-3 !py-2"
              aria-label={playing ? 'Pause replay' : 'Play replay'}
            >
              {playing ? <Pause size={15} strokeWidth={2} /> : <Play size={15} strokeWidth={2} />}
              <span className="hidden sm:inline">{playing ? 'Pause' : 'Play'}</span>
            </button>
          )}
          {mode === 'live' ? (
            <SlidingTabs
              tabs={liveTabs}
              value={currentDay}
              onChange={setCurrentDay}
              ariaLabel="Forecast day"
              className="!border-0 !bg-transparent"
            />
          ) : (
            <SlidingTabs
              tabs={replayTabs}
              value={replayDate}
              onChange={(d) => {
                setPlaying(false);
                setReplayDate(d);
              }}
              ariaLabel="Replay date"
              className="!border-0 !bg-transparent"
            />
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="slide-down glass absolute inset-x-4 top-4 z-10 mx-auto w-fit max-w-md !border-risk-extreme/60 px-4 py-3 text-xs text-ink"
        >
          {error}
        </div>
      )}

      <WardSheet
        wardId={selectedWardId}
        selectedDay={currentDay}
        onDayChange={(d) => {
          setMode('live');
          setCurrentDay(d);
        }}
        onClose={() => handleSelectWard(null)}
      />
    </div>
  );
}
