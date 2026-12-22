export interface WindowBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type WindowSizeTier = 'compact' | 'medium' | 'wide';

export type ResizeDirection = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

export function clampWindowBounds(
  bounds: WindowBounds,
  viewport: { width: number; height: number },
  minWidth = 340,
  minHeight = 300
): WindowBounds {
  const vw = Math.max(280, viewport.width || 1280);
  const vh = Math.max(320, viewport.height || 800);
  const marginX = vw < 400 ? 8 : 12;
  const effMinW = Math.min(minWidth, Math.max(240, vw - marginX * 2));
  const effMinH = Math.min(minHeight, Math.max(220, vh - 64));
  const maxW = Math.max(effMinW, vw - marginX * 2);
  const maxH = Math.max(effMinH, vh - 64);

  const width = Math.round(Math.max(effMinW, Math.min(maxW, bounds.width)));
  const height = Math.round(Math.max(effMinH, Math.min(maxH, bounds.height)));
  const maxLeft = Math.max(marginX, vw - width - marginX);
  const maxTop = Math.max(12, vh - height - 52);
  const left = Math.round(Math.max(marginX, Math.min(maxLeft, bounds.left)));
  const top = Math.round(Math.max(12, Math.min(maxTop, bounds.top)));

  return { left, top, width, height };
}

export function computeDefaultWindowBounds(
  viewport: { width: number; height: number },
  cascadeIndex = 0,
  preferred?: Partial<WindowBounds> | null
): WindowBounds {
  const vw = Math.max(280, viewport.width || 1280);
  const vh = Math.max(320, viewport.height || 800);
  const marginX = vw < 400 ? 8 : 16;
  const maxDefaultW = Math.max(240, vw - marginX * 2);
  const minDefaultW = Math.min(360, maxDefaultW);
  const defaultWidth = preferred?.width ?? Math.min(920, Math.max(minDefaultW, vw - (vw < 400 ? 16 : 64)));
  const defaultHeight = preferred?.height ?? Math.min(760, Math.max(Math.min(380, vh - 72), vh - 110));
  const step = vw < 400 ? (Math.max(0, cascadeIndex) % 4) * 12 : (Math.max(0, cascadeIndex) % 5) * 28;
  const baseLeft = preferred?.left ?? Math.max(marginX, Math.round((vw - defaultWidth) / 2) + (vw < 400 ? 0 : step - 28));
  const baseTop = preferred?.top ?? Math.max(12, Math.round((vh - defaultHeight - 44) / 2) + step - (vw < 400 ? 0 : 28));

  return clampWindowBounds(
    { left: baseLeft, top: baseTop, width: defaultWidth, height: defaultHeight },
    { width: vw, height: vh }
  );
}

export function applyKeyboardWindowAdjustment(
  bounds: WindowBounds,
  mode: 'move' | 'resize',
  dir: ResizeDirection | null,
  key: string,
  shiftKey: boolean,
  viewport: { width: number; height: number },
  minWidth = 340,
  minHeight = 300
): { handled: boolean; bounds: WindowBounds } {
  const step = shiftKey ? 48 : 16;
  let dx = 0;
  let dy = 0;
  if (key === 'ArrowLeft') dx = -step;
  else if (key === 'ArrowRight') dx = step;
  else if (key === 'ArrowUp') dy = -step;
  else if (key === 'ArrowDown') dy = step;
  else return { handled: false, bounds };

  const vw = Math.max(280, viewport.width || 1280);
  const vh = Math.max(320, viewport.height || 800);
  const marginX = vw < 400 ? 8 : 12;
  const effMinW = Math.min(minWidth, Math.max(240, vw - marginX * 2));
  const effMinH = Math.min(minHeight, Math.max(220, vh - 64));

  if (mode === 'move') {
    return {
      handled: true,
      bounds: clampWindowBounds(
        {
          left: bounds.left + dx,
          top: bounds.top + dy,
          width: bounds.width,
          height: bounds.height
        },
        viewport,
        minWidth,
        minHeight
      )
    };
  }

  const edge = dir || 'se';
  const next: WindowBounds = { ...bounds };

  if (edge.includes('e')) {
    next.width = bounds.width + dx;
  }
  if (edge.includes('s')) {
    next.height = bounds.height + dy;
  }
  if (edge.includes('w')) {
    const maxWFromLeft = bounds.width + Math.max(0, bounds.left - marginX);
    const proposedW = Math.max(effMinW, Math.min(maxWFromLeft, bounds.width - dx));
    next.left = bounds.left + (bounds.width - proposedW);
    next.width = proposedW;
  }
  if (edge.includes('n')) {
    const maxHFromTop = bounds.height + Math.max(0, bounds.top - 12);
    const proposedH = Math.max(effMinH, Math.min(maxHFromTop, bounds.height - dy));
    next.top = bounds.top + (bounds.height - proposedH);
    next.height = proposedH;
  }

  return {
    handled: true,
    bounds: clampWindowBounds(next, viewport, minWidth, minHeight)
  };
}

