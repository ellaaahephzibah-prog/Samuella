import { useEffect, useRef } from 'react';

interface WaveformVisualizerProps {
  isRecording: boolean;
  analyser: AnalyserNode | null;
  darkMode: boolean;
  speechPulse: number;
}

export function WaveformVisualizer({
  isRecording,
  analyser,
  darkMode,
  speechPulse,
}: WaveformVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pulseRef = useRef(0);

  useEffect(() => {
    pulseRef.current = Math.min(1, pulseRef.current + 0.65);
  }, [speechPulse]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const frequencyData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const barCount = 52;
    const smoothedHeights = new Float32Array(barCount);
    let phase = 0;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      if (width === 0 || height === 0) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      const gap = 3;
      const totalGap = gap * (barCount - 1);
      const barWidth = Math.max(2, (width - totalGap) / barCount);
      const centerY = height / 2;
      const maxBarHeight = height - 12;

      if (analyser && frequencyData && isRecording) {
        analyser.getByteFrequencyData(frequencyData);
      }

      phase += isRecording ? 0.085 : 0.018;
      pulseRef.current = Math.max(0, pulseRef.current * 0.92);

      const activeColor = darkMode ? '#EF4444' : '#DC2626';
      const idleColor = darkMode ? 'rgba(148, 153, 163, 0.34)' : 'rgba(94, 94, 89, 0.28)';
      const activeSoft = darkMode ? 'rgba(239, 68, 68, 0.38)' : 'rgba(220, 38, 38, 0.32)';

      for (let i = 0; i < barCount; i++) {
        const norm = i / (barCount - 1);
        const envelope = Math.sin(norm * Math.PI);
        let target = 3;

        if (isRecording) {
          if (analyser && frequencyData) {
            const binStart = Math.floor(norm * (frequencyData.length * 0.65));
            const raw = frequencyData[binStart] / 255;
            const ambient =
              (0.08 + Math.abs(Math.sin(phase * 1.4 + i * 0.42)) * 0.14) * envelope;
            target = Math.max(4, (Math.max(raw, ambient) * 0.92 + pulseRef.current * 0.18) * maxBarHeight);
          } else {
            const wave =
              Math.abs(Math.sin(phase * 1.8 + i * 0.34)) * 0.42 +
              Math.abs(Math.cos(phase * 0.9 - i * 0.21)) * 0.24 +
              pulseRef.current * 0.35;
            target = Math.max(4, wave * envelope * maxBarHeight);
          }
        } else {
          const gentle = prefersReduced ? 0 : Math.sin(phase + i * 0.28) * 1.2;
          target = 3.5 + envelope * (3.5 + gentle);
        }

        smoothedHeights[i] += (target - smoothedHeights[i]) * (isRecording ? 0.28 : 0.12);
        const h = Math.max(3, Math.min(maxBarHeight, smoothedHeights[i]));
        const x = i * (barWidth + gap);
        const y = centerY - h / 2;

        if (isRecording) {
          ctx.fillStyle = h > maxBarHeight * 0.22 ? activeColor : activeSoft;
        } else {
          ctx.fillStyle = idleColor;
        }

        const r = Math.min(barWidth / 2, h / 2);
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, h, r);
        ctx.fill();
      }

      if (!prefersReduced || isRecording) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [isRecording, analyser, darkMode]);

  return (
    <div
      className="relative w-full h-14 flex items-center"
      aria-label={isRecording ? 'Live audio waveform active' : 'Audio waveform idle'}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
