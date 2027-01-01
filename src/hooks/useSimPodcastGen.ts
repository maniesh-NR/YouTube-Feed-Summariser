import { type Accessor, type Setter } from 'solid-js';
import {
  appendPodcastEpisodeTurns,
  buildDeterministicPodcastEpisodePart,
  buildDeterministicPodcastInteractionResponse,
  canPodcastInteractionPlayOnCompletion,
  createPodcastEpisodeId,
  isAsyncContextMatch,
  splicePodcastInteractionTurns,
  splitSummaryIntoPodcastSections,
  type PodcastEpisode,
  type PodcastHost
} from '../utils/userscript-helpers';
import {
  captureSimCacheAsyncToken,
  isSimCacheWriteSuppressed,
  saveSimPodcastEpisode,
  type SimStorageLike
} from '../utils/simulator-storage';
import type { MockVideo } from '../components/SimulatorTypes';
import type { SimWindowVoicePodcastRef } from './useSimVoiceAndPodcastGen';

export interface UseSimPodcastGenOptions {
  openWindowsRef: { current: Record<string, SimWindowVoicePodcastRef | undefined> };
  isMountedRef: { current: boolean };
  podcastGenSeqRef: { current: Record<string, number> };
  podcastGenTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  podcastInteractSeqRef: { current: Record<string, number> };
  podcastInteractTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  podcastEpisodesRef: { current: Record<string, PodcastEpisode | null> };
  podcastEpisodes: Accessor<Record<string, PodcastEpisode | null>>;
  setPodcastEpisodes: Setter<Record<string, PodcastEpisode | null>>;
  setPodcastGenerating: Setter<Record<string, boolean>>;
  setPodcastInteracting: Setter<Record<string, boolean>>;
  setPodcastActiveTurnIdx: Setter<Record<string, number>>;
  setPodcastPlaybackStatus: Setter<Record<string, 'idle' | 'playing' | 'paused'>>;
  podcastActiveTurnIdx: Accessor<Record<string, number>>;
  podcastQaDraft: Accessor<Record<string, string>>;
  setPodcastQaDraft: Setter<Record<string, string>>;
  continueAudioOnMinimize: Accessor<boolean>;
  stopPodcastPlayback: (videoId: string) => void;
  pausePodcastPlayback: (videoId: string) => void;
  playPodcastTurns: (videoId: string, ep: PodcastEpisode, startIdx: number) => void;
  cancelWindowPodcastInteraction: (videoId: string) => void;
  clearTimerMapKey: (mapObj: Record<string, ReturnType<typeof setTimeout>>, key: string) => void;
  getPodcastHostsForVideo: (videoId: string) => PodcastHost[];
  showTtsToast: (msg: string, videoId?: string) => void;
  announceLive: (msg: string) => void;
  getStorage: () => SimStorageLike | null;
}

