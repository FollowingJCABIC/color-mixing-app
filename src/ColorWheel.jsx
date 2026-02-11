import { useEffect, useMemo, useRef } from 'react';
import { hsvToRgb } from './color.js';

const TAU = Math.PI * 2;

export default function ColorWheel({
  size = 280,
  hue,
  saturation,
  value,
  onPick,
  accent,
}) {
  const canvasRef = useRef(null);
  const draggingRef = useRef(false);
  const radius = size / 2;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imageData = ctx.createImageData(size, size);
    const data = imageData.data;

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = x - radius;
        const dy = y - radius;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const index = (y * size + x) * 4;

        if (dist > radius) {
          data[index + 3] = 0;
          continue;
        }

        const sat = dist / radius;
        let angle = Math.atan2(dy, dx);
        if (angle < 0) angle += TAU;
        const hueDeg = (angle / TAU) * 360;
        const { r, g, b } = hsvToRgb(hueDeg, sat, 1);

        data[index] = r;
        data[index + 1] = g;
        data[index + 2] = b;
        data[index + 3] = 255;
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }, [size, radius]);

  const indicator = useMemo(() => {
    const sat = typeof saturation === 'number' ? saturation : 0;
    const angle = ((hue || 0) / 360) * TAU;
    const dist = sat * radius;
    return {
      x: radius + Math.cos(angle) * dist,
      y: radius + Math.sin(angle) * dist,
    };
  }, [hue, saturation, radius]);

  const pickAtEvent = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const dx = x - radius;
    const dy = y - radius;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist > radius) return;

    const sat = dist / radius;
    let angle = Math.atan2(dy, dx);
    if (angle < 0) angle += TAU;
    const hueDeg = (angle / TAU) * 360;

    onPick({
      hue: hueDeg,
      saturation: sat,
      rgb: hsvToRgb(hueDeg, sat, value ?? 1),
    });
  };

  const handlePointerDown = (event) => {
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    pickAtEvent(event);
  };

  const handlePointerMove = (event) => {
    if (!draggingRef.current) return;
    pickAtEvent(event);
  };

  const handlePointerUp = (event) => {
    draggingRef.current = false;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <div className="wheel" style={{ '--accent': accent, width: size, height: size }}>
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        aria-label="Color wheel"
        role="presentation"
      />
      <div className="wheel-ring" />
      <div
        className="wheel-indicator"
        style={{ left: `${indicator.x}px`, top: `${indicator.y}px` }}
      />
    </div>
  );
}
