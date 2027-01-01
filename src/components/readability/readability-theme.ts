export type ReadabilityThemeId = 'system' | 'light' | 'sepia' | 'dark';
export type ReadabilityVisualTheme = 'light' | 'sepia' | 'dark';

export const READABILITY_THEMES: ReadonlyArray<{ id: ReadabilityThemeId; label: string }> = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'dark', label: 'Dark' }
];

export interface ReadabilityThemeClasses {
  containerBg: string;
  barBg: string;
  controlCls: string;
  idleTabCls: string;
  activeTabCls: string;
  accentText: string;
  mutedText: string;
  contentColor: string;
  headingColor: string;
  borderColor: string;
}

export function getReadabilityThemeClasses(theme: ReadabilityVisualTheme): ReadabilityThemeClasses {
  if (theme === 'light') {
    return {
      containerBg: 'bg-[#fdfbf7] text-[#191c20]',
      barBg: 'bg-[#f3f3fa]/95 border-[#c3c6cf] text-[#191c20]',
      controlCls: 'bg-[#e7e8ee] text-[#191c20] border-[#c3c6cf] hover:bg-[#e1e2e9]',
      idleTabCls: 'text-[#43474e] hover:text-[#191c20] hover:bg-[#e1e2e9]',
      activeTabCls: 'bg-[#2d628c] text-white font-bold shadow-xs',
      accentText: 'text-[#2d628c]',
      mutedText: 'text-[#43474e]',
      contentColor: 'text-[#1f2328]',
      headingColor: 'text-[#0f1419]',
      borderColor: 'border-[#c3c6cf]'
    };
  }
  if (theme === 'sepia') {
    return {
      containerBg: 'bg-[#f4ecd8] text-[#433422]',
      barBg: 'bg-[#eae0c8]/95 border-[#d8c8a6] text-[#433422]',
      controlCls: 'bg-[#e2d4b7] text-[#433422] border-[#c8b691] hover:bg-[#d8c7a3]',
      idleTabCls: 'text-[#5b462f] hover:text-[#2c1d0c] hover:bg-[#d8c7a3]',
      activeTabCls: 'bg-[#6c4f2b] text-[#fdfbf7] font-bold shadow-xs',
      accentText: 'text-[#7c5326]',
      mutedText: 'text-[#6c5840]',
      contentColor: 'text-[#433422]',
      headingColor: 'text-[#2c1d0c]',
      borderColor: 'border-[#d8c8a6]'
    };
  }
  return {
    containerBg: 'bg-[#111318] text-[#e2e2e9]',
    barBg: 'bg-[#191c22]/95 border-[#43474e] text-[#e2e2e9]',
    controlCls: 'bg-[#282a31] text-[#e2e2e9] border-[#43474e] hover:bg-[#33353c]',
    idleTabCls: 'text-[#c3c6cf] hover:text-[#e2e2e9] hover:bg-[#33353c]',
    activeTabCls: 'bg-[#a3c9ff] text-[#00315d] font-bold shadow-xs',
    accentText: 'text-[#a3c9ff]',
    mutedText: 'text-[#c3c6cf]',
    contentColor: 'text-[#e2e2e9]',
    headingColor: 'text-[#f9f9ff]',
    borderColor: 'border-[#43474e]'
  };
}

export interface EditorialCopyBlock {
  type: string;
  text: string;
  ts?: string;
  number?: string | number;
}

export function buildReadabilitySectionCopyText(
  blocks: ReadonlyArray<EditorialCopyBlock>,
  headingIndex: number
): string {
  if (!Array.isArray(blocks) || headingIndex < 0 || headingIndex >= blocks.length) return '';
  const heading = blocks[headingIndex];
  if (!heading || heading.type !== 'heading') return '';

  const chunks: Array<{ kind: 'list' | 'block'; text: string }> = [
    { kind: 'block', text: `## ${String(heading.text || '').trim()}` }
  ];

  for (let i = headingIndex + 1; i < blocks.length; i++) {
    const b = blocks[i];
    if (!b) continue;
    if (b.type === 'heading') break;
    const rawText = String(b.text || '').trim();
    if (b.type === 'subheading') {
      chunks.push({ kind: 'block', text: `### ${rawText}` });
    } else if (b.type === 'bullet') {
      chunks.push({ kind: 'list', text: `- ${rawText}` });
    } else if (b.type === 'numbered') {
      chunks.push({ kind: 'list', text: `${b.number || 1}. ${rawText}` });
    } else if (b.type === 'transcript_line' || b.type === 'tx') {
      const ts = String(b.ts || '').trim();
      chunks.push({ kind: 'list', text: ts ? `${ts} ${rawText}`.trim() : rawText });
    } else if (b.type === 'frame') {
      chunks.push({ kind: 'block', text: `[Frame ${String(b.ts || '00:00').trim()}] ${rawText}` });
    } else if (b.type === 'img') {
      chunks.push({ kind: 'block', text: `[Visual] ${rawText}` });
    } else if (rawText) {
      chunks.push({ kind: 'block', text: rawText });
    }
  }

  let out = '';
  for (let i = 0; i < chunks.length; i++) {
    const cur = chunks[i];
    if (!cur.text) continue;
    if (i === 0) {
      out = cur.text;
    } else {
      const prev = chunks[i - 1];
      out += (cur.kind === 'list' && prev.kind === 'list' ? '\n' : '\n\n') + cur.text;
    }
  }
  return out.trim();
}

export interface ReadabilitySectionItem {
  index: number;
  text: string;
  id: string;
}

export function extractReadabilitySections(
  blocks: ReadonlyArray<EditorialCopyBlock>
): ReadabilitySectionItem[] {
  if (!Array.isArray(blocks) || blocks.length === 0) return [];
  const sections: ReadabilitySectionItem[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (!b || b.type !== 'heading') continue;
    const label = String(b.text || '').trim();
    if (!label) continue;
    sections.push({ index: i, text: label, id: `yt-rd-sec-${i}` });
  }
  return sections;
}

export function computeReadabilityScrollProgress(metrics: {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}): number {
  const scrollHeight = Number(metrics?.scrollHeight) || 0;
  const clientHeight = Number(metrics?.clientHeight) || 0;
  const scrollTop = Math.max(0, Number(metrics?.scrollTop) || 0);
  if (scrollHeight <= 0 || clientHeight <= 0) return 0;
  const maxScroll = scrollHeight - clientHeight;
  if (maxScroll <= 1) return 100;
  return Math.max(0, Math.min(100, Math.round((scrollTop / maxScroll) * 100)));
}

