import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { getModel } from '../api/client';
import { formatDate } from '../lib/risk';
import { DURATION, EASE_OUT, getTransition } from '../lib/motion';
import useReducedMotion from '../hooks/useReducedMotion';
import Skeleton from '../components/Skeleton';

const MODEL_ORDER = [
  'xgboost_v1',
  'random_forest',
  'linear_regression',
  'rule_tmax_gt_40',
];

const MODEL_LABELS = {
  xgboost_v1: 'XGBoost (v1)',
  random_forest: 'Random forest',
  linear_regression: 'Linear regression',
  rule_tmax_gt_40: 'Rule baseline (Tmax > 40 °C)',
};

const FEATURE_LABELS = {
  max_temperature: 'Daytime air temperature',
  min_temperature: 'Daily minimum temperature',
  avg_humidity: 'Relative humidity',
  avg_wind_speed: 'Wind speed',
  max_utci: 'Feels-like heat peak (UTCI)',
  max_heat_index: 'Heat index peak',
  max_wbgt: 'Wet-bulb globe temp (WBGT)',
  max_solar_radiation: 'Solar radiation peak',
  night_min_temperature: 'Warm nights, no recovery',
  utci_3d_mean: '3-day sustained heat',
  hot_run: 'Consecutive hot days',
  doy_sin: 'Seasonal cycle (sine)',
  doy_cos: 'Seasonal cycle (cosine)',
  temperature_rr: 'Heat mortality curve (RR)',
  night_heat_flag: 'Hot night (>= 28 °C)',
  night_heat_excess: 'Night heat excess',
  extreme_heat_night: 'Extreme day-night heat',
  consecutive_hot_nights: 'Consecutive hot nights',
  population: 'Ward population',
  children_0_6: 'Young children (0–6)',
  child_share: 'Child population share',
  sc_share: 'SC population share',
  st_share: 'ST population share',
  sc_st_share: 'SC/ST population share',
  literacy_rate: 'Literacy rate',
  households: 'Households count',
  area_km2: 'Ward area (km²)',
  density_km2: 'Population density',
  outdoor_worker_proxy: 'Outdoor-worker proxy',
  pop_2021_est: 'Estimated population',
};

const ANCHOR_META = [
  { key: 'may_2010_mean_score', label: 'May 2010 mean score', decimals: 1 },
  { key: 'may_2010_max_score', label: 'May 2010 peak score', decimals: 2 },
  { key: 'may_2010_mean_rr', label: 'May 2010 mean relative risk', decimals: 3 },
  { key: 'test_hot_days_mean_score', label: 'Test hot days mean score', decimals: 2 },
  { key: 'test_hot_days_count', label: 'Test hot days evaluated', decimals: 0 },
];

function formatPerturbationLabel(key) {
  const isMinus = key.endsWith('_minus_50pct');
  const isPlus = key.endsWith('_plus_50pct');
  const baseKey = key
    .replace(/_minus_50pct$/, '')
    .replace(/_plus_50pct$/, '');
  const baseLabel =
    FEATURE_LABELS[baseKey] ||
    (baseKey === 'illiteracy_share'
      ? 'Illiteracy share'
      : baseKey.replace(/_/g, ' '));
  if (isMinus) return `${baseLabel} (-50% weight)`;
  if (isPlus) return `${baseLabel} (+50% weight)`;
  return baseLabel;
}

