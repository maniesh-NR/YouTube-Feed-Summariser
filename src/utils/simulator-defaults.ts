import type { SummaryDefaultOpts } from '../components/SettingsModal';

export const DEFAULT_SIM_SUMMARY_OPTS: SummaryDefaultOpts = {
  transcriptMode: 'fast',
  fc: true,
  autoFactCheck: true,
  src: true,
  img: true,
  gen: false,
  gsearch: true,
  gmaps: false,
  code: false,
  fallback: true,
  txFallback: true,
  think: '',
  mres: '',
  retries: 2,
  factModel: '',
  imgModel: '',
  imgAspect: ''
};