export function classifyWindowSizeTier(width: number): WindowSizeTier {
  if (width < 540) return 'compact';
  if (width < 780) return 'medium';
  return 'wide';
}

export function getAdaptiveWindowFlags(width: number, height: number) {
  const tier = classifyWindowSizeTier(width);
  return {
    tier,
    isCompact: tier === 'compact',
    isMedium: tier === 'medium',
    isWide: tier === 'wide',
    isShort: height < 460,
    useOverflowHeaderMenu: width < 540,
    collapseOptionsRow: width < 540,
    compactTtsBar: width < 780,
    singleColumnAdvPanel: width < 580
  };
}

export type AdaptiveWindowFlags = ReturnType<typeof getAdaptiveWindowFlags>;

export type WindowTilingLayout = 'split_2' | 'grid_2x2' | 'focus_stack' | 'cascade';

export type WindowSnapPreset = 'left' | 'right' | 'top' | 'bottom' | 'full';

export function computeSnapWindowBounds(
  preset: WindowSnapPreset,
  viewport: { width: number; height: number },
  minWidth = 340,
  minHeight = 300
): WindowBounds {
  const vw = Math.max(280, viewport.width || 1280);
  const vh = Math.max(320, viewport.height || 800);
  const marginX = vw < 400 ? 8 : 12;
  const topY = 12;
  const bottomReserve = 52;
  const usableW = Math.max(240, vw - marginX * 2);
  const usableH = Math.max(220, vh - topY - bottomReserve);
  const gap = vw < 400 ? 8 : 12;

  if (preset === 'full') {
    return clampWindowBounds(
      { left: marginX, top: topY, width: usableW, height: usableH },
      { width: vw, height: vh },
      minWidth,
      minHeight
    );
  }

  if (preset === 'left' || preset === 'right') {
    if (vw < 640) {
      const rowH = Math.floor((usableH - gap) / 2);
      const top = preset === 'left' ? topY : topY + rowH + gap;
      return clampWindowBounds(
        { left: marginX, top, width: usableW, height: rowH },
        { width: vw, height: vh },
        minWidth,
        minHeight
      );
    }
    const halfW = Math.floor((usableW - gap) / 2);
    const left = preset === 'left' ? marginX : marginX + halfW + gap;
    return clampWindowBounds(
      { left, top: topY, width: halfW, height: usableH },
      { width: vw, height: vh },
      minWidth,
      minHeight
    );
  }

  const halfH = Math.floor((usableH - gap) / 2);
  const top = preset === 'top' ? topY : topY + halfH + gap;
  return clampWindowBounds(
    { left: marginX, top, width: usableW, height: halfH },
    { width: vw, height: vh },
    minWidth,
    minHeight
  );
}

