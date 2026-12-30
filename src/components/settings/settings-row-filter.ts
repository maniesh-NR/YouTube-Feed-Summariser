import {
  SETTINGS_CATEGORY_SEARCH_KEYWORDS,
  evaluateSettingsSectionSearch,
  tokenizeSettingsSearch
} from '../../utils/userscript-helpers';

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
    }
  }

  return { matchedSectionCount: visibleSections, matchedRowCount: totalMatchedRows };
}
