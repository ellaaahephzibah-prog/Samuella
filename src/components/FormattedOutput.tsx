import { useState } from 'react';
import { Check } from 'lucide-react';

interface FormattedOutputProps {
  markdown: string;
  viewMode: 'preview' | 'markdown';
}

function renderInlineBold(text: string) {
  const segments = text.split(/(\*\*.*?\*\*)/g);
  return segments.map((seg, i) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[#151614] dark:text-[#F1F2F4]">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{seg}</span>;
  });
}

export function FormattedOutput({ markdown, viewMode }: FormattedOutputProps) {
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  if (viewMode === 'markdown') {
    return (
      <pre className="font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-words text-[#232522] dark:text-[#DCE0E6] select-text">
        {markdown}
      </pre>
    );
  }

  const lines = markdown.split('\n');
  const blocks: React.ReactNode[] = [];
  let listBuffer: { type: 'ul' | 'check'; items: { text: string; key: string }[] } | null = null;

  const flushList = (keyBase: string) => {
    if (!listBuffer) return;
    if (listBuffer.type === 'check') {
      const currentItems = listBuffer.items;
      blocks.push(
        <ul key={keyBase} className="space-y-2 my-3">
          {currentItems.map((item) => {
            const isChecked = !!checkedItems[item.key];
            return (
              <li key={item.key} className="flex items-start gap-2.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isChecked}
                  onClick={() =>
                    setCheckedItems((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                  }
                  className={`mt-0.5 w-4 h-4 rounded-[4px] border shrink-0 flex items-center justify-center transition-colors cursor-pointer ${
                    isChecked
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white dark:bg-[#3B82F6] dark:border-[#3B82F6]'
                      : 'border-[#C9C9C2] dark:border-[#3A3F47] hover:border-[#1D4ED8] dark:hover:border-[#60A5FA]'
                  }`}
                >
                  {isChecked && <Check className="w-3 h-3 stroke-[2.5]" />}
                </button>
                <span
                  className={`text-[14.5px] leading-relaxed transition-colors ${
                    isChecked
                      ? 'line-through text-[#8B8B84] dark:text-[#6B717C]'
                      : 'text-[#232522] dark:text-[#DCE0E6]'
                  }`}
                >
                  {renderInlineBold(item.text)}
                </span>
              </li>
            );
          })}
        </ul>
      );
    } else {
      const currentItems = listBuffer.items;
      blocks.push(
        <ul
          key={keyBase}
          className="space-y-1.5 my-2.5 pl-4 list-disc marker:text-[#8E8E87] dark:marker:text-[#5F6570]"
        >
          {currentItems.map((item) => (
            <li
              key={item.key}
              className="text-[14.5px] leading-relaxed text-[#232522] dark:text-[#DCE0E6] pl-1"
            >
              {renderInlineBold(item.text)}
            </li>
          ))}
        </ul>
      );
    }
    listBuffer = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();

    if (!line) {
      flushList(`list-end-${idx}`);
      return;
    }

    if (line.startsWith('- [ ] ')) {
      const text = line.slice(6);
      const itemKey = `${idx}-${text.slice(0, 28)}`;
      if (!listBuffer || listBuffer.type !== 'check') {
        flushList(`list-switch-${idx}`);
        listBuffer = { type: 'check', items: [] };
      }
      listBuffer.items.push({ text, key: itemKey });
      return;
    }

    if (line.startsWith('- ')) {
      const text = line.slice(2);
      const itemKey = `${idx}-${text.slice(0, 28)}`;
      if (!listBuffer || listBuffer.type !== 'ul') {
        flushList(`list-switch-${idx}`);
        listBuffer = { type: 'ul', items: [] };
      }
      listBuffer.items.push({ text, key: itemKey });
      return;
    }

    flushList(`list-before-${idx}`);

    if (line.startsWith('# ')) {
      blocks.push(
        <h2
          key={`h1-${idx}`}
          className="font-display text-[22px] font-semibold tracking-tight text-[#151614] dark:text-[#F4F5F7] leading-snug mb-1"
        >
          {line.slice(2)}
        </h2>
      );
      return;
    }

    if (line.startsWith('## ')) {
      blocks.push(
        <h3
          key={`h2-${idx}`}
          className="font-display text-[15px] font-semibold tracking-tight text-[#151614] dark:text-[#F1F2F4] mt-6 mb-2 pt-4 border-t border-[#E8E8E3] dark:border-[#23272E]"
        >
          {line.slice(3)}
        </h3>
      );
      return;
    }

    if (line.startsWith('### ')) {
      blocks.push(
        <h4
          key={`h3-${idx}`}
          className="font-mono text-[12px] font-medium text-[#1D4ED8] dark:text-[#60A5FA] mt-5 mb-1.5 pt-4 border-t border-[#E8E8E3] dark:border-[#23272E]"
        >
          {line.slice(4)}
        </h4>
      );
      return;
    }

    if (line.startsWith('Date: ') || line.startsWith('Generated: ')) {
      blocks.push(
        <p key={`meta-${idx}`} className="text-[12.5px] text-[#66665F] dark:text-[#8E94A0] mb-4 tabular-nums">
          {line.replace(/\|/g, '·')}
        </p>
      );
      return;
    }

    if (line.startsWith('Subject: ') || line.startsWith('Alt Subject: ')) {
      blocks.push(
        <p
          key={`subj-${idx}`}
          className={`text-[13.5px] leading-snug ${
            line.startsWith('Subject: ')
              ? 'font-semibold text-[#151614] dark:text-[#F1F2F4] mb-1'
              : 'text-[#66665F] dark:text-[#8E94A0] mb-3 pb-3 border-b border-[#E8E8E3] dark:border-[#23272E]'
          }`}
        >
          {line}
        </p>
      );
      return;
    }

    if (/^\d+\.\s/.test(line)) {
      blocks.push(
        <p key={`num-${idx}`} className="text-[14.5px] leading-relaxed text-[#232522] dark:text-[#DCE0E6] my-2">
          {renderInlineBold(line)}
        </p>
      );
      return;
    }

    blocks.push(
      <p key={`p-${idx}`} className="text-[14.5px] leading-[1.68] text-[#232522] dark:text-[#DCE0E6] my-2">
        {renderInlineBold(line)}
      </p>
    );
  });

  flushList('list-final');

  return <div className="max-w-[68ch]">{blocks}</div>;
}