export function computeTiledWindowLayouts(
  windowIds: string[],
  layout: WindowTilingLayout,
  viewport: { width: number; height: number },
  minWidth = 340,
  minHeight = 300
): Record<string, WindowBounds> {
  const uniqueIds: string[] = [];
  const seen = new Set<string>();
  for (const rawId of windowIds || []) {
    if (typeof rawId === 'string' && rawId && !seen.has(rawId)) {
      seen.add(rawId);
      uniqueIds.push(rawId);
    }
  }
  const n = uniqueIds.length;
  if (n === 0) return {};

  const vw = Math.max(280, viewport.width || 1280);
  const vh = Math.max(320, viewport.height || 800);
  const marginX = vw < 400 ? 8 : 12;
  const topY = 12;
  const bottomReserve = 52;
  const usableW = Math.max(240, vw - marginX * 2);
  const usableH = Math.max(220, vh - topY - bottomReserve);
  const gap = vw < 400 ? 8 : 12;
  const isNarrow = vw < 640;

  const out: Record<string, WindowBounds> = {};
  const clamp = (b: WindowBounds) =>
    clampWindowBounds(b, { width: vw, height: vh }, minWidth, minHeight);

  if (n === 1 && layout !== 'cascade') {
    const soloW = isNarrow ? usableW : Math.min(980, usableW);
    const soloLeft = Math.max(marginX, Math.round((vw - soloW) / 2));
    out[uniqueIds[0]] = clamp({ left: soloLeft, top: topY, width: soloW, height: usableH });
    return out;
  }

  if (layout === 'cascade') {
    const stepX = vw < 480 ? 10 : 28;
    const stepY = vw < 480 ? 18 : 28;
    const maxStepIdx = Math.min(4, Math.max(0, n - 1));
    const cardW = isNarrow
      ? Math.max(240, usableW - maxStepIdx * stepX)
      : Math.min(820, Math.max(360, usableW - maxStepIdx * stepX));
    const cardH = Math.max(240, usableH - maxStepIdx * stepY);
    uniqueIds.forEach((id, idx) => {
      const layer = idx % 5;
      out[id] = clamp({
        left: marginX + layer * stepX,
        top: topY + layer * stepY,
        width: cardW,
        height: cardH
      });
    });
    return out;
  }

  if (layout === 'focus_stack') {
    if (isNarrow) {
      const mainH = Math.max(220, Math.round((usableH - gap) * 0.56));
      const stackH = Math.max(220, usableH - gap - mainH);
      out[uniqueIds[0]] = clamp({ left: marginX, top: topY, width: usableW, height: mainH });
      const rest = uniqueIds.slice(1);
      const subGap = rest.length > 1 ? 6 : 0;
      const perH = Math.max(220, Math.floor((stackH - subGap * (rest.length - 1)) / rest.length));
      rest.forEach((id, idx) => {
        const offset = rest.length > 2 ? (idx % 3) * 10 : 0;
        const t = rest.length <= 2 ? topY + mainH + gap + idx * (perH + subGap) : topY + mainH + gap + offset;
        out[id] = clamp({ left: marginX + offset, top: t, width: usableW - offset, height: rest.length <= 2 ? perH : stackH });
      });
      return out;
    }

    const mainW = Math.max(minWidth, Math.floor((usableW - gap) * 0.6));
    const sideW = Math.max(minWidth, usableW - gap - mainW);
    const sideLeft = usableW - gap - sideW >= minWidth ? marginX + mainW + gap : marginX + Math.floor((usableW - gap) / 2) + gap;
    const effMainW = sideLeft - marginX - gap;
    const effSideW = marginX + usableW - sideLeft;

    out[uniqueIds[0]] = clamp({ left: marginX, top: topY, width: effMainW, height: usableH });
    const rest = uniqueIds.slice(1);
    const maxVertical = usableH >= 640 ? 2 : 1;
    const rows = Math.min(rest.length, maxVertical);
    const slotH = Math.max(220, Math.floor((usableH - gap * (rows - 1)) / rows));
    rest.forEach((id, idx) => {
      const slotIdx = idx % rows;
      const layer = Math.floor(idx / rows);
      const step = layer * 14;
      out[id] = clamp({
        left: sideLeft + step,
        top: topY + slotIdx * (slotH + gap) + step,
        width: Math.max(260, effSideW - step),
        height: slotH
      });
    });
    return out;
  }

  if (layout === 'split_2') {
    if (isNarrow) {
      const rowCount = Math.min(2, n);
      const rowH = Math.max(220, Math.floor((usableH - gap * (rowCount - 1)) / rowCount));
      uniqueIds.forEach((id, idx) => {
        const slot = idx % rowCount;
        const layer = Math.floor(idx / rowCount);
        const step = layer * 12;
        out[id] = clamp({
          left: marginX + step,
          top: topY + slot * (rowH + gap) + step,
          width: Math.max(240, usableW - step),
          height: rowH
        });
      });
      return out;
    }

    const colW = Math.floor((usableW - gap) / 2);
    const canStackTwoRows = usableH >= 628;
    const rowsPerCol = n > 2 && canStackTwoRows ? 2 : 1;
    const rowH = rowsPerCol === 2 ? Math.floor((usableH - gap) / 2) : usableH;
    uniqueIds.forEach((id, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2) % rowsPerCol;
      const layer = Math.floor(idx / (2 * rowsPerCol));
      const step = layer * 16;
      out[id] = clamp({
        left: marginX + col * (colW + gap) + step,
        top: topY + row * (rowH + gap) + step,
        width: colW,
        height: rowH
      });
    });
    return out;
  }

  // grid_2x2
  if (isNarrow) {
    const rowCount = Math.min(2, n);
    const rowH = Math.max(220, Math.floor((usableH - gap * (rowCount - 1)) / rowCount));
    uniqueIds.forEach((id, idx) => {
      const row = idx % rowCount;
      const layer = Math.floor(idx / rowCount);
      const step = layer * 12;
      out[id] = clamp({
        left: marginX + step,
        top: topY + row * (rowH + gap) + step,
        width: Math.max(240, usableW - step),
        height: rowH
      });
    });
    return out;
  }

  if (n === 2) {
    const colW = Math.floor((usableW - gap) / 2);
    out[uniqueIds[0]] = clamp({ left: marginX, top: topY, width: colW, height: usableH });
    out[uniqueIds[1]] = clamp({ left: marginX + colW + gap, top: topY, width: colW, height: usableH });
    return out;
  }

  const colW = Math.floor((usableW - gap) / 2);
  const canSplitRows = usableH >= 628;
  const rowH = canSplitRows ? Math.floor((usableH - gap) / 2) : usableH;

  uniqueIds.forEach((id, idx) => {
    if (n === 3 && idx === 2 && canSplitRows) {
      out[id] = clamp({ left: marginX, top: topY + rowH + gap, width: usableW, height: rowH });
      return;
    }
    const cell = idx % 4;
    const layer = Math.floor(idx / 4);
    const col = cell % 2;
    const row = canSplitRows ? Math.floor(cell / 2) : 0;
    const step = (canSplitRows ? layer : Math.floor(idx / 2)) * 16;
    out[id] = clamp({
      left: marginX + col * (colW + gap) + step,
      top: topY + row * (rowH + gap) + step,
      width: colW,
      height: rowH
    });
  });

  return out;
}