function ModelSkeleton() {
  return (
    <div className="space-y-10 max-w-4xl" aria-busy="true" aria-label="Loading model card">
      <div>
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-4 w-56 mt-2" />
      </div>

      <section className="pt-6 border-t border-river space-y-3">
        <Skeleton className="h-6 w-52" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-4/5" />
      </section>

      <section className="pt-6 border-t border-river space-y-4">
        <Skeleton className="h-6 w-44" />
        <div className="space-y-2">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex justify-between py-2.5 border-b border-river">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-5 w-14" />
              <Skeleton className="h-5 w-14" />
              <Skeleton className="h-5 w-14" />
            </div>
          ))}
        </div>
      </section>

      <section className="pt-6 border-t border-river space-y-4">
        <Skeleton className="h-6 w-48" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function ModelPage() {
  const reducedMotion = useReducedMotion();
  const [model, setModel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    getModel()
      .then((data) => {
        if (isMounted) {
          setModel(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(
            err.message ||
              'Could not load model card. Refresh the page or verify that the backend server is running.',
          );
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  if (loading) {
    return <ModelSkeleton />;
  }

  if (error) {
    return (
      <div className="max-w-4xl space-y-4">
        <h1 className="font-heading text-2xl font-bold text-ink">Model</h1>
        <div className="p-3 border border-river text-xs text-risk-extreme bg-paper">
          {error}
        </div>
      </div>
    );
  }

  if (!model) {
    return (
      <div className="max-w-4xl py-8 text-xs text-slate">
        No model metadata is currently available. Check the backend artifacts directory and refresh.
      </div>
    );
  }

  // Metrics rows ordered cleanly
  const rawMetrics = model.metrics || {};
  const orderedKeys = [
    ...MODEL_ORDER.filter((k) => rawMetrics[k]),
    ...Object.keys(rawMetrics).filter((k) => !MODEL_ORDER.includes(k)),
  ];
  const metricRows = orderedKeys.map((key) => ({
    key,
    label: MODEL_LABELS[key] || key.replace(/_/g, ' '),
    ...rawMetrics[key],
  }));
  const maxMae = Math.max(...metricRows.map((r) => r.mae || 0), 1);

  // Sensitivity Spearman values
  const spearmanEntries = Object.entries(
    model.vulnerability_sensitivity_spearman || {},
  );
  const spearmanValues = spearmanEntries.map(([, val]) => Number(val));
  const minSpearman =
    spearmanValues.length > 0 ? Math.min(...spearmanValues) : null;
  const maxSpearman =
    spearmanValues.length > 0 ? Math.max(...spearmanValues) : null;

  // Anchor checks
  const anchorChecks = model.anchor_checks || {};
  const anchorItems = ANCHOR_META.filter(
    (item) => anchorChecks[item.key] !== undefined,
  ).map((item) => ({
    ...item,
    value: Number(anchorChecks[item.key]),
  }));

  const features = model.features || [];
  const caveats = model.caveats || [];
  const trainedDate = formatDate(model.trained_at);

  return (
    <div className="space-y-10 max-w-4xl">
      {/* 1. Heading with model version and trained date */}
      <div>
        <h1 className="font-heading text-2xl font-bold text-ink">Model</h1>
        <div className="text-sm text-slate mt-1">
          Version <span className="text-ink font-medium">{model.version}</span>
          {trainedDate && (
            <span>
              , trained{' '}
              <span className="tabular-nums text-ink">{trainedDate}</span>
            </span>
          )}
        </div>
      </div>

      {/* 2. Prominent "What this model is and is not" section */}
      <section className="pt-6 border-t border-river space-y-4">
        <h2 className="font-heading text-lg font-bold text-ink">
          What this model is and is not
        </h2>
        <div className="border-l-4 border-l-ink pl-4 py-1 space-y-2">
          <p className="text-sm text-ink font-medium leading-relaxed">
            Scores are a knowledge-based index emulated by the model, calibrated
            to published city-level mortality anchors, not observed ward-level
            deaths.
          </p>
        </div>
        {caveats.length > 0 && (
          <ul className="divide-y divide-river border-t border-b border-river text-xs text-ink">
            {caveats.map((caveat, i) => (
              <li key={i} className="py-2.5 leading-relaxed">
                {caveat}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3. Metrics table with horizontal MAE bars */}
      <section className="pt-6 border-t border-river space-y-4">
        <h2 className="font-heading text-lg font-bold text-ink">
          Validation metrics against baselines
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-river text-xs text-slate">
                <th className="py-2.5 font-normal">Model</th>
                <th className="py-2.5 font-normal w-48">MAE</th>
                <th className="py-2.5 font-normal text-right">RMSE</th>
                <th className="py-2.5 font-normal text-right">R²</th>
                <th className="py-2.5 font-normal text-right">
                  High-or-above recall
                </th>
              </tr>
            </thead>
            <tbody>
              {metricRows.map((row) => {
                const maeVal = Number(row.mae ?? 0);
                const pct = Math.min(100, Math.max(2, (maeVal / maxMae) * 100));
                return (
                  <tr
                    key={row.key}
                    className="border-b border-river text-sm text-ink"
                  >
                    <td className="py-2.5 font-medium">{row.label}</td>
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="tabular-nums w-14 shrink-0">
                          {maeVal.toFixed(3)}
                        </span>
                        <div className="flex-1 bg-river/40 h-2 min-w-[80px]">
                          <motion.div
                            className="bg-ink h-2"
                            initial={{ width: reducedMotion ? `${pct}%` : '0%' }}
                            animate={{ width: `${pct}%` }}
                            transition={getTransition(
                              { duration: DURATION.base, ease: EASE_OUT },
                              reducedMotion,
                            )}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 text-right tabular-nums">
                      {Number(row.rmse ?? 0).toFixed(3)}
                    </td>
                    <td className="py-2.5 text-right tabular-nums">
                      {Number(row.r2 ?? 0).toFixed(4)}
                    </td>
                    <td className="py-2.5 text-right tabular-nums">
                      {(Number(row.high_or_above_recall ?? 0) * 100).toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Sensitivity (Spearman) and anchor checks as large tabular figures */}
      <section className="pt-6 border-t border-river space-y-6">
        <h2 className="font-heading text-lg font-bold text-ink">
          Sensitivity and calibration anchors
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 border-b border-river pb-6">
          {minSpearman !== null && (
            <div>
              <div className="font-heading text-3xl font-bold text-ink tabular-nums">
                {minSpearman.toFixed(4)}
              </div>
              <div className="text-xs text-slate mt-1">
                Minimum Spearman rank correlation under ±50% weight perturbation
                {maxSpearman !== null && (
                  <span>
                    {' '}
                    (range{' '}
                    <span className="tabular-nums">
                      {minSpearman.toFixed(4)}–{maxSpearman.toFixed(4)}
                    </span>
                    )
                  </span>
                )}
              </div>
            </div>
          )}

          {anchorItems.map((item) => (
            <div key={item.key}>
              <div className="font-heading text-3xl font-bold text-ink tabular-nums">
                {item.decimals === 0
                  ? Math.round(item.value).toLocaleString()
                  : item.value.toFixed(item.decimals)}
              </div>
              <div className="text-xs text-slate mt-1">{item.label}</div>
            </div>
          ))}
        </div>

        {spearmanEntries.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-river text-xs text-slate">
                  <th className="py-2 font-normal">
                    Vulnerability weight perturbation
                  </th>
                  <th className="py-2 font-normal text-right">Spearman ρ</th>
                </tr>
              </thead>
              <tbody>
                {spearmanEntries.map(([key, val]) => (
                  <tr key={key} className="border-b border-river text-xs text-ink">
                    <td className="py-2">{formatPerturbationLabel(key)}</td>
                    <td className="py-2 text-right tabular-nums font-medium">
                      {Number(val).toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 5. Feature list with friendly labels */}
      <section className="pt-6 border-t border-river space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-heading text-lg font-bold text-ink">
            Model features
          </h2>
          <span className="text-xs text-slate tabular-nums">
            {features.length} inputs
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-river text-xs text-slate">
                <th className="py-2 font-normal">Feature</th>
                <th className="py-2 font-normal text-right">Field name</th>
              </tr>
            </thead>
            <tbody>
              {features.map((feat) => (
                <tr key={feat} className="border-b border-river text-xs text-ink">
                  <td className="py-2 font-medium">
                    {FEATURE_LABELS[feat] || feat.replace(/_/g, ' ')}
                  </td>
                  <td className="py-2 text-right text-slate font-mono">
                    {feat}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
