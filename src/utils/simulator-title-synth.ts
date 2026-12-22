import {
  applyAiMadePrefix,
  clampWindowBounds,
  extractDescriptiveTitleFromTranscript,
  parseTranscriptCues,
  sampleTranscriptForOverview,
  sanitizeGeneratedAltTitle,
  stripSponsorAndPromoFromText,
  type WindowBounds
} from './userscript-helpers';
import type { MockVideo } from '../components/SimulatorTypes';

export function synthesizeSimulatorVideoSummaryTitle(
  video: MockVideo,
  isAiTagged: boolean,
  regenSeq = 0
): string {
  const cleanTranscript = stripSponsorAndPromoFromText(video.transcript || '') || (video.transcript || '');
  const cueCount = parseTranscriptCues(cleanTranscript).cues.length;
  const shouldSynthesizeFromTranscript =
    regenSeq > 0 || cueCount >= 5 || !video.aiTitle;

  if (shouldSynthesizeFromTranscript) {
    const largeWindow = sampleTranscriptForOverview(cleanTranscript, 16000);
    const maxTitleChars = 148;
    const baseTitle =
      cueCount >= 5 || !video.aiTitle
        ? sanitizeGeneratedAltTitle(
            extractDescriptiveTitleFromTranscript(largeWindow, { maxChars: maxTitleChars, variantIndex: 0 }) ||
              extractDescriptiveTitleFromTranscript(video.summary || '', { maxChars: maxTitleChars, variantIndex: 0 }) ||
              video.aiTitle ||
              video.title,
            video.originalTitle || video.title,
            { isAiGenerated: isAiTagged }
          )
        : applyAiMadePrefix(video.aiTitle || video.title, isAiTagged);

    const representative =
      extractDescriptiveTitleFromTranscript(largeWindow, { maxChars: maxTitleChars, variantIndex: regenSeq }) ||
      extractDescriptiveTitleFromTranscript(video.summary || '', { maxChars: maxTitleChars, variantIndex: regenSeq }) ||
      video.aiTitle ||
      video.title;
    let candidate = sanitizeGeneratedAltTitle(representative, video.originalTitle || video.title, {
      isAiGenerated: isAiTagged
    });
    if (regenSeq > 0 && candidate === baseTitle && video.summary) {
      const altSummary = extractDescriptiveTitleFromTranscript(video.summary, {
        maxChars: maxTitleChars,
        variantIndex: regenSeq
      });
      if (altSummary) {
        const summaryCandidate = sanitizeGeneratedAltTitle(altSummary, video.originalTitle || video.title, {
          isAiGenerated: isAiTagged
        });
        if (summaryCandidate && summaryCandidate !== candidate) {
          candidate = summaryCandidate;
        }
      }
    }
    if (regenSeq > 0 && candidate === baseTitle) {
      const shifted = extractDescriptiveTitleFromTranscript(largeWindow, {
        maxChars: maxTitleChars,
        variantIndex: regenSeq + 1
      });
      if (shifted) {
        candidate = sanitizeGeneratedAltTitle(shifted, video.originalTitle || video.title, {
          isAiGenerated: isAiTagged
        });
      }
    }
    return candidate;
  }

  return applyAiMadePrefix(video.aiTitle || video.title, isAiTagged);
}

export function computeDefaultSettingsBounds(vw: number, vh: number): WindowBounds {
  const w = Math.min(780, Math.max(360, vw - 40));
  const h = Math.min(680, Math.max(340, vh - 96));
  return clampWindowBounds(
    {
      left: Math.max(16, Math.round((vw - w) / 2)),
      top: Math.max(48, Math.round((vh - h) / 2)),
      width: w,
      height: h
    },
    { width: vw, height: vh },
    360,
    340
  );
}

export function computeDefaultHistoryBounds(vw: number, vh: number): WindowBounds {
  const w = Math.min(720, Math.max(340, vw - 40));
  const h = Math.min(580, Math.max(320, vh - 120));
  return clampWindowBounds(
    {
      left: Math.max(16, Math.round((vw - w) / 2)),
      top: Math.max(84, Math.round((vh - h) / 2)),
      width: w,
      height: h
    },
    { width: vw, height: vh }
  );
}

export function computeDefaultQuickMenuBounds(vw: number, vh: number): WindowBounds {
  return clampWindowBounds(
    { left: 20, top: 68, width: 360, height: 240 },
    { width: vw, height: vh },
    240,
    200
  );
}
