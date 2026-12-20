import React, { useState } from 'react';
import { Lock, LogIn, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import {
  authenticateAccount,
  listLocalAccountNames,
  setActiveAccountSession,
} from '../../systems/auth/accountSystem';
import { multiplayerClient } from '../../systems/network/multiplayerClient';

export const LoginScreen: React.FC = () => {
  const loginUser = useGameStore((s) => s.loginUser);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const recentAccounts = listLocalAccountNames();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await authenticateAccount(username, password);
      if (!res.ok) {
        setError(res.error ?? '로그인에 실패했습니다.');
        return;
      }
      const cleanName = username.trim();
      loginUser(cleanName, false, res.cloudData ?? null, Boolean(res.isAdmin));
      multiplayerClient.updateProfile(cleanName, 'real-madrid');
    } finally {
      setLoading(false);
    }
  };

  const handleGuestStart = () => {
    setActiveAccountSession({ username: '체험유저', isGuest: true, isAdmin: false }, null);
    loginUser('체험유저', true, null, false);
  };

  return (
    <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_top,_#0f2942_0%,_#060b14_65%,_#03060c_100%)] p-4 text-white">
      {/* Decorative Stadium Floodlight Glow */}
      <div className="pointer-events-none absolute -top-32 left-1/4 h-96 w-96 rounded-full bg-emerald-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 right-1/4 h-96 w-96 rounded-full bg-sky-500/15 blur-3xl" />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/15 bg-[#0a1324]/90 p-7 shadow-[0_24px_80px_rgba(0,0,0,0.75)] backdrop-blur-xl">
        {/* Title */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-1 text-[11px] font-black tracking-wider text-emerald-300">
            ⚽ WEBKICK 3D · ACCOUNT LOGIN
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white">
            선수 <span className="text-emerald-400">계정 로그인</span>
          </h1>
          <p className="mt-1.5 text-xs font-medium text-slate-300">
            기존 이름·비밀번호로 로그인하면 진행하던 커리어·코인·기록이 복구됩니다.
            <br />
            처음 입력하는 이름이면 새 계정이 자동으로 생성됩니다.
          </p>
        </div>

        {/* Quick-fill recent local accounts */}
        {recentAccounts.length > 0 && (
          <div className="mb-4">
            <div className="mb-1.5 text-[11px] font-bold text-slate-400">최근 사용한 계정</div>
            <div className="flex flex-wrap gap-1.5">
              {recentAccounts.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    setUsername(name);
                    setError(null);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                    username.trim().toLowerCase() === name.toLowerCase()
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                      : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  👤 {name}
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-300">
              <User className="h-3.5 w-3.5 text-emerald-400" /> 이름 (아이디)
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setError(null);
              }}
              placeholder="예: 손흥민, 김철수, player1"
              maxLength={20}
              autoFocus
              className="w-full rounded-xl border border-white/15 bg-black/45 px-4 py-3 text-sm font-bold text-white placeholder-slate-500 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/25"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-300">
              <Lock className="h-3.5 w-3.5 text-sky-400" /> 비밀번호
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              placeholder="비밀번호 입력 (3글자 이상)"
              maxLength={32}
              className="w-full rounded-xl border border-white/15 bg-black/45 px-4 py-3 text-sm font-bold text-white placeholder-slate-500 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/25"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 px-3.5 py-2.5 text-xs font-bold text-rose-200">
              ⚠️ {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 px-5 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:brightness-110 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {loading ? '계정 확인 및 데이터 복구 중...' : '로그인 / 새 계정으로 시작'}
          </button>
        </form>

        <div className="my-4 flex items-center gap-3 text-[11px] text-slate-500">
          <div className="h-px flex-1 bg-white/10" />
          <span>또는</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <button
          type="button"
          onClick={handleGuestStart}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-white/15"
        >
          <UserPlus className="h-3.5 w-3.5 text-slate-400" />
          로그인 없이 처음부터 플레이 (게스트 · 저장 안 됨)
        </button>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          계정별 세이브 자동 분리 · 로그인 시 기존 진행도 자동 복구
        </div>
      </div>
    </div>
  );
};

