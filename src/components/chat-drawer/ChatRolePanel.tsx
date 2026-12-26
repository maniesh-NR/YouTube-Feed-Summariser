import { For, Show, type Component } from 'solid-js';
import { FileText, Plus, Sparkles } from 'lucide-solid';
import type { ChatSystemRole, ChatVideoContext } from '../../utils/chat-drawer';

interface ChatRolePanelProps {
  allRoles: ChatSystemRole[];
  activeRole: ChatSystemRole;
  showRoleForm: boolean;
  newRoleLabel: string;
  newRoleInstruction: string;
  roleError: string | null;
  includeVideoContext: boolean;
  videoContextTitle: string | null;
  videoContextCandidates: ChatVideoContext[];
  selectedContextVideoId: string;
  onSelectRoleId: (id: string) => void;
  onToggleRoleForm: () => void;
  onDeleteRole: (roleId: string) => void;
  onNewRoleLabelChange: (val: string) => void;
  onNewRoleInstructionChange: (val: string) => void;
  onSaveCustomRole: () => void;
  onToggleIncludeVideoContext: (enabled: boolean) => void;
  onSelectContextVideoId: (videoId: string) => void;
}

export const ChatRolePanel: Component<ChatRolePanelProps> = (props) => {
  return (
    <div class="px-3.5 py-2.5 bg-[var(--md-sys-color-surface-container-low)] border-b border-[var(--md-sys-color-outline-variant)] space-y-2 text-xs">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] flex items-center gap-1">
          <Sparkles class="w-3 h-3 text-[var(--md-sys-color-primary)]" />
          <span>System Role</span>
        </span>
        <div class="flex items-center gap-1">
          <Show when={!props.activeRole.isPreset}>
            <button
              type="button"
              data-testid="chat-delete-role-btn"
              onClick={() => props.onDeleteRole(props.activeRole.id)}
              title={`Delete custom role "${props.activeRole.label}"`}
              aria-label="Delete selected custom role"
              class="px-2 py-0.5 rounded-md text-[11px] text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/40 cursor-pointer"
            >
              Delete
            </button>
          </Show>
          <button
            type="button"
            data-testid="chat-new-role-toggle"
            onClick={() => props.onToggleRoleForm()}
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/40 cursor-pointer"
          >
            <Plus class="w-3 h-3" />
            <span>{props.showRoleForm ? 'Cancel' : 'New Role'}</span>
          </button>
        </div>
      </div>

      <select
        data-testid="chat-role-select"
        aria-label="System Role Preset"
        value={props.activeRole.id}
        onChange={(e) => props.onSelectRoleId(e.currentTarget.value)}
        class="w-full bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
      >
        <For each={props.allRoles}>
          {(role) => (
            <option value={role.id}>
              {role.isPreset ? role.label : `${role.label} (Custom)`}
            </option>
          )}
        </For>
      </select>

      <Show when={props.showRoleForm}>
        <div
          data-testid="chat-custom-role-form"
          class="p-2.5 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] space-y-2"
        >
          <input
            type="text"
            data-testid="chat-role-name-input"
            value={props.newRoleLabel}
            onInput={(e) => props.onNewRoleLabelChange(e.currentTarget.value)}
            placeholder="Role name (e.g., Code Reviewer)"
            maxLength={60}
            class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
          <textarea
            data-testid="chat-role-instruction-input"
            value={props.newRoleInstruction}
            onInput={(e) => props.onNewRoleInstructionChange(e.currentTarget.value)}
            placeholder="System instruction describing tone, expertise, and constraints..."
            rows={3}
            maxLength={2000}
            class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] resize-none"
          />
          <Show when={props.roleError}>
            <p class="text-[11px] text-[var(--md-sys-color-error)]">{props.roleError}</p>
          </Show>
          <button
            type="button"
            data-testid="chat-save-role-btn"
            onClick={() => props.onSaveCustomRole()}
            class="w-full py-1.5 rounded-lg bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            Save Custom Role
          </button>
        </div>
      </Show>

      <div
        data-testid="chat-video-context-bar"
        class="pt-1.5 border-t border-[var(--md-sys-color-outline-variant)]/60 space-y-1.5"
      >
        <label class="flex items-start justify-between gap-2 cursor-pointer">
          <div class="flex items-start gap-1.5 min-w-0">
            <FileText class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0 mt-0.5" />
            <div class="min-w-0">
              <div class="text-[11px] font-medium text-[var(--md-sys-color-on-surface)]">
                Include video summary context
              </div>
              <div
                data-testid="chat-video-context-subtitle"
                class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] truncate"
              >
                {props.videoContextTitle || 'No open window (pick a saved summary below)'}
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            data-testid="chat-context-toggle"
            checked={props.includeVideoContext}
            onChange={(e) => props.onToggleIncludeVideoContext(e.currentTarget.checked)}
            class="mt-0.5 rounded accent-[var(--md-sys-color-primary)] cursor-pointer shrink-0"
          />
        </label>
        <Show when={props.includeVideoContext}>
          <select
            data-testid="chat-context-select"
            aria-label="Choose video summary context"
            value={props.selectedContextVideoId}
            onChange={(e) => props.onSelectContextVideoId(e.currentTarget.value)}
            class="w-full truncate bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-[11px] text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="auto">Follow active window (auto)</option>
            <For each={props.videoContextCandidates}>
              {(item) => (
                <Show when={item.videoId}>
                  <option value={item.videoId!}>
                    {item.source === 'cached' ? 'Saved · ' : 'Open · '}
                    {item.title || item.videoId}
                  </option>
                </Show>
              )}
            </For>
          </select>
        </Show>
      </div>
    </div>
  );
};
