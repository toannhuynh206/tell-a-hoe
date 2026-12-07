import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { setSoundEnabled } from './audio/engine'
import { stopMusic } from './audio/music'
import { Board } from './components/Board'
import { EventView } from './components/event/EventView'
import { TensView } from './components/tens/TensView'
import { BarsView } from './components/bars/BarsView'
import { CrackView } from './components/crack/CrackView'
import { GameOver } from './components/GameOver'
import { JoinPanel } from './components/JoinPanel'
import { QuestionView } from './components/question/QuestionView'
import { NotTheTvNotice, ReplacedNotice } from './components/ReplacedNotice'
import { SledRunView } from './components/sled/SledRunView'
import { Scoreboard } from './components/Scoreboard'
import { SetupScreen } from './components/SetupScreen'
import { SoundPrompt } from './components/SoundPrompt'
import { MountainBackdrop } from './components/MountainBackdrop'
import { Snowfall } from './components/Snowfall'
import { TopBar } from './components/TopBar'
import { BOARD } from './data/board'
import { answerOrder, barsProgressOf, crackProgressOf, findQuestion, isBoardCleared, mainBoard, pickerId, remainingQuestions, showCrackRules, sledProgressOf, tensProgressOf, tileWinners } from './game/selectors'
import type { Board as BoardData } from './game/types'
import { useAudioUnlock } from './hooks/useAudioUnlock'
import { useGame } from './hooks/useGame'
import { useGameActions } from './hooks/useGameActions'
import { useHotkeys } from './hooks/useHotkeys'
import { useHostParty } from './party/useHostParty'
import {
  createCommandBus,
  RemoteBusContext,
  TimerReportContext,
  VideoReportContext,
  type TimerStatus,
  type VideoStatus,
} from './remote/commandBus'
import { buildRemoteView } from './remote/remoteView'
import { useBoardCommands } from './remote/useBoardCommands'

/** Let the last award's confetti land before cutting to the winner screen. */
const FINISH_DELAY_MS = 1800

