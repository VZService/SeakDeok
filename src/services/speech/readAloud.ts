/**
 * 语音朗读（碳基版）：不使用任何 TTS 接口。
 * 首次点击朗读时弹出弹窗，由用户自己朗读回答并录音；录音只保存在本页内存，
 * 之后点击朗读按钮播放的就是这段用户录音，刷新页面即全部消失。
 */
import { create } from 'zustand'
import type { TranslationMessage } from '../../i18n/index.js'
import { openReadAloudTask } from '../carbon/taskStore.js'

export type ReadAloudStatus = 'idle' | 'loading' | 'playing'

type ReadAloudState = {
  /** 正在朗读的回复 id */
  messageId: string | null
  status: ReadAloudStatus
}

export const useReadAloud = create<ReadAloudState>(() => ({ messageId: null, status: 'idle' }))

/** 本页内存里的用户录音，键为回复 id，值为 object URL；刷新后清空 */
const recordings = new Map<string, string>()

let audio: HTMLAudioElement | null = null

const finish = () => {
  if (audio) {
    audio.pause()
    audio.onended = null
    audio.onerror = null
    audio = null
  }
  useReadAloud.setState({ messageId: null, status: 'idle' })
}

/** 停止当前朗读（发送、停止生成、切换会话等场景调用） */
export const stopReadAloud = () => {
  if (audio || useReadAloud.getState().status !== 'idle') {
    finish()
  }
}

export const describeReadAloudError = (error: unknown): TranslationMessage => {
  void error
  return { key: 'ttsFailed' }
}

const playRecording = (messageId: string, url: string, onError?: (error: unknown) => void) => {
  stopReadAloud()
  const element = new Audio(url)
  audio = element
  useReadAloud.setState({ messageId, status: 'playing' })
  element.onended = () => {
    if (audio === element) {
      finish()
    }
  }
  element.onerror = () => {
    if (audio === element) {
      finish()
      onError?.(new Error('Playback failed'))
    }
  }
  element.play().catch((error: unknown) => {
    if (audio === element) {
      finish()
      onError?.(error)
    }
  })
}

/** 保存用户刚录好的朗读并开始播放；只在内存中保留 */
export const saveReadAloudRecording = (
  messageId: string,
  blob: Blob,
  onError?: (error: unknown) => void
) => {
  const previous = recordings.get(messageId)
  if (previous) {
    URL.revokeObjectURL(previous)
  }
  const url = URL.createObjectURL(blob)
  recordings.set(messageId, url)
  playRecording(messageId, url, onError)
}

/**
 * 点击朗读按钮：已有录音就播放或停止；还没有录音时打开弹窗让用户朗读并录音。
 */
export const toggleReadAloud = (
  messageId: string,
  text: string,
  onError: (error: unknown) => void
) => {
  const state = useReadAloud.getState()
  if (state.messageId === messageId && state.status !== 'idle') {
    stopReadAloud()
    return
  }
  stopReadAloud()
  const url = recordings.get(messageId)
  if (url) {
    playRecording(messageId, url, onError)
    return
  }
  openReadAloudTask(messageId, text, onError)
}
