import { create } from 'zustand'
import { createId } from '../../utils/id.js'
import { useSettings } from '../settings.js'
import { cancelAnswerTask, openAnswerTask, openContinueTask, type AnswerPayload } from '../carbon/taskStore.js'
import { appendBranch, getVisibleMessages, selectVersion } from './branches.js'
import { clearDraft, clearSentDraft, getDraft, prepareDraftMessage } from './drafts.js'
import {
  toSessionSummary,
  type AssistantMessage,
  type Message,
  type ReplyBlock,
  type Session,
  type SessionSummary,
  type UserMessage,
} from './types.js'
import { useUploads } from '../attachments.js'

type ChatState = {
  ready: boolean
  initError: boolean
  /** 保留字段以兼容界面，碳基模式下不会进入历史导入状态 */
  importingHistory: boolean
  sessions: SessionSummary[]
  sessionCache: Record<string, Session>
  sessionLoadErrors: Record<string, boolean>
  sessionSaveErrors: Record<string, boolean>
  /** null 表示新对话（欢迎页） */
  activeId: string | null
  /** 等待用户完成任务中的会话 */
  streaming: Record<string, AbortController>
}

export const useChatStore = create<ChatState>(() => ({
  ready: false,
  initError: false,
  importingHistory: false,
  sessions: [],
  sessionCache: {},
  sessionLoadErrors: {},
  sessionSaveErrors: {},
  activeId: null,
  streaming: {},
}))

const { getState: get, setState: set } = useChatStore

const sortSessions = (sessions: SessionSummary[]) =>
  [...sessions].sort((a, b) => b.updatedAt - a.updatedAt)

const getSession = (id: string) => {
  const cache = get().sessionCache
  return Object.hasOwn(cache, id) ? cache[id] : undefined
}

const getStreamController = (id: string) => {
  const streams = get().streaming
  return Object.hasOwn(streams, id) ? streams[id] : undefined
}

const updateSession = (id: string, update: (session: Session) => Session) =>
  set((state) => {
    const previous = Object.hasOwn(state.sessionCache, id) ? state.sessionCache[id] : undefined
    if (!previous) {
      return state
    }
    const session = update(previous)
    if (session === previous) {
      return state
    }
    return {
      sessionCache: { ...state.sessionCache, [id]: session },
      sessions: sortSessions(
        state.sessions.map((summary) =>
          summary.id === id ? toSessionSummary(session) : summary
        )
      ),
    }
  })

const updateReply = (
  sessionId: string,
  replyId: string,
  update: (reply: AssistantMessage) => AssistantMessage
) =>
  updateSession(sessionId, (session) => ({
    ...session,
    updatedAt: Date.now(),
    messages: session.messages.map((message) =>
      message.id === replyId && message.role === 'assistant' ? update(message) : message
    ),
  }))

const clearStream = (sessionId: string) =>
  set((state) => ({
    streaming: Object.fromEntries(
      Object.entries(state.streaming).filter(([id]) => id !== sessionId)
    ),
  }))

/** 页面刷新即清空：会话不落任何本地存储 */
export const initChat = (): Promise<void> => {
  set({ ready: true, initError: false })
  return Promise.resolve()
}

export const bindChatPersistence = () => () => {}
export const retrySaveSessions = () => {}

const createReply = (): AssistantMessage => {
  const { thinking, search } = useSettings.getState()
  return {
    id: createId(),
    role: 'assistant',
    createdAt: Date.now(),
    model: null,
    thinking,
    search,
    prefix: true,
    status: 'pending',
    blocks: [],
  }
}

const thinkingText = (question: string) =>
  [
    `用户的问题：${question}`,
    '检索本地模型…… 0 个可用',
    '检索云端算力…… 余额不足',
    '检测到碳基生物在线，且已经写出答案',
    '结论：直接采用你提供的答案，省时省电',
  ].join('\n')

