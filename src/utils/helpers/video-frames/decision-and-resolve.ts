import { formatSecondsToTimestamp } from '../primitives';
import {
  computeStoryboardFrameInfo,
  getVideoThumbnailFallbackUrl,
  type StoryboardConfig
} from '../storyboard';
import { DECISION_COORDINATOR_MODEL } from '../model-catalog';
import {
  NO_BEST_FRAME_CHOICE,
  findMostReplayedHeatmapTimestamp,
  type CandidateVideoFrame,
  type MostReplayedPoint,
  type ParsedFrameDecision,
  type ResolvedVideoFrameSelection
} from './heatmap-and-candidates';

export function buildBestFrameDecisionBody(options: {
  videoTitle?: string;
  aiTitle?: string;
  candidates?: CandidateVideoFrame[];
  heatmapPeak?: MostReplayedPoint | null;
  durationSeconds?: number;
  hasStoryboard?: boolean;
  extraCriteria?: Record<string, string | number | boolean>;
}): Record<string, any> {
  const opts = options || {};
  const candidates = Array.isArray(opts.candidates) ? opts.candidates : [];
  const rawOrigTitle = String(opts.videoTitle || '').replace(/\s+/g, ' ').trim();
  const rawAiTitle = String(opts.aiTitle || '').replace(/\s+/g, ' ').trim();
  const candidateIds = candidates.map((c) => c.id).filter(Boolean);
  const choices = Array.from(new Set([...candidateIds, NO_BEST_FRAME_CHOICE]));
  const candidateSummary = candidates
    .map((c) => `${c.id}@${c.tsStr}: ${c.label.slice(0, 72)}`)
    .join(' | ')
    .slice(0, 480);

  const mergedCriteria: Record<string, string | number | boolean> = {
    ...(opts.extraCriteria || {}),
    ai_title: rawAiTitle.slice(0, 200),
    candidate_count: candidates.length,
    candidate_frames: candidateSummary || 'none',
    duration_seconds: Math.max(0, Math.round(Number(opts.durationSeconds) || 0)),
    has_heatmap_peak: Boolean(opts.heatmapPeak),
    has_storyboard: Boolean(opts.hasStoryboard),
    heatmap_peak_ts: opts.heatmapPeak?.tsStr || '',
    original_title: rawOrigTitle.slice(0, 200)
  };

  const sortedKeys = Object.keys(mergedCriteria)
    .map((k) => k.replace(/[^a-zA-Z0-9_.-]/g, '_'))
    .filter(Boolean)
    .sort();
  const normalizedCriteria: Record<string, string> = {};
  for (const k of sortedKeys) {
    normalizedCriteria[k] = String(mergedCriteria[k]);
  }

  return {
    model: DECISION_COORDINATOR_MODEL,
    questions: {
      thumbnail_frame: {
        type: 'CHOICE',
        prompt: `Select the single candidate frame ID that best visually represents the video and its factual title ("${rawAiTitle || rawOrigTitle}"). Choose ${NO_BEST_FRAME_CHOICE} if there is no particular standout visual frame that uniquely represents the video (for example uniform commentary/talking-head segments), so YouTube's most replayed / most viewed heatmap segment is used instead.`,
        choices,
        criteria: normalizedCriteria
      }
    }
  };
}

export function parseBestFrameDecisionChoice(
  res: any,
  candidates: CandidateVideoFrame[] = []
): ParsedFrameDecision {
  const list = Array.isArray(candidates) ? candidates : [];
  const rawChoice =
    res?.answers?.thumbnail_frame?.choice ??
    res?.answers?.thumbnail_frame?.value ??
    res?.answers?.route?.choice ??
    res?.answers?.route?.value ??
    res?.decisions?.[0]?.answer ??
    res?.choice ??
    res?.selected ??
    '';
  const cleaned = String(rawChoice || '').trim();
  if (!cleaned || cleaned.toUpperCase() === NO_BEST_FRAME_CHOICE) {
    return {
      choice: NO_BEST_FRAME_CHOICE,
      isNoBestFrame: true,
      candidate: null
    };
  }
  const byId = list.find((c) => c.id.toLowerCase() === cleaned.toLowerCase());
  if (byId) {
    return {
      choice: byId.id,
      isNoBestFrame: false,
      candidate: byId
    };
  }
  const byTs = list.find((c) => c.tsStr === cleaned || c.tsStr === cleaned.replace(/[\[\]]/g, ''));
  if (byTs) {
    return {
      choice: byTs.id,
      isNoBestFrame: false,
      candidate: byTs
    };
  }
  return {
    choice: NO_BEST_FRAME_CHOICE,
    isNoBestFrame: true,
    candidate: null
  };
}

