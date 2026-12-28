import { useEffect, useRef, useState } from 'react';

function supportsFinePointerHover() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return (
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export default function TiltCard({
  as: Tag = 'div',
  children,
  className = '',
  enterIndex = 0,
  maxTilt = 5.5,
  scale = 1.015,
  glare = true,
  disabled = false,
  animateEnter = true,
  style,
  onPointerMove,
  onPointerLeave,
  ...rest
}) {
  const ref = useRef(null);
  const frameRef = useRef(null);
  const [canTilt, setCanTilt] = useState(false);

  useEffect(() => {
    setCanTilt(supportsFinePointerHover());
  }, []);

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  const resetTilt = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
    el.style.setProperty('--tilt-scale', '1');
    el.style.setProperty('--glare-opacity', '0');
  };

  const handlePointerMove = (e) => {
    onPointerMove?.(e);
    if (!canTilt || disabled || !ref.current) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      const ry = (px - 0.5) * 2 * maxTilt;
      const rx = (0.5 - py) * 2 * maxTilt;
      el.style.setProperty('--tilt-rx', `${rx.toFixed(2)}deg`);
      el.style.setProperty('--tilt-ry', `${ry.toFixed(2)}deg`);
      el.style.setProperty('--tilt-scale', String(scale));
      if (glare) {
        el.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
        el.style.setProperty('--glare-opacity', '1');
      }
    });
  };

  const handlePointerLeave = (e) => {
    onPointerLeave?.(e);
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    resetTilt();
  };

  const enterDelayMs = Math.min(Math.max(0, Number(enterIndex) || 0), 10) * 55;

  return (
    <Tag
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      disabled={Tag === 'button' ? disabled : undefined}
      style={{
        '--enter-delay': `${enterDelayMs}ms`,
        ...style,
      }}
      className={`tilt-card ${glare && canTilt && !disabled ? 'tilt-card-glare' : ''} ${
        animateEnter ? 'card-entrance' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
}
