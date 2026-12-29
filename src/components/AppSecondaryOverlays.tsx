import { Show, Suspense, createEffect, createSignal, lazy, type ComponentProps } from 'solid-js';
import { ConfirmDialogModal } from './ConfirmDialogModal';
import { SimulatorConfigOverlays } from './SimulatorConfigOverlays';
import type { AiChatDrawer as AiChatDrawerType } from './AiChatDrawer';
import type { CommandPaletteModal as CommandPaletteModalType } from './CommandPaletteModal';
import type { KeyboardShortcutsModal as KeyboardShortcutsModalType } from './KeyboardShortcutsModal';

const LazyAiChatDrawer = lazy(() =>
  import('./AiChatDrawer').then((mod) => ({ default: mod.AiChatDrawer }))
);
const LazyCommandPaletteModal = lazy(() =>
  import('./CommandPaletteModal').then((mod) => ({ default: mod.CommandPaletteModal }))
);
const LazyKeyboardShortcutsModal = lazy(() =>
  import('./KeyboardShortcutsModal').then((mod) => ({ default: mod.KeyboardShortcutsModal }))
);

export interface AppSecondaryOverlaysProps {
  configOverlaysProps: ComponentProps<typeof SimulatorConfigOverlays>;
  confirmDialogProps: ComponentProps<typeof ConfirmDialogModal>;
  chatDrawerProps: ComponentProps<typeof AiChatDrawerType>;
  commandPaletteProps: ComponentProps<typeof CommandPaletteModalType>;
  shortcutsProps: ComponentProps<typeof KeyboardShortcutsModalType>;
}

export function AppSecondaryOverlays(props: AppSecondaryOverlaysProps) {
  const [chatEverOpened, setChatEverOpened] = createSignal(false);
  const [paletteEverOpened, setPaletteEverOpened] = createSignal(false);
  const [shortcutsEverOpened, setShortcutsEverOpened] = createSignal(false);

  createEffect(() => {
    if (props.chatDrawerProps.open) setChatEverOpened(true);
  });
  createEffect(() => {
    if (props.commandPaletteProps.open) setPaletteEverOpened(true);
  });
  createEffect(() => {
    if (props.shortcutsProps.open) setShortcutsEverOpened(true);
  });

  return (
    <>
      <SimulatorConfigOverlays {...props.configOverlaysProps} />

      <ConfirmDialogModal {...props.confirmDialogProps} />

      <Show when={chatEverOpened() || props.chatDrawerProps.open}>
        <Suspense fallback={null}>
          <LazyAiChatDrawer {...props.chatDrawerProps} />
        </Suspense>
      </Show>

      <Show when={paletteEverOpened() || props.commandPaletteProps.open}>
        <Suspense fallback={null}>
          <LazyCommandPaletteModal {...props.commandPaletteProps} />
        </Suspense>
      </Show>

      <Show when={shortcutsEverOpened() || props.shortcutsProps.open}>
        <Suspense fallback={null}>
          <LazyKeyboardShortcutsModal {...props.shortcutsProps} />
        </Suspense>
      </Show>
    </>
  );
}
