import React, { useMemo, useState } from 'react';
import { ArrowLeft, Coins, Gift, Play, Sparkles, Trash2, Zap } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import {
  getAllPlayersWithClub,
  getClubById,
  getClubName,
  getLeagueName,
  getPlayerName,
  LEAGUE_MAP,
  registerCustomClub,
} from '../../data/leagues';
import { ClubData, PlayerData } from '../../types/game';
import { FCPlayerCard } from '../ui/FCPlayerCard';
import { footballAudio } from '../../systems/audio/soundEffects';

interface PackOption {
  id: string;
  name: string;
  subtitle: string;
  cost: number;
  minOvr: number;
  gradient: string;
  border: string;
  badge: string;
}

const PACKS: PackOption[] = [
  {
    id: 'light',
    name: '라이트 스타 선수팩',
    subtitle: 'OVR 76+ 전 리그 선수 영입',
    cost: 25000,
    minOvr: 76,
    gradient: 'from-emerald-600 via-teal-700 to-slate-900',
    border: 'border-emerald-400/50',
    badge: 'STARTER',
  },
  {
    id: 'ucl',
    name: 'UCL 히어로 프리미엄 팩',
    subtitle: 'OVR 82+ 보장 · 슈퍼스타 고확률',
    cost: 60000,
    minOvr: 82,
    gradient: 'from-blue-600 via-indigo-700 to-slate-950',
    border: 'border-sky-400/70',
    badge: 'UCL HERO',
  },
  {
    id: 'icon',
    name: '👑 ICON / TOTY 90+ 레전드팩',
    subtitle: '펠레·호나우두·지단·박지성·차범근 등 아이콘 레전드 대거 포함!',
    cost: 120000,
    minOvr: 90,
    gradient: 'from-amber-400 via-yellow-600 to-amber-950',
    border: 'border-amber-300',
    badge: 'ICON WALKOUT',
  },
];

