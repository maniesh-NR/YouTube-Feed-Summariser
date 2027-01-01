import {
  SETTINGS_CATEGORY_SEARCH_KEYWORDS,
  evaluateSettingsSectionSearch,
  splitTextByHighlightTokens,
  tokenizeSettingsSearch
} from '../../utils/userscript-helpers';

const SETTINGS_MARK_CLASS =
  'rounded-sm bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] px-0.5 font-semibold';

function clearSettingsHighlights(container: HTMLElement) {
  const marks = container.querySelectorAll('mark[data-testid="settings-search-highlight"]');
  const parents = new Set<Node>();
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    const parent = m.parentNode;
    if (!parent) continue;
    parents.add(parent);
    parent.replaceChild(document.createTextNode(m.textContent || ''), m);
  }
  parents.forEach((p) => {
    if (typeof (p as HTMLElement).normalize === 'function') (p as HTMLElement).normalize();
  });
}

function highlightSettingsTextInElement(root: HTMLElement, rawQ: string) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const tag = parent.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'SCRIPT' || tag === 'STYLE' || tag === 'MARK' || tag === 'OPTION') {
        return NodeFilter.FILTER_REJECT;
      }
      if (parent.closest('.yt-settings-row-hidden')) return NodeFilter.FILTER_REJECT;
      return node.nodeValue && node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    textNodes.push(current as Text);
    current = walker.nextNode();
  }
  for (const textNode of textNodes) {
    const value = textNode.nodeValue || '';
    const segs = splitTextByHighlightTokens(value, rawQ);
    if (!segs.some((s) => s.match)) continue;
    const frag = document.createDocumentFragment();
    for (const seg of segs) {
      if (seg.match) {
        const mark = document.createElement('mark');
        mark.setAttribute('data-testid', 'settings-search-highlight');
        mark.className = SETTINGS_MARK_CLASS;
        mark.textContent = seg.text;
        frag.appendChild(mark);
      } else {
        frag.appendChild(document.createTextNode(seg.text));
      }
    }
    textNode.parentNode?.replaceChild(frag, textNode);
  }
}

export function extractSettingsElementSearchText(el: HTMLElement): string {
  const attrs: string[] = [];
  for (const key of ['placeholder', 'aria-label', 'title']) {
    const v = el.getAttribute(key);
    if (v) attrs.push(v);
  }
  const descendants = el.querySelectorAll(
    'input[placeholder], input[aria-label], select[aria-label], button[aria-label], button[title]'
  );
  for (let i = 0; i < descendants.length; i++) {
    const d = descendants[i];
    for (const key of ['placeholder', 'aria-label', 'title']) {
      const v = d.getAttribute(key);
      if (v) attrs.push(v);
    }
  }
  return `${el.textContent || ''} ${attrs.join(' ')}`;
}

export function applySettingsRowDomFilter(
  container: HTMLElement | null,
  rawQ: string
): { matchedSectionCount: number; matchedRowCount: number } | null {
  if (!container) return null;
  const tokens = tokenizeSettingsSearch(rawQ);
  const sections = Array.from(container.querySelectorAll('[data-settings-cat]')) as HTMLElement[];

  clearSettingsHighlights(container);

  if (tokens.length === 0) {
    for (const sec of sections) {
      sec.style.display = '';
      const hiddenNodes = sec.querySelectorAll('.yt-settings-row-hidden');
      for (let i = 0; i < hiddenNodes.length; i++) {
        hiddenNodes[i].classList.remove('yt-settings-row-hidden', 'hidden');
      }
    }
    return { matchedSectionCount: sections.length, matchedRowCount: 0 };
  }

  let visibleSections = 0;
  let totalMatchedRows = 0;

  for (const sec of sections) {
    const catId = sec.getAttribute('data-settings-cat') || '';
    const children = Array.from(sec.children) as HTMLElement[];
    let headerText = '';
    const units: Array<{ el: HTMLElement; parentGrid: HTMLElement | null }> = [];
    const grids = new Set<HTMLElement>();

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      const isHeader = i === 0 && (child.tagName === 'H3' || Boolean(child.querySelector('h3')));
      if (isHeader) {
        headerText = child.textContent || '';
        continue;
      }
      if (child.classList.contains('grid') && child.children.length > 0) {
        grids.add(child);
        const cells = Array.from(child.children) as HTMLElement[];
        for (const cell of cells) {
          units.push({ el: cell, parentGrid: child });
        }
      } else {
        units.push({ el: child, parentGrid: null });
      }
    }

    const categoryText = `${SETTINGS_CATEGORY_SEARCH_KEYWORDS[catId] || ''} ${headerText}`;
    const rowTexts = units.map((u) => extractSettingsElementSearchText(u.el));
    const res = evaluateSettingsSectionSearch(categoryText, rowTexts, rawQ);

    sec.style.display = res.showSection ? '' : 'none';
    const visibleSet = new Set(res.visibleRowIndices);

    const gridVisibleCounts = new Map<HTMLElement, number>();
    for (const g of grids) gridVisibleCounts.set(g, 0);

    for (let i = 0; i < units.length; i++) {
      const unit = units[i];
      const showUnit = res.showSection && visibleSet.has(i);
      unit.el.classList.toggle('yt-settings-row-hidden', !showUnit);
      unit.el.classList.toggle('hidden', !showUnit);
      if (showUnit && unit.parentGrid) {
        gridVisibleCounts.set(unit.parentGrid, (gridVisibleCounts.get(unit.parentGrid) || 0) + 1);
      }
    }

    for (const [g, count] of gridVisibleCounts.entries()) {
      const hideGrid = !res.showSection || count === 0;
      g.classList.toggle('yt-settings-row-hidden', hideGrid);
      g.classList.toggle('hidden', hideGrid);
    }

    if (res.showSection) {
      visibleSections += 1;
      totalMatchedRows += res.matchedRowCount;
      highlightSettingsTextInElement(sec, rawQ);
    }
  }

  return { matchedSectionCount: visibleSections, matchedRowCount: totalMatchedRows };
}
