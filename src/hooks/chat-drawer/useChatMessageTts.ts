import { createEffect, createSignal, on, onCleanup } from 'solid-js';
import { rankBrowserSpeechVoices } from '../../utils/userscript-helpers';
import {
  createSpeechUtterance,
  prepareChatMessageForSpeech
} from '../../utils/chat-drawer';

export interface UseChatMessageTtsOptions {
  isOpen: () => boolean;
  activeThreadId: () => string | undefined;
}

export function useChatMessageTts(options: UseChatMessageTtsOptions) {
  const [ttsMsgId, setTtsMsgId] = createSignal<string | null>(null);
  const [ttsStatus, setTtsStatus] = createSignal<'idle' | 'playing' | 'paused'>('idle');
  let activeUtterance: unknown = null;

  const stopChatTts = () => {
    if (typeof window !== 'undefined' && (window as { speechSynthesis?: SpeechSynthesis }).speechSynthesis) {
      try {
        (window as { speechSynthesis: SpeechSynthesis }).speechSynthesis.cancel();
      } catch {
        // Ignore speech synthesis cancellation errors in restricted browsers
      }
    }
    setTtsMsgId(null);
    setTtsStatus('idle');
    activeUtterance = null;
  };

  createEffect(
    on(options.isOpen, (open) => {
      if (!open) stopChatTts();
    })
  );

  createEffect(
    on(options.activeThreadId, () => {
      stopChatTts();
    })
  );

  onCleanup(() => {
    stopChatTts();
  });

  const toggleMessageTts = (msgId: string, content: string, _role: 'user' | 'model') => {
    if (ttsMsgId() === msgId && (ttsStatus() === 'playing' || ttsStatus() === 'paused')) {
      stopChatTts();
      return;
    }
    stopChatTts();

    const synth =
      typeof window !== 'undefined'
        ? (window as { speechSynthesis?: SpeechSynthesis }).speechSynthesis
        : undefined;
    if (!synth) return;

    const cleaned = prepareChatMessageForSpeech(content);
    if (!cleaned) return;

    let targetVoice: SpeechSynthesisVoice | null = null;
    try {
      const rawVoices = synth.getVoices ? synth.getVoices() : [];
      const ranked = rankBrowserSpeechVoices(rawVoices);
      targetVoice = (ranked[0] as SpeechSynthesisVoice | undefined) || rawVoices[0] || null;
    } catch {
      targetVoice = null;
    }

    const utt = createSpeechUtterance(cleaned, { rate: 1.0, voice: targetVoice });
    if (!utt) return;

    utt.onstart = () => {
      setTtsMsgId(msgId);
      setTtsStatus('playing');
    };
    utt.onend = () => {
      if (ttsMsgId() === msgId) {
        setTtsMsgId(null);
        setTtsStatus('idle');
        activeUtterance = null;
      }
    };
    utt.onerror = () => {
      if (ttsMsgId() === msgId) {
        setTtsMsgId(null);
        setTtsStatus('idle');
        activeUtterance = null;
      }
    };

    activeUtterance = utt;
    void activeUtterance;
    setTtsMsgId(msgId);
    setTtsStatus('playing');
    try {
      synth.speak(utt);
    } catch {
      stopChatTts();
    }
  };

  return {
    ttsMsgId,
    ttsStatus,
    stopChatTts,
    toggleMessageTts
  };
}
