import { useEffect, useRef, useState } from 'react'
import { useTranslate } from '../../i18n/index.js'
import { startRecording, type Recording } from '../../services/speech/recorder.js'
import { saveReadAloudRecording } from '../../services/speech/readAloud.js'
import {
  closeCarbonTask,
  useCarbonTask,
  type AnswerTask,
  type ContinueTask,
  type ReadAloudTask,
  type TranscribeTask,
} from '../../services/carbon/taskStore.js'
import { Button } from '../base/Button.js'
import { Modal } from '../base/Modal.js'
import { showToast } from '../base/toastState.js'
import { IconThinkOutline16 } from '../base/icons.js'
import styles from './CarbonModals.module.css'

export const CarbonModals = () => {
  const task = useCarbonTask((state) => state.task)
  if (!task) {
    return null
  }
  if (task.kind === 'answer') {
    return <AnswerModal key={task.replyId} task={task} />
  }
  if (task.kind === 'continue') {
    return <ContinueModal key={`continue-${task.replyId}`} task={task} />
  }
  if (task.kind === 'transcribe') {
    return <TranscribeModal key={task.audioUrl} task={task} />
  }
  return <ReadAloudModal key={task.messageId} task={task} />
}

const AnswerModal = ({ task }: { task: AnswerTask }) => {
  const t = useTranslate()
  const [step, setStep] = useState<'confirm' | 'task' | 'done'>('confirm')
  const [answer, setAnswer] = useState('')
  const [thinking, setThinking] = useState('')
  const [attachmentNotes, setAttachmentNotes] = useState('')
  const [searchNote, setSearchNote] = useState('')

  const cancel = () => {
    closeCarbonTask()
    task.onCancel()
  }

  if (step === 'confirm') {
    return (
      <Modal
        title={
          <span className={styles.titleRow}>
            <span className={styles.titleIcon}>
              <IconThinkOutline16 />
            </span>
            {t('carbonConfirmTitle')}
          </span>
        }
        onClose={cancel}
        footer={
          <>
            <Button variant="outlined" onClick={cancel}>
              {t('carbonNo')}
            </Button>
            <Button onClick={() => setStep('task')}>{t('carbonYes')}</Button>
          </>
        }
      >
        <p className={styles.desc}>{t('carbonConfirmDesc')}</p>
      </Modal>
    )
  }

  if (step === 'task') {
    const canSubmit =
      answer.trim().length > 0 &&
      (!task.thinking || thinking.trim().length > 0) &&
      (task.files.length === 0 || attachmentNotes.trim().length > 0) &&
      (!task.search || searchNote.trim().length > 0)
    return (
      <Modal
        title={
          <span className={styles.taskHead}>
            <span className={styles.taskTag}>{t('carbonTaskBadge')}</span>
            {t('carbonTaskTitle')}
          </span>
        }
        mainClassName={styles.taskMain}
        onClose={cancel}
        footer={
          <Button block disabled={!canSubmit} onClick={() => setStep('done')}>
            {t('carbonSubmit')}
          </Button>
        }
      >
        <p className={styles.desc}>{t('carbonTaskDesc')}</p>
        <div className={styles.questionBox}>{task.question}</div>
        {task.files.length > 0 ? (
          <>
            <div className={styles.fieldLabel}>
              {t('carbonFilesLabel', { names: task.files.join('、') })}
            </div>
            <textarea
              className={styles.extraInput}
              placeholder={t('carbonFilesPlaceholder')}
              value={attachmentNotes}
              onChange={(event) => setAttachmentNotes(event.target.value)}
            />
          </>
        ) : null}
        {task.thinking ? (
          <>
            <div className={styles.fieldLabel}>{t('carbonThinkingLabel')}</div>
            <textarea
              className={styles.extraInput}
              placeholder={t('carbonThinkingPlaceholder')}
              value={thinking}
              onChange={(event) => setThinking(event.target.value)}
            />
          </>
        ) : null}
        {task.search ? (
          <>
            <div className={styles.fieldLabel}>{t('carbonSearchLabel')}</div>
            <textarea
              className={styles.extraInput}
              placeholder={t('carbonSearchPlaceholder')}
              value={searchNote}
              onChange={(event) => setSearchNote(event.target.value)}
            />
          </>
        ) : null}
        <textarea
          className={styles.answerInput}
          placeholder={t('carbonAnswerPlaceholder')}
          value={answer}
          autoFocus
          onChange={(event) => setAnswer(event.target.value)}
        />
      </Modal>
    )
  }

  const submit = () => {
    const payload = {
      answer: answer.trim(),
      thinking: task.thinking ? thinking.trim() : undefined,
      attachmentNotes: task.files.length > 0 ? attachmentNotes.trim() : undefined,
      searchNote: task.search ? searchNote.trim() : undefined,
    }
    closeCarbonTask()
    task.onSubmit(payload)
  }

  return (
    <Modal
      title={t('carbonDoneTitle')}
      onClose={submit}
      footer={
        <Button block onClick={submit}>
          {t('carbonViewAnswer')}
        </Button>
      }
    >
      <p className={styles.desc}>{t('carbonDoneDesc')}</p>
      <div className={styles.creditBox}>
        <span className={styles.plus}>+1</span>
        <div>
          <div className={styles.creditTitle}>{t('carbonCreditTitle')}</div>
          <div className={styles.creditSub}>{t('carbonCreditSub')}</div>
        </div>
      </div>
      <p className={styles.note}>{t('carbonDoneNote')}</p>
    </Modal>
  )
}