export default function App({ board = BOARD }: { board?: BoardData }) {
  const { state, dispatch } = useGame()
  const [bus] = useState(createCommandBus)
  const [timer, setTimer] = useState<TimerStatus | null>(null)
  const [video, setVideo] = useState<VideoStatus | null>(null)
  const party = useHostParty(state, board, dispatch, bus)
  const actions = useGameActions(state, dispatch)
  useBoardCommands(state, dispatch, actions, bus)

  const audioReady = useAudioUnlock()
  const remoteView = useMemo(
    () => buildRemoteView(state, board, party.round, timer, audioReady, video),
    [state, board, party.round, timer, audioReady, video],
  )
  // A replaced tab, or the TV page opened somewhere other than the laptop, runs nothing and stays silent.
  const isReplaced = party.status === 'replaced' || party.status === 'denied'
  const replaced =
    party.status === 'denied' ? <NotTheTvNotice /> : isReplaced ? <ReplacedNotice onTakeOver={party.takeOver} /> : null
  const soundPrompt = replaced ?? (state.settings.soundOn && !audioReady ? <SoundPrompt /> : null)
  const { publishRemote } = party
  useEffect(() => publishRemote(remoteView), [publishRemote, remoteView])
  const [editing, setEditing] = useState(false)
  const [showingJoin, setShowingJoin] = useState(false)

  const active = findQuestion(board, state.activeQuestionId)
  const cleared = isBoardCleared(state, board)

  useEffect(() => {
    if (state.phase !== 'playing' || !cleared || state.activeQuestionId !== null) return undefined
    const timer = window.setTimeout(() => dispatch({ type: 'END_GAME' }), FINISH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [state.phase, cleared, state.activeQuestionId, dispatch])

  useHotkeys(showingJoin ? { Escape: () => setShowingJoin(false) } : {})

  // A replaced tab must stay silent, even mid-question; sound comes back if it takes over again.
  const soundOn = state.settings.soundOn
  useEffect(() => {
    if (isReplaced) stopMusic()
    setSoundEnabled(soundOn && !isReplaced)
  }, [isReplaced, soundOn])

  const joinPanel = (
    <JoinPanel
      status={party.status}
      problem={party.problem}
      joinUrl={party.joinUrl}
      teams={state.teams}
      connectedTeamIds={party.connectedTeamIds}
      remoteUrl={party.remoteUrl}
      remoteCount={party.remoteCount}
      onRotateRemote={party.rotateRemote}
    />
  )

  // Lets question screens take remote commands and report their timer to the remote.
  const withRemote = (screen: ReactNode) => (
    <RemoteBusContext.Provider value={bus}>
      <TimerReportContext.Provider value={setTimer}>
        <VideoReportContext.Provider value={setVideo}>{screen}</VideoReportContext.Provider>
      </TimerReportContext.Provider>
    </RemoteBusContext.Provider>
  )

  // Another TV took over: this tab shows only the notice, so it runs no question, timer or music.
  if (isReplaced) {
    return (
      <>
        <MountainBackdrop />
        <Snowfall />
        {replaced}
      </>
    )
  }

  if (state.phase === 'setup') {
    return (
      <>
        <MountainBackdrop />
        <Snowfall />
        <SetupScreen state={state} dispatch={dispatch} joinPanel={joinPanel} />
        {soundPrompt}
      </>
    )
  }

  if (state.phase === 'finished') {
    return (
      <>
        <MountainBackdrop />
        <Snowfall />
        <GameOver
          teams={state.teams}
          canGoBack={!cleared}
          onPlayAgain={() => dispatch({ type: 'RESET' })}
          onBackToBoard={() => dispatch({ type: 'RESUME_GAME' })}
        />
        {soundPrompt}
      </>
    )
  }

  return withRemote(
    <>
      <MountainBackdrop />
        <Snowfall />
      {soundPrompt}
      <div className="game">
        <TopBar
          teams={state.teams}
          lastEvent={state.history.at(-1)}
          soundOn={state.settings.soundOn}
          editing={editing}
          remaining={remainingQuestions(state, board)}
          pickerId={pickerId(state)}
          onSetPicker={(teamId) => dispatch({ type: 'SET_PICKER', teamId })}
          onToggleSound={() => dispatch({ type: 'UPDATE_SETTINGS', settings: { soundOn: !state.settings.soundOn } })}
          onUndo={() => dispatch({ type: 'UNDO' })}
          onToggleEditing={() => setEditing((e) => !e)}
          onShowJoin={() => setShowingJoin(true)}
          onEndGame={() => dispatch({ type: 'END_GAME' })}
        />
        <Board
          board={mainBoard(board)}
          teams={state.teams}
          usedQuestionIds={state.usedQuestionIds}
          winners={tileWinners(state)}
          onOpen={actions.open}
        />
        <Scoreboard
          teams={state.teams}
          editing={editing}
          pickerId={pickerId(state)}
          connectedTeamIds={party.connectedTeamIds}
          dispatch={dispatch}
        />
      </div>

      {active && active.question.kind === 'sled' && (
        <SledRunView
          key={active.question.id}
          category={active.category}
          question={active.question}
          teams={state.teams}
          progress={sledProgressOf(state, active.question.id)}
          timerSeconds={state.settings.timerSeconds}
          autoStartTimer={state.settings.autoStartTimer}
          live={party}
          onReveal={(stage, answers) => dispatch({ type: 'SLED_REVEAL', questionId: active.question.id, stage, answers })}
          onRate={(stage, teamId, tier) => dispatch({ type: 'SLED_RATE', questionId: active.question.id, stage, teamId, tier })}
          onCorrect={(stage, teamId, text) => dispatch({ type: 'SLED_CORRECT', questionId: active.question.id, stage, teamId, text })}
          onShow={(teamId) => dispatch({ type: 'SLED_SHOW', questionId: active.question.id, teamId })}
          onStart={() => dispatch({ type: 'SLED_START', questionId: active.question.id })}
          onNext={() => dispatch({ type: 'SLED_NEXT', questionId: active.question.id })}
          onAwardMany={(awards) => actions.awardMany(active.question, awards)}
          onNobody={actions.nobody}
          onBack={() => dispatch({ type: 'CANCEL_QUESTION' })}
        />
      )}

      {active && active.question.kind === 'event' && (
        <EventView
          key={active.question.id}
          category={active.category}
          question={active.question}
          teams={state.teams}
          onAward={(teamId) => actions.award(teamId, active.question)}
          onNobody={actions.nobody}
          onBack={() => dispatch({ type: 'CANCEL_QUESTION' })}
        />
      )}

      {active && active.question.kind === 'tens' && (
        <TensView
          key={active.question.id}
          category={active.category}
          question={active.question}
          teams={state.teams}
          progress={tensProgressOf(state, active.question.id)}
          onStart={() => dispatch({ type: 'TENS_START', questionId: active.question.id })}
          onEnd={() => dispatch({ type: 'TENS_END', questionId: active.question.id })}
          onAwardMany={(awards) => actions.awardMany(active.question, awards)}
          onNobody={actions.nobody}
          onBack={() => dispatch({ type: 'CANCEL_QUESTION' })}
        />
      )}

      {active && active.question.kind === 'bars' && (
        <BarsView
          key={active.question.id}
          category={active.category}
          question={active.question}
          teams={state.teams}
          progress={barsProgressOf(state, active.question.id)}
          onStart={() => dispatch({ type: 'BARS_START', questionId: active.question.id })}
          onLyrics={(shown) => dispatch({ type: 'BARS_LYRICS', questionId: active.question.id, shown })}
          onResult={(correct, turns) => dispatch({ type: 'BARS_RESULT', questionId: active.question.id, correct, turns })}
          onBackTurn={() => dispatch({ type: 'BARS_BACK', questionId: active.question.id })}
          onPick={(turn, song) => dispatch({ type: 'BARS_PICK', questionId: active.question.id, turn, song })}
          onBonus={(step) => dispatch({ type: 'BARS_BONUS', questionId: active.question.id, step })}
          onReset={() => dispatch({ type: 'BARS_RESET', questionId: active.question.id })}
          pickerId={pickerId(state)}
          onAwardMany={(awards) => actions.awardMany(active.question, awards)}
          onNobody={actions.nobody}
          onBack={() => dispatch({ type: 'CANCEL_QUESTION' })}
        />
      )}

      {active && active.question.kind === 'crack' && (
        <CrackView
          key={active.question.id}
          category={active.category}
          question={active.question}
          teams={state.teams}
          order={answerOrder(state)}
          progress={crackProgressOf(state, active.question.id)}
          showRules={showCrackRules(state, active.question.id)}
          onStart={() => dispatch({ type: 'CRACK_START', questionId: active.question.id })}
          onClose={() => dispatch({ type: 'CRACK_CLOSE', questionId: active.question.id })}
          onMark={(subject, teamId, correct) => {
            const subjects = active.question.kind === 'crack' ? active.question.questions.map((q) => q.subject) : []
            dispatch({ type: 'CRACK_MARK', questionId: active.question.id, subject, teamId, correct, subjects })
          }}
          onReveal={() => {
            const subjects = active.question.kind === 'crack' ? active.question.questions.length : 0
            dispatch({ type: 'CRACK_REVEAL', questionId: active.question.id, subjects })
          }}
          onLadderStart={(at) => {
            const position = active.question.kind === 'crack' ? active.question.questions.findIndex((q) => q.ladder) : -1
            dispatch({ type: 'CRACK_LADDER_START', questionId: active.question.id, at, position })
          }}
          onLadderEnd={() => {
            const subjects = active.question.kind === 'crack' ? active.question.questions.length : 0
            dispatch({ type: 'CRACK_LADDER_END', questionId: active.question.id, subjects })
          }}
          onAwardMany={(awards) => actions.awardMany(active.question, awards)}
          onNobody={actions.nobody}
          onBack={() => dispatch({ type: 'CANCEL_QUESTION' })}
        />
      )}

      {active &&
        active.question.kind !== 'crack' &&
        active.question.kind !== 'sled' &&
        active.question.kind !== 'event' &&
        active.question.kind !== 'tens' &&
        active.question.kind !== 'bars' && (
        <QuestionView
          key={active.question.id}
          category={active.category}
          question={active.question}
          teams={state.teams}
          timerSeconds={state.settings.timerSeconds}
          autoStartTimer={state.settings.autoStartTimer}
          answerOrder={answerOrder(state)}
          live={party}
          onAward={(teamId) => actions.award(teamId, active.question)}
          onAwardMany={(awards) => actions.awardMany(active.question, awards)}
          onMiss={(teamId) => actions.miss(teamId, active.question)}
          onNobody={actions.nobody}
          onBack={() => dispatch({ type: 'CANCEL_QUESTION' })}
        />
      )}

      {showingJoin && (
        <div className="join-overlay" role="dialog" aria-modal="true" aria-label="Join from phones">
          <div className="join-overlay__inner">
            {joinPanel}
            <button type="button" className="button" onClick={() => setShowingJoin(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </>,
  )
}
