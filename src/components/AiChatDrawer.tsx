import { Show, createEffect, createSignal, onCleanup, onMount, type Component } from 'solid-js';
import { Bot, Check, Copy, Download, Send, Square, Trash2, X } from 'lucide-solid';
import { copyTextWithFallback } from '../utils/clipboard';
import { triggerTextFileDownload } from '../utils/simulator-exports';
import {
  buildChatHistoryPayload,
  buildVideoChatContext,
  formatChatThreadExportMarkdown,
  parseSseChunkBuffer,
  sanitizeMarkdownFilename,
  type ChatMessage,
  type ChatSystemRole,
  type ChatThread,
  type ChatVideoContext
} from '../utils/chat-drawer';
import { ChatMessageList } from './chat-drawer/ChatMessageList';
import { ChatRolePanel } from './chat-drawer/ChatRolePanel';
import { ChatThreadBar } from './chat-drawer/ChatThreadBar';

interface AiChatDrawerProps {
  open: boolean;
  onClose: () => void;
  threads: ChatThread[];
  activeThread: ChatThread;
  onCreateThread: (videoTitle?: string) => void;
  onSelectThread: (threadId: string) => void;
  onRenameThread: (threadId: string, nextTitle: string) => void;
  onDeleteThread: (threadId: string) => void;
  messages: ChatMessage[];
  setMessages: (updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
  allRoles: ChatSystemRole[];
  activeRoleId: string;
  onSelectRoleId: (id: string) => void;
  activeRole: ChatSystemRole;
  onCreateRole: (label: string, instruction: string) => { added: ChatSystemRole | null; error?: string };
  onDeleteRole: (roleId: string) => void;
  onClearHistory: () => void;
  includeVideoContext: boolean;
  onToggleIncludeVideoContext: (enabled: boolean) => void;
  currentVideoContext?: ChatVideoContext | null;
}

export const AiChatDrawer: Component<AiChatDrawerProps> = (props) => {
  const [inputVal, setInputVal] = createSignal('');
  const [streaming, setStreaming] = createSignal(false);
  const [streamModelLabel, setStreamModelLabel] = createSignal('gemini-helium');
  const [streamFallbackFrom, setStreamFallbackFrom] = createSignal<string | null>(null);
  const [showRoleForm, setShowRoleForm] = createSignal(false);
  const [newRoleLabel, setNewRoleLabel] = createSignal('');
  const [newRoleInstruction, setNewRoleInstruction] = createSignal('');
  const [roleError, setRoleError] = createSignal<string | null>(null);
  const [exportStatus, setExportStatus] = createSignal<'idle' | 'copied' | 'downloaded'>('idle');
  const [isRenamingThread, setIsRenamingThread] = createSignal(false);
  const [renameDraft, setRenameDraft] = createSignal('');

  let scrollContainerRef: HTMLDivElement | undefined;
  let inputRef: HTMLTextAreaElement | undefined;
  let renameInputRef: HTMLInputElement | undefined;
  let activeAbortController: AbortController | null = null;
  let exportTimer: ReturnType<typeof setTimeout> | null = null;

  const scrollToBottom = () => {
    if (scrollContainerRef) {
      scrollContainerRef.scrollTop = scrollContainerRef.scrollHeight;
    }
  };

  const startThreadRename = () => {
    setRenameDraft(props.activeThread.title);
    setIsRenamingThread(true);
    queueMicrotask(() => {
      renameInputRef?.focus();
      renameInputRef?.select();
    });
  };

  const cancelThreadRename = () => {
    setIsRenamingThread(false);
    setRenameDraft('');
  };

  const saveThreadRename = () => {
    const cleaned = renameDraft().trim();
    if (cleaned) {
      props.onRenameThread(props.activeThread.id, cleaned);
    }
    setIsRenamingThread(false);
    setRenameDraft('');
  };

  createEffect(() => {
    void props.activeThread.id;
    setIsRenamingThread(false);
    setRenameDraft('');
  });

  createEffect(() => {
    if (props.open) {
      void props.messages.length;
      queueMicrotask(() => {
        scrollToBottom();
        if (!showRoleForm() && !isRenamingThread()) inputRef?.focus();
      });
    }
  });

  onMount(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!props.open || e.key !== 'Escape') return;
      if (isRenamingThread()) {
        e.preventDefault();
        e.stopPropagation();
        cancelThreadRename();
        return;
      }
      if (showRoleForm()) {
        e.preventDefault();
        e.stopPropagation();
        setShowRoleForm(false);
        setRoleError(null);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      props.onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    onCleanup(() => {
      window.removeEventListener('keydown', onKeyDown, true);
      activeAbortController?.abort();
      if (exportTimer) clearTimeout(exportTimer);
    });
  });

  const resolvedVideoContext = () => buildVideoChatContext(props.currentVideoContext);

  const flashExportStatus = (kind: 'copied' | 'downloaded') => {
    setExportStatus(kind);
    if (exportTimer) clearTimeout(exportTimer);
    exportTimer = setTimeout(() => setExportStatus('idle'), 2000);
  };

