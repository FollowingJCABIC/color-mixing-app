import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import ColorWheel from './ColorWheel.jsx';
import { clamp01, hsvToRgb, rgbToCss, rgbToHex } from './color.js';
import './styles.css';
import './additive-lab.css';

const MAX_SWATCHES = 8;

const clamp255 = (value) => Math.max(0, Math.min(255, Math.round(value)));

const srgbToLinear = (channel) => {
  const value = channel / 255;
  if (value <= 0.04045) return value / 12.92;
  return Math.pow((value + 0.055) / 1.055, 2.4);
};

const linearToSrgb = (value) => {
  const clamped = clamp01(value);
  if (clamped <= 0.0031308) return clamped * 12.92;
  return 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
};

const rgbToLinear = (rgb) => ({
  r: srgbToLinear(rgb.r),
  g: srgbToLinear(rgb.g),
  b: srgbToLinear(rgb.b),
});

const linearToRgb = (linear) => ({
  r: clamp255(linearToSrgb(linear.r) * 255),
  g: clamp255(linearToSrgb(linear.g) * 255),
  b: clamp255(linearToSrgb(linear.b) * 255),
});

const normalizeRgbWeights = (rgb) => {
  const sum = rgb.r + rgb.g + rgb.b;
  if (sum <= 0) {
    return { r: 1 / 3, g: 1 / 3, b: 1 / 3 };
  }
  return {
    r: rgb.r / sum,
    g: rgb.g / sum,
    b: rgb.b / sum,
  };
};

const mixAdditiveSpectral = (colors, exposure, shoulder) => {
  if (!colors.length) {
    return {
      rgb: { r: 0, g: 0, b: 0 },
      radiance: { r: 0, g: 0, b: 0 },
      mapped: { r: 0, g: 0, b: 0 },
    };
  }

  const radiance = colors.reduce(
    (acc, color) => {
      const linear = rgbToLinear(color);
      return {
        r: acc.r + linear.r,
        g: acc.g + linear.g,
        b: acc.b + linear.b,
      };
    },
    { r: 0, g: 0, b: 0 }
  );

  const mapped = {
    r: 1 - Math.exp(-exposure * Math.pow(radiance.r, shoulder)),
    g: 1 - Math.exp(-exposure * Math.pow(radiance.g, shoulder)),
    b: 1 - Math.exp(-exposure * Math.pow(radiance.b, shoulder)),
  };

  return {
    rgb: linearToRgb(mapped),
    radiance,
    mapped,
  };
};

const copyToClipboard = (text) => {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text);
  }
};

