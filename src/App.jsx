import { useMemo, useState } from 'react';
import ColorWheel from './ColorWheel.jsx';
import { hsvToRgb, rgbToHex, rgbToCss, rgbToRyb, rybToRgb, clamp01 } from './color.js';

const MAX_SWATCHES = 6;
const RYB_BLEND_POWER = 2;
const RYB_DARKEN_STEP = 0.94;
const PURE_WHITE = { r: 255, g: 255, b: 255 };

const clamp255 = (value) => Math.max(0, Math.min(255, Math.round(value)));
const toUnit = (value) => value / 255;
const fromUnit = (value) => clamp255(value * 255);

const srgbChannelToLinear = (channel) => {
  const value = channel / 255;
  if (value <= 0.04045) return value / 12.92;
  return Math.pow((value + 0.055) / 1.055, 2.4);
};

const linearChannelToSrgb = (value) => {
  const clamped = clamp01(value);
  if (clamped <= 0.0031308) return clamped * 12.92;
  return 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
};

const rgbToLinear = (rgb) => ({
  r: srgbChannelToLinear(rgb.r),
  g: srgbChannelToLinear(rgb.g),
  b: srgbChannelToLinear(rgb.b),
});

const linearToRgb = (linear) => ({
  r: clamp255(linearChannelToSrgb(linear.r) * 255),
  g: clamp255(linearChannelToSrgb(linear.g) * 255),
  b: clamp255(linearChannelToSrgb(linear.b) * 255),
});

const chromaFromRgb = (rgb) => {
  const maxChannel = Math.max(rgb.r, rgb.g, rgb.b);
  const minChannel = Math.min(rgb.r, rgb.g, rgb.b);
  return (maxChannel - minChannel) / 255;
};

const mixSubtractiveOptical = (colors) => {
  if (!colors.length) return { r: 255, g: 255, b: 255 };

  let sumWeight = 0;
  let whiteLoad = 0;
  let chromaLoad = 0;
  const absorbance = { r: 0, g: 0, b: 0 };
  const linearAverage = { r: 0, g: 0, b: 0 };

  colors.forEach((color) => {
    const chroma = chromaFromRgb(color);
    const weight = 0.7 + chroma * 0.6;
    const linear = rgbToLinear(color);

    absorbance.r += -Math.log(Math.max(0.01, linear.r)) * weight;
    absorbance.g += -Math.log(Math.max(0.01, linear.g)) * weight;
    absorbance.b += -Math.log(Math.max(0.01, linear.b)) * weight;

    linearAverage.r += linear.r;
    linearAverage.g += linear.g;
    linearAverage.b += linear.b;

    sumWeight += weight;
    whiteLoad += Math.min(color.r, color.g, color.b) / 255;
    chromaLoad += chroma;
  });

  const odMixed = {
    r: Math.exp(-absorbance.r / sumWeight),
    g: Math.exp(-absorbance.g / sumWeight),
    b: Math.exp(-absorbance.b / sumWeight),
  };

  const avgLinear = {
    r: linearAverage.r / colors.length,
    g: linearAverage.g / colors.length,
    b: linearAverage.b / colors.length,
  };

  const scatteringBlend = clamp01((whiteLoad / colors.length) * 0.85 + (1 - chromaLoad / colors.length) * 0.15);
  const mixedLinear = {
    r: odMixed.r * (1 - scatteringBlend) + avgLinear.r * scatteringBlend,
    g: odMixed.g * (1 - scatteringBlend) + avgLinear.g * scatteringBlend,
    b: odMixed.b * (1 - scatteringBlend) + avgLinear.b * scatteringBlend,
  };

  return linearToRgb(mixedLinear);
};

