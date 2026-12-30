import { copyTextWithFallback } from '../../utils/clipboard';
import type { SettingsExportPayload } from '../../utils/userscript-helpers';

export interface TransferStatus {
  kind: 'success' | 'error';
  message: string;
}

export function downloadSettingsPayload(payload: SettingsExportPayload): TransferStatus {
  const jsonText = JSON.stringify(payload, null, 2);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `youtube-feed-summariser-settings-${dateStamp}.json`;
  try {
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const keyMsg = payload.includesApiKeys
      ? `${payload.apiKeys?.length || 0} API key(s) included`
      : 'API keys excluded';
    return {
      kind: 'success',
      message: `Exported settings to ${filename} (${keyMsg}).`
    };
  } catch (_) {
    return { kind: 'error', message: 'Could not trigger browser download.' };
  }
}

export async function copySettingsPayload(payload: SettingsExportPayload): Promise<TransferStatus> {
  const jsonText = JSON.stringify(payload, null, 2);
  const res = await copyTextWithFallback(jsonText);
  if (res.ok) {
    const keyMsg = payload.includesApiKeys
      ? `${payload.apiKeys?.length || 0} API key(s) included`
      : 'API keys excluded';
    return {
      kind: 'success',
      message: `Copied settings JSON to clipboard (${keyMsg}).`
    };
  }
  return {
    kind: 'error',
    message: 'Clipboard unavailable; use Export (.json) download instead.'
  };
}

export function formatImportSettingsStatus(result: {
  ok: boolean;
  error?: string;
  importedCount?: number;
  importedKeysCount?: number;
}): TransferStatus {
  if (result.ok) {
    const parts: string[] = [];
    if (result.importedCount) parts.push(`${result.importedCount} setting(s)`);
    if (result.importedKeysCount) parts.push(`${result.importedKeysCount} API key(s)`);
    return {
      kind: 'success',
      message: `Imported ${parts.join(' and ') || 'settings'} successfully.`
    };
  }
  return {
    kind: 'error',
    message: result.error || 'Could not import settings JSON.'
  };
}
