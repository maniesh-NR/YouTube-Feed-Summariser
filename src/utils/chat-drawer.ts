export {
  AI_CHAT_HISTORY_STORAGE_KEY,
  AI_CHAT_THREADS_STORAGE_KEY,
  AI_CHAT_ROLES_STORAGE_KEY,
  AI_CHAT_PREFS_STORAGE_KEY,
  MAX_CHAT_MESSAGES,
  MAX_CHAT_MESSAGE_VERSIONS,
  MAX_CHAT_THREADS,
  MAX_CHAT_MESSAGE_CHARS,
  MAX_THREAD_TITLE_CHARS,
  MAX_CUSTOM_ROLES,
  MAX_ROLE_LABEL_CHARS,
  MAX_ROLE_INSTRUCTION_CHARS,
  MAX_VIDEO_SUMMARY_CONTEXT_CHARS,
  DEFAULT_THREAD_TITLE,
  DEFAULT_CHAT_DRAWER_WIDTH,
  MIN_CHAT_DRAWER_WIDTH,
  MAX_CHAT_DRAWER_WIDTH,
  CHAT_DRAWER_SHORTCUTS,
  PRESET_CHAT_ROLES,
  DEFAULT_CHAT_ROLE_ID,
  type ChatMessageVersion,
  type ChatMessage,
  type ChatThread,
  type ChatSystemRole,
  type ChatVideoContext,
  type ChatSseEvent,
  type ChatDrawerShortcutAction,
  type ChatDrawerShortcutEntry,
  type ChatPrefs
} from './chat-types-and-constants';

export {
  normalizeChatHistory,
  deriveThreadTitleFromMessage,
  sortChatThreads,
  createChatThread,
  deriveBranchThreadTitle,
  branchChatThreadFromMessage,
  normalizeChatThreads,
  migrateLegacyHistoryToThreads,
  renameChatThread,
  deleteChatThread,
  togglePinChatThread,
  deleteChatMessage,
  filterChatThreads,
  countChatThreadCleanupCandidates,
  cleanupEmptyChatThreads,
  cleanupUnpinnedChatThreads,
  prepareEditAndResendMessages,
  sanitizeMarkdownFilename,
  formatChatThreadExportMarkdown,
  normalizeCustomRoles,
  getAllChatRoles,
  resolveActiveChatRole,
  addCustomRole,
  removeCustomRole,
  buildVideoChatContext,
  resolveSelectedChatVideoContext
} from './chat-thread-operations';

export {
  formatChatMessageTimestamp,
  formatChatMessageIsoTimestamp,
  buildChatHistoryPayload,
  parseSseChunkBuffer,
  clampChatDrawerWidth,
  resolveChatDrawerShortcutAction,
  normalizeChatPrefs,
  prepareInPlaceRegeneratePlan,
  getChatMessageVersions,
  applyChatMessageVersionSnapshot,
  appendChatMessageVersion,
  replaceActiveChatMessageVersion,
  selectChatMessageVersion,
  type InPlaceRegeneratePlan
} from './chat-streaming-and-versions';

export {
  AI_CHAT_PROMPT_TEMPLATES_STORAGE_KEY,
  MAX_PROMPT_TEMPLATES,
  MAX_TEMPLATE_TITLE_CHARS,
  MAX_TEMPLATE_COMMAND_CHARS,
  MAX_TEMPLATE_BODY_CHARS,
  PRESET_CHAT_PROMPT_TEMPLATES,
  normalizeSlashCommand,
  normalizePromptTemplates,
  getAllPromptTemplates,
  addCustomPromptTemplate,
  removeCustomPromptTemplate,
  parseSlashCommandQuery,
  matchSlashCommandTemplates,
  applyPromptTemplate,
  type ChatPromptTemplate
} from './chat-templates';

export {
  CHAT_MODEL_OPTIONS,
  DEFAULT_CHAT_MODEL_ID,
  MAX_CHAT_SERVER_MESSAGE_CHARS,
  normalizeChatModelId,
  getChatModelOption,
  estimateTextTokens,
  computeChatUsageMetrics,
  type ChatModelId,
  type ChatModelOption,
  type ChatUsageLevel,
  type ChatUsageMetrics,
  type ChatUsageMetricsInput
} from './chat-models-and-usage';

export {
  splitTextBySearchQuery,
  buildHighlightedMarkdownBlocks,
  findThreadMessageMatches,
  stepThreadSearchMatchIndex,
  resolveThreadSearchSummary,
  buildSearchSnippet,
  findCrossThreadMessageMatches,
  type SearchTextSegment,
  type HighlightedInlineToken,
  type HighlightedMarkdownBlock,
  type ThreadMessageMatch,
  type ThreadMessageMatchBucket,
  type ThreadMessageSearchResult,
  type CrossThreadMessageHit,
  type CrossThreadSearchGroup,
  type CrossThreadSearchResult
} from './chat-message-search';

export {
  prepareChatMessageForSpeech,
  isMessageTtsActive,
  resolveMessageTtsAriaLabel,
  resolveMessageTtsButtonTitle,
  createSpeechUtterance,
  type ChatMessageTtsState
} from './chat-message-tts';

export {
  CHAT_BACKUP_APP_ID,
  CHAT_BACKUP_EXPORT_TYPE,
  CHAT_BACKUP_SCHEMA_VERSION,
  CHAT_BACKUP_APP_VERSION,
  sanitizeBackupJsonFilename,
  buildChatBackupPayload,
  serializeChatBackupJson,
  parseAndValidateChatBackupJson,
  applyChatBackupRestore,
  formatBackupRestoreSummary,
  type ChatBackupRestoreMode,
  type ChatBackupPayload,
  type ChatBackupParseResult,
  type ChatBackupRestoreResult
} from './chat-backup';

export {
  BOOKMARKS_EXPORT_APP_VERSION,
  BOOKMARKS_EXPORT_SCHEMA_VERSION,
  formatBookmarkedMessageExcerpt,
  toggleChatMessageStar,
  collectBookmarkedMessages,
  countBookmarkedMessages,
  sanitizeBookmarksExportFilename,
  formatBookmarksExportMarkdown,
  buildBookmarksExportPayload,
  serializeBookmarksExportJson,
  parseAndValidateBookmarksExportJson,
  mergeImportedBookmarksIntoThreads,
  formatBookmarksImportSummary,
  type ChatBookmarkEntry,
  type CollectBookmarksOptions,
  type ChatBookmarksExportOptions,
  type ChatBookmarksExportItem,
  type ChatBookmarksExportPayload,
  type ChatBookmarksImportParseResult,
  type ChatBookmarksMergeResult
} from './chat-bookmarks';
