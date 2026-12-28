"use client";

import React, { useEffect, useRef } from "react";

// Icosahedron geometry (golden ratio vertices & 20 triangular faces)
const PHI = (1 + Math.sqrt(5)) / 2;
const RAW_VERTS: [number, number, number][] = [
  [-1, PHI, 0],
  [1, PHI, 0],
  [-1, -PHI, 0],
  [1, -PHI, 0],
  [0, -1, PHI],
  [0, 1, PHI],
  [0, -1, -PHI],
  [0, 1, -PHI],
  [PHI, 0, -1],
  [PHI, 0, 1],
  [-PHI, 0, -1],
  [-PHI, 0, 1],
];

// Normalize vertices to unit sphere with subtle rocky facet jitter
const JITTER = [1.0, 0.92, 1.04, 0.95, 1.06, 0.94, 1.02, 0.96, 1.03, 0.93, 1.01, 0.97];
const VERTS: [number, number, number][] = RAW_VERTS.map(([x, y, z], i) => {
  const len = Math.hypot(x, y, z);
  const s = JITTER[i] / len;
  return [x * s, y * s, z * s];
});

const FACES: [number, number, number][] = [
  [0, 11, 5],
  [0, 5, 1],
  [0, 1, 7],
  [0, 7, 10],
  [0, 10, 11],
  [1, 5, 9],
  [5, 11, 4],
  [11, 10, 2],
  [10, 7, 6],
  [7, 1, 8],
  [3, 9, 4],
  [3, 4, 2],
  [3, 2, 6],
  [3, 6, 8],
  [3, 8, 9],
  [4, 9, 5],
  [2, 4, 11],
  [6, 2, 10],
  [8, 6, 7],
  [9, 8, 1],
];

export function ObsidianPolyhedron({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let rotX = 0.35;
    let rotY = 0;
    let targetTiltX = 0;
    let targetTiltY = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e: PointerEvent) => {
      const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5;
      targetTiltY = nx * 0.55;
      targetTiltX = ny * 0.45;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const lightDir: [number, number, number] = [0.55, -0.6, 0.58];
    const lightLen = Math.hypot(...lightDir);
    const lx = lightDir[0] / lightLen;
    const ly = lightDir[1] / lightLen;
    const lz = lightDir[2] / lightLen;

    let curTiltX = 0;
    let curTiltY = 0;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      ctx.clearRect(0, 0, w, h);

      const cs = getComputedStyle(document.documentElement);
      const accent = cs.getPropertyValue("--accent").trim() || "#b7a1ff";
      const isPaper = document.documentElement.getAttribute("data-theme") === "paper";
      const isLime = document.documentElement.getAttribute("data-theme") === "obsidian";

      rotY += 0.0045;
      rotX += 0.0014;
      curTiltX += (targetTiltX - curTiltX) * 0.05;
      curTiltY += (targetTiltY - curTiltY) * 0.05;

      const ax = rotX + curTiltX;
      const ay = rotY + curTiltY;
      const cosX = Math.cos(ax);
      const sinX = Math.sin(ax);
      const cosY = Math.cos(ay);
      const sinY = Math.sin(ay);

      const scale = Math.min(w, h) * 0.39;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const fov = 3.2;

      // Transform vertices
      const projected = VERTS.map(([x, y, z]) => {
        // Rotate Y then X
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;
        const p = fov / (fov - z2);
        return {
          x: x1,
          y: y2,
          z: z2,
          sx: cx + x1 * scale * p,
          sy: cy + y2 * scale * p,
        };
      });

      // Outer subtle glow behind polyhedron
      const glow = ctx.createRadialGradient(cx, cy, scale * 0.1, cx, cy, scale * 1.25);
      glow.addColorStop(
        0,
        isPaper
          ? "rgba(0,0,0,0.08)"
          : isLime
          ? "rgba(215, 255, 63, 0.14)"
          : "rgba(183, 161, 255, 0.16)"
      );
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Sort faces back-to-front
      const sortedFaces = FACES.map((idx) => {
        const a = projected[idx[0]];
        const b = projected[idx[1]];
        const c = projected[idx[2]];
        const avgZ = (a.z + b.z + c.z) / 3;
        // Normal
        const ux = b.x - a.x;
        const uy = b.y - a.y;
        const uz = b.z - a.z;
        const vx = c.x - a.x;
        const vy = c.y - a.y;
        const vz = c.z - a.z;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        const ndl = Math.max(0, (nx * lx + ny * ly + nz * lz) / nLen);
        return { a, b, c, avgZ, nz, ndl };
      }).sort((f1, f2) => f1.avgZ - f2.avgZ);

      for (const f of sortedFaces) {
        ctx.beginPath();
        ctx.moveTo(f.a.sx, f.a.sy);
        ctx.lineTo(f.b.sx, f.b.sy);
        ctx.lineTo(f.c.sx, f.c.sy);
        ctx.closePath();

        if (isPaper) {
          const shade = Math.round(230 - f.ndl * 110);
          ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade - 4}, ${f.nz > 0 ? 0.92 : 0.25})`;
        } else {
          const shade = Math.round(12 + f.ndl * 54);
          ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade + 1}, ${f.nz > 0 ? 0.94 : 0.22})`;
        }
        ctx.fill();

        // Crisp electric accent wireframe edge
        ctx.strokeStyle = accent;
        ctx.globalAlpha = f.nz > 0 ? 0.35 + f.ndl * 0.6 : 0.12;
        ctx.lineWidth = f.nz > 0 ? 1.15 : 0.6;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Draw crisp outer vertex nodes on front-facing verts
      for (const v of projected) {
        if (v.z > 0.1) {
          ctx.beginPath();
          ctx.arc(v.sx, v.sy, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = accent;
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
