import type { ComponentProps } from 'solid-js';
import { FeedSimulatorGrid } from './FeedSimulatorGrid';
import { OpenSummaryWindowsLayer } from './OpenSummaryWindowsLayer';
import { SimulatorHistoryLayer } from './SimulatorHistoryLayer';

export interface AppSimulatorViewProps {
  containerRef: (el: HTMLDivElement) => void;
  feedProps: ComponentProps<typeof FeedSimulatorGrid>;
  windowsProps: ComponentProps<typeof OpenSummaryWindowsLayer>;
  historyProps: ComponentProps<typeof SimulatorHistoryLayer>;
}

export function AppSimulatorView(props: AppSimulatorViewProps) {
  return (
    <div ref={props.containerRef} class="p-3 pb-20 sm:p-8 sm:pb-20 max-w-7xl mx-auto space-y-6">
      <FeedSimulatorGrid {...props.feedProps} />
      <OpenSummaryWindowsLayer {...props.windowsProps} />
      <SimulatorHistoryLayer {...props.historyProps} />
    </div>
  );
}