export function useSimPodcastGen(opts: UseSimPodcastGenOptions) {
  const {
    openWindowsRef,
    isMountedRef,
    podcastGenSeqRef,
    podcastGenTimersRef,
    podcastInteractSeqRef,
    podcastInteractTimersRef,
    podcastEpisodesRef,
    podcastEpisodes,
    setPodcastEpisodes,
    setPodcastGenerating,
    setPodcastInteracting,
    setPodcastActiveTurnIdx,
    setPodcastPlaybackStatus,
    podcastActiveTurnIdx,
    podcastQaDraft,
    setPodcastQaDraft,
    continueAudioOnMinimize,
    stopPodcastPlayback,
    pausePodcastPlayback,
    playPodcastTurns,
    cancelWindowPodcastInteraction,
    clearTimerMapKey,
    getPodcastHostsForVideo,
    showTtsToast,
    announceLive,
    getStorage
  } = opts;

  const handleGeneratePodcast = (video: MockVideo) => {
    if (!openWindowsRef.current[video.id]) return;
    stopPodcastPlayback(video.id);
    cancelWindowPodcastInteraction(video.id);
    clearTimerMapKey(podcastGenTimersRef.current, video.id);
    const genSeq = (podcastGenSeqRef.current[video.id] || 0) + 1;
    podcastGenSeqRef.current[video.id] = genSeq;
    const cacheAsyncToken = captureSimCacheAsyncToken(getStorage(), video.id);
    const expectedEpisodeId = createPodcastEpisodeId(genSeq);
    const hosts = getPodcastHostsForVideo(video.id);
    setPodcastGenerating((prev) => ({ ...prev, [video.id]: true }));

    const sections = splitSummaryIntoPodcastSections(video.summary, 680);
    const totalParts = Math.max(1, sections.length);

    podcastGenTimersRef.current[video.id] = setTimeout(() => {
      delete podcastGenTimersRef.current[video.id];
      if (
        !isMountedRef.current ||
        podcastGenSeqRef.current[video.id] !== genSeq ||
        !openWindowsRef.current[video.id] ||
        isSimCacheWriteSuppressed(
          getStorage(),
          video.id,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(openWindowsRef.current)
        )
      ) {
        return;
      }
      const part1 = buildDeterministicPodcastEpisodePart({
        videoTitle: video.title,
        sectionText: sections[0] || video.summary,
        partIndex: 0,
        totalParts,
        hosts,
        startTurnNumber: 1
      });
      // Ensure Part 1 introduces all configured hosts cleanly and has >= 5 turns for rich opening dialogue
      const existingSpeakers = new Set(part1.turns.map((t) => t.speaker));
      let extraTurnSeq = part1.turns.length;
      for (const h of hosts) {
        if (!existingSpeakers.has(h.name)) {
          extraTurnSeq += 1;
          part1.turns.push({
            id: `pod_turn_${extraTurnSeq}`,
            speaker: h.name,
            role: h.role,
            voiceName: h.voiceName,
            pitch: h.pitch,
            text: `Looking closely at the opening evidence, the framing around "${video.title}" sets up key engineering tradeoffs ahead.`,
            timestampSec: 0
          });
          existingSpeakers.add(h.name);
        }
      }
      while (part1.turns.length < 5 && hosts.length > 0) {
        extraTurnSeq += 1;
        const h = hosts[(extraTurnSeq - 1) % hosts.length];
        part1.turns.push({
          id: `pod_turn_${extraTurnSeq}`,
          speaker: h.name,
          role: h.role,
          voiceName: h.voiceName,
          pitch: h.pitch,
          text: totalParts > 1
            ? `That gives a clear baseline before diving into the next mechanism covered in the summary.`
            : `Connecting all of those constraints clarifies the practical takeaway for builders.`,
          timestampSec: 0
        });
      }

      const initialEp: PodcastEpisode = {
        episodeId: expectedEpisodeId,
        title: part1.title,
        hostCount: hosts.length,
        hosts,
        turns: part1.turns,
        createdAt: Date.now(),
        isComplete: totalParts === 1,
        generatedParts: 1,
        totalParts
      };
      setPodcastEpisodes((prev) => ({ ...prev, [video.id]: initialEp }));
      const podSaveRes = saveSimPodcastEpisode(
        getStorage(),
        video.id,
        initialEp,
        Object.keys(openWindowsRef.current),
        cacheAsyncToken
      );
      setPodcastGenerating((prev) => ({ ...prev, [video.id]: false }));
      setPodcastActiveTurnIdx((prev) => ({ ...prev, [video.id]: 0 }));
      setPodcastPlaybackStatus((prev) => ({ ...prev, [video.id]: 'idle' }));
      if (!podSaveRes.ok && (podSaveRes.reason === 'quota_exceeded' || podSaveRes.reason === 'oversized_entry')) {
        showTtsToast('Podcast kept in open window (persistent storage full or limit reached).', video.id);
      } else {
        showTtsToast(
          totalParts > 1
            ? `Podcast Part 1/${totalParts} ready (${initialEp.turns.length} turns) — composing rest live…`
            : `Podcast ready (${initialEp.hostCount} hosts · ${initialEp.turns.length} turns)`,
          video.id
        );
      }
      announceLive(
        totalParts > 1
          ? `Podcast part 1 of ${totalParts} ready with ${initialEp.hostCount} hosts`
          : `Podcast generated with ${initialEp.hostCount} hosts`
      );

      // Stream remaining summary parts progressively so full summary is covered without blocking initial playback
      if (totalParts > 1) {
        const appendRemaining = (partIdx: number, curStartSeq: number) => {
          if (
            partIdx >= totalParts ||
            !isMountedRef.current ||
            podcastGenSeqRef.current[video.id] !== genSeq ||
            !openWindowsRef.current[video.id]
          ) {
            return;
          }
          clearTimerMapKey(podcastGenTimersRef.current, video.id);
          podcastGenTimersRef.current[video.id] = setTimeout(() => {
            delete podcastGenTimersRef.current[video.id];
            const liveWin = openWindowsRef.current[video.id];
            const curEpLive = podcastEpisodesRef.current[video.id];
            if (
              !isMountedRef.current ||
              isSimCacheWriteSuppressed(
                getStorage(),
                video.id,
                cacheAsyncToken.cacheEpoch,
                cacheAsyncToken.videoEpoch,
                Object.keys(openWindowsRef.current)
              ) ||
              !isAsyncContextMatch(
                {
                  genToken: genSeq,
                  videoId: video.id,
                  episodeId: expectedEpisodeId
                },
                {
                  closed: !liveWin,
                  genToken: podcastGenSeqRef.current[video.id],
                  videoId: video.id,
                  episodeId: curEpLive?.episodeId
                }
              )
            ) {
              return;
            }
            const nextPart = buildDeterministicPodcastEpisodePart({
              videoTitle: video.title,
              sectionText: sections[partIdx],
              partIndex: partIdx,
              totalParts,
              hosts,
              startTurnNumber: curStartSeq + 1
            });
            let nextUpdatedEp: PodcastEpisode | null = null;
            setPodcastEpisodes((prev) => {
              const curEp = prev[video.id];
              if (!curEp || curEp.episodeId !== expectedEpisodeId) return prev;
              nextUpdatedEp = {
                ...appendPodcastEpisodeTurns(curEp, nextPart.turns, {
                  generatedParts: partIdx + 1,
                  totalParts,
                  isComplete: partIdx + 1 >= totalParts
                }),
                episodeId: expectedEpisodeId
              };
              return { ...prev, [video.id]: nextUpdatedEp };
            });
            if (nextUpdatedEp) {
              saveSimPodcastEpisode(
                getStorage(),
                video.id,
                nextUpdatedEp,
                Object.keys(openWindowsRef.current),
                cacheAsyncToken
              );
            }
            if (partIdx + 1 >= totalParts) {
              showTtsToast(`Full podcast script ready (${totalParts} parts)`, video.id);
              announceLive('Full multi-part podcast script completed');
            } else {
              appendRemaining(partIdx + 1, curStartSeq + nextPart.turns.length);
            }
          }, 220);
        };
        appendRemaining(1, initialEp.turns.length);
      }
    }, 150);
  };

  const handleSubmitPodcastInteraction = (
    video: MockVideo,
    queryOverride?: string,
    isVoice = false
  ) => {
    const ep = podcastEpisodes()[video.id];
    const startWin = openWindowsRef.current[video.id];
    if (!ep || !startWin || startWin.mode !== 'podcast') return;
    const rawQuery = (queryOverride ?? podcastQaDraft()[video.id] ?? '').trim();
    if (!rawQuery) return;

    clearTimerMapKey(podcastInteractTimersRef.current, video.id);
    const opSeq = (podcastInteractSeqRef.current[video.id] =
      (podcastInteractSeqRef.current[video.id] || 0) + 1);
    const expectedGenSeq = podcastGenSeqRef.current[video.id] || 0;
    const expectedEpisodeId = ep.episodeId || '';
    const cacheAsyncToken = captureSimCacheAsyncToken(getStorage(), video.id);

    pausePodcastPlayback(video.id);
    setPodcastQaDraft((prev) => ({ ...prev, [video.id]: '' }));
    setPodcastInteracting((prev) => ({ ...prev, [video.id]: true }));

    podcastInteractTimersRef.current[video.id] = setTimeout(() => {
      delete podcastInteractTimersRef.current[video.id];
      const liveWin = openWindowsRef.current[video.id];
      const curEp = podcastEpisodesRef.current[video.id];
      if (
        !isMountedRef.current ||
        !curEp ||
        isSimCacheWriteSuppressed(
          getStorage(),
          video.id,
          cacheAsyncToken.cacheEpoch,
          cacheAsyncToken.videoEpoch,
          Object.keys(openWindowsRef.current)
        ) ||
        !isAsyncContextMatch(
          {
            opSeq,
            genToken: expectedGenSeq,
            videoId: video.id,
            mode: 'podcast',
            episodeId: expectedEpisodeId || undefined
          },
          {
            closed: !liveWin,
            opSeq: podcastInteractSeqRef.current[video.id],
            genToken: podcastGenSeqRef.current[video.id] || 0,
            videoId: video.id,
            mode: liveWin?.mode,
            episodeId: curEp.episodeId || ''
          }
        )
      ) {
        return;
      }

      const hosts = curEp.hosts.length >= 2 ? curEp.hosts : getPodcastHostsForVideo(video.id);
      const { userTurn, responseTurns } = buildDeterministicPodcastInteractionResponse({
        videoTitle: video.title,
        summaryText: video.summary,
        hosts,
        listenerQuery: rawQuery,
        isVoice
      });
      const curIdx = podcastActiveTurnIdx()[video.id] ?? 0;
      const spliced = splicePodcastInteractionTurns(curEp.turns, curIdx, userTurn, responseTurns);
      const updatedEp: PodcastEpisode = { ...curEp, turns: spliced.nextTurns, updatedAt: Date.now() };
      setPodcastEpisodes((prev) => ({ ...prev, [video.id]: updatedEp }));
      const qaSaveRes = saveSimPodcastEpisode(
        getStorage(),
        video.id,
        updatedEp,
        Object.keys(openWindowsRef.current),
        cacheAsyncToken
      );
      setPodcastInteracting((prev) => ({ ...prev, [video.id]: false }));
      setPodcastActiveTurnIdx((prev) => ({ ...prev, [video.id]: spliced.firstResponseIndex }));
      if (!qaSaveRes.ok && qaSaveRes.reason === 'quota_exceeded') {
        showTtsToast('Hosts answered (browser storage full — kept in open window).', video.id);
      } else {
        showTtsToast('Hosts are answering your question', video.id);
      }
      announceLive('Podcast hosts responded to your question');
      if (
        liveWin &&
        canPodcastInteractionPlayOnCompletion({
          closed: false,
          mode: liveWin.mode,
          isOpen: !liveWin.minimized,
          continueAudioOnMinimize: continueAudioOnMinimize()
        })
      ) {
        playPodcastTurns(video.id, updatedEp, spliced.firstResponseIndex);
      }
    }, 180);
  };

  return {
    handleGeneratePodcast,
    handleSubmitPodcastInteraction
  };
}
