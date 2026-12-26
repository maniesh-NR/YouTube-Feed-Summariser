export function cleanupSimulatorAsyncOnUnmount(opts: {
  isMountedRef: { current: boolean };
  factCheckTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  factCheckSeqRef: { current: Record<string, number> };
  translateTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  translateSeqRef: { current: Record<string, number> };
  followUpTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  followUpSeqRef: { current: Record<string, number> };
  podcastGenTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  podcastGenSeqRef: { current: Record<string, number> };
  podcastInteractTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  podcastInteractSeqRef: { current: Record<string, number> };
  miscTimersRef: { current: Set<ReturnType<typeof setTimeout>> };
  cleanupAllVoiceRecognizers: () => void;
}): void {
  opts.isMountedRef.current = false;
  const timerMaps = [
    [opts.factCheckTimersRef, opts.factCheckSeqRef],
    [opts.translateTimersRef, opts.translateSeqRef],
    [opts.followUpTimersRef, opts.followUpSeqRef],
    [opts.podcastGenTimersRef, opts.podcastGenSeqRef],
    [opts.podcastInteractTimersRef, opts.podcastInteractSeqRef]
  ] as const;

  for (const [timersRef, seqRef] of timerMaps) {
    Object.values(timersRef.current).forEach((t) => clearTimeout(t));
    timersRef.current = {};
    Object.keys(seqRef.current).forEach((key) => {
      seqRef.current[key] = (seqRef.current[key] || 0) + 1;
    });
  }

  Array.from(opts.miscTimersRef.current).forEach((t) => clearTimeout(t));
  opts.miscTimersRef.current.clear();
  opts.cleanupAllVoiceRecognizers();
}