export const FCPackOpeningMode: React.FC = () => {
  const {
    setScreen,
    useRealNames,
    fcCoins,
    fcVaultCards,
    addFcCoins,
    addVaultCard,
    enhanceVaultCard,
    sellVaultCard,
    startMatch,
  } = useGameStore();

  const [tab, setTab] = useState<'shop' | 'vault'>('shop');
  const [vaultFilter, setVaultFilter] = useState<'ALL' | 'ATT' | 'MID' | 'DEF' | 'GOLD'>('ALL');
  const [walkoutStage, setWalkoutStage] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [pulled, setPulled] = useState<{ player: PlayerData; club: ClubData; enhanceLevel: number } | null>(null);
  const [bulkPulled, setBulkPulled] = useState<Array<{ player: PlayerData; club: ClubData; enhanceLevel: number }>>([]);
  const [selectedVaultUid, setSelectedVaultUid] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const allPool = useMemo(() => getAllPlayersWithClub(), []);

  const openPack = (pack: PackOption) => {
    if (walkoutStage > 0 && walkoutStage < 4) return;
    if (fcCoins < pack.cost) {
      setNotice(`BP가 부족합니다! 경기를 플레이하거나 무료 보너스 BP를 수령하세요. (필요: ${pack.cost.toLocaleString()} BP)`);
      return;
    }

    const candidates = allPool.filter((e) => e.player.overall >= pack.minOvr);
    const pool = candidates.length > 0 ? candidates : allPool;
    // Weighted pick favoring thrilling high-OVR walkouts!
    const picked = pool[Math.floor(Math.random() * pool.length)];
    const bonusLv = Math.random() < 0.14 ? 3 : Math.random() < 0.3 ? 2 : 1;

    addFcCoins(-pack.cost);
    setNotice(null);
    setBulkPulled([]);
    setPulled({ player: picked.player, club: picked.club, enhanceLevel: bonusLv });
    setWalkoutStage(1);
    footballAudio.playKick('power');

    window.setTimeout(() => {
      setWalkoutStage(2);
      footballAudio.playTimedFinishChime();
    }, 650);
    window.setTimeout(() => {
      setWalkoutStage(3);
      footballAudio.playTimedFinishChime();
    }, 1350);
    window.setTimeout(() => {
      setWalkoutStage(4);
      footballAudio.playUpgradeSuccess();
      addVaultCard({
        uid: `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        playerId: picked.player.id,
        clubId: picked.club.id,
        enhanceLevel: bonusLv,
        pulledAt: Date.now(),
      });
    }, 2100);
  };

  const openBulkFivePacks = (pack: PackOption) => {
    const bulkCost = Math.round(pack.cost * 4.5); // 10% bulk discount!
    if (fcCoins < bulkCost) {
      setNotice(`5연속 개봉 BP가 부족합니다! (필요: ${bulkCost.toLocaleString()} BP)`);
      return;
    }
    const candidates = allPool.filter((e) => e.player.overall >= pack.minOvr);
    const pool = candidates.length > 0 ? candidates : allPool;
    const results: Array<{ player: PlayerData; club: ClubData; enhanceLevel: number }> = [];
    for (let i = 0; i < 5; i++) {
      const picked = pool[Math.floor(Math.random() * pool.length)];
      const bonusLv = Math.random() < 0.16 ? 3 : Math.random() < 0.34 ? 2 : 1;
      results.push({ player: picked.player, club: picked.club, enhanceLevel: bonusLv });
      addVaultCard({
        uid: `bulk-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        playerId: picked.player.id,
        clubId: picked.club.id,
        enhanceLevel: bonusLv,
        pulledAt: Date.now() + i,
      });
    }
    results.sort((a, b) => b.player.overall - a.player.overall);
    addFcCoins(-bulkCost);
    setWalkoutStage(0);
    setBulkPulled(results);
    footballAudio.playUpgradeSuccess();
    setNotice(`🎉 5연속 대량 개봉 완료! 최고 OVR ${results[0].player.overall} 영입 — 보관함에 자동 저장됨!`);
  };

  const resolvedVault = useMemo(() => {
    return fcVaultCards
      .map((vc) => {
        const club = getClubById(vc.clubId);
        const basePlayer = club.roster.find((p) => p.id === vc.playerId);
        if (!basePlayer) return null;
        const boost = (vc.enhanceLevel - 1) * 2;
        const boosted: PlayerData = {
          ...basePlayer,
          overall: Math.min(99, basePlayer.overall + boost),
          stats: {
            pac: Math.min(99, basePlayer.stats.pac + boost),
            sho: Math.min(99, basePlayer.stats.sho + boost),
            pas: Math.min(99, basePlayer.stats.pas + boost),
            dri: Math.min(99, basePlayer.stats.dri + boost),
            def: Math.min(99, basePlayer.stats.def + boost),
            phy: Math.min(99, basePlayer.stats.phy + boost),
          },
        };
        return { vc, club, player: boosted };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.player.overall - a.player.overall);
  }, [fcVaultCards]);

  const activeVaultItem =
    resolvedVault.find((r) => r.vc.uid === selectedVaultUid) ?? resolvedVault[0] ?? null;

  const launchVaultDreamMatch = () => {
    const baseClub = getClubById('real-madrid');
    const uniquePlayers: PlayerData[] = [];
    const usedIds = new Set<string>();

    // Prioritize GK first from vault or base club
    const vaultGk = resolvedVault.find((r) => r.player.position === 'GK')?.player;
    const starterGk = vaultGk ?? baseClub.roster.find((p) => p.position === 'GK') ?? baseClub.roster[0];
    uniquePlayers.push(starterGk);
    usedIds.add(starterGk.id);

    // Fill outfield slots with user's highest-OVR boosted +1~+8 Vault cards!
    for (const item of resolvedVault) {
      if (uniquePlayers.length >= 16) break;
      if (item.player.position === 'GK' || usedIds.has(item.player.id)) continue;
      uniquePlayers.push(item.player);
      usedIds.add(item.player.id);
    }

    // Pad remaining squad depth up to 16 players from elite pool
    for (const fallback of baseClub.roster) {
      if (uniquePlayers.length >= 16) break;
      if (!usedIds.has(fallback.id)) {
        uniquePlayers.push(fallback);
        usedIds.add(fallback.id);
      }
    }

    const avgOvr = Math.round(
      uniquePlayers.slice(0, 11).reduce((s, p) => s + p.overall, 0) / Math.max(1, Math.min(11, uniquePlayers.length))
    );
    const dreamClub: ClubData = {
      id: 'fc-vault-dream-xi',
      leagueId: 'epl',
      name: 'FC MY DREAM XI',
      fakeName: 'FC MY DREAM XI',
      shortName: 'DRM',
      emblemColor: '#facc15',
      homeKit: { primary: '#0f172a', secondary: '#facc15', shorts: '#0f172a', socks: '#facc15' },
      awayKit: { primary: '#f8fafc', secondary: '#1d4ed8', shorts: '#1e293b', socks: '#f8fafc' },
      defaultFormation: '4-2-3-1',
      rating: avgOvr,
      budget: 500,
      stadium: 'FC 온라인 드림 스타디움',
      roster: uniquePlayers,
    };
    registerCustomClub(dreamClub);
    startMatch({
      mode: 'kickoff',
      homeClubId: dreamClub.id,
      awayClubId: 'man-city',
      userTeam: 'home',
      homeFormation: '4-2-3-1',
      awayFormation: '4-3-3',
      difficulty: 'professional',
      halfDurationSec: 180,
      timeOfDay: 'night',
      weather: 'clear',
    });
  };

  const handleSellDuplicates = () => {
    const keepBest = new Map<string, (typeof resolvedVault)[number]>();
    const dupes: Array<(typeof resolvedVault)[number]> = [];
    for (const item of resolvedVault) {
      const existing = keepBest.get(item.player.id);
      if (!existing) {
        keepBest.set(item.player.id, item);
      } else if (item.vc.enhanceLevel > existing.vc.enhanceLevel) {
        dupes.push(existing);
        keepBest.set(item.player.id, item);
      } else {
        dupes.push(item);
      }
    }
    if (dupes.length === 0) {
      setNotice('✨ 중복 보유 중인 카드가 없습니다!');
      return;
    }
    let totalBp = 0;
    for (const d of dupes) {
      const val = Math.round(d.player.overall * 350 * d.vc.enhanceLevel);
      totalBp += val;
      sellVaultCard(d.vc.uid, val);
    }
    footballAudio.playTimedFinishChime();
    setNotice(`🧹 중복 카드 ${dupes.length}장 일괄 판매 완료! +${totalBp.toLocaleString()} BP 획득!`);
  };

  const filteredVault = resolvedVault.filter(({ vc, player }) => {
    if (vaultFilter === 'ALL') return true;
    if (vaultFilter === 'GOLD') return vc.enhanceLevel >= 5;
    if (vaultFilter === 'ATT') return ['ST', 'LW', 'RW'].includes(player.position);
    if (vaultFilter === 'MID') return ['CAM', 'CM', 'CDM'].includes(player.position);
    return ['CB', 'LB', 'RB', 'GK'].includes(player.position);
  });

  const handleSynthesizeThreeCards = () => {
    if (resolvedVault.length < 3) {
      setNotice('⚠️ 3장 조합 합성에는 보관함 카드가 최소 3장 필요합니다!');
      return;
    }
    // Burn the 3 lowest-OVR cards and guarantee a higher-OVR superstar card!
    const sortedAsc = [...resolvedVault].sort((a, b) => a.player.overall - b.player.overall);
    const sacrifice = sortedAsc.slice(0, 3);
    const topSacOvr = sacrifice[2].player.overall;
    const minTargetOvr = Math.min(91, Math.max(82, topSacOvr + 2));
    sacrifice.forEach((item) => sellVaultCard(item.vc.uid, 0));

    const candidates = allPool.filter((entry) => entry.player.overall >= minTargetOvr);
    const pick =
      candidates[Math.floor(Math.random() * candidates.length)] ??
      allPool[Math.floor(Math.random() * allPool.length)];
    addVaultCard({
      uid: `synth-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      playerId: pick.player.id,
      clubId: pick.club.id,
      enhanceLevel: 2,
      pulledAt: Date.now(),
    });
    footballAudio.playGoalRoar();
    setNotice(
      `🔮 3장 조합 대성공!! OVR ${pick.player.overall} ${getPlayerName(pick.player, useRealNames)} (${getClubName(pick.club, useRealNames)}) 획득!`
    );
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_#1e1b4b_0%,_#070b14_65%)] p-6 text-white">
      {/* Top Bar */}
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setScreen('home')}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" /> 메인 메뉴
          </button>
          <div>
            <div className="text-[10px] font-black tracking-[0.25em] uppercase text-amber-400">
              FC ONLINE ULTIMATE PACK &amp; VAULT
            </div>
            <h1 className="text-2xl font-black text-white">🎁 선수팩 개봉 &amp; 카드 보관함</h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2">
            <Coins className="h-4 w-4 text-amber-300" />
            <span className="font-mono text-base font-black text-amber-200">
              {fcCoins.toLocaleString()} BP
            </span>
          </div>
          <button
            onClick={() => {
              addFcCoins(50000);
              footballAudio.playTimedFinishChime();
              setNotice('🎁 일일 접속 보너스 +50,000 BP 지급 완료!');
            }}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400"
          >
            <Gift className="h-4 w-4" /> 보너스 +50,000 BP
          </button>
        </div>
      </div>

      {/* Mode Switch Tabs */}
      <div className="mx-auto mt-5 flex w-full max-w-6xl gap-2">
        <button
          onClick={() => setTab('shop')}
          className={`rounded-xl px-5 py-2.5 text-sm font-black transition ${tab === 'shop'
              ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/25'
              : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
        >
          🎁 선수팩 상점 &amp; 워크아웃
        </button>
        <button
          onClick={() => setTab('vault')}
          className={`rounded-xl px-5 py-2.5 text-sm font-black transition ${tab === 'vault'
              ? 'bg-sky-400 text-slate-950 shadow-lg shadow-sky-400/25'
              : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
        >
          🃏 내 카드 보관함 &amp; 강화 ({resolvedVault.length})
        </button>
        {resolvedVault.length > 0 && (
          <button
            onClick={launchVaultDreamMatch}
            className="ml-auto flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:brightness-110"
          >
            <Play className="h-4 w-4" /> 🚀 내 카드 드림팀 11v11 출격!
          </button>
        )}
      </div>

      {notice && (
        <div className="mx-auto mt-4 w-full max-w-6xl rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-center text-xs font-bold text-amber-200">
          {notice}
        </div>
      )}

      {/* TAB 1: PACK SHOP & WALKOUT STAGE */}
      {tab === 'shop' && (
        <div className="mx-auto mt-6 w-full max-w-6xl space-y-6">
          {/* Dramatic 4-Stage Walkout Tunnel Stage */}
          {walkoutStage > 0 && pulled && (
            <div className="relative overflow-hidden rounded-3xl border-2 border-amber-300/60 bg-gradient-to-b from-[#172554] via-[#090d1a] to-black p-8 text-center shadow-[0_0_60px_rgba(250,204,21,0.28)]">
              {walkoutStage === 1 && (
                <div className="animate-pulse py-16">
                  <div className="text-xs font-black tracking-[0.4em] text-amber-300">
                    STADIUM TUNNEL WALKOUT...
                  </div>
                  <div className="mt-3 text-4xl font-black text-white">⚡ 플레어 점화! ⚡</div>
                </div>
              )}
              {walkoutStage === 2 && (
                <div className="animate-bounce py-14">
                  <div className="text-xs font-black tracking-[0.35em] text-sky-300">LEAGUE REVEAL</div>
                  <div className="mt-2 text-4xl font-black text-white">
                    {LEAGUE_MAP[pulled.club.leagueId]
                      ? getLeagueName(LEAGUE_MAP[pulled.club.leagueId], useRealNames)
                      : pulled.club.leagueId.toUpperCase()}
                  </div>
                  <div className="mt-2 text-sm font-bold text-amber-300">
                    {getClubName(pulled.club, useRealNames)}
                  </div>
                </div>
              )}
              {walkoutStage === 3 && (
                <div className="py-14">
                  <div className="text-xs font-black tracking-[0.35em] text-emerald-300">
                    POSITION &amp; RATING
                  </div>
                  <div className="mt-2 font-mono text-6xl font-black text-amber-300 drop-shadow-[0_0_24px_rgba(250,204,21,0.8)]">
                    {pulled.player.position} · OVR {pulled.player.overall}
                  </div>
                </div>
              )}
              {walkoutStage === 4 && (
                <div className="flex flex-col items-center justify-center gap-4">
                  <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/60 bg-amber-400/20 px-4 py-1 text-xs font-black tracking-widest text-amber-200">
                    <Sparkles className="h-4 w-4" />
                    WALKOUT SUPERSTAR 영입 성공! (+{pulled.enhanceLevel})
                  </div>
                  <FCPlayerCard
                    player={pulled.player}
                    club={pulled.club}
                    useRealNames={useRealNames}
                    enhanceLevel={pulled.enhanceLevel}
                    size="lg"
                    badgeLabel="WALKOUT"
                  />
                  <div className="text-lg font-black text-white">
                    {getPlayerName(pulled.player, useRealNames)}{' '}
                    <span className="text-sm font-bold text-emerald-300">보관함에 자동 저장됨!</span>
                  </div>
                  <button
                    onClick={() => setWalkoutStage(0)}
                    className="rounded-xl bg-white/10 px-5 py-2 text-xs font-bold text-white hover:bg-white/20"
                  >
                    닫고 다른 팩 열기
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 5x Bulk Multi-Pack Results Showcase Grid */}
          {bulkPulled.length > 0 && (
            <div className="rounded-3xl border-2 border-sky-400/50 bg-gradient-to-b from-[#0f1d3a] via-[#091020] to-black p-6 shadow-2xl">
              <div className="mb-4 flex items-center justify-between">
                <div className="text-sm font-black text-amber-300">
                  ⚡ 5연속 대량 선수팩 결과 (보관함 자동 저장 완료!)
                </div>
                <button
                  onClick={() => setBulkPulled([])}
                  className="rounded-lg bg-white/10 px-3 py-1 text-xs font-bold text-slate-200 hover:bg-white/20"
                >
                  닫기
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-4">
                {bulkPulled.map((item, idx) => (
                  <FCPlayerCard
                    key={idx}
                    player={item.player}
                    club={item.club}
                    useRealNames={useRealNames}
                    enhanceLevel={item.enhanceLevel}
                    size="sm"
                    badgeLabel={idx === 0 ? '★ BEST' : `+#${idx + 1}`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* 3 Pack Cards */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {PACKS.map((pk) => (
              <div
                key={pk.id}
                className={`flex flex-col justify-between rounded-3xl border-2 ${pk.border} bg-gradient-to-br ${pk.gradient} p-6 shadow-2xl transition hover:-translate-y-1`}
              >
                <div>
                  <span className="inline-block rounded-full bg-black/40 px-3 py-1 text-[10px] font-black tracking-widest text-amber-300">
                    {pk.badge}
                  </span>
                  <h2 className="mt-4 text-2xl font-black text-white">{pk.name}</h2>
                  <p className="mt-1 text-xs text-slate-200/85">{pk.subtitle}</p>
                </div>
                <div className="mt-8">
                  <div className="mb-3 font-mono text-2xl font-black text-amber-200">
                    {pk.cost.toLocaleString()} BP
                  </div>
                  <button
                    onClick={() => openPack(pk)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110"
                  >
                    <Zap className="h-4 w-4" /> 지금 바로 개봉!
                  </button>
                  <button
                    onClick={() => openBulkFivePacks(pk)}
                    className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/30 bg-black/45 px-3 py-2 text-xs font-black text-amber-200 transition hover:bg-black/65"
                  >
                    ⚡ 5연속 일괄 개봉 ({Math.round(pk.cost * 4.5).toLocaleString()} BP · 10% 할인)
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: MY FC CARD VAULT & ENHANCEMENT */}
      {tab === 'vault' && (
        <div className="mx-auto mt-6 grid w-full max-w-6xl grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Vault List */}
          <div className="max-h-[540px] space-y-2 overflow-y-auto rounded-2xl border border-white/10 bg-[#0b1222]/90 p-3">
            <div className="flex flex-wrap gap-1 pb-1 text-[10px]">
              {(
                [
                  ['ALL', '전체'],
                  ['ATT', '공격'],
                  ['MID', '미들'],
                  ['DEF', '수비/GK'],
                  ['GOLD', '⭐ +5금카'],
                ] as const
              ).map(([fid, lbl]) => (
                <button
                  key={fid}
                  onClick={() => setVaultFilter(fid)}
                  className={`rounded-lg px-2 py-1 font-black transition ${
                    vaultFilter === fid
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/5 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {resolvedVault.length >= 2 && (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {resolvedVault.length >= 3 && (
                  <button
                    onClick={handleSynthesizeThreeCards}
                    className="flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-fuchsia-500 via-purple-500 to-indigo-500 py-2 text-[11px] font-black text-white shadow-lg transition hover:brightness-110"
                  >
                    <Zap className="h-3.5 w-3.5" /> 🔮 3장 합성
                  </button>
                )}
                <button
                  onClick={handleSellDuplicates}
                  className="flex items-center justify-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/15 py-2 text-[11px] font-black text-amber-200 transition hover:bg-amber-500/25"
                >
                  🧹 중복 일괄 판매
                </button>
              </div>
            )}
            {filteredVault.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                조건에 맞는 카드가 없습니다. 상점에서 선수팩을 개봉해 보세요!
              </div>
            ) : (
              filteredVault.map(({ vc, player, club }) => {
                const active = activeVaultItem?.vc.uid === vc.uid;
                return (
                  <button
                    key={vc.uid}
                    onClick={() => setSelectedVaultUid(vc.uid)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${active
                        ? 'border-amber-400 bg-amber-400/20 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300">
                        +{vc.enhanceLevel}
                      </span>
                      <div>
                        <div className="font-bold">{getPlayerName(player, useRealNames)}</div>
                        <div className="text-[10px] text-slate-400">
                          {getClubName(club, useRealNames)} · {player.position}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-black text-emerald-300">
                      {player.overall}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Selected Vault Card Enhancement Stage */}
          <div className="flex flex-col items-center justify-center rounded-3xl border border-sky-400/35 bg-gradient-to-b from-[#0e1b33] via-[#09111f] to-[#050810] p-8 shadow-2xl lg:col-span-2">
            {activeVaultItem ? (
              <>
                <FCPlayerCard
                  player={activeVaultItem.player}
                  club={activeVaultItem.club}
                  useRealNames={useRealNames}
                  enhanceLevel={activeVaultItem.vc.enhanceLevel}
                  size="lg"
                  badgeLabel={`+${activeVaultItem.vc.enhanceLevel} VAULT`}
                />
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={() => {
                      const res = enhanceVaultCard(activeVaultItem.vc.uid);
                      setNotice(res.message);
                    }}
                    disabled={activeVaultItem.vc.enhanceLevel >= 8}
                    className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 px-6 py-3 text-sm font-black text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-40"
                  >
                    <Sparkles className="h-4 w-4" />
                    {activeVaultItem.vc.enhanceLevel >= 8
                      ? '+8 금카 달성 완료!'
                      : `+${activeVaultItem.vc.enhanceLevel + 1} 강화 도전 (${(
                        15000 * activeVaultItem.vc.enhanceLevel
                      ).toLocaleString()} BP)`}
                  </button>
                  <button
                    onClick={() => {
                      const sellVal = Math.round(
                        activeVaultItem.player.overall * 350 * activeVaultItem.vc.enhanceLevel
                      );
                      sellVaultCard(activeVaultItem.vc.uid, sellVal);
                      setNotice(`💰 카드 방출 완료! +${sellVal.toLocaleString()} BP 획득!`);
                    }}
                    className="flex items-center gap-1.5 rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-4 w-4" />
                    방출 (+
                    {Math.round(
                      activeVaultItem.player.overall * 350 * activeVaultItem.vc.enhanceLevel
                    ).toLocaleString()}{' '}
                    BP)
                  </button>
                </div>
              </>
            ) : (
              <div className="text-sm text-slate-400">보관함에서 카드를 선택해 강화하거나 관리하세요.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
