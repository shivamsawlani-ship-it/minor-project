import React, { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { getModel } from '../api/client';
import PageHeader from '../components/PageHeader';
import Skeleton from '../components/Skeleton';
import AnimatedNumber from '../components/AnimatedNumber';

const MODEL_NAMES = {
  xgboost_v1: 'XGBoost',
  linear_regression: 'Linear regression',
  random_forest: 'Random forest',
  rule_tmax_gt_40: 'Rule: max temp above 40 °C',
};

const DEPLOYED = 'xgboost_v1';

const VULN_NAMES = {
  density_km2: 'Population density',
  child_share: 'Child share',
  outdoor_worker_proxy: 'Outdoor-worker proxy',
  sc_st_share: 'SC/ST share',
  illiteracy_share: 'Illiteracy share',
};

const FEATURE_LABELS = {
  max_utci: 'Feels-like heat peak (UTCI)',
  max_wbgt: 'Wet-bulb globe temperature (WBGT)',
  max_heat_index: 'Heat index peak',
  max_temperature: 'Daytime air temperature',
  min_temperature: 'Daily minimum temperature',
  night_min_temperature: 'Warm nights, no recovery',
  avg_humidity: 'Relative humidity',
  avg_wind_speed: 'Wind speed',
  max_solar_radiation: 'Solar radiation peak',
  utci_3d_mean: '3-day sustained heat',
  hot_run: 'Consecutive hot days',
  doy_sin: 'Seasonal cycle (sine)',
  doy_cos: 'Seasonal cycle (cosine)',
  temperature_rr: 'Heat mortality curve (RR)',
  night_heat_flag: 'Hot night (28 °C or more)',
  night_heat_excess: 'Night heat excess',
  extreme_heat_night: 'Extreme day-night heat',
  consecutive_hot_nights: 'Consecutive hot nights',
  population: 'Ward population',
  children_0_6: 'Young children (0-6)',
  child_share: 'Child population share',
  sc_share: 'SC population share',
  st_share: 'ST population share',
  sc_st_share: 'SC/ST population share',
  literacy_rate: 'Literacy rate',
  households: 'Households',
  area_km2: 'Ward area (km²)',
  density_km2: 'Population density',
  outdoor_worker_proxy: 'Outdoor-worker proxy',
  pop_2021_est: 'Estimated 2021 population',
};

const ANCHOR_LABELS = {
  may_2010_mean_score: ['Mean score, May 2010 heatwave', 1],
  may_2010_max_score: ['Peak score, May 2010 heatwave', 1],
  may_2010_mean_rr: ['Mean relative risk, May 2010', 2],
  test_hot_days_mean_score: ['Mean score on hot days, test year', 1],
  test_hot_days_count: ['Hot days in the test year', 0],
};

function formatTrained(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

function parseSensitivity(obj) {
  const groups = {};
  Object.entries(obj || {}).forEach(([key, value]) => {
    const m = key.match(/^(.*)_(minus|plus)_50pct$/);
    if (!m) return;
    if (!groups[m[1]]) groups[m[1]] = {};
    groups[m[1]][m[2]] = value;
  });
  return Object.entries(groups);
}

function Bar({ value, index = 0, strong = false }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-river/60">
      <div
        className={`grow-x h-full rounded-full ${strong ? 'bg-ink' : 'bg-slate/70'}`}
        style={{ '--i': index, width: `${pct}%` }}
      />
    </div>
  );
}

export default function ModelPage() {
  const [model, setModel] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    getModel()
      .then((data) => mounted && setModel(data))
      .catch((err) => mounted && setError(err.message || 'Could not load the model card.'));
    return () => {
      mounted = false;
    };
  }, []);

  if (error) {
    return (
      <div className="panel p-6 text-sm" role="alert">
        <div className="font-medium text-ink">The model card could not load.</div>
        <div className="mt-1 text-slate">{error}</div>
      </div>
    );
  }

  if (!model) {
    return (
      <div aria-busy="true">
        <PageHeader title="Model" subtitle="How the risk score is produced and how far to trust it." />
        <Skeleton className="mb-6 h-36 w-full !rounded-panel" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-44 !rounded-panel" />
          ))}
        </div>
      </div>
    );
  }

  const metricEntries = Object.entries(model.metrics || {});
  const anchors = Object.entries(model.anchor_checks || {});
  const sensitivity = parseSensitivity(model.vulnerability_sensitivity_spearman);

  return (
    <div>
      <PageHeader
        title="Model"
        subtitle={`Version ${model.version}, trained ${formatTrained(model.trained_at)}. How the risk score is produced and how far to trust it.`}
      />

      {/* Read first */}
      <section className="panel rise relative mb-8 overflow-hidden p-6 md:p-7" style={{ '--i': 0 }}>
        <span className="absolute inset-y-0 left-0 w-1 bg-risk-high" aria-hidden="true" />
        <div className="mb-3 flex items-center gap-2">
          <Info size={17} strokeWidth={1.75} className="text-risk-high" />
          <h2 className="font-heading text-lg font-semibold text-ink">Read this first</h2>
        </div>
        <ul className="space-y-2.5 text-sm leading-relaxed text-ink">
          {(model.caveats || []).map((c, i) => (
            <li key={i} className="flex gap-3">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate" />
              <span>{c}</span>
            </li>
          ))}
          <li className="flex gap-3">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate" />
            <span>
              The accuracy figures below compare each model with the knowledge-based risk index it
              was trained to reproduce. They show how faithfully a model follows that index, not how
              well it predicts recorded deaths.
            </span>
          </li>
        </ul>
      </section>

      {/* Metrics */}
      <section className="mb-8">
        <div className="mb-4">
          <h2 className="font-heading text-xl font-semibold text-ink">How the models compare</h2>
          <p className="mt-0.5 text-xs text-slate">
            Error is in points on the 0-100 risk scale, so lower is better. Recall is the share of
            High or Extreme days each model caught.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metricEntries.map(([key, m], i) => {
            const deployed = key === DEPLOYED;
            return (
              <div
                key={key}
                className={`panel rise p-5 ${deployed ? '!border-ink' : ''}`}
                style={{ '--i': i + 1 }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-medium text-ink">{MODEL_NAMES[key] || key}</div>
                  {deployed && (
                    <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] font-medium text-paper">
                      In use
                    </span>
                  )}
                </div>
                <div className="mt-4 text-xs text-slate">Mean error</div>
                <div className="font-heading text-4xl font-bold leading-none text-ink">
                  <AnimatedNumber value={m.mae ?? 0} decimals={2} animateOnMount />
                </div>
                <dl className="mt-5 space-y-3 text-xs">
                  <div>
                    <div className="mb-1.5 flex justify-between">
                      <dt className="text-slate">R²</dt>
                      <dd className="tabular-nums text-ink">{Number(m.r2).toFixed(3)}</dd>
                    </div>
                    <Bar value={m.r2 ?? 0} index={i} strong={deployed} />
                  </div>
                  <div>
                    <div className="mb-1.5 flex justify-between">
                      <dt className="text-slate">High or Extreme recall</dt>
                      <dd className="tabular-nums text-ink">
                        {(Number(m.high_or_above_recall) * 100).toFixed(1)}%
                      </dd>
                    </div>
                    <Bar value={m.high_or_above_recall ?? 0} index={i + 1} strong={deployed} />
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate">RMSE</dt>
                    <dd className="tabular-nums text-ink">{Number(m.rmse).toFixed(2)}</dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </div>
      </section>

      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        {/* Anchors */}
        <section className="panel rise p-6" style={{ '--i': 5 }}>
          <h2 className="font-heading text-lg font-semibold text-ink">Sanity checks</h2>
          <p className="mt-0.5 mb-5 text-xs text-slate">
            Scores for known hot periods should be high. These are the checks the model passes.
          </p>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
            {anchors.map(([key, value]) => {
              const [label, digits] = ANCHOR_LABELS[key] || [key.replace(/_/g, ' '), 1];
              return (
                <div key={key}>
                  <dt className="text-xs text-slate">{label}</dt>
                  <dd className="mt-0.5 font-heading text-3xl font-semibold text-ink">
                    {typeof value === 'number' ? (
                      <AnimatedNumber value={value} decimals={digits} animateOnMount />
                    ) : (
                      String(value)
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>

        {/* Sensitivity */}
        <section className="panel rise p-6" style={{ '--i': 6 }}>
          <h2 className="font-heading text-lg font-semibold text-ink">Vulnerability sensitivity</h2>
          <p className="mt-0.5 mb-5 text-xs text-slate">
            How much the ward ranking moves when one input is lowered or raised by 50%. 1.00 means
            the ranking is unchanged.
          </p>
          <div className="space-y-4">
            {sensitivity.map(([key, v], i) => (
              <div key={key}>
                <div className="mb-1.5 text-xs text-ink">{VULN_NAMES[key] || key}</div>
                {[
                  ['minus', '−50%'],
                  ['plus', '+50%'],
                ].map(([dir, label]) =>
                  typeof v[dir] === 'number' ? (
                    <div key={dir} className="mb-1.5 flex items-center gap-3">
                      <span className="w-9 text-[11px] text-slate">{label}</span>
                      <div className="flex-1">
                        <Bar value={v[dir]} index={i} strong />
                      </div>
                      <span className="w-10 text-right text-xs tabular-nums text-ink">
                        {v[dir].toFixed(2)}
                      </span>
                    </div>
                  ) : null,
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Features */}
      <section className="panel rise p-6" style={{ '--i': 7 }}>
        <h2 className="font-heading text-lg font-semibold text-ink">
          What the model looks at
          <span className="ml-2 text-sm font-normal text-slate">
            {(model.features || []).length} inputs
          </span>
        </h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {(model.features || []).map((f) => (
            <span
              key={f}
              className="rounded-full border border-river bg-raise/70 px-3 py-1 text-xs text-ink"
              title={f}
            >
              {FEATURE_LABELS[f] || f.replace(/_/g, ' ')}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
