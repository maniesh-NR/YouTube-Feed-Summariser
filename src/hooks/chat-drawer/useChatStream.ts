import { createSignal, onCleanup, type Accessor } from 'solid-js';
import {
  MAX_CHAT_SERVER_MESSAGE_CHARS,
  appendChatMessageVersion,
  buildChatHistoryPayload,
  parseSseChunkBuffer,
  prepareEditAndResendMessages,
  prepareInPlaceRegeneratePlan,
  replaceActiveChatMessageVersion,
  selectChatMessageVersion,
  type ChatMessage,
  type ChatModelId,
  type ChatSystemRole,
  type ChatVideoContext
} from '../../utils/chat-drawer';

export interface UseChatStreamOptions {
  messages: Accessor<ChatMessage[]>;
  setMessages: (updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
  activeRole: Accessor<ChatSystemRole>;
  selectedModel: Accessor<ChatModelId>;
  includeVideoContext: Accessor<boolean>;
  getResolvedVideoContext: () => ChatVideoContext | null;
  getInputVal: Accessor<string>;
  clearInputVal: () => void;
  getEditMsgDraft: Accessor<string>;
  clearEditingMessage: () => void;
  onScrollToBottom: () => void;
}

export function useChatStream(opts: UseChatStreamOptions) {
  const [streaming, setStreaming] = createSignal(false);
  const [streamModelLabel, setStreamModelLabel] = createSignal<string>(
    opts.selectedModel() || 'gemini-helium'
  );
  const [streamFallbackFrom, setStreamFallbackFrom] = createSignal<string | null>(null);
  const [streamingMsgId, setStreamingMsgId] = createSignal<string | null>(null);
  const [streamingMsgIsRetry, setStreamingMsgIsRetry] = createSignal(false);

  let activeAbortController: AbortController | null = null;

  const handleStopStream = () => {
    activeAbortController?.abort();
    activeAbortController = null;
    setStreaming(false);
  };

  onCleanup(() => {
    activeAbortController?.abort();
  });

  const executeChatTurn = async (
    promptText: string,
    displayMessages: ChatMessage[],
    historyMessages: ChatMessage[],
    clearInput: boolean,
    replaceTarget?: { msgId: string; isRetry: boolean; previousContent: string }
  ) => {
    const text = promptText.trim();
    if (!text || text.length > MAX_CHAT_SERVER_MESSAGE_CHARS || streaming()) return;

    const historyPayload = buildChatHistoryPayload(historyMessages);
    const role = opts.activeRole();
    const context = opts.includeVideoContext() ? opts.getResolvedVideoContext() : null;
    const chosenModel = opts.selectedModel() || 'gemini-helium';

    opts.setMessages(displayMessages);
    if (clearInput) {
      opts.clearInputVal();
    }

    const assistantId = replaceTarget ? replaceTarget.msgId : `mod_${Date.now() + 1}`;
    let respondingModel: string = chosenModel;
    let fallbackFrom: string | undefined;

    setStreamModelLabel(chosenModel);
    setStreamFallbackFrom(null);
    setStreamingMsgId(replaceTarget ? replaceTarget.msgId : null);
    setStreamingMsgIsRetry(Boolean(replaceTarget?.isRetry));
    setStreaming(true);
    if (!replaceTarget) {
      queueMicrotask(opts.onScrollToBottom);
    }

    const controller = new AbortController();
    activeAbortController = controller;
    let assistantInserted = false;
    let receivedDelta = false;
    let versionAppended = false;

    const upsertAssistantText = (content: string, isError = false, markDelta = false) => {
      if (markDelta) receivedDelta = true;
      const snapshot = {
        content,
        timestamp: Date.now(),
        roleId: role.id,
        model: respondingModel,
        ...(fallbackFrom ? { fallbackFrom } : {}),
        ...(isError ? { error: true } : {})
      };
      if (replaceTarget) {
        assistantInserted = true;
        const shouldAppend = !versionAppended;
        versionAppended = true;
        opts.setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== assistantId) return m;
            const updated = shouldAppend
              ? appendChatMessageVersion(m, snapshot)
              : replaceActiveChatMessageVersion(m, snapshot);
            return { ...updated, retryPrompt: text };
          })
        );
      } else if (!assistantInserted) {
        assistantInserted = true;
        opts.setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: 'model',
            content: snapshot.content,
            timestamp: snapshot.timestamp,
            roleId: snapshot.roleId,
            model: snapshot.model,
            ...(snapshot.fallbackFrom ? { fallbackFrom: snapshot.fallbackFrom } : {}),
            retryPrompt: text,
            ...(isError ? { error: true } : {})
          }
        ]);
      } else {
        opts.setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== assistantId) return m;
            const next: ChatMessage = {
              ...m,
              content: snapshot.content,
              roleId: snapshot.roleId,
              model: snapshot.model,
              retryPrompt: text,
              timestamp: snapshot.timestamp
            };
            if (snapshot.fallbackFrom) next.fallbackFrom = snapshot.fallbackFrom;
            else delete next.fallbackFrom;
            if (isError) next.error = true;
            else delete next.error;
            return next;
          })
        );
      }
      if (!replaceTarget) {
        queueMicrotask(opts.onScrollToBottom);
      }
    };

    try {
      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream'
        },
        body: JSON.stringify({
          message: text,
          model: chosenModel,
          systemInstruction: role.instruction,
          history: historyPayload,
          context,
          includeContext: Boolean(opts.includeVideoContext() && context),
          stream: true
        }),
        signal: controller.signal
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok && !contentType.includes('text/event-stream')) {
        const errData = (await res.json().catch(() => null)) as { error?: string; model?: string } | null;
        if (errData?.model) respondingModel = errData.model;
        throw new Error(errData?.error || `Request failed (${res.status}).`);
      }

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let streamError: string | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const parsed = parseSseChunkBuffer(buffer, decoder.decode(value, { stream: true }));
          buffer = parsed.rest;
          for (const evt of parsed.events) {
            if (evt.type === 'start') {
              if (evt.model) {
                respondingModel = evt.model;
                setStreamModelLabel(evt.model);
              }
              fallbackFrom = evt.fallbackFrom;
              setStreamFallbackFrom(evt.fallbackFrom || null);
            } else if (evt.type === 'delta' && evt.text) {
              if (evt.model) {
                respondingModel = evt.model;
                setStreamModelLabel(evt.model);
              }
              accumulated += evt.text;
              upsertAssistantText(accumulated, false, true);
            } else if (evt.type === 'done') {
              if (evt.model) respondingModel = evt.model;
              if (evt.fallbackFrom) fallbackFrom = evt.fallbackFrom;
              if (evt.reply && !accumulated) {
                accumulated = evt.reply;
                upsertAssistantText(accumulated, false, true);
              }
            } else if (evt.type === 'error') {
              if (evt.model) respondingModel = evt.model;
              streamError = evt.error;
            }
          }
        }

        if (streamError) {
          throw new Error(streamError);
        }
        if (!accumulated.trim()) {
          upsertAssistantText('No response text was returned by Gemini.', true);
        } else {
          upsertAssistantText(accumulated, false);
        }
      } else {
        const data = (await res.json()) as {
          reply?: string;
          error?: string;
          model?: string;
          fallbackFrom?: string;
        };
        if (data.model) respondingModel = data.model;
        if (data.fallbackFrom) fallbackFrom = data.fallbackFrom;
        if (data.error) throw new Error(data.error);
        upsertAssistantText(data.reply || 'No response text was returned.', false, true);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (replaceTarget && !receivedDelta && !versionAppended) {
          // Leave original message & versions untouched when aborted before first delta
        } else if (!assistantInserted) {
          upsertAssistantText('Generation stopped.', true);
        }
      } else {
        const msg = err instanceof Error ? err.message : 'Could not reach Gemini chat server route.';
        upsertAssistantText(msg, true);
      }
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
      setStreaming(false);
      setStreamingMsgId(null);
      setStreamingMsgIsRetry(false);
      if (!replaceTarget) {
        queueMicrotask(opts.onScrollToBottom);
      }
    }
  };

  const sendPromptText = (rawText: string, clearInput: boolean) => {
    const text = rawText.trim();
    if (!text || rawText.length > MAX_CHAT_SERVER_MESSAGE_CHARS || streaming()) return;
    const baseMessages = opts.messages();
    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
      roleId: opts.activeRole().id
    };
    void executeChatTurn(text, [...baseMessages, userMsg], baseMessages, clearInput);
  };

  const handleSend = () => sendPromptText(opts.getInputVal(), true);

  const handleRetryClean = (targetMsgId: string) => {
    if (streaming()) return;
    const plan = prepareInPlaceRegeneratePlan(opts.messages(), targetMsgId);
    if (!plan) return;
    void executeChatTurn(plan.prompt, opts.messages(), plan.historyBeforeUser, false, {
      msgId: plan.targetMsgId,
      isRetry: plan.isError,
      previousContent: plan.previousContent
    });
  };

  const handleSelectMessageVersion = (targetMsgId: string, nextIndex: number) => {
    if (streaming()) return;
    opts.setMessages((prev) =>
      prev.map((m) => (m.id === targetMsgId ? selectChatMessageVersion(m, nextIndex) : m))
    );
  };

  const handleSaveEditMessage = (targetMsgId: string) => {
    if (streaming()) return;
    const prep = prepareEditAndResendMessages(
      opts.messages(),
      targetMsgId,
      opts.getEditMsgDraft(),
      opts.activeRole().id
    );
    if (!prep) return;
    opts.clearEditingMessage();
    void executeChatTurn(prep.prompt, prep.updatedMessages, prep.historyBeforeEdited, false);
  };

  return {
    streaming,
    streamModelLabel,
    streamFallbackFrom,
    streamingMsgId,
    streamingMsgIsRetry,
    handleStopStream,
    sendPromptText,
    handleSend,
    handleRetryClean,
    handleSelectMessageVersion,
    handleSaveEditMessage
  };
}
