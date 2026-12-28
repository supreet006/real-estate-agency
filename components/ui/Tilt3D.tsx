"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface Tilt3DProps {
  children: ReactNode;
  className?: string;
  /** Largest rotation in degrees. */
  max?: number;
  glare?: boolean;
  style?: CSSProperties;
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/**
 * Gives a card a smooth 3D tilt that follows the pointer. A soft glare follows too.
 * Turned off for people who prefer reduced motion.
 */
export function Tilt3D({ children, className, max = 5, glare = true, style }: Tilt3DProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pose, setPose] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  function onMove(event: React.MouseEvent<HTMLDivElement>) {
    if (prefersReducedMotion()) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    setPose({
      rx: Number(((0.5 - py) * 2 * max).toFixed(2)),
      ry: Number(((px - 0.5) * 2 * max).toFixed(2)),
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      active: true,
    });
  }

  function onLeave() {
    setPose({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  }

  return (
    <div
      ref={ref}
      className={cn("scene-3d", className)}
      style={style}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      <div
        className={cn("tilt-3d", pose.active && "is-active")}
        style={{
          transform: pose.active
            ? `perspective(1100px) rotateX(${pose.rx}deg) rotateY(${pose.ry}deg) translateZ(8px)`
            : "perspective(1100px) rotateX(0deg) rotateY(0deg)",
        }}
      >
        {children}
        {glare && (
          <span
            className="tilt-glare"
            aria-hidden="true"
            style={{
              background: `radial-gradient(circle at ${pose.gx}% ${pose.gy}%, rgba(255,255,255,${pose.active ? 0.4 : 0}), transparent 58%)`,
            }}
          />
        )}
      </div>
    </div>
  );
}
