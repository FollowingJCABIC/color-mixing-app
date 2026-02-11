import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';
import './sound-lab.css';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const MAX_PALETTE = 8;

const createId = () =>
  (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

const hexToRgb = (hex) => {
  const sanitized = hex.replace('#', '').trim();
  const value = sanitized.length === 3
    ? sanitized
        .split('')
        .map((char) => char + char)
        .join('')
    : sanitized;
  const int = Number.parseInt(value, 16);
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255,
  };
};

const rgbToHsl = ({ r, g, b }) => {
  const rNorm = r / 255;
  const gNorm = g / 255;
  const bNorm = b / 255;
  const max = Math.max(rNorm, gNorm, bNorm);
  const min = Math.min(rNorm, gNorm, bNorm);
  const delta = max - min;

  let hue = 0;
  if (delta !== 0) {
    if (max === rNorm) {
      hue = ((gNorm - bNorm) / delta) % 6;
    } else if (max === gNorm) {
      hue = (bNorm - rNorm) / delta + 2;
    } else {
      hue = (rNorm - gNorm) / delta + 4;
    }
  }
  hue = Math.round(hue * 60);
  if (hue < 0) hue += 360;

  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));

  return { h: hue, s: saturation, l: lightness };
};

const averageRgb = (items, fallback) => {
  if (!items.length) return fallback;
  const totals = items.reduce(
    (acc, item) => ({
      r: acc.r + item.rgb.r,
      g: acc.g + item.rgb.g,
      b: acc.b + item.rgb.b,
    }),
    { r: 0, g: 0, b: 0 }
  );
  const count = items.length;
  return {
    r: Math.round(totals.r / count),
    g: Math.round(totals.g / count),
    b: Math.round(totals.b / count),
  };
};

let audioSingleton = null;

const createAudio = () => {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return { ctx, master };
};

const useAudio = () => {
  const audioRef = useRef(null);
  const [ready, setReady] = useState(false);

  const ensure = async () => {
    if (!audioSingleton) {
      audioSingleton = createAudio();
    }
    audioRef.current = audioSingleton;
    if (audioRef.current.ctx.state !== 'running') {
      await audioRef.current.ctx.resume();
    }
    setReady(true);
    return audioRef.current;
  };

  return { audioRef, ensure, ready };
};

