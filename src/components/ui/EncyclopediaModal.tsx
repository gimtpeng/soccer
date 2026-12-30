import React, { useMemo, useState } from 'react';
import { BookOpen, Search, Sparkles, X } from 'lucide-react';
import { getAllPlayersWithClub, getClubName, getPlayerName } from '../../data/leagues';
import { getPlayerTraits, TRAIT_LIST } from '../../systems/traits/playerTraits';
import { Position, TraitId } from '../../types/game';
import { FCPlayerCard } from './FCPlayerCard';

interface EncyclopediaModalProps {
  useRealNames: boolean;
  onClose: () => void;
}

/**
 * EA FC 27 / FC Online Superstar & 40-PlayStyle Trait Encyclopedia Modal
 * Browse all 1,900+ players across 6 leagues, filter by any of the 40 hidden traits, and inspect holographic FC Cards!
 */
type SortStatKey = 'overall' | 'pac' | 'sho' | 'pas' | 'dri' | 'def' | 'phy';

function buildHexPoints(stats: Record<'pac' | 'sho' | 'pas' | 'dri' | 'def' | 'phy', number>, rMax = 64): string {
  const keys: Array<'pac' | 'sho' | 'pas' | 'dri' | 'def' | 'phy'> = ['pac', 'sho', 'pas', 'dri', 'def', 'phy'];
  return keys
    .map((k, idx) => {
      const ang = -Math.PI / 2 + (idx * Math.PI * 2) / 6;
      const ratio = Math.max(0.15, Math.min(1, (stats[k] ?? 50) / 99));
      const x = 90 + Math.cos(ang) * rMax * ratio;
      const y = 84 + Math.sin(ang) * rMax * ratio;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export const EncyclopediaModal: React.FC<EncyclopediaModalProps> = ({ useRealNames, onClose }) => {
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [footFilter, setFootFilter] = useState<'ALL' | 'R' | 'L'>('ALL');
  const [sortBy, setSortBy] = useState<SortStatKey>('overall');
  const [traitFilter, setTraitFilter] = useState<'ALL' | TraitId>('ALL');
  const [iconsOnly, setIconsOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareId, setCompareId] = useState<string | null>(null);

  const allEntries = useMemo(() => {
    return getAllPlayersWithClub()
      .map((e) => ({ ...e, traits: getPlayerTraits(e.player) }))
      .sort((a, b) => b.player.overall - a.player.overall);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries
      .filter((e) => {
        if (iconsOnly && e.club.id !== 'fc-icons-xi' && e.club.id !== 'korea-alltime-icons') return false;
        if (posFilter !== 'ALL' && e.player.position !== posFilter) return false;
        if (footFilter !== 'ALL' && e.player.foot !== footFilter) return false;
        if (traitFilter !== 'ALL' && !e.traits.includes(traitFilter)) return false;
        if (q) {
          const pName = getPlayerName(e.player, useRealNames).toLowerCase();
          const cName = getClubName(e.club, useRealNames).toLowerCase();
          if (!pName.includes(q) && !cName.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'overall') return b.player.overall - a.player.overall;
        return b.player.stats[sortBy] - a.player.stats[sortBy];
      })
      .slice(0, 60);
  }, [allEntries, query, iconsOnly, posFilter, footFilter, sortBy, traitFilter, useRealNames]);

  const active = filtered.find((f) => f.player.id === selectedId) ?? filtered[0] ?? null;
  const compareTarget = compareId
    ? allEntries.find((e) => e.player.id === compareId) ?? null
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <div className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-emerald-400/35 bg-[#09111f] text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/90 px-6 py-4">
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-emerald-400" />
            <div>
              <div className="text-[10px] font-black tracking-[0.25em] uppercase text-emerald-400">
                FC 27 SUPERSTAR &amp; 40 PLAYSTYLE DATABASE
              </div>
              <h2 className="text-lg font-black text-white">
                📚 전 리그 선수 도감 &amp; 40종 히든 특성 백과사전
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl bg-white/10 p-2 text-slate-300 hover:bg-rose-500/80 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-white/10 bg-[#0c1629] px-6 py-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="선수 이름 또는 구단 검색 (예: 손흥민, 음바페, 아스널)..."
              className="w-full rounded-xl border border-white/15 bg-black/40 py-2 pl-9 pr-3 text-xs font-bold text-white outline-none focus:border-emerald-400"
            />
          </div>
          <select
            value={posFilter}
            onChange={(e) => setPosFilter(e.target.value as 'ALL' | Position)}
            className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs font-bold text-white"
          >
            <option value="ALL">모든 포지션</option>
            {(['ST', 'LW', 'RW', 'CAM', 'CM', 'CDM', 'LB', 'CB', 'RB', 'GK'] as Position[]).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select
            value={footFilter}
            onChange={(e) => setFootFilter(e.target.value as 'ALL' | 'R' | 'L')}
            className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs font-bold text-white"
          >
            <option value="ALL">주발 전체</option>
            <option value="R">🦶 오른발 (R)</option>
            <option value="L">🦶 왼발 (L)</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortStatKey)}
            className="rounded-xl border border-sky-400/35 bg-slate-900 px-3 py-2 text-xs font-bold text-sky-200"
          >
            <option value="overall">정렬: OVR 순</option>
            <option value="pac">⚡ 스피드 PAC 순</option>
            <option value="sho">🎯 슈팅 SHO 순</option>
            <option value="pas">🎨 패스 PAS 순</option>
            <option value="dri">🌀 드리블 DRI 순</option>
            <option value="def">🛡️ 수비 DEF 순</option>
            <option value="phy">💪 피지컬 PHY 순</option>
          </select>
          <select
            value={traitFilter}
            onChange={(e) => setTraitFilter(e.target.value as 'ALL' | TraitId)}
            className="rounded-xl border border-amber-400/40 bg-slate-900 px-3 py-2 text-xs font-bold text-amber-200"
          >
            <option value="ALL">✨ 모든 40종 특성</option>
            {TRAIT_LIST.map((t) => (
              <option key={t.id} value={t.id}>
                {t.icon} {t.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => setIconsOnly((v) => !v)}
            className={`rounded-xl border px-3 py-2 text-xs font-black transition ${
              iconsOnly
                ? 'border-amber-300 bg-gradient-to-r from-amber-300 to-yellow-500 text-slate-950 shadow-md'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
            }`}
          >
            👑 아이콘 레전드만 보기
          </button>
        </div>

        {/* Body: List + Live Holographic Card & Trait Guide */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-3">
          <div className="overflow-y-auto border-r border-white/10 p-3 space-y-1.5">
            <div className="px-2 pb-1 text-[10px] font-bold text-slate-400">
              검색 결과 상위 {filtered.length}명 (OVR 순)
            </div>
            {filtered.map((item) => {
              const isSel = active?.player.id === item.player.id;
              return (
                <button
                  key={`${item.club.id}-${item.player.id}`}
                  onClick={() => setSelectedId(item.player.id)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                    isSel
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : 'border-white/5 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div>
                    <div className="font-bold">
                      {(item.club.id === 'fc-icons-xi' || item.club.id === 'korea-alltime-icons') && (
                        <span className="mr-1 rounded bg-amber-400/25 px-1 py-0.5 text-[9px] font-black text-amber-300">
                          👑 ICON
                        </span>
                      )}
                      {getPlayerName(item.player, useRealNames)}{' '}
                      <span className="text-[10px] text-sky-300">{item.player.position}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {getClubName(item.club, useRealNames)}
                    </div>
                  </div>
                  <span className="font-mono text-sm font-black text-amber-300">
                    {item.player.overall}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center justify-start overflow-y-auto p-6 lg:col-span-2">
            {active ? (
              <div className="flex w-full flex-col items-center gap-5">
                <div className="flex flex-wrap items-center justify-center gap-5">
                  <div className="flex flex-col items-center gap-2">
                    <FCPlayerCard
                      player={active.player}
                      club={active.club}
                      useRealNames={useRealNames}
                      enhanceLevel={5}
                      size={compareTarget ? 'md' : 'lg'}
                      badgeLabel={active.club.shortName}
                    />
                    <button
                      onClick={() =>
                        setCompareId(compareId === active.player.id ? null : active.player.id)
                      }
                      className="rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-[11px] font-black text-sky-200 hover:bg-sky-500/35"
                    >
                      {compareId === active.player.id ? '비교 해제' : '⚖️ 이 선수 1:1 비교 고정'}
                    </button>
                  </div>

                  {compareTarget && compareTarget.player.id !== active.player.id && (
                    <>
                      <div className="font-mono text-2xl font-black text-amber-300">VS</div>
                      <div className="flex flex-col items-center gap-2">
                        <FCPlayerCard
                          player={compareTarget.player}
                          club={compareTarget.club}
                          useRealNames={useRealNames}
                          enhanceLevel={5}
                          size="md"
                          badgeLabel={compareTarget.club.shortName}
                        />
                        <button
                          onClick={() => setCompareId(null)}
                          className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-white/15"
                        >
                          비교 닫기
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* 6-Axis Interactive SVG Hexagon Stat Radar (Supports Dual-Player Overlay!) */}
                <div className="flex w-full max-w-xl flex-col items-center justify-between gap-4 rounded-2xl border border-emerald-400/25 bg-black/45 p-4 sm:flex-row">
                  <svg viewBox="0 0 180 168" className="h-40 w-44 shrink-0">
                    {[0.33, 0.66, 1.0].map((lvl) => (
                      <polygon
                        key={lvl}
                        points={['pac', 'sho', 'pas', 'dri', 'def', 'phy']
                          .map((_, i) => {
                            const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
                            return `${(90 + Math.cos(a) * 64 * lvl).toFixed(1)},${(84 + Math.sin(a) * 64 * lvl).toFixed(1)}`;
                          })
                          .join(' ')}
                        fill="none"
                        stroke="rgba(255,255,255,0.14)"
                        strokeWidth={1}
                      />
                    ))}
                    <polygon
                      points={buildHexPoints(active.player.stats)}
                      fill="rgba(16,185,129,0.32)"
                      stroke="#34d399"
                      strokeWidth={2}
                    />
                    {compareTarget && compareTarget.player.id !== active.player.id && (
                      <polygon
                        points={buildHexPoints(compareTarget.player.stats)}
                        fill="rgba(56,189,248,0.28)"
                        stroke="#38bdf8"
                        strokeWidth={2}
                        strokeDasharray="4 2"
                      />
                    )}
                    {(['PAC', 'SHO', 'PAS', 'DRI', 'DEF', 'PHY'] as const).map((lbl, i) => {
                      const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
                      return (
                        <text
                          key={lbl}
                          x={90 + Math.cos(a) * 76}
                          y={87 + Math.sin(a) * 74}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="900"
                          fill="#cbd5e1"
                        >
                          {lbl}
                        </text>
                      );
                    })}
                  </svg>
                  <div className="flex-1 space-y-1.5 text-xs">
                    <div className="font-black text-emerald-300">
                      📊 6대 능력치 육각형 레이더 · {active.player.foot === 'L' ? '🦶 왼발잡이' : '🦶 오른발잡이'} ({active.player.heightCm}cm)
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
                      {(['pac', 'sho', 'pas', 'dri', 'def', 'phy'] as const).map((k) => (
                        <div key={k} className="rounded-lg bg-white/5 px-2 py-1 text-center">
                          <span className="text-[9px] uppercase text-slate-400">{k} </span>
                          <span className="font-black text-white">{active.player.stats[k]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Live 1:1 Delta Stat Comparison Table */}
                {compareTarget && compareTarget.player.id !== active.player.id && (
                  <div className="w-full max-w-xl rounded-2xl border border-sky-400/30 bg-black/45 p-4 text-xs">
                    <div className="mb-2 text-center font-black text-sky-300">
                      ⚖️ 6대 핵심 스탯 1:1 정밀 비교
                    </div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['pac', '스피드 PAC'],
                          ['sho', '슈팅 SHO'],
                          ['pas', '패스 PAS'],
                          ['dri', '드리블 DRI'],
                          ['def', '수비 DEF'],
                          ['phy', '피지컬 PHY'],
                        ] as const
                      ).map(([k, lbl]) => {
                        const a = active.player.stats[k];
                        const b = compareTarget.player.stats[k];
                        const diff = a - b;
                        return (
                          <div key={k} className="grid grid-cols-5 items-center gap-2 text-center font-mono">
                            <span className={`font-black ${a >= b ? 'text-emerald-300' : 'text-slate-400'}`}>
                              {a}
                            </span>
                            <span className="col-span-3 text-[11px] font-sans font-bold text-slate-300">
                              {lbl}{' '}
                              <span
                                className={`ml-1 text-[10px] ${
                                  diff > 0
                                    ? 'text-emerald-400'
                                    : diff < 0
                                    ? 'text-rose-400'
                                    : 'text-slate-500'
                                }`}
                              >
                                ({diff > 0 ? `+${diff}` : diff})
                              </span>
                            </span>
                            <span className={`font-black ${b >= a ? 'text-sky-300' : 'text-slate-400'}`}>
                              {b}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div className="w-full max-w-xl rounded-2xl border border-white/10 bg-black/35 p-4">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-black text-amber-300">
                    <Sparkles className="h-4 w-4" /> 보유 PlayStyle+ / 히든 특성 상세 효과
                  </div>
                  <div className="space-y-2">
                    {active.traits.map((tid) => {
                      const meta = TRAIT_LIST.find((x) => x.id === tid);
                      if (!meta) return null;
                      return (
                        <div
                          key={tid}
                          className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs"
                        >
                          <span className="font-black text-emerald-300">
                            {meta.icon} {meta.name}
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-300">{meta.shortDesc}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-20 text-sm text-slate-400">조건에 맞는 선수가 없습니다.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
