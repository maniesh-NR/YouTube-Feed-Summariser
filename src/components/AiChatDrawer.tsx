import { For, Show, createSignal, onMount, type Component } from 'solid-js';
import { MessageSquare, X, Send, Bot, User, Sparkles, Trash2 } from 'lucide-solid';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model' | 'system';
  content: string;
  timestamp: number;
}

interface AiChatDrawerProps {
  open: boolean;
  onToggle: () => void;
  currentVideoContext?: { title?: string; channel?: string; summary?: string } | null;
}

export const AiChatDrawer: Component<AiChatDrawerProps> = (props) => {
  const [messages, setMessages] = createSignal<ChatMessage[]>([
    {
      id: 'init',
      role: 'model',
      content: 'Hello! I am your Gemini Helium AI Assistant. Ask me anything about your YouTube feed, summaries, or general questions with system role tuning.',
      timestamp: Date.now()
    }
  ]);
  const [inputVal, setInputVal] = createSignal('');
  const [systemRole, setSystemRole] = createSignal('Helpful, concise YouTube research assistant with expert formatting');
  const [loading, setLoading] = createSignal(false);
  let scrollContainerRef: HTMLDivElement | undefined;

  const scrollToBottom = () => {
    if (scrollContainerRef) {
      scrollContainerRef.scrollTop = scrollContainerRef.scrollHeight;
    }
  };

  const handleSend = async () => {
    const text = inputVal().trim();
    if (!text || loading()) return;

    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now()
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputVal('');
    scrollToBottom();
    setLoading(true);

    try {
      const historyPayload = messages().map((m) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));

      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          systemInstruction: systemRole(),
          history: historyPayload,
          context: props.currentVideoContext || null
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate response from Gemini chat');
      }

      const modelMsg: ChatMessage = {
        id: `mod_${Date.now()}`,
        role: 'model',
        content: data.reply || 'No response returned.',
        timestamp: Date.now()
      };

      setMessages((prev) => [...prev, modelMsg]);
    } catch (err: any) {
      const errMsg: ChatMessage = {
        id: `err_${Date.now()}`,
        role: 'model',
        content: `Error: ${err.message || 'Could not reach Gemini API.'}`,
        timestamp: Date.now()
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setLoading(false);
      scrollToBottom();
    }
  };

  return (
    <Show when={props.open}>
      <div
        data-testid="ai-chat-drawer"
        class="fixed right-0 top-0 bottom-0 w-80 sm:w-96 bg-[var(--md-sys-color-surface-container-low)] border-l border-[var(--md-sys-color-outline-variant)] shadow-2xl z-50 flex flex-col font-sans transition-transform duration-300"
      >
        {/* Header */}
        <div class="px-4 py-3.5 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex items-center justify-between">
          <div class="flex items-center gap-2">
            <Bot class="w-5 h-5 text-[var(--md-sys-color-primary)]" />
            <div>
              <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface)] flex items-center gap-1.5">
                <span>Gemini Chat Assistant</span>
                <span class="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-[var(--md-sys-color-primary)]/15 text-[var(--md-sys-color-primary)]">
                  Helium
                </span>
              </h3>
              <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                Multi-turn conversation &amp; system roles
              </p>
            </div>
          </div>
          <div class="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Clear chat history"
              class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer"
            >
              <Trash2 class="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={props.onToggle}
              title="Close chat drawer"
              class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* System Role Selector */}
        <div class="px-3 py-2 bg-[var(--md-sys-color-surface-container-low)] border-b border-[var(--md-sys-color-outline-variant)] text-xs space-y-1">
          <div class="flex items-center justify-between text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
            <span>System Persona / Role</span>
            <Sparkles class="w-3 h-3 text-[var(--md-sys-color-primary)]" />
          </div>
          <select
            aria-label="System Role Preset"
            value={systemRole()}
            onChange={(e) => setSystemRole(e.currentTarget.value)}
            class="w-full bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-xs text-[var(--md-sys-color-on-surface)]"
          >
            <option value="Helpful, concise YouTube research assistant with expert formatting">
              YouTube Research Assistant
            </option>
            <option value="Socratic tutor who asks guiding questions and explains complex AI concepts simply">
              Socratic AI Tutor
            </option>
            <option value="Critical fact-checker and debunker with rigorous skepticism">
              Critical Fact-Checker
            </option>
            <option value="Witty podcast scriptwriter and conversational co-host">
              Witty Podcast Co-Host
            </option>
          </select>
        </div>

        {/* Message Thread */}
        <div
          ref={scrollContainerRef}
          class="flex-1 p-3 overflow-y-auto space-y-3 bg-[var(--md-sys-color-surface-container-lowest)] text-xs"
        >
          <For each={messages()}>
            {(msg) => (
              <div
                class={`flex items-start gap-2 ${
                  msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                <div
                  class={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[10px] ${
                    msg.role === 'user'
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                      : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-primary)] border border-[var(--md-sys-color-outline-variant)]'
                  }`}
                >
                  {msg.role === 'user' ? <User class="w-3.5 h-3.5" /> : <Bot class="w-3.5 h-3.5" />}
                </div>
                <div
                  class={`max-w-[80%] rounded-2xl px-3 py-2 leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] rounded-tr-none'
                      : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-tl-none'
                  }`}
                >
                  <div class="whitespace-pre-wrap">{msg.content}</div>
                </div>
              </div>
            )}
          </For>
          <Show when={loading()}>
            <div class="flex items-center gap-2 text-[var(--md-sys-color-on-surface-variant)] italic text-[11px] animate-pulse">
              <Bot class="w-4 h-4 text-[var(--md-sys-color-primary)]" />
              <span>Gemini Helium is thinking...</span>
            </div>
          </Show>
        </div>

        {/* Input Footer */}
        <div class="p-3 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex items-center gap-2">
          <input
            type="text"
            value={inputVal()}
            onInput={(e) => setInputVal(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask Gemini anything..."
            aria-label="Chat message input"
            class="flex-1 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={loading() || !inputVal().trim()}
            class="p-2 rounded-xl bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90 disabled:opacity-40 cursor-pointer transition-opacity"
            title="Send message"
            aria-label="Send message"
          >
            <Send class="w-4 h-4" />
          </button>
        </div>
      </div>
    </Show>
  );
};