function PhotonStage({ swatches, mixRgb }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');

    let frame;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const pixelRatio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * pixelRatio));
      canvas.height = Math.max(1, Math.floor(280 * pixelRatio));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = '280px';
    };

    const draw = (time) => {
      const w = canvas.width;
      const h = canvas.height;
      const t = time * 0.001;

      ctx.clearRect(0, 0, w, h);
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, 'rgba(7, 10, 14, 0.95)');
      bg.addColorStop(1, 'rgba(12, 18, 24, 0.95)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const centerX = w * 0.5;
      const centerY = h * 0.55;
      const orbit = Math.min(w, h) * 0.26;
      const radiusBase = Math.max(12, Math.min(w, h) * 0.06);

      ctx.globalCompositeOperation = 'lighter';

      swatches.forEach((color, index) => {
        const phase = t * 0.45 + index * (Math.PI * 2 / Math.max(1, swatches.length));
        const x = centerX + Math.cos(phase) * orbit;
        const y = centerY + Math.sin(phase * 1.3) * orbit * 0.55;
        const radius = radiusBase * (1 + 0.2 * Math.sin(t * 1.9 + index));

        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 3.6);
        glow.addColorStop(0, `rgba(${color.r}, ${color.g}, ${color.b}, 0.58)`);
        glow.addColorStop(1, `rgba(${color.r}, ${color.g}, ${color.b}, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, radius * 3.6, 0, Math.PI * 2);
        ctx.fill();
      });

      const core = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radiusBase * 4.6);
      core.addColorStop(0, `rgba(${mixRgb.r}, ${mixRgb.g}, ${mixRgb.b}, 0.88)`);
      core.addColorStop(1, `rgba(${mixRgb.r}, ${mixRgb.g}, ${mixRgb.b}, 0)`);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(centerX, centerY, radiusBase * 4.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'source-over';
      frame = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', resize);
    frame = requestAnimationFrame(draw);

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(frame);
    };
  }, [swatches, mixRgb]);

  return <canvas ref={canvasRef} className="photon-stage" />;
}

function ChromaticityPlot({ swatches, mixRgb }) {
  const project = (rgb) => {
    const normalized = normalizeRgbWeights(rgb);
    const R = { x: 50, y: 8 };
    const G = { x: 8, y: 90 };
    const B = { x: 92, y: 90 };
    return {
      x: normalized.r * R.x + normalized.g * G.x + normalized.b * B.x,
      y: normalized.r * R.y + normalized.g * G.y + normalized.b * B.y,
    };
  };

  const mixPoint = project(mixRgb);

  return (
    <div className="plot-card">
      <h3>Chromaticity Trajectory</h3>
      <svg viewBox="0 0 100 100" className="chromaticity-svg" role="img" aria-label="RGB chromaticity triangle">
        <polygon points="50,8 8,90 92,90" className="tri-outline" />
        <text x="50" y="6" textAnchor="middle">R</text>
        <text x="4" y="94" textAnchor="start">G</text>
        <text x="96" y="94" textAnchor="end">B</text>

        {swatches.map((color, idx) => {
          const p = project(color);
          return (
            <circle
              key={`${color.r}-${color.g}-${color.b}-${idx}`}
              cx={p.x}
              cy={p.y}
              r="2.5"
              style={{ fill: rgbToCss(color) }}
            />
          );
        })}

        <circle cx={mixPoint.x} cy={mixPoint.y} r="3.3" className="mix-point" />
      </svg>
      <p>Each swatch is projected into RGB balance space; the white marker is the display-mapped mix.</p>
    </div>
  );
}

function EnergyBars({ radiance, mapped }) {
  const maxRadiance = Math.max(0.0001, radiance.r, radiance.g, radiance.b);
  const channels = [
    { key: 'R', color: '#ff5c5c', raw: radiance.r, mapped: mapped.r },
    { key: 'G', color: '#6dff8d', raw: radiance.g, mapped: mapped.g },
    { key: 'B', color: '#6ea9ff', raw: radiance.b, mapped: mapped.b },
  ];

  return (
    <div className="plot-card">
      <h3>Photon Energy Lanes</h3>
      <div className="energy-list">
        {channels.map((channel) => (
          <div key={channel.key} className="energy-row">
            <span>{channel.key}</span>
            <div className="energy-track">
              <div
                className="energy-raw"
                style={{
                  width: `${Math.round((channel.raw / maxRadiance) * 100)}%`,
                  background: channel.color,
                }}
              />
              <div
                className="energy-mapped"
                style={{
                  width: `${Math.round(channel.mapped * 100)}%`,
                  borderColor: channel.color,
                }}
              />
            </div>
            <code>{channel.raw.toFixed(2)}</code>
          </div>
        ))}
      </div>
      <p>Solid bars are pre-display radiance. Outlined bars are after the hidden studio viewing transform.</p>
    </div>
  );
}

function FormulaTheater() {
  return (
    <section className="formula-theater panel" style={{ '--accent': 'var(--accent-add)' }}>
      <div className="panel-header">
        <div>
          <h2>Formula Theater</h2>
          <p>The structure is visible; calibration constants are intentionally hidden.</p>
        </div>
        <span className="panel-tag">concept mode</span>
      </div>

      <div className="formula-grid">
        <article className="formula-card">
          <h3>Step A: Radiance Fusion</h3>
          <code>E_mix = Sigma_i (w_i * E_i)</code>
          <p>Input beams combine linearly in radiance space.</p>
        </article>

        <article className="formula-card">
          <h3>Step B: View Transform</h3>
          <code>L_view = ToneMap(E_mix; kappa, sigma, tau)</code>
          <p>Dynamic-range compression uses internal coefficients not disclosed to students.</p>
        </article>

        <article className="formula-card">
          <h3>Step C: Display Conversion</h3>
          <code>C_out = GammaLift(L_view; gamma_star)</code>
          <p>Per-channel output is mapped to display values through a calibrated transfer curve.</p>
        </article>
      </div>
    </section>
  );
}

function AdditiveLab() {
  const [hue, setHue] = useState(210);
  const [saturation, setSaturation] = useState(0.9);
  const [value, setValue] = useState(0.95);
  const [exposure, setExposure] = useState(1.2);
  const [shoulder, setShoulder] = useState(0.92);
  const [swatches, setSwatches] = useState([]);
  const [copied, setCopied] = useState('');

  const current = useMemo(() => hsvToRgb(hue, saturation, value), [hue, saturation, value]);
  const currentFull = useMemo(() => hsvToRgb(hue, saturation, 1), [hue, saturation]);

  const mix = useMemo(
    () => mixAdditiveSpectral(swatches, exposure, shoulder),
    [swatches, exposure, shoulder]
  );

  const currentHex = rgbToHex(current);
  const mixHex = rgbToHex(mix.rgb);

  const handlePick = ({ hue: nextHue, saturation: nextSat }) => {
    setHue(nextHue);
    setSaturation(nextSat);
  };

  const addSwatch = () => {
    setSwatches((prev) => (prev.length >= MAX_SWATCHES ? prev : [...prev, current]));
  };

  const removeSwatch = (index) => {
    setSwatches((prev) => prev.filter((_, idx) => idx !== index));
  };

  const clearSwatches = () => setSwatches([]);

  const handleCopy = (label, text) => {
    copyToClipboard(text);
    setCopied(label);
    setTimeout(() => setCopied(''), 1300);
  };

  return (
    <div className="app additive-lab">
      <header className="hero">
        <h1>Additive Light Lab</h1>
        <p>
          Explore advanced additive mixing with photon-stage visuals, chromaticity trajectory, and an intentionally
          non-solvable formula presentation.
        </p>
        <div className="chips">
          <span className="chip">Spectral additive model</span>
          <span className="chip">Hidden calibration constants</span>
          <span className="chip">Student-safe formula theater</span>
        </div>
        <div className="hero-actions">
          <a className="secondary" href="/">Back to Paint Studio</a>
          <a className="secondary" href="/subtractive-math.html">Open Subtractive Math</a>
        </div>
      </header>

      <section
        className="panel"
        style={{
          '--accent': 'var(--accent-add)',
          '--current': rgbToCss(current),
          '--mix': rgbToCss(mix.rgb),
          '--slider-color': rgbToCss(currentFull),
        }}
      >
        <div className="panel-header">
          <div>
            <h2>Beam Mixer</h2>
            <p>Choose beam colors, add them to the stage, and inspect transformed additive output.</p>
          </div>
          <span className="panel-tag">additive</span>
        </div>

        <div className="panel-main">
          <ColorWheel
            size={260}
            hue={hue}
            saturation={saturation}
            value={value}
            onPick={handlePick}
            accent="var(--accent-add)"
          />

          <div className="controls">
            <div className="current-swatch">
              <div className="preview" />
              <div className="readout">
                <code>{currentHex}</code>
                <button className="copy-button" type="button" onClick={() => handleCopy('current', currentHex)}>
                  {copied === 'current' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="range">
              <label htmlFor="beam-intensity">Beam Intensity</label>
              <input
                id="beam-intensity"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={value}
                onChange={(event) => setValue(Number(event.target.value))}
              />
            </div>

            <div className="range">
              <label htmlFor="view-exposure">View Exposure</label>
              <input
                id="view-exposure"
                type="range"
                min="0.4"
                max="2.2"
                step="0.01"
                value={exposure}
                onChange={(event) => setExposure(Number(event.target.value))}
              />
            </div>

            <div className="range">
              <label htmlFor="view-shoulder">Curve Shoulder</label>
              <input
                id="view-shoulder"
                type="range"
                min="0.65"
                max="1.35"
                step="0.01"
                value={shoulder}
                onChange={(event) => setShoulder(Number(event.target.value))}
              />
            </div>

            <div className="actions">
              <button className="primary" type="button" onClick={addSwatch} disabled={swatches.length >= MAX_SWATCHES}>
                Add beam
              </button>
              <button className="secondary" type="button" onClick={clearSwatches} disabled={!swatches.length}>
                Clear
              </button>
            </div>

            <div className="swatches">
              {swatches.length ? (
                swatches.map((color, index) => (
                  <div
                    key={`${color.r}-${color.g}-${color.b}-${index}`}
                    className="swatch"
                    style={{ background: rgbToCss(color) }}
                  >
                    <button type="button" onClick={() => removeSwatch(index)} aria-label="Remove swatch">
                      x
                    </button>
                  </div>
                ))
              ) : (
                <span className="mix-note">No beams yet. Add up to {MAX_SWATCHES} swatches.</span>
              )}
            </div>
          </div>
        </div>

        <div className="mix-result">
          <div className="preview" />
          <div className="mix-meta">
            <code>{mixHex}</code>
            <button className="copy-button" type="button" onClick={() => handleCopy('mix', mixHex)}>
              {copied === 'mix' ? 'Copied' : 'Copy mix'}
            </button>
          </div>
          <div className="mix-note">
            Output reflects additive radiance with an internal viewing transform to avoid immediate clip-to-white.
          </div>
        </div>
      </section>

      <section className="viz-grid">
        <section className="panel" style={{ '--accent': 'var(--accent-add)' }}>
          <div className="panel-header">
            <div>
              <h2>Photon Stage</h2>
              <p>Beams accumulate with additive light blending; center glow is the current mix.</p>
            </div>
            <span className="panel-tag">visual</span>
          </div>
          <PhotonStage swatches={swatches} mixRgb={mix.rgb} />
        </section>

        <ChromaticityPlot swatches={swatches} mixRgb={mix.rgb} />
        <EnergyBars radiance={mix.radiance} mapped={mix.mapped} />
      </section>

      <FormulaTheater />
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AdditiveLab />
  </React.StrictMode>
);