  const handleExportDownload = () => {
    const ctx = props.includeVideoContext ? resolvedVideoContext() : null;
    const md = formatChatThreadExportMarkdown(props.activeThread, props.activeRole, ctx);
    triggerTextFileDownload(
      sanitizeMarkdownFilename(props.activeThread.title),
      md,
      'text/markdown;charset=utf-8'
    );
    flashExportStatus('downloaded');
  };

  const handleExportCopy = async () => {
    const ctx = props.includeVideoContext ? resolvedVideoContext() : null;
    const md = formatChatThreadExportMarkdown(props.activeThread, props.activeRole, ctx);
    await copyTextWithFallback(md);
    flashExportStatus('copied');
  };

  const handleStopStream = () => {
    activeAbortController?.abort();
    activeAbortController = null;
    setStreaming(false);
  };

  const handleSaveCustomRole = () => {
    const res = props.onCreateRole(newRoleLabel(), newRoleInstruction());
    if (!res.added) {
      setRoleError(res.error || 'Could not save custom role.');
      return;
    }
    setNewRoleLabel('');
    setNewRoleInstruction('');
    setRoleError(null);
    setShowRoleForm(false);
  };

  const executeChatTurn = async (
    promptText: string,
    displayMessages: ChatMessage[],
    historyMessages: ChatMessage[],
    clearInput: boolean
  ) => {
    const text = promptText.trim();
    if (!text || streaming()) return;

    const historyPayload = buildChatHistoryPayload(historyMessages);
    const role = props.activeRole;
    const context = props.includeVideoContext ? resolvedVideoContext() : null;

    props.setMessages(displayMessages);
    if (clearInput) {
      setInputVal('');
    }

    const assistantId = `mod_${Date.now() + 1}`;
    let respondingModel = 'gemini-helium';
    let fallbackFrom: string | undefined;

    setStreamModelLabel('gemini-helium');
    setStreamFallbackFrom(null);
    setStreaming(true);
    queueMicrotask(scrollToBottom);

    const controller = new AbortController();
    activeAbortController = controller;
    let assistantInserted = false;

    const upsertAssistantText = (content: string, isError = false) => {
      const meta = {
        roleId: role.id,
        model: respondingModel,
        ...(fallbackFrom ? { fallbackFrom } : {}),
        retryPrompt: text,
        ...(isError ? { error: true } : {})
      };
      if (!assistantInserted) {
        assistantInserted = true;
        props.setMessages((prev) => [
          ...prev,
          { id: assistantId, role: 'model', content, timestamp: Date.now(), ...meta }
        ]);
      } else {
        props.setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content, ...meta } : m))
        );
      }
      queueMicrotask(scrollToBottom);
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
          systemInstruction: role.instruction,
          history: historyPayload,
          context,
          includeContext: Boolean(props.includeVideoContext && context),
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
              upsertAssistantText(accumulated, false);
            } else if (evt.type === 'done') {
              if (evt.model) respondingModel = evt.model;
              if (evt.fallbackFrom) fallbackFrom = evt.fallbackFrom;
              if (evt.reply && !accumulated) {
                accumulated = evt.reply;
                upsertAssistantText(accumulated, false);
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
        const data = (await res.json()) as { reply?: string; error?: string; model?: string; fallbackFrom?: string };
        if (data.model) respondingModel = data.model;
        if (data.fallbackFrom) fallbackFrom = data.fallbackFrom;
        if (data.error) throw new Error(data.error);
        upsertAssistantText(data.reply || 'No response text was returned.', false);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (!assistantInserted) {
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
      queueMicrotask(scrollToBottom);
    }
  };

  const sendPromptText = (rawText: string, clearInput: boolean) => {
    const text = rawText.trim();
    if (!text || streaming()) return;
    const baseMessages = props.messages;
    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
      roleId: props.activeRole.id
    };
    void executeChatTurn(text, [...baseMessages, userMsg], baseMessages, clearInput);
  };

  const handleSend = () => sendPromptText(inputVal(), true);

  const handleRetryClean = (targetMsgId: string) => {
    if (streaming()) return;
    const list = props.messages;
    const idx = list.findIndex((m) => m.id === targetMsgId);
    if (idx === -1) return;
    const target = list[idx];

    let prompt = target.retryPrompt || '';
    let userTurnIdx = -1;
    for (let i = idx - 1; i >= 0; i--) {
      if (list[i].role === 'user') {
        userTurnIdx = i;
        if (!prompt) prompt = list[i].content;
        break;
      }
    }
    if (!prompt.trim()) return;

    const keptMessages = list.filter((m) => m.id !== targetMsgId);
    const historyBeforeUser = userTurnIdx >= 0 ? keptMessages.slice(0, userTurnIdx) : keptMessages;
    void executeChatTurn(prompt, keptMessages, historyBeforeUser, false);
  };

  return (
    <Show when={props.open}>
      <aside
        data-testid="ai-chat-drawer"
        role="complementary"
        aria-label="Gemini Helium AI Chat Drawer"
        class="fixed right-0 top-0 bottom-0 w-full sm:w-96 bg-[var(--md-sys-color-surface-container-low)] border-l border-[var(--md-sys-color-outline-variant)] shadow-2xl z-[60] flex flex-col font-sans"
      >
        <div class="px-4 py-3 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-8 h-8 rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
              <Bot class="w-4 h-4" />
            </div>
            <div class="min-w-0">
              <h2 class="text-xs font-semibold text-[var(--md-sys-color-on-surface)] flex items-center gap-1.5 truncate">
                <span>AI Chat Assistant</span>
                <span class="text-[10px] font-mono text-[var(--md-sys-color-primary)]">
                  gemini-helium
                </span>
              </h2>
              <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                Fallback-enabled · Saved locally
              </p>
            </div>
          </div>
          <div class="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              data-testid="chat-copy-md-btn"
              onClick={() => void handleExportCopy()}
              disabled={props.messages.length === 0}
              title="Copy thread as Markdown"
              aria-label="Copy chat thread as Markdown"
              class="p-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
            >
              {exportStatus() === 'copied' ? (
                <Check class="w-3.5 h-3.5 text-[var(--md-sys-color-success)]" />
              ) : (
                <Copy class="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              data-testid="chat-export-md-btn"
              onClick={handleExportDownload}
              disabled={props.messages.length === 0}
              title="Export thread as Markdown (.md)"
              aria-label="Download chat thread as Markdown"
              class="p-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
            >
              {exportStatus() === 'downloaded' ? (
                <Check class="w-3.5 h-3.5 text-[var(--md-sys-color-success)]" />
              ) : (
                <Download class="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              data-testid="chat-clear-history-btn"
              onClick={() => props.onClearHistory()}
              disabled={props.messages.length === 0 || streaming()}
              title="Clear current thread messages"
              aria-label="Clear chat history"
              class="p-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="chat-close-btn"
              onClick={() => props.onClose()}
              title="Close chat drawer (Esc)"
              aria-label="Close AI chat drawer"
              class="p-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>

        <ChatThreadBar
          threads={props.threads}
          activeThread={props.activeThread}
          streaming={streaming()}
          isRenaming={isRenamingThread()}
          renameDraft={renameDraft()}
          setRenameInputRef={(el) => {
            renameInputRef = el;
          }}
          onRenameDraftChange={setRenameDraft}
          onStartRename={startThreadRename}
          onSaveRename={saveThreadRename}
          onCancelRename={cancelThreadRename}
          onSelectThread={props.onSelectThread}
          onCreateThread={() => props.onCreateThread(resolvedVideoContext()?.title)}
          onDeleteThread={props.onDeleteThread}
        />

        <ChatRolePanel
          allRoles={props.allRoles}
          activeRole={props.activeRole}
          showRoleForm={showRoleForm()}
          newRoleLabel={newRoleLabel()}
          newRoleInstruction={newRoleInstruction()}
          roleError={roleError()}
          includeVideoContext={props.includeVideoContext}
          videoContextTitle={resolvedVideoContext()?.title || null}
          onSelectRoleId={props.onSelectRoleId}
          onToggleRoleForm={() => {
            setShowRoleForm((v) => !v);
            setRoleError(null);
          }}
          onDeleteRole={props.onDeleteRole}
          onNewRoleLabelChange={setNewRoleLabel}
          onNewRoleInstructionChange={setNewRoleInstruction}
          onSaveCustomRole={handleSaveCustomRole}
          onToggleIncludeVideoContext={props.onToggleIncludeVideoContext}
        />

        <ChatMessageList
          messages={props.messages}
          streaming={streaming()}
          streamModelLabel={streamModelLabel()}
          streamFallbackFrom={streamFallbackFrom()}
          hasActiveVideoContext={Boolean(props.includeVideoContext && resolvedVideoContext())}
          setScrollRef={(el) => {
            scrollContainerRef = el;
          }}
          onRetryMessage={handleRetryClean}
          onQuickPrompt={(prompt) => sendPromptText(prompt, false)}
        />

        <div class="p-3 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex items-end gap-2">
          <textarea
            ref={inputRef}
            data-testid="chat-message-input"
            value={inputVal()}
            onInput={(e) => setInputVal(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            rows={1}
            placeholder="Ask Gemini Helium... (Enter to send)"
            aria-label="Chat message input"
            class="flex-1 max-h-28 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] resize-none"
          />
          <Show
            when={!streaming()}
            fallback={
              <button
                type="button"
                data-testid="chat-stop-btn"
                onClick={handleStopStream}
                class="p-2 rounded-xl bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] hover:opacity-90 cursor-pointer transition-opacity shrink-0"
                title="Stop streaming"
                aria-label="Stop streaming response"
              >
                <Square class="w-4 h-4 fill-current" />
              </button>
            }
          >
            <button
              type="button"
              data-testid="chat-send-btn"
              onClick={handleSend}
              disabled={!inputVal().trim()}
              class="p-2 rounded-xl bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90 disabled:opacity-40 cursor-pointer transition-opacity shrink-0"
              title="Send message"
              aria-label="Send message"
            >
              <Send class="w-4 h-4" />
            </button>
          </Show>
        </div>
      </aside>
    </Show>
  );
};
