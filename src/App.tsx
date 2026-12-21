import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Check,
  Copy,
  Download,
  FileDown,
  FileText,
  Mic,
  MicOff,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  ACTIVE_DRAFT_KEY,
  DRAFTS_STORAGE_KEY,
  SAMPLE_TRANSCRIPT,
  SELAR_URL,
  TEMPLATES,
  THEME_STORAGE_KEY,
  UNLOCK_STORAGE_KEY,
  TemplateId,
  VoiceDraftRecord,
  countWords,
  deriveDraftTitle,
  estimateReadingTime,
  formatRelativeTime,
  formatTranscript,
  slugifyFilename,
  stripMarkdownToPlainText,
  triggerFileDownload,
} from './lib/formatter';
import { AccessGate, VoiceDraftMark } from './components/AccessGate';
import { WaveformVisualizer } from './components/WaveformVisualizer';
import { FormattedOutput } from './components/FormattedOutput';
import { PricingModal } from './components/PricingModal';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function createInitialDraft(transcript = ''): VoiceDraftRecord {
  return {
    id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: transcript ? deriveDraftTitle(transcript) : 'Untitled Draft',
    transcript,
    template: 'notes',
    updatedAt: Date.now(),
  };
}

function loadSavedDrafts(): VoiceDraftRecord[] {
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as VoiceDraftRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return [
    {
      id: 'draft_starter_sync',
      title: 'Q1 product sync with Maya and David',
      transcript: SAMPLE_TRANSCRIPT,
      template: 'notes',
      updatedAt: Date.now() - 1000 * 60 * 12,
    },
  ];
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(UNLOCK_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  const [drafts, setDrafts] = useState<VoiceDraftRecord[]>(loadSavedDrafts);
  const [activeDraftId, setActiveDraftId] = useState<string>(() => {
    try {
      const savedId = localStorage.getItem(ACTIVE_DRAFT_KEY);
      if (savedId) return savedId;
    } catch {
      // ignore
    }
    return '';
  });

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobilePanel, setMobilePanel] = useState<'input' | 'output'>('input');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'preview' | 'markdown'>('preview');
  const [pricingOpen, setPricingOpen] = useState(false);

  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'info' | 'error' } | null>(
    null
  );
  const toastTimerRef = useRef<number | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micError, setMicError] = useState('');
  const [speechPulse, setSpeechPulse] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [speechSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldKeepRecordingRef = useRef(false);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);

  const activeDraft = useMemo(() => {
    return drafts.find((d) => d.id === activeDraftId) || drafts[0];
  }, [drafts, activeDraftId]);

  useEffect(() => {
    if (activeDraft && activeDraft.id !== activeDraftId) {
      setActiveDraftId(activeDraft.id);
    }
  }, [activeDraft, activeDraftId]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Persist drafts
  useEffect(() => {
    try {
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    } catch {
      // ignore
    }
  }, [drafts]);

  useEffect(() => {
    if (!activeDraftId) return;
    try {
      localStorage.setItem(ACTIVE_DRAFT_KEY, activeDraftId);
    } catch {
      // ignore
    }
  }, [activeDraftId]);

  // Keep toast clean
  const showToast = useCallback(
    (message: string, tone: 'success' | 'info' | 'error' = 'success') => {
      setToast({ message, tone });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3200);
    },
    []
  );

  // Stop audio capture cleanly on unmount
  const stopAudioStream = useCallback(() => {
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAnalyser(null);
  }, []);

  const stopRecording = useCallback(() => {
    shouldKeepRecordingRef.current = false;
    setIsRecording(false);
    setInterimTranscript('');
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    stopAudioStream();
  }, [stopAudioStream]);

  useEffect(() => {
    return () => {
      stopRecording();
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [stopRecording]);

  const updateActiveDraft = useCallback(
    (updater: (draft: VoiceDraftRecord) => VoiceDraftRecord) => {
      setDrafts((prev) =>
        prev.map((d) => (d.id === activeDraft.id ? updater({ ...d, updatedAt: Date.now() }) : d))
      );
    },
    [activeDraft.id]
  );

  const appendFinalTranscript = useCallback(
    (chunk: string) => {
      const cleaned = chunk.trim();
      if (!cleaned) return;
      setDrafts((prev) =>
        prev.map((d) => {
          if (d.id !== activeDraft.id) return d;
          const sep = d.transcript && !/\s$/.test(d.transcript) ? ' ' : '';
          const nextTranscript = `${d.transcript}${sep}${cleaned}`;
          const nextTitle =
            d.title === 'Untitled Draft' ? deriveDraftTitle(nextTranscript) : d.title;
          return {
            ...d,
            title: nextTitle,
            transcript: nextTranscript,
            updatedAt: Date.now(),
          };
        })
      );
    },
    [activeDraft.id]
  );

  const startRecording = async () => {
    setMicError('');
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicError(
        'Live voice transcription is not supported in this browser. Try Chrome, Edge, or paste your transcript below.'
      );
      return;
    }

    // Attempt Web Audio API microphone capture for real waveform
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioStreamRef.current = stream;
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const node = ctx.createAnalyser();
          node.fftSize = 256;
          node.smoothingTimeConstant = 0.78;
          src.connect(node);
          setAnalyser(node);
        }
      } catch (err) {
        const name = (err as { name?: string })?.name;
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setMicError(
            'Microphone access was denied. Enable microphone permission in your browser bar to dictate live.'
          );
          return;
        }
      }
    }

    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || 'en-US';

      recognition.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            finalChunk += text + ' ';
          } else {
            interimChunk += text;
          }
        }
        setSpeechPulse((p) => p + 1);
        setInterimTranscript(interimChunk);
        if (finalChunk.trim()) {
          appendFinalTranscript(finalChunk);
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMicError('Microphone permission denied. Please allow access and try again.');
          stopRecording();
        } else if (event.error === 'no-speech') {
          // ignore quiet pauses in continuous mode
        } else if (event.error === 'network') {
          setMicError('Speech recognition network error. You can keep pasting or editing text.');
        }
      };

      recognition.onend = () => {
        if (shouldKeepRecordingRef.current) {
          try {
            recognition.start();
          } catch {
            stopRecording();
          }
        }
      };

      recognitionRef.current = recognition;
      shouldKeepRecordingRef.current = true;
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
      recognition.start();
      showToast('Listening live. Speak naturally.', 'info');
    } catch {
      stopRecording();
      setMicError('Could not start voice recognition. Please try again or paste a transcript.');
    }
  };

  const handleToggleRecording = () => {
    if (isRecording) {
      stopRecording();
      showToast('Recording stopped and saved.', 'success');
    } else {
      void startRecording();
    }
  };

  const handleUnlock = () => {
    try {
      localStorage.setItem(UNLOCK_STORAGE_KEY, 'true');
    } catch {
      // ignore
    }
    setIsUnlocked(true);
    showToast('Pro unlocked. Welcome to VoiceDraft.', 'success');
  };

  const handleLockWorkspace = () => {
    stopRecording();
    try {
      localStorage.removeItem(UNLOCK_STORAGE_KEY);
    } catch {
      // ignore
    }
    setPricingOpen(false);
    setIsUnlocked(false);
    showToast('Workspace locked on this browser.', 'info');
  };

  const handleNewDraft = () => {
    if (isRecording) stopRecording();
    const fresh = createInitialDraft('');
    fresh.template = activeDraft.template;
    setDrafts((prev) => [fresh, ...prev]);
    setActiveDraftId(fresh.id);
    setMobilePanel('input');
    showToast('New draft created.', 'info');
  };

  const handleDeleteDraft = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDrafts((prev) => {
      if (prev.length === 1) {
        const replacement = createInitialDraft('');
        setActiveDraftId(replacement.id);
        return [replacement];
      }
      const next = prev.filter((d) => d.id !== id);
      if (activeDraftId === id) {
        setActiveDraftId(next[0].id);
      }
      return next;
    });
    showToast('Draft deleted.', 'info');
  };

  const handleLoadSample = () => {
    if (isRecording) stopRecording();
    updateActiveDraft((d) => ({
      ...d,
      title: 'Q1 product sync with Maya and David',
      transcript: SAMPLE_TRANSCRIPT,
    }));
    showToast('Sample transcript loaded and formatted.', 'success');
  };

  const handleClearTranscript = () => {
    if (isRecording) stopRecording();
    updateActiveDraft((d) => ({
      ...d,
      transcript: '',
      title: 'Untitled Draft',
    }));
    showToast('Transcript cleared.', 'info');
  };

  const combinedTranscript = useMemo(() => {
    if (!interimTranscript) return activeDraft.transcript;
    const sep = activeDraft.transcript && !/\s$/.test(activeDraft.transcript) ? ' ' : '';
    return `${activeDraft.transcript}${sep}${interimTranscript}`;
  }, [activeDraft.transcript, interimTranscript]);

  const formattedOutput = useMemo(
    () => formatTranscript(combinedTranscript, activeDraft.template, activeDraft.title),
    [combinedTranscript, activeDraft.template, activeDraft.title]
  );

  const wordCount = useMemo(() => countWords(combinedTranscript), [combinedTranscript]);
  const readingTime = useMemo(() => estimateReadingTime(wordCount), [wordCount]);
  const activeTemplateMeta = useMemo(
    () => TEMPLATES.find((t) => t.id === activeDraft.template) || TEMPLATES[0],
    [activeDraft.template]
  );

  const filteredDrafts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return drafts;
    return drafts.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.transcript.toLowerCase().includes(q)
    );
  }, [drafts, searchQuery]);

  const handleExportMd = () => {
    if (!formattedOutput) {
      showToast('Add or record a transcript before exporting.', 'error');
      return;
    }
    const base = slugifyFilename(activeDraft.title);
    triggerFileDownload(
      formattedOutput + '\n',
      `${base}-${activeTemplateMeta.fileSuffix}.md`,
      'text/markdown'
    );
    showToast(`Exported ${base}-${activeTemplateMeta.fileSuffix}.md`, 'success');
  };

  const handleExportTxt = () => {
    if (!formattedOutput) {
      showToast('Add or record a transcript before downloading.', 'error');
      return;
    }
    const base = slugifyFilename(activeDraft.title);
    const plain = stripMarkdownToPlainText(formattedOutput);
    triggerFileDownload(
      plain + '\n',
      `${base}-${activeTemplateMeta.fileSuffix}.txt`,
      'text/plain'
    );
    showToast(`Downloaded ${base}-${activeTemplateMeta.fileSuffix}.txt`, 'success');
  };

  const handleCopyOutput = async () => {
    if (!formattedOutput) {
      showToast('Nothing to copy yet.', 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(formattedOutput);
      showToast('Formatted output copied to clipboard.', 'success');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = formattedOutput;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('Formatted output copied to clipboard.', 'success');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F6F3] text-[#151614] dark:bg-[#0C0D0F] dark:text-[#F1F2F4] transition-colors duration-200">
      {/* Main Studio Shell (inert when locked behind the frosted-glass access gate) */}
      <div
        aria-hidden={!isUnlocked}
        className={`flex flex-col min-h-screen transition-[filter] duration-300 ${
          isUnlocked ? 'filter-none' : 'select-none pointer-events-none'
        }`}
      >
        {/* Top Bar */}
        <header className="h-14 shrink-0 px-4 sm:px-5 bg-white dark:bg-[#111317] border-b border-[#E5E5DF] dark:border-[#20242C] flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label={sidebarOpen ? 'Hide drafts sidebar' : 'Show drafts sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#5E5E58] dark:text-[#9CA2AE] hover:bg-[#F1F1EC] dark:hover:bg-[#1C2028] transition-colors shrink-0 cursor-pointer"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>

            <div className="flex items-center gap-2.5 shrink-0">
              <VoiceDraftMark className="w-6 h-6 shrink-0" />
              <span className="font-display text-[17px] font-bold tracking-tight text-[#151614] dark:text-[#F4F5F7] whitespace-nowrap">
                VoiceDraft
              </span>
            </div>

            <span className="hidden sm:inline text-[#D1D1CA] dark:text-[#2F3540]" aria-hidden="true">
              /
            </span>

            <input
              type="text"
              value={activeDraft.title}
              onChange={(e) => updateActiveDraft((d) => ({ ...d, title: e.target.value }))}
              aria-label="Draft title"
              placeholder="Untitled Draft"
              className="hidden sm:block min-w-0 max-w-[260px] md:max-w-[340px] text-[14px] font-medium bg-transparent text-[#242522] dark:text-[#E1E4EA] placeholder:text-[#919188] dark:placeholder:text-[#5F6673] focus:outline-none truncate rounded px-1.5 py-1 hover:bg-[#F4F4EF] dark:hover:bg-[#1A1D24] focus:bg-[#F4F4EF] dark:focus:bg-[#1A1D24] transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNewDraft}
              className="h-8 px-3 rounded-lg border border-[#DFDFD8] dark:border-[#2A2F39] text-[13px] font-medium text-[#242522] dark:text-[#DCE0E6] hover:bg-[#F4F4EF] dark:hover:bg-[#1A1D24] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Draft</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light mode' : 'Dark mode'}
              className="h-8 w-8 rounded-lg border border-[#DFDFD8] dark:border-[#2A2F39] text-[#4E4E49] dark:text-[#B4BAC5] hover:bg-[#F4F4EF] dark:hover:bg-[#1A1D24] inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {isUnlocked ? (
              <button
                type="button"
                onClick={() => setPricingOpen(true)}
                className="h-8 px-3 rounded-lg bg-[#16A34A]/12 hover:bg-[#16A34A]/18 dark:bg-[#22C55E]/15 dark:hover:bg-[#22C55E]/22 text-[#15803D] dark:text-[#4ADE80] border border-[#16A34A]/25 dark:border-[#22C55E]/30 text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                Pro Active
              </button>
            ) : (
              <a
                href={SELAR_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-3.5 rounded-lg bg-[#1D4ED8] text-white text-[12.5px] font-semibold inline-flex items-center whitespace-nowrap shrink-0"
              >
                Upgrade to Pro
              </a>
            )}
          </div>
        </header>

        {/* Body Layout */}
        <div className="flex-1 flex min-h-0">
          {/* Sidebar: Saved Drafts */}
          {sidebarOpen && (
            <aside className="hidden lg:flex flex-col w-[264px] shrink-0 bg-[#FCFCFA] dark:bg-[#0F1115] border-r border-[#E5E5DF] dark:border-[#20242C]">
              <div className="p-3 border-b border-[#ECECE7] dark:border-[#1D2129]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#85857D] dark:text-[#666C78] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search saved drafts..."
                    aria-label="Search saved drafts"
                    className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#F3F3EE] dark:bg-[#171A20] border border-transparent focus:border-[#1D4ED8] dark:focus:border-[#60A5FA] text-[13px] text-[#1D1E1B] dark:text-[#E5E8EE] placeholder:text-[#85857D] dark:placeholder:text-[#666C78] focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="px-3 pt-3 pb-1.5 flex items-center justify-between text-[12px] text-[#707068] dark:text-[#7E8593]">
                <span className="font-medium">Saved Drafts</span>
                <span className="font-mono tabular-nums">{filteredDrafts.length}</span>
              </div>

              <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
                {filteredDrafts.length === 0 ? (
                  <p className="px-2.5 py-6 text-[13px] text-[#808078] dark:text-[#6E7582] text-center">
                    No matching drafts found.
                  </p>
                ) : (
                  filteredDrafts.map((draft) => {
                    const isActive = draft.id === activeDraft.id;
                    const wc = countWords(draft.transcript);
                    const tmpl = TEMPLATES.find((t) => t.id === draft.template);
                    return (
                      <div
                        key={draft.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setActiveDraftId(draft.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveDraftId(draft.id);
                          }
                        }}
                        className={`group w-full text-left px-2.5 py-2.5 rounded-lg transition-colors cursor-pointer relative ${
                          isActive
                            ? 'bg-[#EAEAE3] dark:bg-[#1B1F27] text-[#151614] dark:text-[#F4F5F7]'
                            : 'text-[#3C3D39] dark:text-[#C5CAD3] hover:bg-[#F2F2EC] dark:hover:bg-[#15181E]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[13px] font-medium leading-snug truncate">
                            {draft.title || 'Untitled Draft'}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteDraft(draft.id, e)}
                            aria-label={`Delete ${draft.title}`}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded text-[#7C7C74] dark:text-[#7E8593] hover:text-[#DC2626] dark:hover:text-[#F87171] transition-opacity shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-[#73736B] dark:text-[#7D8492] tabular-nums">
                          <span>{tmpl?.shortLabel || 'Notes'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{wc} words</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeTime(draft.updatedAt)}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="p-3 border-t border-[#ECECE7] dark:border-[#1D2129] text-[12px] text-[#72726A] dark:text-[#7D8492] flex items-center justify-between">
                <span>Saved locally</span>
                <button
                  type="button"
                  onClick={() => setPricingOpen(true)}
                  className="text-[#1D4ED8] dark:text-[#60A5FA] hover:underline font-medium cursor-pointer"
                >
                  License
                </button>
              </div>
            </aside>
          )}

          {/* Main Workspace Area */}
          <main className="flex-1 flex flex-col min-w-0">
            {/* Mobile Panel Switcher */}
            <div className="lg:hidden flex items-center gap-1 p-2 bg-white dark:bg-[#111317] border-b border-[#E5E5DF] dark:border-[#20242C]">
              <button
                type="button"
                onClick={() => setMobilePanel('input')}
                className={`flex-1 h-9 rounded-lg text-[13px] font-medium transition-colors ${
                  mobilePanel === 'input'
                    ? 'bg-[#151614] text-white dark:bg-[#F1F2F4] dark:text-[#0F1115]'
                    : 'text-[#55554F] dark:text-[#9CA2AE]'
                }`}
              >
                Transcript
              </button>
              <button
                type="button"
                onClick={() => setMobilePanel('output')}
                className={`flex-1 h-9 rounded-lg text-[13px] font-medium transition-colors ${
                  mobilePanel === 'output'
                    ? 'bg-[#151614] text-white dark:bg-[#F1F2F4] dark:text-[#0F1115]'
                    : 'text-[#55554F] dark:text-[#9CA2AE]'
                }`}
              >
                Formatted Output
              </button>
            </div>

            {/* 2-Column Studio Split */}
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0">
              {/* LEFT: Capture & Transcript Editor */}
              <section
                className={`${
                  mobilePanel === 'input' ? 'flex' : 'hidden'
                } lg:flex flex-col min-w-0 bg-white dark:bg-[#121418] border-r border-[#E5E5DF] dark:border-[#20242C]`}
              >
                {/* Voice Recorder Strip */}
                <div className="px-5 py-4 border-b border-[#ECECE7] dark:border-[#1E222A]">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleToggleRecording}
                        className={`h-10 px-4 rounded-lg text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                          isRecording
                            ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white focus-visible:ring-[#DC2626]'
                            : 'bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6] text-white focus-visible:ring-[#1D4ED8]'
                        }`}
                      >
                        {isRecording ? (
                          <>
                            <MicOff className="w-4 h-4" />
                            Stop Recording
                          </>
                        ) : (
                          <>
                            <Mic className="w-4 h-4" />
                            Start Recording
                          </>
                        )}
                      </button>

                      {isRecording && (
                        <span className="font-mono text-[13px] font-medium text-[#DC2626] dark:text-[#F87171] tabular-nums inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-[#DC2626] animate-pulse" />
                          {formatTimer(recordingSeconds)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleLoadSample}
                        className="h-9 px-3 rounded-lg border border-[#DFDFD8] dark:border-[#2A2F39] text-[12.5px] font-medium text-[#2A2B27] dark:text-[#D5D9E1] hover:bg-[#F5F5F0] dark:hover:bg-[#1A1E25] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                        Try Sample Audio Transcript
                      </button>

                      {activeDraft.transcript && (
                        <button
                          type="button"
                          onClick={handleClearTranscript}
                          title="Clear transcript"
                          aria-label="Clear transcript"
                          className="h-9 w-9 rounded-lg border border-[#DFDFD8] dark:border-[#2A2F39] text-[#66665F] dark:text-[#9097A5] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#F5F5F0] dark:hover:bg-[#1A1E25] inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Live Waveform Visualizer */}
                  <div className="rounded-xl bg-[#F7F7F4] dark:bg-[#0D0F13] border border-[#EBEBE5] dark:border-[#1E222A] px-3 py-1.5">
                    <WaveformVisualizer
                      isRecording={isRecording}
                      analyser={analyser}
                      darkMode={darkMode}
                      speechPulse={speechPulse}
                    />
                  </div>

                  {micError && (
                    <p
                      role="alert"
                      className="mt-2.5 text-[12.5px] text-[#DC2626] dark:text-[#F87171] leading-snug"
                    >
                      {micError}
                    </p>
                  )}

                  {!speechSupported && !micError && (
                    <p className="mt-2.5 text-[12.5px] text-[#7A6B30] dark:text-[#E5C158] leading-snug">
                      Live speech recognition requires Chrome, Edge, or Safari. Paste any transcript below to transform it instantly.
                    </p>
                  )}
                </div>

                {/* Transcript Textarea */}
                <div className="flex-1 flex flex-col min-h-[300px] lg:min-h-0 px-5 pt-4 pb-3">
                  <div className="flex items-center justify-between gap-2 mb-2 text-[12px] text-[#6D6D66] dark:text-[#868D9B]">
                    <label htmlFor="vd-transcript" className="font-medium text-[#3C3D39] dark:text-[#C5CAD3]">
                      Source Transcript
                    </label>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span>{wordCount} words</span>
                      <span aria-hidden="true">·</span>
                      <span>{readingTime} read</span>
                      <span aria-hidden="true">·</span>
                      <span>Auto-saved</span>
                    </div>
                  </div>

                  <textarea
                    id="vd-transcript"
                    value={activeDraft.transcript}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateActiveDraft((d) => ({
                        ...d,
                        transcript: val,
                        title:
                          d.title === 'Untitled Draft' && countWords(val) >= 4
                            ? deriveDraftTitle(val)
                            : d.title,
                      }));
                    }}
                    placeholder="Click Start Recording to dictate continuously, paste a raw transcript here, or click Try Sample Audio Transcript above..."
                    className="flex-1 w-full resize-none bg-transparent text-[15px] leading-[1.7] text-[#1D1E1B] dark:text-[#E8EAEE] placeholder:text-[#96968E] dark:placeholder:text-[#5B6270] focus:outline-none min-h-[240px]"
                  />

                  {interimTranscript && (
                    <div className="mt-2 pt-2 border-t border-[#ECECE7] dark:border-[#1E222A] text-[13.5px] italic text-[#5E5E58] dark:text-[#9CA2AE]">
                      Listening: {interimTranscript}
                    </div>
                  )}
                </div>
              </section>

              {/* RIGHT: Output Transformation Studio */}
              <section
                className={`${
                  mobilePanel === 'output' ? 'flex' : 'hidden'
                } lg:flex flex-col min-w-0 bg-[#FAFAF7] dark:bg-[#0E1014]`}
              >
                {/* Template Switcher Bar */}
                <div className="px-5 py-3.5 border-b border-[#E8E8E2] dark:border-[#1E222A] bg-white dark:bg-[#111317] flex flex-wrap items-center justify-between gap-3">
                  <div
                    role="tablist"
                    aria-label="Output templates"
                    className="inline-flex items-center p-1 rounded-lg bg-[#F1F1EC] dark:bg-[#191D24] gap-0.5 overflow-x-auto max-w-full"
                  >
                    {TEMPLATES.map((tmpl) => {
                      const active = activeDraft.template === tmpl.id;
                      return (
                        <button
                          key={tmpl.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => updateActiveDraft((d) => ({ ...d, template: tmpl.id }))}
                          className={`h-8 px-3 rounded-md text-[12.5px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-white dark:bg-[#262B35] text-[#151614] dark:text-[#F4F5F7] shadow-sm'
                              : 'text-[#5E5E57] dark:text-[#959CA9] hover:text-[#151614] dark:hover:text-[#E5E8EE]'
                          }`}
                        >
                          {tmpl.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  {/* View Mode & Exports */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F1F1EC] dark:bg-[#191D24] mr-1">
                      <button
                        type="button"
                        onClick={() => setViewMode('preview')}
                        className={`h-7 px-2.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          viewMode === 'preview'
                            ? 'bg-white dark:bg-[#262B35] text-[#151614] dark:text-white shadow-sm'
                            : 'text-[#66665F] dark:text-[#8E94A0]'
                        }`}
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('markdown')}
                        className={`h-7 px-2.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          viewMode === 'markdown'
                            ? 'bg-white dark:bg-[#262B35] text-[#151614] dark:text-white shadow-sm'
                            : 'text-[#66665F] dark:text-[#8E94A0]'
                        }`}
                      >
                        Raw
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyOutput}
                      title="Copy formatted output"
                      className="h-8 px-2.5 rounded-lg border border-[#DFDFD8] dark:border-[#2A2F39] text-[12.5px] font-medium text-[#2A2B27] dark:text-[#D5D9E1] hover:bg-[#F2F2ED] dark:hover:bg-[#1B1F27] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span className="hidden xl:inline">Copy</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportMd}
                      className="h-8 px-2.5 rounded-lg border border-[#DFDFD8] dark:border-[#2A2F39] text-[12.5px] font-medium text-[#2A2B27] dark:text-[#D5D9E1] hover:bg-[#F2F2ED] dark:hover:bg-[#1B1F27] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      Export .md
                    </button>

                    <button
                      type="button"
                      onClick={handleExportTxt}
                      className="h-8 px-3 rounded-lg bg-[#151614] hover:bg-[#2A2B27] dark:bg-[#F1F2F4] dark:hover:bg-[#DDE0E6] text-white dark:text-[#0F1115] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download .txt
                    </button>
                  </div>
                </div>

                {/* Output Description Strip */}
                <div className="px-6 py-2.5 border-b border-[#ECECE7] dark:border-[#1B1F27] flex items-center justify-between gap-3 text-[12px] text-[#6B6B64] dark:text-[#868D9B]">
                  <span className="truncate">{activeTemplateMeta.description}</span>
                  <span className="whitespace-nowrap shrink-0 tabular-nums">
                    {countWords(formattedOutput)} words out
                  </span>
                </div>

                {/* Rendered Document Canvas */}
                <div className="flex-1 overflow-y-auto px-6 py-6">
                  {formattedOutput ? (
                    <FormattedOutput markdown={formattedOutput} viewMode={viewMode} />
                  ) : (
                    <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center max-w-sm mx-auto">
                      <div className="w-11 h-11 rounded-xl bg-[#EFEFE9] dark:bg-[#191C22] flex items-center justify-center text-[#77776F] dark:text-[#7E8593] mb-3.5">
                        <FileText className="w-5 h-5" />
                      </div>
                      <h3 className="font-display text-[17px] font-semibold text-[#1E1F1C] dark:text-[#EAECEF] mb-1.5">
                        Your formatted draft appears here
                      </h3>
                      <p className="text-[13.5px] text-[#6E6E67] dark:text-[#868D9B] leading-relaxed mb-4">
                        Record your voice, paste a raw transcript on the left, or load a sample meeting recap to preview all four templates instantly.
                      </p>
                      <button
                        type="button"
                        onClick={handleLoadSample}
                        className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium transition-colors cursor-pointer"
                      >
                        Try Sample Audio Transcript
                      </button>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </main>
        </div>
      </div>

      {/* Full-Screen Frosted-Glass Selar Access Gate */}
      <AccessGate visible={!isUnlocked} onUnlock={handleUnlock} />

      {/* Pricing & Pro Active Modal */}
      <PricingModal
        open={pricingOpen && isUnlocked}
        isUnlocked={isUnlocked}
        onClose={() => setPricingOpen(false)}
        onLockWorkspace={handleLockWorkspace}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-vd-toast fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-[#151614] dark:bg-[#F3F4F6] text-white dark:text-[#111317] shadow-lg text-[13.5px] font-medium inline-flex items-center gap-2 whitespace-nowrap max-w-[92vw]"
        >
          {toast.tone === 'success' && (
            <Check className="w-4 h-4 text-[#4ADE80] dark:text-[#16A34A] shrink-0 stroke-[2.5]" />
          )}
          <span className="truncate">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