const ContinueModal = ({ task }: { task: ContinueTask }) => {
  const t = useTranslate()
  const [text, setText] = useState('')
  const cancel = () => {
    closeCarbonTask()
    task.onCancel()
  }
  const submit = () => {
    const value = text.trim()
    if (!value) {
      return
    }
    closeCarbonTask()
    task.onSubmit(value)
  }
  return (
    <Modal
      title={t('carbonContinueTitle')}
      closable
      onClose={cancel}
      footer={
        <>
          <Button variant="outlined" onClick={cancel}>
            {t('cancel')}
          </Button>
          <Button disabled={text.trim().length === 0} onClick={submit}>
            {t('carbonContinueButton')}
          </Button>
        </>
      }
    >
      <p className={styles.desc}>{t('carbonContinueDesc')}</p>
      <textarea
        className={styles.answerInput}
        placeholder={t('carbonContinuePlaceholder')}
        value={text}
        autoFocus
        onChange={(event) => setText(event.target.value)}
      />
    </Modal>
  )
}

const TranscribeModal = ({ task }: { task: TranscribeTask }) => {
  const t = useTranslate()
  const [text, setText] = useState('')
  const audioRef = useRef<HTMLAudioElement>(null)
  const cancel = () => task.resolve(null)
  const confirm = () => task.resolve(text.trim())

  useEffect(() => {
    const audio = audioRef.current
    return () => {
      audio?.pause()
    }
  }, [])

  return (
    <Modal
      title={t('carbonTranscribeTitle')}
      closable
      onClose={cancel}
      footer={
        <>
          <Button variant="outlined" onClick={cancel}>
            {t('cancel')}
          </Button>
          <Button disabled={text.trim().length === 0} onClick={confirm}>
            {t('carbonConfirm')}
          </Button>
        </>
      }
    >
      <p className={styles.desc}>{t('carbonTranscribeDesc')}</p>
      <audio ref={audioRef} className={styles.audio} controls src={task.audioUrl} />
      <textarea
        className={styles.answerInput}
        placeholder={t('carbonTranscribePlaceholder')}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </Modal>
  )
}

const ReadAloudModal = ({ task }: { task: ReadAloudTask }) => {
  const t = useTranslate()
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const recordingRef = useRef<Recording | null>(null)

  const stopRecording = async () => {
    const rec = recordingRef.current
    if (!rec) {
      return
    }
    recordingRef.current = null
    setRecording(false)
    try {
      const audio = await rec.stop()
      if (!audio) {
        showToast({ key: 'voiceInputEmpty' })
        return
      }
      closeCarbonTask()
      saveReadAloudRecording(task.messageId, audio, task.onError)
      showToast({ key: 'carbonReadSaved' })
    } catch {
      showToast({ key: 'ttsFailed' })
    }
  }

  const start = async () => {
    try {
      const rec = await startRecording(() => void stopRecording())
      recordingRef.current = rec
      setSeconds(0)
      setRecording(true)
    } catch {
      showToast({ key: 'carbonMicFailed' })
    }
  }

  const cancel = () => {
    recordingRef.current?.cancel()
    recordingRef.current = null
    closeCarbonTask()
  }

  useEffect(() => {
    if (!recording) {
      return
    }
    const startedAt = Date.now()
    const timer = setInterval(() => {
      setSeconds(Math.floor((Date.now() - startedAt) / 1000))
    }, 500)
    return () => clearInterval(timer)
  }, [recording])

  useEffect(() => () => recordingRef.current?.cancel(), [])

  return (
    <Modal
      title={t('carbonReadTitle')}
      closable
      onClose={cancel}
      footer={
        <>
          <Button variant="outlined" onClick={cancel}>
            {t('cancel')}
          </Button>
          {recording ? (
            <Button onClick={() => void stopRecording()}>{t('carbonStopRecord')}</Button>
          ) : (
            <Button onClick={() => void start()}>{t('carbonStartRecord')}</Button>
          )}
        </>
      }
    >
      <p className={styles.desc}>{t('carbonReadDesc')}</p>
      <div className={styles.readText}>{task.text}</div>
      {recording ? (
        <div className={styles.recordRow}>
          <span className={styles.recordDot} />
          <span>{t('carbonRecording', { seconds })}</span>
        </div>
      ) : null}
    </Modal>
  )
}
