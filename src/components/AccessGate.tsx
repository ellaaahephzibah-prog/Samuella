import { useState, useRef, useEffect } from 'react';
import { ArrowRight, Check, Lock } from 'lucide-react';
import { SELAR_URL, UNLOCK_CODE } from '../lib/formatter';

interface AccessGateProps {
  visible: boolean;
  onUnlock: () => void;
}

const FEATURES = [
  'Continuous live voice transcription with real-time waveform visualizer',
  '4 client-side templates: Structured Notes, Creator Thread, Client Email, Study Guide',
  'Auto-saved local drafts workspace with instant search and switching',
  'One-click Export .md and Download .txt plus clipboard copy',
  'Dedicated light and dark studio themes',
];

export function VoiceDraftMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#1D4ED8" />
      <rect x="7" y="13" width="2.6" height="6" rx="1.3" fill="#FFFFFF" />
      <rect x="11.6" y="8" width="2.6" height="16" rx="1.3" fill="#FFFFFF" />
      <rect x="16.2" y="11" width="2.6" height="10" rx="1.3" fill="#FFFFFF" />
      <rect x="20.8" y="6.5" width="2.6" height="19" rx="1.3" fill="#FFFFFF" />
      <circle cx="25.2" cy="16" r="1.4" fill="#93C5FD" />
    </svg>
  );
}

export function AccessGate({ visible, onUnlock }: AccessGateProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [shaking, setShaking] = useState(false);
  const [closing, setClosing] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (visible && !closing) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [visible, closing]);

  if (!visible) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) {
      setError('Please enter your access code to unlock VoiceDraft.');
      triggerShake();
      return;
    }

    if (cleaned !== UNLOCK_CODE) {
      setError('Invalid access code. Please check your Selar receipt and try again.');
      triggerShake();
      return;
    }

    setError('');
    setClosing(true);
    setTimeout(() => {
      onUnlock();
    }, 340);
  };

  const triggerShake = () => {
    setShaking(false);
    requestAnimationFrame(() => {
      setShaking(true);
      setTimeout(() => setShaking(false), 360);
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vd-gate-title"
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto transition-all duration-300 ease-out ${
        closing ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        backgroundColor: 'rgba(15, 17, 21, 0.42)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
      }}
    >
      <div
        className={`w-full max-w-[490px] rounded-2xl bg-[#FFFFFF]/95 dark:bg-[#14161A]/95 border border-[#E2E2DC] dark:border-[#2A2F38] shadow-2xl p-6 sm:p-8 transition-transform duration-300 ease-out ${
          closing ? 'translate-y-2 scale-[0.98]' : 'translate-y-0 scale-100'
        } ${shaking ? 'animate-vd-shake' : ''}`}
      >
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <VoiceDraftMark className="w-8 h-8 shrink-0" />
            <span className="font-display text-[21px] font-bold tracking-tight text-[#151614] dark:text-[#F4F5F7]">
              VoiceDraft
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#5E5E59] dark:text-[#9CA2AE]">
            <Lock className="w-3.5 h-3.5" />
            Pro Access Required
          </span>
        </div>

        <h1
          id="vd-gate-title"
          className="font-display text-[26px] sm:text-[29px] font-semibold tracking-tight leading-[1.16] text-[#151614] dark:text-[#F4F5F7] mb-2.5 [text-wrap:balance]"
        >
          Turn spoken thoughts into structured drafts in seconds.
        </h1>

        <p className="text-[14.5px] leading-relaxed text-[#575752] dark:text-[#A3A8B3] mb-6">
          Unlock the complete VoiceDraft workspace for live browser transcription, instant formatting templates, persistent local drafts, and clean file exports.
        </p>

        <ul className="space-y-2.5 mb-6 py-4 border-y border-[#E9E9E4] dark:border-[#242830]">
          {FEATURES.map((feat) => (
            <li
              key={feat}
              className="flex items-start gap-2.5 text-[13.5px] leading-snug text-[#272724] dark:text-[#DCE0E6]"
            >
              <Check className="w-4 h-4 text-[#16A34A] dark:text-[#22C55E] shrink-0 mt-0.5 stroke-[2.25]" />
              <span>{feat}</span>
            </li>
          ))}
        </ul>

        <a
          href={SELAR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] text-white text-[14.5px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#14161A]"
        >
          Pay on Selar
          <ArrowRight className="w-4 h-4" />
        </a>

        <div className="flex items-center gap-3 my-5">
          <span className="h-px flex-1 bg-[#E7E7E2] dark:bg-[#262B33]" />
          <span className="text-[12px] text-[#707069] dark:text-[#868D9A] whitespace-nowrap">
            Already purchased? Enter access code
          </span>
          <span className="h-px flex-1 bg-[#E7E7E2] dark:bg-[#262B33]" />
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              ref={inputRef}
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError('');
              }}
              placeholder="Enter your access code"
              autoComplete="off"
              spellCheck={false}
              aria-label="Access code"
              aria-invalid={Boolean(error)}
              className={`flex-1 h-11 px-3.5 rounded-lg bg-[#F7F7F4] dark:bg-[#0E1013] border text-[14px] font-mono text-[#151614] dark:text-[#F1F2F4] placeholder:font-sans placeholder:text-[#85857D] dark:placeholder:text-[#666C78] focus:outline-none transition-colors ${
                error
                  ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20'
                  : 'border-[#DADAD3] dark:border-[#2E343E] focus:border-[#1D4ED8] dark:focus:border-[#60A5FA] focus:ring-2 focus:ring-[#1D4ED8]/15'
              }`}
            />
            <button
              type="submit"
              className="h-11 px-5 rounded-lg bg-[#151614] hover:bg-[#2A2B27] dark:bg-[#F2F3F5] dark:hover:bg-[#E1E3E8] text-white dark:text-[#111215] text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#151614] dark:focus-visible:ring-[#F2F3F5]"
            >
              Unlock App
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-[12.5px] font-medium text-[#DC2626] dark:text-[#F87171]">
              {error}
            </p>
          )}
        </form>

        <p className="mt-5 text-[12px] text-center text-[#7A7A72] dark:text-[#787F8C]">
          One-time lifetime access · Local browser storage · Instant unlock after purchase
        </p>
      </div>
    </div>
  );
}
