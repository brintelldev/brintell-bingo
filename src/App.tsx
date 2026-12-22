import { HostView } from './components/HostView.js';
import { LobbyView } from './components/LobbyView.js';
import { PlayerView } from './components/PlayerView.js';
import { WinnerOverlay } from './components/WinnerOverlay.js';
import { useBingoSocket } from './hooks/useBingoSocket.js';

export function App() {
  const bingo = useBingoSocket();

  return (
    <>
      {bingo.role === 'host' && bingo.room ? (
        <HostView
          room={bingo.room}
          hostPin={bingo.hostPin}
          drawPulseKey={bingo.drawPulseKey}
          celebrationKey={bingo.celebrationKey}
          overlayOpen={Boolean(bingo.activeWinner)}
          error={bingo.error}
          onDrawBall={bingo.drawBall}
          onSetPattern={bingo.setPattern}
          onResetRound={bingo.resetRound}
          onLeave={bingo.leaveRoom}
        />
      ) : bingo.role === 'player' && bingo.room && bingo.playerCard ? (
        <PlayerView
          room={bingo.room}
          playerId={bingo.playerId}
          playerName={bingo.playerName}
          card={bingo.playerCard}
          markedNumbers={bingo.markedNumbers}
          drawPulseKey={bingo.drawPulseKey}
          celebrationKey={bingo.celebrationKey}
          error={bingo.error}
          onToggleMark={bingo.toggleMark}
          onClaimBingo={bingo.claimBingo}
          onLeave={bingo.leaveRoom}
        />
      ) : (
        <LobbyView
          connected={bingo.connected}
          busy={bingo.busy}
          error={bingo.error}
          onJoinRoom={bingo.joinRoom}
          onCreateRoom={bingo.createRoom}
          onRejoinHost={bingo.rejoinHost}
          onClearError={bingo.clearError}
        />
      )}

      <WinnerOverlay
        winner={bingo.activeWinner}
        isHost={bingo.role === 'host'}
        onDismiss={bingo.dismissWinner}
        onResetRound={
          bingo.role === 'host' ? () => void bingo.resetRound(true) : undefined
        }
      />
    </>
  );
}

export default App;