const usePulseCanvas = ({ pulseColor, intensity, variant, active }) => {
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const pulsesRef = useRef([]);
  const rafRef = useRef(null);
  const renderRef = useRef(null);

  const drawFrame = () => {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !ctx) return;

    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(8, 10, 12, 0.4)';
    ctx.fillRect(0, 0, width, height);

    const pulses = pulsesRef.current;
    const now = performance.now();
    pulses.forEach((pulse) => {
      const age = (now - pulse.started) / 1000;
      const alpha = clamp(1 - age / pulse.life, 0, 1);
      const radius = pulse.base + age * pulse.speed;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(${pulse.color.r}, ${pulse.color.g}, ${pulse.color.b}, ${alpha})`;
      ctx.lineWidth = pulse.width;
      ctx.arc(pulse.x, pulse.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    });
    pulsesRef.current = pulses.filter((pulse) => (now - pulse.started) / 1000 < pulse.life);

    if (variant === 'ambient' && active) {
      ctx.beginPath();
      ctx.strokeStyle = `rgba(${pulseColor.r}, ${pulseColor.g}, ${pulseColor.b}, 0.35)`;
      ctx.lineWidth = 2 * window.devicePixelRatio;
      ctx.arc(width * 0.5, height * 0.5, 48 * window.devicePixelRatio, 0, Math.PI * 2);
      ctx.stroke();
    }

    const shouldContinue = active || pulsesRef.current.length > 0;
    if (shouldContinue) {
      rafRef.current = requestAnimationFrame(renderRef.current);
    } else {
      rafRef.current = null;
    }
  };

  const startLoop = () => {
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(renderRef.current);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    ctxRef.current = canvas.getContext('2d');
    renderRef.current = drawFrame;

    const resize = () => {
      const { width } = canvas.getBoundingClientRect();
      const pixelRatio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(width * pixelRatio));
      canvas.height = Math.max(1, Math.floor(220 * pixelRatio));
      canvas.style.height = '220px';
      canvas.style.width = `${width}px`;
      drawFrame();
    };

    resize();
    window.addEventListener('resize', resize);

    if (active) {
      startLoop();
    } else {
      drawFrame();
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [pulseColor, variant, active, intensity]);

  const emitPulse = (options) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { width, height } = canvas;
    const baseX = width * 0.5;
    const baseY = height * 0.5;

    const isMulti = variant === 'multi';
    const x = isMulti ? width * (0.2 + Math.random() * 0.6) : baseX;
    const y = isMulti ? height * (0.25 + Math.random() * 0.5) : baseY;

    const speed = 120 + intensity * 220;
    const life = 0.9 + intensity * 0.9;

    pulsesRef.current.push({
      started: performance.now(),
      x,
      y,
      base: 10 * window.devicePixelRatio,
      speed: speed * window.devicePixelRatio,
      width: (2 + intensity * 3) * window.devicePixelRatio,
      life,
      color: options.color,
    });

    startLoop();
  };

  return { canvasRef, emitPulse };
};

const SoundCard = ({
  title,
  subtitle,
  variant,
  palette,
  mixColor,
  mixHue,
  intensity,
  timbre,
  stopKey,
}) => {
  const [enabled, setEnabled] = useState(false);
  const [running, setRunning] = useState(false);
  const intervalRef = useRef(null);
  const pulseIndexRef = useRef(0);
  const { audioRef, ensure, ready } = useAudio();
  const { canvasRef, emitPulse } = usePulseCanvas({
    pulseColor: mixColor,
    intensity,
    variant,
    active: enabled,
  });

  useEffect(() => {
    if (!enabled || variant === 'ambient') return undefined;
    if (!running) return undefined;

    const interval = 520 - intensity * 260;
    intervalRef.current = window.setInterval(() => {
      triggerPulse();
    }, clamp(interval, 160, 520));

    return () => {
      window.clearInterval(intervalRef.current);
    };
  }, [enabled, running, intensity]);

  const playPing = (audio, freq) => {
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(audio.master);

    const now = audio.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.25 * intensity, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24 + intensity * 0.2);

    osc.start(now);
    osc.stop(now + 0.3 + intensity * 0.25);
  };

  const startAmbient = (audio, freq) => {
    const existing = audioRef.current?.ambient;
    if (existing) {
      const now = audio.ctx.currentTime;
      existing.osc.frequency.setTargetAtTime(freq, now, 0.05);
      existing.filter.frequency.setTargetAtTime(600 + timbre * 2200, now, 0.2);
      existing.gain.gain.setTargetAtTime(0.18 * intensity + 0.04, now, 0.3);
      return;
    }
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    const filter = audio.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.value = freq;
    filter.type = 'lowpass';
    filter.frequency.value = 600 + timbre * 2200;
    gain.gain.value = 0.0001;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);

    const now = audio.ctx.currentTime;
    gain.gain.setTargetAtTime(0.18 * intensity + 0.04, now, 0.4);
    osc.start(now);

    audioRef.current.ambient = { osc, gain, filter };
  };

  const stopAmbient = () => {
    const ambient = audioRef.current?.ambient;
    if (!ambient) return;
    const now = audioRef.current.ctx.currentTime;
    ambient.gain.gain.setTargetAtTime(0.0001, now, 0.2);
    ambient.osc.stop(now + 0.6);
    audioRef.current.ambient = null;
  };

  const nextPulseColor = () => {
    const list = palette.length ? palette : [{ rgb: mixColor, hsl: { h: mixHue } }];
    const index = pulseIndexRef.current % list.length;
    pulseIndexRef.current += 1;
    return list[index];
  };

  const triggerPulse = async () => {
    const audio = await ensure();
    if (!enabled) {
      setEnabled(true);
    }
    const next = nextPulseColor();
    const freq = 160 + next.hsl.h * 2.1;
    emitPulse({ color: next.rgb });
    if (variant === 'ambient') {
      startAmbient(audio, 160 + mixHue * 2.1);
      return;
    }
    playPing(audio, freq);
  };

  useEffect(() => {
    if (!enabled || variant !== 'ambient') return;
    if (!audioRef.current) return;
    startAmbient(audioRef.current, 160 + mixHue * 2.1);
  }, [enabled, variant, mixHue, timbre, intensity]);

  const toggleEnabled = async () => {
    if (!enabled) {
      await ensure();
      setEnabled(true);
      if (variant === 'ambient') {
        startAmbient(audioRef.current, 160 + mixHue * 2.1);
      }
    } else {
      setEnabled(false);
      setRunning(false);
      stopAmbient();
    }
  };

  const toggleRhythm = async () => {
    await ensure();
    if (!enabled) {
      setEnabled(true);
    }
    setRunning((prev) => !prev);
  };

  useEffect(() => {
    if (stopKey === 0) return;
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setRunning(false);
    if (enabled) {
      setEnabled(false);
      stopAmbient();
    }
  }, [stopKey]);

  return (
    <div className="sound-card">
      <div className="sound-card-header">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <span className="panel-tag">{variant}</span>
      </div>
      <canvas ref={canvasRef} className="sound-canvas" />
      <div className="sound-controls">
        <button className="primary" type="button" onClick={toggleEnabled}>
          {enabled ? 'Stop Audio' : 'Enable Audio'}
        </button>
        <button className="secondary" type="button" onClick={triggerPulse}>
          Trigger Pulse
        </button>
        {variant !== 'ambient' && (
          <button className="secondary" type="button" onClick={toggleRhythm}>
            {running ? 'Stop Rhythm' : 'Start Rhythm'}
          </button>
        )}
      </div>
    </div>
  );
};

const ControlBar = ({
  color,
  onColorChange,
  onAddColor,
  palette,
  onSelectColor,
  onRemoveColor,
  intensity,
  onIntensityChange,
  timbre,
  onTimbreChange,
  onStopAll,
}) => (
  <div className="sound-controls-bar">
    <div>
      <label htmlFor="sound-color">Pulse Color</label>
      <div className="color-row">
        <input id="sound-color" type="color" value={color} onChange={(event) => onColorChange(event.target.value)} />
        <button className="secondary" type="button" onClick={onAddColor} disabled={palette.length >= MAX_PALETTE}>
          Add to palette
        </button>
      </div>
    </div>
    <div>
      <label htmlFor="sound-intensity">Intensity</label>
      <input
        id="sound-intensity"
        type="range"
        min="0.2"
        max="1"
        step="0.01"
        value={intensity}
        onChange={(event) => onIntensityChange(Number(event.target.value))}
      />
    </div>
    <div>
      <label htmlFor="sound-saturation">Timbre (Saturation)</label>
      <input
        id="sound-saturation"
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={timbre}
        onChange={(event) => onTimbreChange(Number(event.target.value))}
      />
    </div>
    <div className="palette-row">
      <span className="palette-label">Palette</span>
      <div className="palette-list">
        {palette.length ? (
          palette.map((item) => (
            <div key={item.id} className="palette-item">
              <button
                type="button"
                className="palette-swatch"
                style={{ background: item.hex }}
                onClick={() => onSelectColor(item.hex)}
                aria-label={`Select ${item.hex}`}
              />
              <button
                type="button"
                className="palette-remove"
                onClick={() => onRemoveColor(item.id)}
                aria-label={`Remove ${item.hex}`}
              >
                x
              </button>
            </div>
          ))
        ) : (
          <span className="mix-note">Add a few colors to hear layered pulses.</span>
        )}
      </div>
      <div className="palette-actions">
        <button className="secondary" type="button" onClick={onStopAll}>
          Stop All Audio
        </button>
      </div>
    </div>
  </div>
);

const SoundLab = () => {
  const [color, setColor] = useState('#FF6B4A');
  const [palette, setPalette] = useState([{ id: createId(), hex: '#FF6B4A' }]);
  const [intensity, setIntensity] = useState(0.72);
  const [timbre, setTimbre] = useState(0.82);
  const [stopKey, setStopKey] = useState(0);

  const paletteItems = useMemo(
    () =>
      palette.map((item) => {
        const rgb = hexToRgb(item.hex);
        return { id: item.id, hex: item.hex, rgb, hsl: rgbToHsl(rgb) };
      }),
    [palette]
  );

  const fallbackRgb = useMemo(() => hexToRgb(color), [color]);
  const mixRgb = useMemo(() => averageRgb(paletteItems, fallbackRgb), [paletteItems, fallbackRgb]);
  const mixHsl = useMemo(() => rgbToHsl(mixRgb), [mixRgb]);

  const handleAddColor = () => {
    setPalette((prev) => {
      if (prev.length >= MAX_PALETTE) return prev;
      return [...prev, { id: createId(), hex: color }];
    });
  };

  const handleRemoveColor = (id) => {
    setPalette((prev) => prev.filter((item) => item.id !== id));
  };

  const handleStopAll = () => {
    setStopKey((prev) => prev + 1);
  };

  return (
    <div className="app sound-lab">
      <header className="hero">
        <h1>Sound Lab</h1>
        <p>
          Compare three light-to-sound interpretations side by side. Add multiple colors to the palette and hear
          each pulse cycle through them. Audio unlocks on the first click.
        </p>
        <div className="chips">
          <span className="chip">Ambient single source</span>
          <span className="chip">Rhythmic single source</span>
          <span className="chip">Rhythmic multi source</span>
        </div>
        <div className="hero-actions">
          <a className="secondary" href="/">Back to Color Studio</a>
        </div>
      </header>

      <ControlBar
        color={color}
        onColorChange={setColor}
        onAddColor={handleAddColor}
        palette={palette}
        onSelectColor={setColor}
        onRemoveColor={handleRemoveColor}
        intensity={intensity}
        onIntensityChange={setIntensity}
        timbre={timbre}
        onTimbreChange={setTimbre}
        onStopAll={handleStopAll}
      />

      <main className="sound-grid">
        <SoundCard
          title="Ambient + Single Source"
          subtitle="Continuous pad tone with a single glowing origin."
          variant="ambient"
          palette={paletteItems}
          mixColor={mixRgb}
          mixHue={mixHsl.h}
          intensity={intensity}
          timbre={timbre}
          stopKey={stopKey}
        />
        <SoundCard
          title="Rhythmic + Single Source"
          subtitle="A pulsing metronome of light with centered ripples."
          variant="rhythmic"
          palette={paletteItems}
          mixColor={mixRgb}
          mixHue={mixHsl.h}
          intensity={intensity}
          timbre={timbre}
          stopKey={stopKey}
        />
        <SoundCard
          title="Rhythmic + Multi Source"
          subtitle="Staggered pulses from multiple light points."
          variant="multi"
          palette={paletteItems}
          mixColor={mixRgb}
          mixHue={mixHsl.h}
          intensity={intensity}
          timbre={timbre}
          stopKey={stopKey}
        />
      </main>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <SoundLab />
  </React.StrictMode>
);
