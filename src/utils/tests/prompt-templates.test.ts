import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BUILTIN_PROMPT_TEMPLATES,
  COMMAND_PALETTE_CATEGORY_LABELS,
  DEFAULT_COMMAND_PALETTE_ITEMS,
  MAX_CUSTOM_PROMPT_TEMPLATES,
  PROMPT_TEMPLATES_BACKUP_SCHEMA,
  PROMPT_TEMPLATE_COMMAND_PREFIX,
  buildCommandPaletteItemsWithTemplates,
  buildPromptTemplateCommandItems,
  deleteCustomPromptTemplate,
  exportCustomPromptTemplatesBackup,
  filterCommandPaletteItems,
  getAllPromptTemplates,
  normalizeCustomPromptTemplates,
  normalizePromptTemplateId,
  parseCustomPromptTemplatesImport,
  parsePromptTemplateCommandId,
  resolveActivePromptTemplate,
  resolvePromptTemplateSuffix,
  upsertCustomPromptTemplate
} from '../userscript-helpers';
import { loadUserscriptVmHarness } from './vm-harness';

test('prompt template helpers validate IDs, enforce limits, and support CRUD cleanly', () => {
  assert.ok(BUILTIN_PROMPT_TEMPLATES.length >= 4);
  assert.equal(normalizePromptTemplateId('__proto__'), '');
  assert.equal(normalizePromptTemplateId('constructor'), '');
  assert.equal(normalizePromptTemplateId('prototype'), '');
  assert.equal(normalizePromptTemplateId('none'), '');
  assert.equal(normalizePromptTemplateId('  Investor Brief!!  '), 'investor-brief');

  const missingLabel = upsertCustomPromptTemplate([], { label: '   ', instruction: 'Do stuff' });
  assert.ok(missingLabel.error);
  assert.equal(missingLabel.template, null);

  const missingInstr = upsertCustomPromptTemplate([], { label: 'Empty', instruction: '  ' });
  assert.ok(missingInstr.error);
  assert.equal(missingInstr.template, null);

  const created = upsertCustomPromptTemplate([], {
    label: 'Action Plan',
    description: 'Custom colliding name',
    instruction: 'Focus on owner and deadline.'
  }, 1000);
  assert.equal(created.error, undefined);
  assert.ok(created.template);
  // Collides with built-in "action-plan" so slug gets disambiguated
  assert.equal(created.template!.id, 'action-plan-2');
  assert.equal(created.templates.length, 1);

  const updated = upsertCustomPromptTemplate(created.templates, {
    id: created.template!.id,
    label: 'Action Plan v2',
    description: 'Updated description',
    instruction: 'List owners, dates, and risks.'
  }, 2000);
  assert.equal(updated.error, undefined);
  assert.equal(updated.template!.id, 'action-plan-2');
  assert.equal(updated.template!.label, 'Action Plan v2');
  assert.equal(updated.template!.updatedAt, 2000);

  const all = getAllPromptTemplates(updated.templates);
  assert.equal(all.length, BUILTIN_PROMPT_TEMPLATES.length + 1);

  const resolved = resolveActivePromptTemplate('action-plan-2', updated.templates);
  assert.equal(resolved?.label, 'Action Plan v2');
  assert.match(resolvePromptTemplateSuffix('action-plan-2', updated.templates), /Custom prompt template \(Action Plan v2\):/);
  assert.equal(resolvePromptTemplateSuffix('', updated.templates), '');
  assert.equal(resolvePromptTemplateSuffix('missing', updated.templates), '');

  // Normalization dedupes, ignores built-in collisions, and caps at MAX_CUSTOM_PROMPT_TEMPLATES
  const overflow = Array.from({ length: MAX_CUSTOM_PROMPT_TEMPLATES + 5 }, (_, i) => ({
    id: `tpl-${i}`,
    label: `Template ${i}`,
    instruction: `Instruction ${i}`
  }));
  overflow.unshift({ id: 'eli5', label: 'Shadowed', instruction: 'No' });
  const norm = normalizeCustomPromptTemplates(overflow);
  assert.equal(norm.length, MAX_CUSTOM_PROMPT_TEMPLATES);
  assert.ok(norm.every((t) => t.id !== 'eli5'));

  const deleted = deleteCustomPromptTemplate(updated.templates, 'action-plan-2');
  assert.equal(deleted.length, 0);
});