const mixSubtractiveRyb = (colors) => {
  if (!colors.length) return { r: 255, g: 255, b: 255 };
  const totals = colors.reduce(
    (acc, color) => {
      const ryb = rgbToRyb(color);
      const chroma = chromaFromRgb(color);
      return {
        r: acc.r + Math.pow(toUnit(ryb.r), RYB_BLEND_POWER),
        y: acc.y + Math.pow(toUnit(ryb.y), RYB_BLEND_POWER),
        b: acc.b + Math.pow(toUnit(ryb.b), RYB_BLEND_POWER),
        pigmentLoad: acc.pigmentLoad + chroma,
      };
    },
    { r: 0, y: 0, b: 0, pigmentLoad: 0 }
  );
  const count = colors.length;
  const darken = Math.pow(RYB_DARKEN_STEP, Math.max(0, totals.pigmentLoad - 1));
  const blended = {
    r: fromUnit(Math.pow(totals.r / count, 1 / RYB_BLEND_POWER) * darken),
    y: fromUnit(Math.pow(totals.y / count, 1 / RYB_BLEND_POWER) * darken),
    b: fromUnit(Math.pow(totals.b / count, 1 / RYB_BLEND_POWER) * darken),
  };

  return rybToRgb(blended);
};

const mixSubtractiveHybrid = (colors) => {
  if (!colors.length) return { r: 255, g: 255, b: 255 };
  const optical = mixSubtractiveOptical(colors);
  const ryb = mixSubtractiveRyb(colors);

  const chromaAvg = colors.reduce((sum, color) => sum + chromaFromRgb(color), 0) / colors.length;
  const whiteAvg = colors.reduce((sum, color) => sum + Math.min(color.r, color.g, color.b) / 255, 0) / colors.length;
  const rybWeight = clamp01((0.35 + chromaAvg * 0.45) * (1 - whiteAvg * 0.6));

  return {
    r: clamp255(optical.r * (1 - rybWeight) + ryb.r * rybWeight),
    g: clamp255(optical.g * (1 - rybWeight) + ryb.g * rybWeight),
    b: clamp255(optical.b * (1 - rybWeight) + ryb.b * rybWeight),
  };
};

const QA_COLORS = {
  red: { r: 255, g: 0, b: 0 },
  blue: { r: 0, g: 0, b: 255 },
  cyan: { r: 0, g: 255, b: 255 },
  magenta: { r: 255, g: 0, b: 255 },
  yellow: { r: 255, g: 255, b: 0 },
  white: { r: 255, g: 255, b: 255 },
};

const VALIDATION_SPECS = [
  {
    model: 'Optical Density',
    mixer: mixSubtractiveOptical,
    cases: [
      {
        name: 'Cyan + Yellow',
        swatches: ['cyan', 'yellow'],
        expectation: 'Green-leaning (g highest)',
        assert: (actual) => actual.g > actual.r && actual.g > actual.b,
      },
      {
        name: 'Magenta + Yellow',
        swatches: ['magenta', 'yellow'],
        expectation: 'Red/orange-leaning (r highest)',
        assert: (actual) => actual.r > actual.g && actual.r > actual.b,
      },
      {
        name: 'Cyan + Magenta',
        swatches: ['cyan', 'magenta'],
        expectation: 'Blue-leaning (b highest)',
        assert: (actual) => actual.b > actual.r && actual.b > actual.g,
      },
      {
        name: 'Red + White + White + White',
        swatches: ['red', 'white', 'white', 'white'],
        expectation: 'Light pink tint',
        assert: (actual) => actual.r > actual.g && actual.g >= 170 && actual.b >= 170,
      },
    ],
  },
  {
    model: 'RYB Pigment',
    mixer: mixSubtractiveRyb,
    cases: [
      {
        name: 'Red + Yellow',
        swatches: ['red', 'yellow'],
        expectation: 'Orange-like (r > g > b)',
        assert: (actual) => actual.r > actual.g && actual.g > actual.b,
      },
      {
        name: 'Yellow + Blue',
        swatches: ['yellow', 'blue'],
        expectation: 'Green-like (g highest)',
        assert: (actual) => actual.g > actual.r && actual.g > actual.b,
      },
      {
        name: 'Red + Blue',
        swatches: ['red', 'blue'],
        expectation: 'Violet-like (r,b > g)',
        assert: (actual) => actual.r > actual.g && actual.b > actual.g,
      },
      {
        name: 'Red + White + White + White',
        swatches: ['red', 'white', 'white', 'white'],
        expectation: 'Very light warm tint',
        assert: (actual) => actual.r >= 240 && actual.g >= 190 && actual.b >= 190,
      },
    ],
  },
  {
    model: 'Studio Hybrid',
    mixer: mixSubtractiveHybrid,
    cases: [
      {
        name: 'Red + Yellow',
        swatches: ['red', 'yellow'],
        expectation: 'Orange-like',
        assert: (actual) => actual.r > actual.g && actual.g > actual.b,
      },
      {
        name: 'Yellow + Blue',
        swatches: ['yellow', 'blue'],
        expectation: 'Green-like',
        assert: (actual) => actual.g > actual.r && actual.g > actual.b,
      },
      {
        name: 'Cyan + Magenta + Yellow',
        swatches: ['cyan', 'magenta', 'yellow'],
        expectation: 'Darker neutral',
        assert: (actual) => Math.max(actual.r, actual.g, actual.b) <= 175,
      },
      {
        name: 'Red + White + White',
        swatches: ['red', 'white', 'white'],
        expectation: 'Stable tinting behavior',
        assert: (actual) => actual.r > actual.g && actual.g >= 150,
      },
    ],
  },
];

