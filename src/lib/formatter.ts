export type TemplateId = 'notes' | 'thread' | 'email' | 'study';

export interface VoiceDraftRecord {
  id: string;
  title: string;
  transcript: string;
  template: TemplateId;
  updatedAt: number;
}

export interface TemplateMeta {
  id: TemplateId;
  label: string;
  shortLabel: string;
  description: string;
  fileSuffix: string;
}

export const SELAR_URL = 'https://selar.com/767n57i977';
export const UNLOCK_CODE = 'VD-VIP-2026';
export const UNLOCK_STORAGE_KEY = 'voicedraft_pro_unlocked';
export const DRAFTS_STORAGE_KEY = 'voicedraft_drafts_v1';
export const ACTIVE_DRAFT_KEY = 'voicedraft_active_draft_id';
export const THEME_STORAGE_KEY = 'voicedraft_theme';

export const TEMPLATES: TemplateMeta[] = [
  {
    id: 'notes',
    label: 'Structured Notes',
    shortLabel: 'Notes',
    description: 'Executive summary, key points, action items, and open questions.',
    fileSuffix: 'structured-notes',
  },
  {
    id: 'thread',
    label: 'Creator Thread',
    shortLabel: 'Thread',
    description: 'Hook-first social posts ready to publish as a numbered thread.',
    fileSuffix: 'creator-thread',
  },
  {
    id: 'email',
    label: 'Client Email',
    shortLabel: 'Email',
    description: 'Polished follow-up email with subject lines, summary, and next steps.',
    fileSuffix: 'client-email',
  },
  {
    id: 'study',
    label: 'Study Guide',
    shortLabel: 'Study Guide',
    description: 'Core concepts, key highlights, review prompts, and recap sheet.',
    fileSuffix: 'study-guide',
  },
];

export const SAMPLE_TRANSCRIPT = `Alright, quick recap from our Q1 product sync with Maya and David. First big takeaway: onboarding completion jumped from 41% to 63% after we trimmed the setup flow from six steps down to two. Users are reaching their first saved draft in under ninety seconds now, which is huge for week-one retention.

Second, we need to fix the mobile export issue before Friday. David is going to audit how Safari handles Blob downloads on iOS and push a clean fallback by Wednesday afternoon. Maya will send over the updated onboarding copy and revised pricing FAQ by Thursday morning so we can review them together before the release.

One important decision: we are keeping the Pro workspace as a single clean surface instead of splitting templates into separate pages. Customers told us they record once and immediately toggle between Structured Notes, Creator Thread, and Client Email without losing their place.

Open question for next week: should we add custom email signatures inside the Client Email formatter, or keep exports completely neutral so teams can paste straight into Gmail and Outlook? Also remember to share the launch timeline with our early beta group by Tuesday so nobody is caught off guard.`;

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function estimateReadingTime(words: number): string {
  if (words === 0) return '0 min';
  const mins = Math.max(1, Math.ceil(words / 200));
  return `${mins} min`;
}

export function deriveDraftTitle(transcript: string, fallback = 'Untitled Draft'): string {
  const clean = transcript.replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  const firstSentence = clean.split(/(?<=[.!?])\s+/)[0] || clean;
  const stripped = firstSentence
    .replace(/^(alright|okay|ok|hey|so|well|quick recap|just wanted to|note to self)[,\s:-]+/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
  if (!stripped) return fallback;
  const words = stripped.split(/\s+/).slice(0, 7).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1) + (stripped.split(/\s+/).length > 7 ? '...' : '');
}

function splitSentences(text: string): string[] {
  const normalized = text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n+/);
  const sentences: string[] = [];

  for (const block of blocks) {
    const cleaned = block.trim();
    if (!cleaned) continue;
    const parts = cleaned.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [cleaned];
    for (const part of parts) {
      const s = part.trim();
      if (s.length > 0) sentences.push(ensurePeriod(s));
    }
  }
  return sentences;
}