test('userscript VM prompt templates achieve zero-drift parity with TS helpers and inject into buildSummaryPrompt()', () => {
  const harness = loadUserscriptVmHarness();
  const api = harness.u;

  assert.equal(api.MAX_CUSTOM_PROMPT_TEMPLATES, MAX_CUSTOM_PROMPT_TEMPLATES);
  assert.deepEqual(
    JSON.parse(JSON.stringify(api.BUILTIN_PROMPT_TEMPLATES.map((t: any) => ({ id: t.id, label: t.label, instruction: t.instruction })))),
    BUILTIN_PROMPT_TEMPLATES.map((t) => ({ id: t.id, label: t.label, instruction: t.instruction }))
  );

  for (const rawId of ['__proto__', 'constructor', 'none', ' My Custom #1! ']) {
    assert.equal(api.normalizePromptTemplateId(rawId), normalizePromptTemplateId(rawId));
  }

  const tsUpsert = upsertCustomPromptTemplate([], {
    label: 'Board Memo',
    description: 'Concise exec brief',
    instruction: 'Start with a 3-bullet executive decision summary.'
  }, 5555);
  const vmUpsert = api.upsertCustomPromptTemplate([], {
    label: 'Board Memo',
    description: 'Concise exec brief',
    instruction: 'Start with a 3-bullet executive decision summary.'
  }, 5555);
  assert.deepEqual(JSON.parse(JSON.stringify(vmUpsert)), tsUpsert);

  api.setCustomPromptTemplates(vmUpsert.templates);
  api.setActivePromptTemplateId(vmUpsert.template.id);
  assert.equal(api.getActivePromptTemplateId(), 'board-memo');
  assert.equal(
    api.resolvePromptTemplateSuffix(api.getActivePromptTemplateId(), api.getCustomPromptTemplates()),
    resolvePromptTemplateSuffix(tsUpsert.template!.id, tsUpsert.templates)
  );

  // Check buildSummaryPrompt() source includes template suffix injection and zero native confirm()/alert()
  const winCore = fs.readFileSync(path.resolve(process.cwd(), 'userscript/src/07a1b-window-constructor-and-core-jobs.js'), 'utf8');
  assert.match(winCore, /resolvePromptTemplateSuffix\(getActivePromptTemplateId\(\),\s*getCustomPromptTemplates\(\)\)/);

  const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'userscript/src/08a1b1-settings-dialog-summaries-and-templates.js'), 'utf8');
  assert.match(settingsSrc, /yt-settings-template-select/);
  assert.match(settingsSrc, /yt-template-preset-chips/);
  assert.match(settingsSrc, /yt-template-export-btn/);
  assert.match(settingsSrc, /yt-template-copy-btn/);
  assert.match(settingsSrc, /yt-template-import-file-btn/);
  assert.match(settingsSrc, /yt-template-paste-input/);
  assert.match(settingsSrc, /showShadowConfirmDialog/);
  assert.doesNotMatch(settingsSrc, /\.innerHTML\s*=|\b(?:window\.)?(?:confirm|alert)\(/);

  const simManagerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/settings/PromptTemplatesManager.tsx'), 'utf8');
  assert.doesNotMatch(simManagerSrc, /\.innerHTML\s*=|\b(?:window\.)?(?:confirm|alert)\(/);
});

test('custom prompt templates appear in Command Palette actions with full TS/userscript VM parity', () => {
  const custom = upsertCustomPromptTemplate([], {
    label: 'Board Brief',
    description: 'Executive board recap',
    instruction: 'Summarize KPIs and risks.'
  }, 9000).templates;

  assert.equal(COMMAND_PALETTE_CATEGORY_LABELS.templates, 'Prompt Templates');
  assert.equal(PROMPT_TEMPLATE_COMMAND_PREFIX, 'apply-template:');

  const tsItems = buildPromptTemplateCommandItems(custom, 'board-brief');
  assert.equal(tsItems.length, 1 + BUILTIN_PROMPT_TEMPLATES.length + 1);
  assert.equal(tsItems[0].id, 'apply-template:default');
  const boardItem = tsItems.find((i) => i.id === 'apply-template:board-brief');
  assert.ok(boardItem);
  assert.equal(boardItem!.title, 'Use Template: Board Brief');
  assert.match(boardItem!.description, /^\(Active\)/);

  const combined = buildCommandPaletteItemsWithTemplates(DEFAULT_COMMAND_PALETTE_ITEMS, custom, 'board-brief');
  assert.equal(combined.length, DEFAULT_COMMAND_PALETTE_ITEMS.length + tsItems.length);

  const matched = filterCommandPaletteItems(combined, 'board brief', { platform: 'simulator' });
  assert.equal(matched[0]?.id, 'apply-template:board-brief');

  assert.deepEqual(parsePromptTemplateCommandId('apply-template:default'), { matched: true, templateId: '' });
  assert.deepEqual(parsePromptTemplateCommandId('apply-template:board-brief'), { matched: true, templateId: 'board-brief' });
  assert.deepEqual(parsePromptTemplateCommandId('open-settings'), { matched: false, templateId: '' });

  const harness = loadUserscriptVmHarness();
  const api = harness.u;
  assert.equal(api.COMMAND_PALETTE_CATEGORY_LABELS.templates, 'Prompt Templates');
  assert.equal(api.PROMPT_TEMPLATE_COMMAND_PREFIX, PROMPT_TEMPLATE_COMMAND_PREFIX);
  assert.deepEqual(
    JSON.parse(JSON.stringify(api.buildPromptTemplateCommandItems(custom, 'board-brief'))),
    tsItems
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(api.parsePromptTemplateCommandId('apply-template:default'))),
    { matched: true, templateId: '' }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(api.parsePromptTemplateCommandId('apply-template:board-brief'))),
    { matched: true, templateId: 'board-brief' }
  );
});

