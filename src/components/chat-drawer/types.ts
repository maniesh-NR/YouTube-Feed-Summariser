import type {
  ChatBackupPayload,
  ChatBackupRestoreMode,
  ChatBackupRestoreResult,
  ChatBookmarksExportItem,
  ChatBookmarksMergeResult,
  ChatMessage,
  ChatModelId,
  ChatPromptTemplate,
  ChatSystemRole,
  ChatThread,
  ChatVideoContext
} from '../../utils/chat-drawer';

export interface AiChatDrawerProps {
  open: boolean;
  onClose: () => void;
  threads: ChatThread[];
  activeThread: ChatThread;
  onCreateThread: (videoTitle?: string) => void;
  onSelectThread: (threadId: string) => void;
  onRenameThread: (threadId: string, nextTitle: string) => void;
  onTogglePinThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onCleanupEmptyThreads: () => { removedCount: number };
  onCleanupUnpinnedThreads: () => { removedCount: number };
  onDeleteMessage: (msgId: string) => void;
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
  videoContextCandidates?: ChatVideoContext[];
  activeWindowVideoId?: string | null;
  selectedContextVideoId: string;
  onSelectContextVideoId: (videoId: string) => void;
  drawerWidth: number;
  onResizeDrawerWidth: (nextWidth: number) => void;
  selectedModel: ChatModelId;
  onSelectModel: (modelId: string) => void;
  promptTemplates: ChatPromptTemplate[];
  customRoles?: ChatSystemRole[];
  customPromptTemplates?: ChatPromptTemplate[];
  onCreatePromptTemplate: (input: { command: string; title: string; prompt: string }) => {
    added: ChatPromptTemplate | null;
    error?: string;
  };
  onDeletePromptTemplate: (idOrCommand: string) => void;
  onBranchThreadFromMessage?: (msgId: string) => void;
  onToggleStarMessage?: (msgId: string, threadId?: string) => void;
  onImportBookmarks?: (items: ChatBookmarksExportItem[]) => ChatBookmarksMergeResult;
  onImportBackup?: (backup: ChatBackupPayload, mode: ChatBackupRestoreMode) => ChatBackupRestoreResult;
}
