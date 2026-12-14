# HeatWatch Ahmedabad: design system

This replaces the earlier flat, no-motion spec. The product is still a public-health
tool, so clarity comes first, but it now has a deliberate look and a small set of
motion rules.

## Concept

A thermal instrument. The interface is dark by default (light theme available from
the toggle in the top bar) so that the risk colours read like a heat camera. One
colour scale carries the meaning everywhere: the four risk levels. Everything else
is neutral.

## Tokens

Neutrals are CSS variables (`src/index.css`) so both themes share one set of classes.

| Token | Dark | Light | Use |
|---|---|---|---|
| `paper` | #0A1116 | #EEF1F0 | page background |
| `panel` | #101A21 | #FFFFFF | panels, sheets |
| `raise` | #17242E | #F6F8F7 | inputs, hover, inset areas |
| `river` | #243642 | #CCD8DD | borders, tracks |
| `slate` | #8EA2AE | #5A6D77 | secondary text |
| `ink` | #E7EEF2 | #1D2A33 | primary text, primary buttons |

Risk scale (same in both themes): Low `#5BBFAE`, Moderate `#F4C84E`, High `#F28A3A`,
Extreme `#E23D55`. Thresholds from the API: below 25, 50, 75, and 75 or more.
A level is never shown by colour alone; the word always appears with it.

## Type

- Bricolage Grotesque for headings and large figures. Optical size is automatic, so
  big numbers get the display cut.
- Public Sans for everything else. All numbers use tabular figures.
- Noto Sans Devanagari and Gujarati for Hindi and Gujarati advisories.
- Sentence case labels. No tracked all-caps eyebrows.

## Shape

Controls use a 10px radius, panels 16px. Surfaces are flat `panel`s with a 1px border.
`glass` (blurred translucent) is only for overlays that sit on the map.

## The memorable moment

The dashboard hero: one very large count of wards at High or Extreme, with all 48
wards as a heat mosaic beneath it. The mosaic sweeps in once on load and then
cross-fades when the day changes. Everything else stays quiet.

## Motion rules

Motion either answers something the person did, or draws attention to danger.

Allowed:
- Page fade and rise on route change (400ms).
- Dashboard load sequence: hero count-up, mosaic sweep, panels rising in order.
- Day change: ward colours cross-fade (about 450ms), numbers tween, the tab pill glides.
- Ward sheet slides in (400ms); gauge arc sweeps; factor bars grow.
- What-if: score, gauge and factor bars ease to the new result.
- Alerts: status track fills, hold-to-send progress fills.
- Extreme wards on the map pulse their outline (attention to danger, the only idle motion).
- The live indicator in the top bar pulses.

Not allowed: scroll-triggered reveals, parallax, bounce or overshoot easing, motion that
repeats on idle for decoration, anything over 1.1s except the replay autoplay.

Easing: `cubic-bezier(0.2, 0.8, 0.2, 1)` for entrances and moves.

Reduced motion: `prefers-reduced-motion` removes all animation and transition time
globally (see the end of `index.css`), and number tweening switches off in JS.

## Components

`RiskGauge`, `HeatMosaic`, `SlidingTabs`, `AnimatedNumber`, `HoldButton`, `RiskBadge`,
`Skeleton`, `PageHeader`, `Logo`. Loading states use skeletons shaped like the final
content, never bare "Loading..." text.

## Accessibility

Visible 2px focus ring on every control. Tabs support arrow keys. The hold-to-send
button works with a held Space or Enter, and a plain click from assistive technology
confirms immediately. Errors say what happened and what to do next.