test('custom prompt templates JSON export/import handles merge, replace, bare arrays, validation, caps, and VM parity', () => {
  const existing = upsertCustomPromptTemplate([], {
    label: 'Board Memo',
    description: 'Original desc',
    instruction: 'Original instructions.'
  }, 1000).templates;

  const backup = exportCustomPromptTemplatesBackup(existing, 2000);
  assert.equal(backup.schema, PROMPT_TEMPLATES_BACKUP_SCHEMA);
  assert.equal(backup.version, '2.13.0');
  assert.equal(backup.count, 1);
  assert.equal(backup.exportedAt, new Date(2000).toISOString());

  // Error cases
  assert.equal(parseCustomPromptTemplatesImport('   ', existing).ok, false);
  assert.equal(parseCustomPromptTemplatesImport('{bad json', existing).ok, false);
  assert.equal(
    parseCustomPromptTemplatesImport(JSON.stringify({ schema: 'other-schema-v1', templates: [] }), existing).ok,
    false
  );
  assert.equal(parseCustomPromptTemplatesImport(JSON.stringify({ notTemplates: 1 }), existing).ok, false);
  assert.equal(
    parseCustomPromptTemplatesImport(
      JSON.stringify([{ id: 'eli5', label: 'BuiltIn Shadow', instruction: 'Skip me' }]),
      existing
    ).ok,
    false
  );

  // Merge: update existing + add new + skip built-in + skip invalid + skip duplicate
  const incomingPayload = {
    schema: PROMPT_TEMPLATES_BACKUP_SCHEMA,
    version: '2.13.0',
    templates: [
      { id: 'board-memo', label: 'Board Memo v2', description: 'Updated', instruction: 'New exec brief.' },
      { id: 'study-notes', label: 'Study Notes', description: 'Flashcards', instruction: 'Add Q&A cards.' },
      { id: 'study-notes', label: 'Duplicate Study', instruction: 'Dup.' },
      { id: 'action-plan', label: 'Built-in Override', instruction: 'Should skip.' },
      { id: 'missing-instr', label: 'No Instr', instruction: '' }
    ]
  };
  const merged = parseCustomPromptTemplatesImport(JSON.stringify(incomingPayload), existing, 'merge', 3000);
  assert.equal(merged.ok, true);
  assert.equal(merged.mode, 'merge');
  assert.equal(merged.importedCount, 1);
  assert.equal(merged.replacedCount, 1);
  assert.equal(merged.skippedCount, 3);
  assert.equal(merged.templates.length, 2);
  assert.equal(merged.templates[0].id, 'study-notes');
  assert.equal(merged.templates[1].label, 'Board Memo v2');

  // Replace mode with bare array + cap enforcement
  const many = Array.from({ length: MAX_CUSTOM_PROMPT_TEMPLATES + 3 }, (_, i) => ({
    id: `bulk-${i}`,
    label: `Bulk ${i}`,
    instruction: `Rule ${i}`
  }));
  const replaced = parseCustomPromptTemplatesImport(JSON.stringify(many), existing, 'replace', 4000);
  assert.equal(replaced.ok, true);
  assert.equal(replaced.mode, 'replace');
  assert.equal(replaced.importedCount, MAX_CUSTOM_PROMPT_TEMPLATES);
  assert.equal(replaced.skippedCount, 3);
  assert.equal(replaced.templates.length, MAX_CUSTOM_PROMPT_TEMPLATES);

  // Zero-drift parity against userscript VM harness
  const harness = loadUserscriptVmHarness();
  const api = harness.u;
  assert.equal(api.PROMPT_TEMPLATES_BACKUP_SCHEMA, PROMPT_TEMPLATES_BACKUP_SCHEMA);
  assert.deepEqual(
    JSON.parse(JSON.stringify(api.exportCustomPromptTemplatesBackup(existing, 2000))),
    backup
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(api.parseCustomPromptTemplatesImport(JSON.stringify(incomingPayload), existing, 'merge', 3000))),
    merged
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(api.parseCustomPromptTemplatesImport(JSON.stringify(many), existing, 'replace', 4000))),
    replaced
  );
});