const MODEL_META = {
  hybrid: {
    label: 'Studio Hybrid',
    note: 'Blends optical-density and RYB responses for painterly hue shifts with cleaner tints.',
    source: 'Studio Hybrid',
  },
  optical: {
    label: 'Optical Density',
    note: 'Uses linear RGB absorbance and scattering compensation for physically grounded subtractive behavior.',
    source: 'Optical Density',
  },
  ryb: {
    label: 'RYB Pigment',
    note: 'Artist-oriented RYB mixing with chroma-aware darkening for traditional paint-wheel behavior.',
    source: 'RYB Pigment',
  },
};

const copyToClipboard = (text) => {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text);
  }
};

const createId = () =>
  (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

const getLuminance = ({ r, g, b }) => {
  const toLinear = (value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  };
  const rLin = toLinear(r);
  const gLin = toLinear(g);
  const bLin = toLinear(b);
  return 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
};

const getReadableInk = (rgb) => (getLuminance(rgb) > 0.52 ? '#111111' : '#f8f5e9');

const downloadFile = (filename, data, type) => {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

const encodeUtf16be = (text) => {
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    bytes.push((code >> 8) & 0xff, code & 0xff);
  }
  return bytes;
};

const pushUint16 = (bytes, value) => {
  bytes.push((value >> 8) & 0xff, value & 0xff);
};

const pushUint32 = (bytes, value) => {
  bytes.push((value >> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff);
};

const pushFloat32 = (bytes, value) => {
  const buffer = new ArrayBuffer(4);
  const view = new DataView(buffer);
  view.setFloat32(0, value, false);
  bytes.push(...new Uint8Array(buffer));
};

const buildAse = (palette) => {
  const bytes = [];
  bytes.push(0x41, 0x53, 0x45, 0x46);
  pushUint16(bytes, 1);
  pushUint16(bytes, 0);
  pushUint32(bytes, palette.length);

  palette.forEach((entry) => {
    const name = entry.name || 'Swatch';
    const nameBytes = encodeUtf16be(name);
    const nameLength = nameBytes.length / 2 + 1;
    const blockBytes = [];

    pushUint16(blockBytes, nameLength);
    blockBytes.push(...nameBytes, 0x00, 0x00);
    blockBytes.push(0x52, 0x47, 0x42, 0x20);
    pushFloat32(blockBytes, entry.rgb.r / 255);
    pushFloat32(blockBytes, entry.rgb.g / 255);
    pushFloat32(blockBytes, entry.rgb.b / 255);
    pushUint16(blockBytes, 0x0000);

    pushUint16(bytes, 0x0001);
    pushUint32(bytes, blockBytes.length);
    bytes.push(...blockBytes);
  });

  return new Uint8Array(bytes);
};

const escapeXml = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

const buildSvg = (palette) => {
  const columns = Math.min(6, Math.max(1, palette.length));
  const swatchSize = 120;
  const gap = 16;
  const labelHeight = 30;
  const rows = Math.max(1, Math.ceil(palette.length / columns));
  const width = columns * swatchSize + (columns + 1) * gap;
  const height = rows * (swatchSize + labelHeight) + (rows + 1) * gap;

  let svg = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  svg += `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;
  svg += `<rect width="100%" height="100%" fill="#0b0e10" />`;

  palette.forEach((entry, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = gap + col * (swatchSize + gap);
    const y = gap + row * (swatchSize + labelHeight + gap);
    const hex = rgbToHex(entry.rgb);
    const ink = getReadableInk(entry.rgb);

    svg += `<rect x="${x}" y="${y}" width="${swatchSize}" height="${swatchSize}" rx="18" fill="${hex}" />`;
    svg += `<text x="${x + swatchSize / 2}" y="${y + swatchSize / 2}" fill="${ink}" font-family="'Space Grotesk', sans-serif" font-size="14" text-anchor="middle" dominant-baseline="middle">${escapeXml(
      entry.name
    )}</text>`;
    svg += `<text x="${x + swatchSize / 2}" y="${y + swatchSize + 20}" fill="#f8f5e9" font-family="'Space Grotesk', sans-serif" font-size="12" text-anchor="middle">${hex}</text>`;
  });

  svg += '</svg>';
  return svg;
};

function MixPanel({ title, description, accent, initialHue, initialValue, onSaveMix }) {
  const [hue, setHue] = useState(initialHue);
  const [saturation, setSaturation] = useState(0.9);
  const [value, setValue] = useState(initialValue);
  const [swatches, setSwatches] = useState([]);
  const [copied, setCopied] = useState('');
  const [pigmentModel, setPigmentModel] = useState('hybrid');

  const current = useMemo(() => hsvToRgb(hue, saturation, value), [hue, saturation, value]);
  const currentFull = useMemo(() => hsvToRgb(hue, saturation, 1), [hue, saturation]);

  const mix = useMemo(() => {
    if (pigmentModel === 'optical') return mixSubtractiveOptical(swatches);
    if (pigmentModel === 'ryb') return mixSubtractiveRyb(swatches);
    return mixSubtractiveHybrid(swatches);
  }, [pigmentModel, swatches]);

  const currentHex = rgbToHex(current);
  const mixHex = rgbToHex(mix);
  const currentRyb = useMemo(() => rgbToRyb(current), [current]);
  const mixRyb = useMemo(() => rgbToRyb(mix), [mix]);

  const handlePick = ({ hue: nextHue, saturation: nextSat }) => {
    setHue(nextHue);
    setSaturation(nextSat);
  };

  const addSwatch = () => {
    setSwatches((prev) => (prev.length >= MAX_SWATCHES ? prev : [...prev, current]));
  };

  const addWhiteSwatch = () => {
    setSwatches((prev) => (prev.length >= MAX_SWATCHES ? prev : [...prev, PURE_WHITE]));
  };

  const removeSwatch = (index) => {
    setSwatches((prev) => prev.filter((_, idx) => idx !== index));
  };

  const clearSwatches = () => setSwatches([]);

  const handleCopy = (label, text) => {
    copyToClipboard(text);
    setCopied(label);
    setTimeout(() => setCopied(''), 1400);
  };

  const handleSave = () => {
    if (!onSaveMix || !swatches.length) return;
    onSaveMix({ color: mix, source: MODEL_META[pigmentModel].source });
  };

  return (
    <section
      className="panel"
      style={{
        '--accent': accent,
        '--current': rgbToCss(current),
        '--mix': rgbToCss(mix),
        '--slider-color': rgbToCss(currentFull),
      }}
    >
      <div className="panel-header">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <span className="panel-tag">subtractive</span>
      </div>

      <div className="panel-main with-guide">
        <aside className="wheel-guide">
          <h3>Wheel Navigation Guide</h3>
          <ul>
            <li>Move around the rim to shift hue family (warm to cool).</li>
            <li>Move toward center to desaturate and mute a color.</li>
            <li>Move outward to increase chroma and intensity.</li>
            <li>Find complements by moving 180 degrees across the wheel.</li>
            <li>Use complements in small amounts to neutralize oversaturated mixes.</li>
            <li>Add white for tints and controlled value lift.</li>
            <li>For natural shadows, lower strength and nudge toward a nearby complement.</li>
          </ul>
        </aside>

        <ColorWheel
          size={260}
          hue={hue}
          saturation={saturation}
          value={value}
          onPick={handlePick}
          accent={accent}
        />

        <div className="controls">
          <div className="current-swatch">
            <div className="preview" />
            <div className="readout">
              <code>{currentHex}</code>
              <button
                className="copy-button"
                type="button"
                onClick={() => handleCopy('current', currentHex)}
              >
                {copied === 'current' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="ryb-readout">
              <span>RYB</span>
              <code>
                {currentRyb.r} {currentRyb.y} {currentRyb.b}
              </code>
            </div>
          </div>

          <div className="model-toggle" role="group" aria-label="Pigment model">
            <button
              type="button"
              className={pigmentModel === 'hybrid' ? 'active' : ''}
              onClick={() => setPigmentModel('hybrid')}
            >
              Studio Hybrid
            </button>
            <button
              type="button"
              className={pigmentModel === 'optical' ? 'active' : ''}
              onClick={() => setPigmentModel('optical')}
            >
              Optical Density
            </button>
            <button
              type="button"
              className={pigmentModel === 'ryb' ? 'active' : ''}
              onClick={() => setPigmentModel('ryb')}
            >
              RYB Pigment
            </button>
          </div>

          <div className="range">
            <label htmlFor="subtractive-value">Pigment Strength</label>
            <input
              id="subtractive-value"
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={value}
              onChange={(event) => setValue(Number(event.target.value))}
            />
          </div>

          <div className="actions">
            <button
              className="primary"
              type="button"
              onClick={addSwatch}
              disabled={swatches.length >= MAX_SWATCHES}
            >
              Add pigment
            </button>
            <button
              className="secondary"
              type="button"
              onClick={addWhiteSwatch}
              disabled={swatches.length >= MAX_SWATCHES}
            >
              Add pure white
            </button>
            <button
              className="secondary"
              type="button"
              onClick={clearSwatches}
              disabled={!swatches.length}
            >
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
                  <button
                    type="button"
                    onClick={() => removeSwatch(index)}
                    aria-label="Remove swatch"
                  >
                    x
                  </button>
                </div>
              ))
            ) : (
              <span className="mix-note">No pigments yet. Add up to {MAX_SWATCHES} swatches.</span>
            )}
          </div>
        </div>
      </div>

      <div className="mix-result">
        <div className="preview" />
        <div className="mix-meta">
          <code>{mixHex}</code>
          <button
            className="copy-button"
            type="button"
            onClick={() => handleCopy('mix', mixHex)}
          >
            {copied === 'mix' ? 'Copied' : 'Copy mix'}
          </button>
        </div>
        <div className="ryb-readout">
          <span>RYB</span>
          <code>
            {mixRyb.r} {mixRyb.y} {mixRyb.b}
          </code>
        </div>
        <div className="mix-note">{MODEL_META[pigmentModel].note}</div>
        <div className="mix-actions">
          <button className="secondary" type="button" onClick={handleSave} disabled={!swatches.length}>
            Save mix to history
          </button>
        </div>
      </div>
    </section>
  );
}

export default function App() {
  const [history, setHistory] = useState([]);
  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);

  const validationSuites = useMemo(
    () =>
      VALIDATION_SPECS.map((suite) => {
        const rows = suite.cases.map((testCase) => {
          const inputs = testCase.swatches.map((name) => QA_COLORS[name]);
          const actual = suite.mixer(inputs);
          const actualHex = rgbToHex(actual);
          const passed = testCase.assert(actual, actualHex);
          return { ...testCase, actualHex, passed };
        });
        return { model: suite.model, rows };
      }),
    []
  );

  const validationSummary = useMemo(() => {
    const total = validationSuites.reduce((sum, suite) => sum + suite.rows.length, 0);
    const passed = validationSuites.reduce(
      (sum, suite) => sum + suite.rows.filter((row) => row.passed).length,
      0
    );
    return { total, passed };
  }, [validationSuites]);

  const handleSaveMix = ({ color, source }) => {
    setHistory((prev) => {
      const nextIndex = prev.length + 1;
      const name = `Mix ${String(nextIndex).padStart(2, '0')}`;
      return [...prev, { id: createId(), name, source, color }];
    });
  };

  const removeHistory = (id) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const clearHistory = () => setHistory([]);

  const handleDragStart = (event, index) => {
    event.dataTransfer?.setData('text/plain', '');
    setDragIndex(index);
  };

  const handleDragOver = (event, index) => {
    event.preventDefault();
    setOverIndex(index);
  };

  const handleDrop = (event, index) => {
    event.preventDefault();
    if (dragIndex === null || dragIndex === index) return;

    setHistory((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIndex, 1);
      next.splice(index, 0, moved);
      return next;
    });
    setDragIndex(null);
    setOverIndex(null);
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setOverIndex(null);
  };

  const paletteItems = useMemo(
    () =>
      history.map((item, index) => ({
        name: item.name || `Mix ${String(index + 1).padStart(2, '0')}`,
        rgb: item.color,
        source: item.source,
      })),
    [history]
  );

  const handleExportJson = () => {
    if (!paletteItems.length) return;
    const payload = {
      name: 'Color Studio Palette',
      exportedAt: new Date().toISOString(),
      colors: paletteItems.map((entry) => ({
        name: entry.name,
        source: entry.source,
        hex: rgbToHex(entry.rgb),
        rgb: entry.rgb,
      })),
    };
    downloadFile('color-studio-palette.json', JSON.stringify(payload, null, 2), 'application/json');
  };

  const handleExportAse = () => {
    if (!paletteItems.length) return;
    const ase = buildAse(paletteItems);
    downloadFile('color-studio-palette.ase', ase, 'application/octet-stream');
  };

  const handleExportSvg = () => {
    if (!paletteItems.length) return;
    const svg = buildSvg(paletteItems);
    downloadFile('color-studio-palette.svg', svg, 'image/svg+xml');
  };

  return (
    <div className="app">
      <header className="hero">
        <h1>Paint Mixing Studio</h1>
        <p>
          Build subtractive paint mixes with a color wheel and compare three pigment models: a hybrid studio model,
          optical density, and painterly RYB.
        </p>
        <div className="chips">
          <span className="chip">Subtractive core + additive lab</span>
          <span className="chip">Optical density model</span>
          <span className="chip">RYB and hybrid modes</span>
          <span className="chip">Subtractive math worksheets</span>
        </div>
        <div className="hero-actions">
          <a className="secondary" href="/additive-lab.html">Open Additive Lab</a>
          <a className="secondary" href="/subtractive-math.html">Open Subtractive Math</a>
          <a className="secondary" href="/paint-quiz.html">Open Paint Quiz</a>
          <a className="secondary" href="/sound-lab.html">Open Sound Lab</a>
        </div>
      </header>

      <main className="panels">
        <MixPanel
          title="Subtractive Pigment Lab"
          description="Blend inks and paints and compare how each subtractive model behaves for secondaries, tints, and neutrals."
          accent="var(--accent-sub)"
          initialHue={30}
          initialValue={0.78}
          onSaveMix={handleSaveMix}
        />
      </main>

      <section className="panel validation-panel" style={{ '--accent': 'var(--accent-sub)' }}>
        <details className="validation-dropdown">
          <summary className="validation-summary">
            <span className="validation-summary-text">
              <strong>Subtractive Validation Guide</strong>
              <small>Quick checks for expected pigment behavior across the three subtractive models.</small>
            </span>
            <span className="panel-tag">
              {validationSummary.passed}/{validationSummary.total} checks
            </span>
            <span className="validation-chevron" aria-hidden="true">v</span>
          </summary>

          <ol className="validation-steps">
            <li>Set swatches to high saturation and high pigment strength.</li>
            <li>Add the recipe colors below in the subtractive lab.</li>
            <li>Compare your result with expected hue direction and the status table.</li>
          </ol>

          <div className="validation-grid">
            {validationSuites.map((suite) => (
              <article key={suite.model} className="validation-suite">
                <h3>{suite.model}</h3>
                <table className="validation-table">
                  <thead>
                    <tr>
                      <th>Recipe</th>
                      <th>Expected</th>
                      <th>Actual</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suite.rows.map((row) => (
                      <tr key={`${suite.model}-${row.name}`}>
                        <td>{row.name}</td>
                        <td>{row.expectation}</td>
                        <td>
                          <code>{row.actualHex}</code>
                        </td>
                        <td>
                          <span className={row.passed ? 'status-pill pass' : 'status-pill fail'}>
                            {row.passed ? 'Pass' : 'Check'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </article>
            ))}
          </div>

          <p className="validation-note">
            These checks intentionally validate hue direction and tint behavior instead of exact hex values.
          </p>
        </details>
      </section>

      <section className="panel history-panel" style={{ '--accent': 'var(--accent-sub)' }}>
        <div className="panel-header">
          <div>
            <h2>Mix History</h2>
            <p>Save blends, drag to reorder your palette sequence, and export in multiple formats.</p>
          </div>
          <span className="panel-tag">palette</span>
        </div>

        {history.length ? (
          <div className="history-grid">
            {history.map((item, index) => (
              <div
                key={item.id}
                className={`history-item${dragIndex === index ? ' dragging' : ''}${
                  overIndex === index ? ' over' : ''
                }`}
                draggable
                onDragStart={(event) => handleDragStart(event, index)}
                onDragOver={(event) => handleDragOver(event, index)}
                onDrop={(event) => handleDrop(event, index)}
                onDragEnd={handleDragEnd}
              >
                <div className="history-swatch" style={{ background: rgbToCss(item.color) }} />
                <div className="history-meta">
                  <span className="history-name">{item.name}</span>
                  <span className="history-source">{item.source}</span>
                  <code>{rgbToHex(item.color)}</code>
                </div>
                <div className="history-actions">
                  <span className="drag-handle" title="Drag to reorder">::</span>
                  <button className="secondary" type="button" onClick={() => removeHistory(item.id)}>
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mix-note">No mixes saved yet. Use "Save mix to history" to start a palette.</div>
        )}

        <div className="export-bar">
          <div className="export-note">
            Export the current order as a palette. ASE works for Adobe apps, SVG is client-ready, JSON keeps metadata.
          </div>
          <div className="export-buttons">
            <button className="secondary" type="button" onClick={handleExportJson} disabled={!history.length}>
              Export JSON
            </button>
            <button className="secondary" type="button" onClick={handleExportAse} disabled={!history.length}>
              Export ASE
            </button>
            <button className="secondary" type="button" onClick={handleExportSvg} disabled={!history.length}>
              Export SVG
            </button>
            <button className="secondary" type="button" onClick={clearHistory} disabled={!history.length}>
              Clear history
            </button>
          </div>
        </div>
      </section>

      <footer className="footer">
        Tip: Start with Studio Hybrid for painting workflows, then compare Optical Density and RYB to decide what best fits your medium.
      </footer>
    </div>
  );
}