export function resolveRepresentativeVideoFrame(options: {
  videoId: string;
  videoTitle?: string;
  aiTitle?: string;
  decisionResult?: any;
  candidates?: CandidateVideoFrame[];
  heatmapMarkers?: unknown;
  durationSeconds?: number;
  storyboardConfig?: StoryboardConfig | null;
}): ResolvedVideoFrameSelection {
  const opts = options || ({} as any);
  const videoId = String(opts.videoId || '').trim();
  const durationSeconds = Math.max(0, Number(opts.durationSeconds) || 0);
  const candidates = Array.isArray(opts.candidates) ? opts.candidates : [];
  const heatmapPeak = opts.heatmapMarkers
    ? findMostReplayedHeatmapTimestamp(opts.heatmapMarkers, durationSeconds)
    : null;

  let seconds = 0;
  let source: ResolvedVideoFrameSelection['source'] = 'storyboard_fallback';
  let reason = '';
  let label = '';
  let heatmapScore: number | undefined = undefined;

  const parsedDecision =
    opts.decisionResult !== undefined && opts.decisionResult !== null
      ? parseBestFrameDecisionChoice(opts.decisionResult, candidates)
      : null;

  if (parsedDecision && !parsedDecision.isNoBestFrame && parsedDecision.candidate) {
    seconds = parsedDecision.candidate.seconds;
    source = 'decision_model';
    label = parsedDecision.candidate.label;
    reason = `gemini-decision-1 selected ${parsedDecision.candidate.tsStr}: ${parsedDecision.candidate.label}`;
  } else if (heatmapPeak) {
    seconds = heatmapPeak.seconds;
    source = 'most_replayed';
    heatmapScore = heatmapPeak.score;
    const matchedCue = candidates.find((c) => Math.abs(c.seconds - heatmapPeak.seconds) <= 20);
    label = matchedCue?.label || 'Most replayed segment';
    reason =
      parsedDecision?.isNoBestFrame
        ? `No single standout frame — fell back to most replayed (${heatmapPeak.tsStr})`
        : `Most replayed segment from YouTube heatmap (${heatmapPeak.tsStr})`;
  } else if (candidates.length > 0 && !(parsedDecision?.isNoBestFrame)) {
    const preferred =
      candidates.find((c) => c.kind === 'summary_frame') ||
      candidates[Math.min(candidates.length - 1, Math.floor(candidates.length / 2))] ||
      candidates[0];
    seconds = preferred.seconds;
    source = 'candidate_fallback';
    label = preferred.label;
    reason = `Representative candidate frame (${preferred.tsStr})`;
  } else if (candidates.length > 0) {
    const mid = candidates[Math.min(candidates.length - 1, Math.floor(candidates.length / 2))];
    seconds = mid.seconds;
    source = 'candidate_fallback';
    label = mid.label;
    reason = `Mid-video candidate frame (${mid.tsStr})`;
  } else {
    seconds = durationSeconds > 0 ? Math.max(2, Math.round(durationSeconds * 0.45)) : 45;
    source = 'storyboard_fallback';
    label = 'Mid-video frame';
    reason = `Mid-video storyboard frame (${formatSecondsToTimestamp(seconds)})`;
  }

  const tsStr = formatSecondsToTimestamp(seconds);
  const storyboardFrame = opts.storyboardConfig
    ? computeStoryboardFrameInfo(opts.storyboardConfig, seconds)
    : null;
  const fallbackUrl = getVideoThumbnailFallbackUrl(videoId, seconds, durationSeconds);

  return {
    seconds,
    tsStr,
    source,
    reason,
    label,
    ...(typeof heatmapScore === 'number' ? { heatmapScore } : {}),
    storyboardFrame,
    fallbackUrl
  };
}
