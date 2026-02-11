export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const clamp01 = (value) => clamp(value, 0, 1);
const clamp255 = (value) => clamp(Math.round(value), 0, 255);

export function hsvToRgb(h, s, v) {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp01(s);
  const val = clamp01(v);

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hue < 60) {
    r1 = c;
    g1 = x;
  } else if (hue < 120) {
    r1 = x;
    g1 = c;
  } else if (hue < 180) {
    g1 = c;
    b1 = x;
  } else if (hue < 240) {
    g1 = x;
    b1 = c;
  } else if (hue < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function rgbToHex({ r, g, b }) {
  const toHex = (value) => value.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToCss({ r, g, b }) {
  return `rgb(${r} ${g} ${b})`;
}

const toUnit = (value) => clamp01(value / 255);
const fromUnit = (value) => clamp255(value * 255);

// Approximate conversion based on artist-friendly RYB model.
export function rgbToRyb({ r, g, b }) {
  let R = toUnit(r);
  let G = toUnit(g);
  let B = toUnit(b);

  const w = Math.min(R, G, B);
  R -= w;
  G -= w;
  B -= w;

  const mg = Math.max(R, G, B);

  let Y = Math.min(R, G);
  R -= Y;
  G -= Y;

  if (B > 0 && G > 0) {
    B *= 0.5;
    G *= 0.5;
  }

  Y += G;
  B += G;

  const my = Math.max(R, Y, B);
  if (my > 0) {
    const n = mg / my;
    R *= n;
    Y *= n;
    B *= n;
  }

  R += w;
  Y += w;
  B += w;

  return { r: fromUnit(R), y: fromUnit(Y), b: fromUnit(B) };
}

// Approximate conversion from RYB back to RGB.
export function rybToRgb({ r, y, b }) {
  let R = toUnit(r);
  let Y = toUnit(y);
  let B = toUnit(b);

  const w = Math.min(R, Y, B);
  R -= w;
  Y -= w;
  B -= w;

  const mg = Math.max(R, Y, B);

  let G = Math.min(Y, B);
  Y -= G;
  B -= G;

  if (B > 0 && G > 0) {
    B *= 0.5;
    G *= 0.5;
  }

  R += Y;
  G += Y;

  const my = Math.max(R, G, B);
  if (my > 0) {
    const n = mg / my;
    R *= n;
    G *= n;
    B *= n;
  }

  R += w;
  G += w;
  B += w;

  return { r: fromUnit(R), g: fromUnit(G), b: fromUnit(B) };
}
