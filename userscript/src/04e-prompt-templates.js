  // --- Custom Summary Prompt Templates & Quick Presets (Zero-Drift Parity) ---
  const MAX_CUSTOM_PROMPT_TEMPLATES = 24;
  const MAX_PROMPT_TEMPLATE_LABEL_CHARS = 48;
  const MAX_PROMPT_TEMPLATE_DESC_CHARS = 140;
  const MAX_PROMPT_TEMPLATE_INSTRUCTION_CHARS = 2000;

  const BUILTIN_PROMPT_TEMPLATES = Object.freeze([
    Object.freeze({
      id: 'action-plan',
      label: 'Action Plan',
      description: 'Convert insights into a crisp step-by-step checklist and concrete next actions.',
      instruction:
        'Add a "## Action Plan & Checklist" section listing concrete, prioritized next steps using markdown checkboxes (- [ ]) with clear deliverables and risks to watch.',
      builtIn: true,
      updatedAt: 0
    }),
    Object.freeze({
      id: 'eli5',
      label: 'ELI5 Simple',
      description: 'Plain-language recap with intuitive analogies and zero unexplained jargon.',
      instruction:
        'Rewrite explanations for a smart beginner: define any unavoidable jargon inline, include 1-2 concrete everyday analogies, and keep sentences short and direct.',
      builtIn: true,
      updatedAt: 0
    }),
    Object.freeze({
      id: 'debate-critique',
      label: 'Critical Analysis',
      description: 'Separate verified evidence from assumptions, trade-offs, and counterarguments.',
      instruction:
        'Include a "## Evidence vs. Assumptions" section that separates well-supported claims from opinions, highlights key trade-offs, and notes the strongest counterargument or missing context.',
      builtIn: true,
      updatedAt: 0
    }),
    Object.freeze({
      id: 'code-cheatsheet',
      label: 'Code & CLI Sheet',
      description: 'Extract commands, APIs, flags, configs, and gotchas as a quick-reference sheet.',
      instruction:
        'Include a "## Quick-Reference Cheatsheet" section organizing exact commands, parameters, API signatures, or configuration snippets in compact code blocks with gotchas noted.',
      builtIn: true,
      updatedAt: 0
    })
  ]);

  const RESERVED_TEMPLATE_IDS = new Set(['__proto__', 'constructor', 'prototype', 'none']);

  function normalizePromptTemplateId(raw) {
    const cleaned = String(raw ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    if (!cleaned || RESERVED_TEMPLATE_IDS.has(cleaned)) return '';
    return cleaned;
  }

  function normalizePromptTemplate(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = normalizePromptTemplateId(raw.id);
    const label = String(raw.label ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_PROMPT_TEMPLATE_LABEL_CHARS);
    const instruction = String(raw.instruction ?? '')
      .trim()
      .slice(0, MAX_PROMPT_TEMPLATE_INSTRUCTION_CHARS);
    if (!id || !label || !instruction) return null;
    const description = String(raw.description ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_PROMPT_TEMPLATE_DESC_CHARS);
    const rawTs = Number(raw.updatedAt);
    const updatedAt = Number.isFinite(rawTs) && rawTs > 0 ? Math.floor(rawTs) : 0;
    return {
      id,
      label,
      description,
      instruction,
      builtIn: false,
      updatedAt
    };
  }

  function normalizeCustomPromptTemplates(raw) {
    if (!Array.isArray(raw)) return [];
    const builtInIds = new Set(BUILTIN_PROMPT_TEMPLATES.map((t) => t.id));
    const seen = new Set();
    const out = [];
    for (const item of raw) {
      const norm = normalizePromptTemplate(item);
      if (!norm || builtInIds.has(norm.id) || seen.has(norm.id)) continue;
      seen.add(norm.id);
      out.push(norm);
      if (out.length >= MAX_CUSTOM_PROMPT_TEMPLATES) break;
    }
    return out;
  }

  function getAllPromptTemplates(customTemplates) {
    const custom = normalizeCustomPromptTemplates(customTemplates);
    return [...BUILTIN_PROMPT_TEMPLATES.map((t) => Object.assign({}, t)), ...custom];
  }

  function upsertCustomPromptTemplate(currentList, draft, nowMs = Date.now()) {
    const base = normalizeCustomPromptTemplates(currentList);
    const label = String(draft?.label ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_PROMPT_TEMPLATE_LABEL_CHARS);
    const instruction = String(draft?.instruction ?? '')
      .trim()
      .slice(0, MAX_PROMPT_TEMPLATE_INSTRUCTION_CHARS);
    const description = String(draft?.description ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_PROMPT_TEMPLATE_DESC_CHARS);

    if (!label) {
      return { templates: base, template: null, error: 'Template name is required.' };
    }
    if (!instruction) {
      return { templates: base, template: null, error: 'Prompt instructions are required.' };
    }

    const builtInIds = new Set(BUILTIN_PROMPT_TEMPLATES.map((t) => t.id));
    const requestedId = normalizePromptTemplateId(draft?.id);
    const existingIdx = requestedId ? base.findIndex((t) => t.id === requestedId) : -1;

    if (existingIdx >= 0) {
      const updated = {
        id: base[existingIdx].id,
        label,
        description,
        instruction,
        builtIn: false,
        updatedAt: Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now()
      };
      const next = base.slice();
      next[existingIdx] = updated;
      return { templates: next, template: updated };
    }

    if (base.length >= MAX_CUSTOM_PROMPT_TEMPLATES) {
      return {
        templates: base,
        template: null,
        error: `Limit of ${MAX_CUSTOM_PROMPT_TEMPLATES} custom templates reached.`
      };
    }

    const existingIds = new Set(base.map((t) => t.id));
    let slug = normalizePromptTemplateId(draft?.id || label) || 'custom-template';
    if (builtInIds.has(slug) || existingIds.has(slug)) {
      let suffix = 2;
      while (builtInIds.has(`${slug}-${suffix}`) || existingIds.has(`${slug}-${suffix}`)) {
        suffix++;
      }
      slug = `${slug.slice(0, Math.max(1, 48 - String(suffix).length - 1))}-${suffix}`;
    }

    const created = {
      id: slug,
      label,
      description,
      instruction,
      builtIn: false,
      updatedAt: Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now()
    };
    return { templates: [created, ...base], template: created };
  }

  function deleteCustomPromptTemplate(currentList, templateId) {
    const id = normalizePromptTemplateId(templateId);
    if (!id) return normalizeCustomPromptTemplates(currentList);
    return normalizeCustomPromptTemplates(currentList).filter((t) => t.id !== id);
  }

  function resolveActivePromptTemplate(templateId, customTemplates) {
    const id = normalizePromptTemplateId(templateId);
    if (!id) return null;
    const all = getAllPromptTemplates(customTemplates);
    return all.find((t) => t.id === id) || null;
  }

  function resolvePromptTemplateSuffix(templateId, customTemplates) {
    const active = resolveActivePromptTemplate(templateId, customTemplates);
    if (!active) return '';
    return `\nCustom prompt template (${active.label}):\n${active.instruction}`;
  }

  function getCustomPromptTemplates() {
    return normalizeCustomPromptTemplates(GM_getValue('custom_prompt_templates', []));
  }

  function setCustomPromptTemplates(list) {
    const normalized = normalizeCustomPromptTemplates(list);
    safeGmSet('custom_prompt_templates', normalized, { retryWithEviction: false });
    syncPromptTemplateSelectsInShadow();
    return normalized;
  }

  function getActivePromptTemplateId() {
    const raw = GM_getValue('active_prompt_template_id', '');
    const active = resolveActivePromptTemplate(raw, getCustomPromptTemplates());
    return active ? active.id : '';
  }

  function setActivePromptTemplateId(templateId) {
    const active = resolveActivePromptTemplate(templateId, getCustomPromptTemplates());
    const nextId = active ? active.id : '';
    safeGmSet('active_prompt_template_id', nextId, { retryWithEviction: false });
    syncPromptTemplateSelectsInShadow();
    return nextId;
  }

  function populatePromptTemplateSelectOptions(sel, activeId, customTemplates) {
    if (!sel) return;
    clearEl(sel);
    sel.appendChild(h('option', { value: '', selected: !activeId }, 'Template: Default'));
    const builtInGroup = h('optgroup', { label: 'Quick Presets' });
    for (const tpl of BUILTIN_PROMPT_TEMPLATES) {
      builtInGroup.appendChild(h('option', { value: tpl.id, selected: activeId === tpl.id }, tpl.label));
    }
    sel.appendChild(builtInGroup);
    if (customTemplates.length > 0) {
      const customGroup = h('optgroup', { label: 'My Templates' });
      for (const tpl of customTemplates) {
        customGroup.appendChild(h('option', { value: tpl.id, selected: activeId === tpl.id }, tpl.label));
      }
      sel.appendChild(customGroup);
    }
    sel.value = activeId;
  }

  function syncPromptTemplateSelectsInShadow() {
    if (!shadowRoot) return;
    const custom = getCustomPromptTemplates();
    const active = resolveActivePromptTemplate(GM_getValue('active_prompt_template_id', ''), custom);
    const activeId = active ? active.id : '';
    shadowRoot.querySelectorAll('.yt-prompt-template-select, .yt-settings-template-select').forEach((sel) => {
      populatePromptTemplateSelectOptions(sel, activeId, custom);
      sel.title = active
        ? `Prompt Template: ${active.label}${active.description ? ' — ' + active.description : ''}`
        : 'Apply a quick preset or custom summary prompt template';
    });
  }

  const PROMPT_TEMPLATES_BACKUP_SCHEMA = 'yt-ai-summariser-prompt-templates-v1';

  function exportCustomPromptTemplatesBackup(customTemplates, nowMs = Date.now()) {
    const normalized = normalizeCustomPromptTemplates(customTemplates);
    const safeTs = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
    return {
      schema: PROMPT_TEMPLATES_BACKUP_SCHEMA,
      version: '2.13.0',
      exportedAt: new Date(safeTs).toISOString(),
      count: normalized.length,
      templates: normalized
    };
  }

  function parseCustomPromptTemplatesImport(rawInput, existingTemplates, mode = 'merge', nowMs = Date.now()) {
    const safeMode = mode === 'replace' ? 'replace' : 'merge';
    const base = normalizeCustomPromptTemplates(existingTemplates);
    const safeTs = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();

    let parsed = rawInput;
    if (typeof rawInput === 'string') {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        return {
          ok: false,
          mode: safeMode,
          templates: base,
          importedCount: 0,
          replacedCount: 0,
          skippedCount: 0,
          error: 'Paste JSON or choose a .json file to import.'
        };
      }
      try {
        parsed = JSON.parse(trimmed);
      } catch (_) {
        return {
          ok: false,
          mode: safeMode,
          templates: base,
          importedCount: 0,
          replacedCount: 0,
          skippedCount: 0,
          error: 'Invalid JSON format.'
        };
      }
    }

    let rawList = null;
    if (Array.isArray(parsed)) {
      rawList = parsed;
    } else if (parsed && typeof parsed === 'object') {
      if (
        parsed.schema !== undefined &&
        (typeof parsed.schema !== 'string' || !parsed.schema.startsWith('yt-ai-summariser-prompt-templates'))
      ) {
        return {
          ok: false,
          mode: safeMode,
          templates: base,
          importedCount: 0,
          replacedCount: 0,
          skippedCount: 0,
          error: 'Unrecognized prompt templates backup schema.'
        };
      }
      if (Array.isArray(parsed.templates)) {
        rawList = parsed.templates;
      }
    }

    if (!Array.isArray(rawList)) {
      return {
        ok: false,
        mode: safeMode,
        templates: base,
        importedCount: 0,
        replacedCount: 0,
        skippedCount: 0,
        error: 'JSON must be a prompt template backup object or array.'
      };
    }

    const builtInIds = new Set(BUILTIN_PROMPT_TEMPLATES.map((t) => t.id));
    const seen = new Set();
    const incoming = [];
    let skippedCount = 0;

    for (const item of rawList) {
      const norm = normalizePromptTemplate(item);
      if (!norm || builtInIds.has(norm.id) || seen.has(norm.id)) {
        skippedCount++;
        continue;
      }
      seen.add(norm.id);
      incoming.push(Object.assign({}, norm, {
        updatedAt: norm.updatedAt > 0 ? norm.updatedAt : safeTs
      }));
    }

    if (incoming.length === 0) {
      return {
        ok: false,
        mode: safeMode,
        templates: base,
        importedCount: 0,
        replacedCount: 0,
        skippedCount,
        error: 'No valid custom prompt templates found to import.'
      };
    }

    if (safeMode === 'replace') {
      const next = incoming.slice(0, MAX_CUSTOM_PROMPT_TEMPLATES);
      const overflowSkipped = Math.max(0, incoming.length - next.length);
      return {
        ok: true,
        mode: 'replace',
        templates: next,
        importedCount: next.length,
        replacedCount: 0,
        skippedCount: skippedCount + overflowSkipped
      };
    }

    const next = base.slice();
    const idToIndex = new Map();
    next.forEach((tpl, idx) => idToIndex.set(tpl.id, idx));

    const toPrepend = [];
    let replacedCount = 0;
    for (const tpl of incoming) {
      const existingIdx = idToIndex.get(tpl.id);
      if (existingIdx !== undefined) {
        next[existingIdx] = tpl;
        replacedCount++;
      } else {
        toPrepend.push(tpl);
      }
    }

    const remaining = Math.max(0, MAX_CUSTOM_PROMPT_TEMPLATES - next.length);
    const added = toPrepend.slice(0, remaining);
    const overflowSkipped = Math.max(0, toPrepend.length - added.length);

    return {
      ok: true,
      mode: 'merge',
      templates: [...added, ...next],
      importedCount: added.length,
      replacedCount,
      skippedCount: skippedCount + overflowSkipped
    };
  }