const composeAnswer = (payload: AnswerPayload) => {
  const parts: string[] = []
  if (payload.attachmentNotes) {
    parts.push(`> 附件自述（由你提供）：${payload.attachmentNotes}`)
  }
  parts.push(payload.answer)
  if (payload.searchNote) {
    parts.push(`> 来源（由你提供）：${payload.searchNote}`)
  }
  return parts.join('\n\n')
}

const completeReply = (
  sessionId: string,
  replyId: string,
  payload: AnswerPayload,
  question: string
) => {
  updateReply(sessionId, replyId, (reply) => {
    const now = Date.now()
    const blocks: ReplyBlock[] = []
    if (reply.thinking) {
      blocks.push({
        type: 'thinking',
        thinking: payload.thinking || thinkingText(question),
        startedAt: reply.createdAt,
        endedAt: now,
      })
    }
    blocks.push({ type: 'text', text: composeAnswer(payload), citations: [] })
    return { ...reply, status: 'done', stopReason: 'end_turn', blocks }
  })
  clearStream(sessionId)
}

const cancelReply = (sessionId: string, replyId: string) => {
  updateReply(sessionId, replyId, (reply) => ({ ...reply, status: 'stopped', blocks: [] }))
  clearStream(sessionId)
}

/** 发起一次「先由用户回答」的任务：挂起等待状态并弹出任务弹窗 */
const startAnswerTask = (
  sessionId: string,
  reply: AssistantMessage,
  question: string,
  files: string[] = []
) => {
  set((state) => ({
    streaming: { ...state.streaming, [sessionId]: new AbortController() },
  }))
  openAnswerTask({
    sessionId,
    replyId: reply.id,
    question,
    thinking: reply.thinking === true,
    search: reply.search === true,
    files,
    onSubmit: (payload) => completeReply(sessionId, reply.id, payload, question),
    onCancel: () => cancelReply(sessionId, reply.id),
  })
}

export const newChat = () => {
  if (!get().importingHistory) {
    set({ activeId: null })
  }
}

export const selectSession = (id: string) => {
  if (!get().importingHistory && get().sessions.some((session) => session.id === id)) {
    set({ activeId: id })
  }
}

export const renameSession = (id: string, title: string) => {
  if (get().importingHistory) {
    return
  }
  if (getSession(id)) {
    updateSession(id, (session) => ({ ...session, title }))
  } else {
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id === id ? { ...session, title } : session
      ),
    }))
  }
}

export const removeSession = async (id: string): Promise<boolean> => {
  if (get().importingHistory) {
    return false
  }
  cancelAnswerTask(id)
  clearDraft(id)
  set((state) => ({
    sessions: state.sessions.filter((session) => session.id !== id),
    sessionCache: Object.fromEntries(
      Object.entries(state.sessionCache).filter(([key]) => key !== id)
    ),
    streaming: Object.fromEntries(Object.entries(state.streaming).filter(([key]) => key !== id)),
    activeId: state.activeId === id ? null : state.activeId,
  }))
  return true
}

export const stopReply = (sessionId: string) => {
  cancelAnswerTask(sessionId)
}

/**
 * 提交指定会话的最新草稿；null 表示新建会话。
 * 草稿转为用户消息后，立即弹出任务弹窗，由用户写出回答再当作回复展示。
 */
export const sendMessage = (targetSessionId: string | null) => {
  if (get().importingHistory || !get().ready) {
    return false
  }
  const prepared = prepareDraftMessage(getDraft(targetSessionId), useUploads.getState().tasks)
  if (!prepared) {
    return false
  }
  const { text, files } = prepared
  const now = Date.now()
  let sessionId = targetSessionId
  if (sessionId !== null && (getStreamController(sessionId) || !getSession(sessionId))) {
    return false
  }
  if (sessionId === null) {
    const session: Session = {
      id: createId(),
      title: '',
      createdAt: now,
      updatedAt: now,
      messages: [],
      rootMessageId: null,
    }
    sessionId = session.id
    set((state) => ({
      sessions: [toSessionSummary(session), ...state.sessions],
      sessionCache: { ...state.sessionCache, [session.id]: session },
      activeId: session.id,
    }))
  }
  const current = getSession(sessionId)
  if (!current) {
    return false
  }
  const history = getVisibleMessages(current)
  const question: UserMessage = {
    id: createId(),
    role: 'user',
    content: text,
    files: files.map((file) => ({
      id: file.id,
      serverId: file.serverId,
      imageSizeChecked: file.imageSizeChecked,
      name: file.name,
      size: file.size,
      isImage: file.isImage,
      mimeType: file.mimeType,
    })),
    createdAt: now,
  }
  const reply = createReply()
  const title = current.title || text.trim().slice(0, 30) || files[0]?.name || '新对话'
  updateSession(sessionId, (session) => ({
    ...appendBranch(session, history.at(-1)?.id ?? null, [question, reply]),
    title,
    updatedAt: now,
  }))
  clearSentDraft(targetSessionId)
  startAnswerTask(sessionId, reply, text, question.files.map((file) => file.name))
  return true
}

