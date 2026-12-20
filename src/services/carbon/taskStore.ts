import { create } from 'zustand'

export type AnswerPayload = {
  answer: string
  /** 用户自己写的思考过程，开启深度思考时必填 */
  thinking?: string
  /** 用户自己看完附件后写下的关键内容 */
  attachmentNotes?: string
  /** 用户自己搜索后贴进来的链接或资料 */
  searchNote?: string
}

/** 回答任务：用户先自己回答提问，再把答案当作 AI 回复展示 */
export type AnswerTask = {
  kind: 'answer'
  sessionId: string
  replyId: string
  question: string
  thinking: boolean
  search: boolean
  files: string[]
  onSubmit: (payload: AnswerPayload) => void
  onCancel: () => void
}

/** 继续生成任务：用户自己接着写回答 */
export type ContinueTask = {
  kind: 'continue'
  sessionId: string
  replyId: string
  onSubmit: (text: string) => void
  onCancel: () => void
}

/** 语音转写任务：用户听自己的录音并手动写下内容 */
export type TranscribeTask = {
  kind: 'transcribe'
  audioUrl: string
  resolve: (text: string | null) => void
}

/** 语音朗读任务：用户朗读回答并录下自己的声音 */
export type ReadAloudTask = {
  kind: 'readaloud'
  messageId: string
  text: string
  onError: (error: unknown) => void
}

export type CarbonTask = AnswerTask | ContinueTask | TranscribeTask | ReadAloudTask

type CarbonState = {
  task: CarbonTask | null
}

export const useCarbonTask = create<CarbonState>(() => ({ task: null }))

export const openAnswerTask = (task: Omit<AnswerTask, 'kind'>) =>
  useCarbonTask.setState({ task: { kind: 'answer', ...task } })

export const openContinueTask = (task: Omit<ContinueTask, 'kind'>) =>
  useCarbonTask.setState({ task: { kind: 'continue', ...task } })

/** 打开转写弹窗，返回用户确认的文本；取消或中止返回 null */
export const openTranscribeTask = (audio: Blob, signal?: AbortSignal): Promise<string | null> =>
  new Promise((resolve) => {
    const audioUrl = URL.createObjectURL(audio)
    let settled = false
    const finish = (text: string | null) => {
      if (settled) {
        return
      }
      settled = true
      signal?.removeEventListener('abort', onAbort)
      URL.revokeObjectURL(audioUrl)
      if (useCarbonTask.getState().task?.kind === 'transcribe') {
        useCarbonTask.setState({ task: null })
      }
      resolve(text)
    }
    const onAbort = () => finish(null)
    if (signal?.aborted) {
      URL.revokeObjectURL(audioUrl)
      resolve(null)
      return
    }
    signal?.addEventListener('abort', onAbort)
    useCarbonTask.setState({ task: { kind: 'transcribe', audioUrl, resolve: finish } })
  })

export const openReadAloudTask = (
  messageId: string,
  text: string,
  onError: (error: unknown) => void
) => useCarbonTask.setState({ task: { kind: 'readaloud', messageId, text, onError } })

export const closeCarbonTask = () => useCarbonTask.setState({ task: null })

/** 停止按钮或切换会话时取消对应会话的回答任务 */
export const cancelAnswerTask = (sessionId: string) => {
  const task = useCarbonTask.getState().task
  if (task?.kind === 'answer' && task.sessionId === sessionId) {
    useCarbonTask.setState({ task: null })
    task.onCancel()
  }
  if (task?.kind === 'continue' && task.sessionId === sessionId) {
    useCarbonTask.setState({ task: null })
    task.onCancel()
  }
}