function ensurePeriod(s: string): string {
  const trimmed = s.trim();
  if (!trimmed) return '';
  if (/[.!?]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

function stripTrailingPunct(s: string): string {
  return s.replace(/[.!?,;:]+$/, '').trim();
}

function chunkIntoMaxLen(text: string, maxLen = 250): string[] {
  if (text.length <= maxLen) return [text];
  const words = text.split(/\s+/);
  const chunks: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxLen) {
      if (current) chunks.push(current.trim());
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  }
  if (current) chunks.push(current.trim());
  return chunks;
}

function extractActionItems(sentences: string[]): string[] {
  const actionRegex =
    /\b(need to|needs to|must|should|will|going to|gonna|remember to|action item|follow up|send over|push a|audit|fix|review|share|schedule|draft|prepare|deliver|update|by (monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week|end of day|eod))\b/i;

  const hits = sentences.filter((s) => !s.endsWith('?') && actionRegex.test(s));
  if (hits.length > 0) return hits.slice(0, 6);

  return sentences.slice(0, 3).map((s) => `Review and follow up on: ${stripTrailingPunct(s)}.`);
}

function extractQuestions(sentences: string[]): string[] {
  return sentences.filter((s) => s.includes('?') || /\b(open question|wonder if|should we|whether to)\b/i.test(s));
}

function extractKeywords(text: string, limit = 6): string[] {
  const stopWords = new Set([
    'about', 'after', 'again', 'alright', 'always', 'around', 'because', 'before', 'being', 'between',
    'could', 'every', 'first', 'found', 'going', 'gonna', 'great', 'having', 'instead', 'into', 'keeps',
    'keeping', 'make', 'maybe', 'more', 'most', 'need', 'needs', 'next', 'nobody', 'note', 'now', 'other',
    'over', 'quick', 'really', 'remember', 'right', 'same', 'second', 'should', 'since', 'some', 'still',
    'such', 'take', 'than', 'that', 'their', 'them', 'then', 'there', 'these', 'they', 'thing', 'things',
    'think', 'this', 'those', 'through', 'time', 'told', 'under', 'very', 'want', 'wanted', 'week', 'well',
    'were', 'what', 'when', 'where', 'which', 'while', 'will', 'with', 'without', 'would', 'your', 'just',
    'from', 'have', 'been', 'also', 'here', 'only', 'both', 'each', 'many', 'much', 'like', 'even', 'back',
  ]);

  const counts = new Map<string, number>();
  const matches = text.toLowerCase().match(/\b[a-z]{5,}\b/g) || [];
  for (const w of matches) {
    if (stopWords.has(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, limit)
    .map(([word]) => word.charAt(0).toUpperCase() + word.slice(1));
}

function formatDateLabel(): string {
  return new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatTranscript(transcript: string, template: TemplateId, title?: string): string {
  const clean = transcript.trim();
  if (!clean) return '';

  const sentences = splitSentences(clean);
  if (sentences.length === 0) return '';

  const docTitle = (title && title.trim() !== 'Untitled Draft' ? title.trim() : '') || deriveDraftTitle(clean);
  const dateLabel = formatDateLabel();
  const actions = extractActionItems(sentences);
  const questions = extractQuestions(sentences);
  const keywords = extractKeywords(clean, 5);
  const words = countWords(clean);

  if (template === 'notes') {
    const summarySentences = sentences.slice(0, Math.min(2, sentences.length)).join(' ');
    const keyTakeaways = sentences.filter((s) => !questions.includes(s)).slice(0, 6);

    const lines: string[] = [
      `# ${docTitle}`,
      '',
      `Date: ${dateLabel} | Length: ${words} words | Format: Structured Notes`,
      '',
      '## Executive Summary',
      summarySentences,
      '',
      '## Key Takeaways',
      ...keyTakeaways.map((s) => `- ${s}`),
      '',
      '## Action Items',
      ...actions.map((a) => `- [ ] ${a}`),
    ];

    if (questions.length > 0) {
      lines.push('', '## Open Questions', ...questions.map((q) => `- ${q}`));
    }

    if (keywords.length > 0) {
      lines.push('', '## Topics Covered', keywords.join(' · '));
    }

    return lines.join('\n');
  }

  if (template === 'thread') {
    const posts: string[] = [];
    const hookBase = stripTrailingPunct(sentences[0]);
    posts.push(
      `Here is the quick breakdown on ${docTitle.toLowerCase()}:\n\n${hookBase}.\n\nA concise thread on what matters most:`
    );

    const bodySentences = sentences.slice(1).filter((s) => s.length > 18);
    let buffer = '';
    for (const s of bodySentences) {
      const candidate = buffer ? `${buffer}\n\n${s}` : s;
      if (candidate.length <= 240) {
        buffer = candidate;
      } else {
        if (buffer) posts.push(buffer);
        const chunks = chunkIntoMaxLen(s, 240);
        buffer = chunks.pop() || '';
        for (const c of chunks) posts.push(c);
      }
    }
    if (buffer) posts.push(buffer);

    if (actions.length > 0 && posts.length < 7) {
      const topSteps = actions
        .slice(0, 3)
        .map((a) => `— ${stripTrailingPunct(a)}`)
        .join('\n');
      posts.push(`Key next steps:\n\n${topSteps}`);
    }

    const total = posts.length + 1;
    const formattedPosts = posts.map((post, idx) => `### Post ${idx + 1}/${total}\n${post}`);
    formattedPosts.push(
      `### Post ${total}/${total}\nKey takeaway: focus on clarity and execution over complexity.\n\nSave this thread for reference and share what you would tackle first.`
    );

    return [`# Creator Thread: ${docTitle}`, '', ...formattedPosts.flatMap((p) => [p, ''])].join('\n').trim();
  }

  if (template === 'email') {
    const intro = sentences[0];
    const detailPoints = sentences.slice(1, 5).filter((s) => !questions.includes(s));
    const lines: string[] = [
      `Subject: Recap & Next Steps — ${docTitle}`,
      `Alt Subject: Quick update: ${docTitle}`,
      '',
      'Hi [Name],',
      '',
      'Thanks for the time today. Here is a quick summary of what we covered and what comes next.',
      '',
      '## Summary',
      intro,
    ];

    if (detailPoints.length > 0) {
      lines.push('', '## Key Points', ...detailPoints.map((p) => `- ${p}`));
    }

    lines.push('', '## Next Steps', ...actions.slice(0, 5).map((a) => `- ${a}`));

    if (questions.length > 0) {
      lines.push('', '## Open Question to Confirm', ...questions.map((q) => `- ${q}`));
    }

    lines.push(
      '',
      'Let me know if I missed anything or if you would like to adjust any timing before we move forward.',
      '',
      'Best regards,',
      '[Your Name]'
    );

    return lines.join('\n');
  }

  // study guide
  const conceptLines = keywords.map((kw) => {
    const match = sentences.find((s) => s.toLowerCase().includes(kw.toLowerCase()));
    return match ? `- **${kw}**: ${match}` : `- **${kw}**: Core theme referenced in this recording.`;
  });

  const facts = sentences.filter((s) => /\d+%?|\b(first|second|third|key|important|decision|takeaway)\b/i.test(s));
  const coreHighlights = (facts.length > 0 ? facts : sentences).slice(0, 5);

  const prompts: string[] = [];
  if (keywords[0]) {
    prompts.push(`1. What is the main takeaway regarding ${keywords[0].toLowerCase()}?`);
  }
  if (coreHighlights[0]) {
    prompts.push(`2. Summarize the significance of this point in your own words: "${stripTrailingPunct(coreHighlights[0])}"`);
  }
  if (actions[0]) {
    prompts.push(`3. Which concrete action follows directly from this material, and why?`);
  }
  if (questions[0]) {
    prompts.push(`4. Open debate prompt: ${questions[0]}`);
  } else {
    prompts.push(`4. What potential risk or edge case is left unanswered in this transcript?`);
  }

  const lines: string[] = [
    `# Study Guide: ${docTitle}`,
    '',
    `Generated: ${dateLabel} | Source Length: ${words} words`,
    '',
    '## Core Concepts',
    ...(conceptLines.length > 0 ? conceptLines : [`- **Overview**: ${sentences[0]}`]),
    '',
    '## High-Value Facts & Takeaways',
    ...coreHighlights.map((f) => `- ${f}`),
    '',
    '## Self-Test Review Questions',
    ...prompts,
    '',
    '## One-Paragraph Recap',
    sentences.slice(0, 3).join(' '),
  ];

  return lines.join('\n');
}

export function stripMarkdownToPlainText(markdown: string): string {
  return markdown
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/^- \[ \] /gm, '[ ] ')
    .replace(/^- /gm, '• ')
    .trim();
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugifyFilename(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'voicedraft-export'
  );
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