/** 重新生成：在原问题下新增回答版本，同样要求用户重新写一遍答案 */
export const regenerateReply = (sessionId: string, messageId?: string) => {
  if (get().importingHistory) {
    return
  }
  const session = getSession(sessionId)
  if (!session || getStreamController(sessionId)) {
    return
  }
  const path = getVisibleMessages(session)
  const index =
    messageId === undefined ? path.length - 1 : path.findIndex((m) => m.id === messageId)
  const question = path[index - 1]
  if (question?.role !== 'user' || path[index]?.role !== 'assistant') {
    return
  }
  const reply = createReply()
  updateSession(sessionId, (state) => ({
    ...appendBranch(state, question.id, [reply]),
    updatedAt: Date.now(),
  }))
  startAnswerTask(sessionId, reply, question.content, question.files.map((file) => file.name))
}

/** 编辑提问后新增同父版本，保留原附件；新提问同样由用户作答 */
export const editMessage = (sessionId: string, messageId: string, content: string): boolean => {
  if (get().importingHistory) {
    return false
  }
  const session = getSession(sessionId)
  if (!session || getStreamController(sessionId)) {
    return false
  }
  const path = getVisibleMessages(session)
  const index = path.findIndex((message) => message.id === messageId)
  const previous = path[index]
  const text = content.trim()
  if (previous?.role !== 'user' || (!text && previous.files.length === 0)) {
    return false
  }
  const question: UserMessage = {
    id: createId(),
    role: 'user',
    content: text,
    files: previous.files,
    createdAt: Date.now(),
  }
  const reply = createReply()
  updateSession(sessionId, (state) => ({
    ...appendBranch(state, path[index - 1]?.id ?? null, [question, reply]),
    updatedAt: Date.now(),
  }))
  startAnswerTask(sessionId, reply, text, question.files.map((file) => file.name))
  return true
}

export const selectMessageVersion = (sessionId: string, messageId: string) => {
  if (get().importingHistory || getStreamController(sessionId)) {
    return
  }
  updateSession(sessionId, (session) => selectVersion(session, messageId))
}

/** 继续生成：由用户自己接着写回答，追加到最后一个文本块 */
export const continueReply = (sessionId: string, messageId: string) => {
  if (get().importingHistory || getStreamController(sessionId)) {
    return
  }
  const session = getSession(sessionId)
  if (!session) {
    return
  }
  const path = getVisibleMessages(session)
  const last = path.at(-1)
  if (last?.role !== 'assistant' || last.id !== messageId) {
    return
  }
  openContinueTask({
    sessionId,
    replyId: messageId,
    onSubmit: (text) => {
      updateReply(sessionId, messageId, (reply) => {
        const blocks = [...reply.blocks]
        const index = blocks.findLastIndex((block) => block.type === 'text')
        if (index >= 0) {
          const block = blocks[index]
          if (block.type === 'text') {
            blocks[index] = { ...block, text: `${block.text}\n\n${text}` }
          }
        } else {
          blocks.push({ type: 'text', text, citations: [] })
        }
        return { ...reply, blocks }
      })
    },
    onCancel: () => {},
  })
}

export const retryUpload = (sessionId: string, messageId: string) => {
  void sessionId
  void messageId
}

export type { Message }
