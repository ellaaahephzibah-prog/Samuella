import { ArrowRight, Check, Lock, X } from 'lucide-react';
import { SELAR_URL } from '../lib/formatter';
import { VoiceDraftMark } from './AccessGate';

interface PricingModalProps {
  open: boolean;
  isUnlocked: boolean;
  onClose: () => void;
  onLockWorkspace: () => void;
}

const INCLUDED = [
  'Unlimited continuous live voice transcription',
  'Real-time microphone audio waveform visualizer',
  'All 4 output templates: Notes, Thread, Email & Study Guide',
  'Unlimited local drafts with automatic saving and search',
  'One-click Markdown (.md) and plain text (.txt) exports',
  'Light & dark themes with zero subscription fees',
];

export function PricingModal({ open, isUnlocked, onClose, onLockWorkspace }: PricingModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vd-pricing-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-vd-modal w-full max-w-[460px] rounded-2xl bg-white dark:bg-[#14161A] border border-[#E2E2DC] dark:border-[#2A2F38] shadow-xl p-6 sm:p-7 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-[#6B6B64] dark:text-[#8E94A0] hover:bg-[#F1F1EC] dark:hover:bg-[#1F232A] hover:text-[#151614] dark:hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-5">
          <VoiceDraftMark className="w-7 h-7" />
          <span className="font-display text-[18px] font-bold tracking-tight text-[#151614] dark:text-[#F4F5F7]">
            VoiceDraft Pro
          </span>
          {isUnlocked && (
            <span className="ml-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-[#16A34A]/12 text-[#15803D] dark:bg-[#22C55E]/15 dark:text-[#4ADE80]">
              <Check className="w-3 h-3 stroke-[2.75]" />
              Pro Active
            </span>
          )}
        </div>

        <h2
          id="vd-pricing-title"
          className="font-display text-[24px] font-semibold tracking-tight text-[#151614] dark:text-[#F4F5F7] leading-snug mb-1.5"
        >
          {isUnlocked ? 'Your lifetime license is active.' : 'One-time access for creators & teams.'}
        </h2>
        <p className="text-[14px] text-[#5E5E58] dark:text-[#9CA2AE] mb-5">
          {isUnlocked
            ? 'Every transcription, template, draft history, and export tool is unlocked in this browser.'
            : 'Pay once on Selar to receive your private access code and unlock the entire VoiceDraft studio.'}
        </p>

        <ul className="space-y-2.5 py-4 mb-6 border-y border-[#EAEAE5] dark:border-[#242830]">
          {INCLUDED.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-[13.5px] text-[#242522] dark:text-[#DCE0E6]"
            >
              <Check className="w-4 h-4 text-[#16A34A] dark:text-[#22C55E] shrink-0 mt-0.5 stroke-[2.25]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="space-y-2.5">
          <a
            href={SELAR_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] text-white text-[14px] font-semibold transition-colors whitespace-nowrap"
          >
            Pay on Selar
            <ArrowRight className="w-4 h-4" />
          </a>

          <button
            type="button"
            onClick={onClose}
            className="w-full h-10 rounded-lg border border-[#DCDCD5] dark:border-[#2C313A] text-[13.5px] font-medium text-[#2A2B28] dark:text-[#D1D5DC] hover:bg-[#F5F5F1] dark:hover:bg-[#1C1F26] transition-colors cursor-pointer"
          >
            Back to Workspace
          </button>
        </div>

        {isUnlocked && (
          <div className="mt-5 pt-4 border-t border-[#EAEAE5] dark:border-[#242830] flex items-center justify-between text-[12px] text-[#787870] dark:text-[#828996]">
            <span>Stored locally on this device</span>
            <button
              type="button"
              onClick={onLockWorkspace}
              className="inline-flex items-center gap-1 text-[#66665F] dark:text-[#9CA2AE] hover:text-[#DC2626] dark:hover:text-[#F87171] transition-colors cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              Lock workspace
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
