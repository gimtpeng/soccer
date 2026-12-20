import React, { useEffect } from 'react';
import { useGameStore } from './store/gameStore';
import { multiplayerClient } from './systems/network/multiplayerClient';
import { HomeMenu } from './components/ui/HomeMenu';
import { KickOffSetup } from './components/ui/KickOffSetup';
import { PlayerCareerCreate, PlayerCareerHub } from './components/ui/PlayerCareerUI';
import { ManagerCareerHub, ManagerCareerSelect } from './components/ui/ManagerCareerUI';
import { RefereeSetup } from './components/ui/RefereeSetup';
import { PenaltyShootoutMode } from './components/modes/PenaltyShootoutMode';
import { FreeKickMode } from './components/modes/FreeKickMode';
import { TournamentMode } from './components/modes/TournamentMode';
import { TrophyCinematic } from './components/modes/TrophyCinematic';
import { CustomEditorMode } from './components/modes/CustomEditorMode';
import { HighlightsGallery } from './components/modes/HighlightsGallery';
import { FCPackOpeningMode } from './components/modes/FCPackOpeningMode';
import { TrainingArenaMode } from './components/modes/TrainingArenaMode';
import { OnlineMultiplayerMode } from './components/modes/OnlineMultiplayerMode';
import { MatchScene } from './components/canvas/MatchScene';
import { MatchHUD } from './components/ui/MatchHUD';
import { LoginScreen } from './components/ui/LoginScreen';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#070b12] p-6 text-center text-white">
          <div className="max-w-lg rounded-2xl border border-rose-500/40 bg-slate-900 p-6 shadow-2xl">
            <h2 className="text-lg font-black text-rose-400">화면 렌더링 오류 발생</h2>
            <p className="mt-2 break-all rounded-lg bg-black/50 p-3 font-mono text-xs text-rose-200">
              {this.state.error.message}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                onClick={() => window.location.reload()}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950"
              >
                새로고침
              </button>
              <button
                onClick={() => {
                  localStorage.clear();
                  window.location.reload();
                }}
                className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-black text-white"
              >
                세이브 캐시 초기화 후 재시작
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const screen = useGameStore((s) => s.screen);
  const setScreen = useGameStore((s) => s.setScreen);
  const currentUser = useGameStore((s) => s.currentUser);

  // Wave 64: Support instant Online PvP Invite Deep-Link (`/?room=XXXX`)!
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const roomCode = params.get('room')?.trim().toUpperCase();
      if (roomCode && /^[A-Z0-9]{4,6}$/.test(roomCode)) {
        setScreen('online-multiplayer');
        multiplayerClient.joinRoom(roomCode);
        const cleanUrl = `${window.location.pathname}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {
      // ignore
    }
  }, [setScreen]);

  return (
    <AppErrorBoundary>
      {!currentUser ? (
        <LoginScreen />
      ) : (
      <div className="h-screen w-screen overflow-hidden bg-[#070b12] text-white">
        {screen === 'home' && <HomeMenu />}
        {screen === 'kickoff-setup' && <KickOffSetup />}
        {screen === 'player-career-create' && <PlayerCareerCreate />}
        {screen === 'player-career-hub' && <PlayerCareerHub />}
        {screen === 'manager-career-select' && <ManagerCareerSelect />}
        {screen === 'manager-career-hub' && <ManagerCareerHub />}
        {screen === 'referee-setup' && <RefereeSetup />}
        {screen === 'penalty-shootout' && <PenaltyShootoutMode />}
        {screen === 'freekick-mode' && <FreeKickMode />}
        {screen === 'champions-league' && <TournamentMode kind="champions-league" />}
        {screen === 'world-cup' && <TournamentMode kind="world-cup" />}
        {screen === 'trophy-cinematic' && <TrophyCinematic />}
        {screen === 'custom-editor' && <CustomEditorMode />}
        {screen === 'highlights-gallery' && <HighlightsGallery />}
        {screen === 'pack-opening' && <FCPackOpeningMode />}
        {screen === 'training-arena' && <TrainingArenaMode />}
        {screen === 'online-multiplayer' && <OnlineMultiplayerMode />}
        {screen === 'match' && (
          <div className="relative h-full w-full">
            <MatchScene />
            <MatchHUD />
          </div>
        )}
      </div>
      )}
    </AppErrorBoundary>
  );
}
