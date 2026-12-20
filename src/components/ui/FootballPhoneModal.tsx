import React, { useMemo, useState } from 'react';
import { Heart, MessageCircle, Newspaper, Repeat2, Smartphone, Trophy, X } from 'lucide-react';
import { ALL_CLUBS, getClubById, getClubName } from '../../data/leagues';
import { useGameStore } from '../../store/gameStore';

interface FootballPhoneModalProps {
  mode: 'player' | 'manager';
  onClose: () => void;
}

export const FootballPhoneModal: React.FC<FootballPhoneModalProps> = ({ mode, onClose }) => {
  const { playerCareer, managerCareer, useRealNames } = useGameStore();
  const [tab, setTab] = useState<'sns' | 'news' | 'awards'>('sns');
  const [likedIds, setLikedIds] = useState<Record<number, boolean>>({});
  const [repliedIds, setRepliedIds] = useState<Record<number, string>>({});
  const [customDraft, setCustomDraft] = useState('');
  const [userPosts, setUserPosts] = useState<
    Array<{ text: string; likes: number; fanReply: string }>
  >([]);

  const publishCustomPost = (textRaw: string) => {
    const text = textRaw.trim().slice(0, 110);
    if (!text) return;
    const fanReplies = [
      '진짜 멘탈도 월드클래스다🔥🔥 다음 경기 직관 갑니다!!',
      '팬들 생각하는 마음 최고 ㅠㅠ 무조건 응원합니다!! ⚽💚',
      '이번 시즌 트로피 무조건 들어올리자!! 가보자고!! 🏆',
    ];
    setUserPosts((prev) => [
      {
        text,
        likes: 2400 + Math.floor(Math.random() * 5600),
        fanReply: fanReplies[prev.length % fanReplies.length],
      },
      ...prev,
    ]);
    setCustomDraft('');
  };

  const club = useMemo(() => {
    const id = mode === 'player' ? playerCareer?.clubId : managerCareer?.clubId;
    return id ? getClubById(id) : ALL_CLUBS[0];
  }, [mode, playerCareer?.clubId, managerCareer?.clubId]);

  const clubName = getClubName(club, useRealNames);

  // Dynamic Fan SNS Posts reacting to real career performance!
  const snsPosts = useMemo(() => {
    if (mode === 'player' && playerCareer) {
      const p = playerCareer.player;
      const hot = playerCareer.avgRating >= 7.2 || playerCareer.goals >= 3;
      const cold = playerCareer.matchesPlayed > 0 && playerCareer.avgRating < 6.4;
      const posts = [
        {
          handle: '@k_soccer_ultras',
          author: `${clubName} 서포터즈`,
          time: '방금 전',
          text: hot
            ? `${p.name} 진짜 미쳤다🔥🔥 요즘 폼이면 발롱도르 후보 들어가는 거 아님?? 유니폼 바로 주문함!!`
            : cold
            ? `${p.name} 요즘 폼이 좀 떨어졌네... 감독님 다음 경기엔 로테이션 고민해봐야 할 듯`
            : `${p.name} 오늘 움직임 나쁘지 않았음! 점점 팀에 녹아드는 느낌 👏`,
          likes: hot ? 4820 : 612,
          rts: hot ? 940 : 88,
        },
        {
          handle: '@fabrizio_k_news',
          author: '이적시장 단독 속보',
          time: '12분 전',
          text:
            playerCareer.offers.length > 0
              ? `HERE WE GO 임박? 🚨 ${playerCareer.offers[0].fromClubName} 측이 ${p.name}(OVR ${p.overall}) 에이전트와 직접 접촉했다는 소식!`
              : `스카우트 보고서: ${clubName}의 ${p.name}(시장가치 €${p.marketValue}M)를 유럽 복수 구단이 주시 중 👀`,
          likes: 3190,
          rts: 710,
        },
        {
          handle: '@tactics_board_kr',
          author: '전술 분석실',
          time: '41분 전',
          text: `${p.name} 통산 ${playerCareer.matchesPlayed}경기 ${playerCareer.goals}골 ${playerCareer.assists}도움 (평균 평점 ${playerCareer.avgRating}). 현재 유니폼 판매 팀 내 ${playerCareer.jerseySalesRank ?? 8}위 기록 중!`,
          likes: 1245,
          rts: 204,
        },
      ];
      if (playerCareer.nationalCallupPending) {
        posts.unshift({
          handle: '@thekfa_official',
          author: '대한축구협회 (KFA)',
          time: '속보',
          text: `🇰🇷 [공식 발표] A매치 국가대표팀 소집 명단에 ${p.name}(${clubName}) 전격 발탁!! 태극마크를 달고 출격합니다!`,
          likes: 18420,
          rts: 4210,
        });
      }
      return posts;
    }

    // Manager Mode Fan SNS
    const mc = managerCareer;
    const trust = mc?.boardTrust ?? 75;
    const morale = mc?.teamMorale ?? 78;
    return [
      {
        handle: '@stadium_voice',
        author: `${clubName} 팬 커뮤니티`,
        time: '방금 전',
        text:
          trust >= 78
            ? `우리 감독님 전술 진짜 예술이다!! ${clubName} 이번 시즌 우승 각 제대로 잡혔음 🏆🔥`
            : trust < 55
            ? `솔직히 보드진 인내심도 한계다... ${clubName} 전술 변화 없으면 경질 여론 폭발할 듯 😡`
            : `${clubName} 현재 라커룸 사기 ${morale}%. 다음 라운드가 분수령이다!`,
        likes: trust >= 78 ? 5210 : 1890,
        rts: trust >= 78 ? 810 : 420,
      },
      {
        handle: '@deadline_insider',
        author: '유럽 이적시장 찌라시',
        time: '18분 전',
        text:
          mc?.transferRumors?.[0] ??
          `[루머] ${clubName} 보드진, 잔여 예산 €${(mc?.budget ?? 40).toFixed(1)}M으로 데드라인 데이 깜짝 영입 검토 중!`,
        likes: 2640,
        rts: 530,
      },
      {
        handle: '@youth_watcher',
        author: '유스 스카우트 채널',
        time: '1시간 전',
        text: `${clubName} 아카데미에 잠재력 90+ 초특급 유망주들이 대기 중이라는 소문! 1군 데뷔전 언제 보나요? 🌟`,
        likes: 980,
        rts: 145,
      },
    ];
  }, [mode, playerCareer, managerCareer, clubName]);

  // Simulated Other-League Big Match Results
  const globalBigMatches = useMemo(() => {
    const seed = (playerCareer?.week ?? managerCareer?.currentRound ?? 1) * 7;
    return [
      { league: 'EPL', match: '아스널 vs 맨체스터 시티', score: `${(seed % 3) + 1} - ${(seed + 1) % 3}` },
      { league: '라리가', match: '레알 마드리드 vs 바르셀로나', score: `${(seed + 2) % 4} - ${(seed % 2) + 1}` },
      { league: '세리에 A', match: '인테르 vs AC 밀란', score: `${(seed % 2) + 1} - ${(seed + 1) % 2}` },
      { league: '분데스리가', match: '바이에른 뮌헨 vs 도르트문트', score: `${(seed % 3) + 2} - ${seed % 3}` },
      { league: 'K리그 1', match: '울산 HD vs 전북 현대', score: `${(seed % 2) + 1} - ${(seed + 1) % 3}` },
    ];
  }, [playerCareer?.week, managerCareer?.currentRound]);

  // Dynamic Ballon d'Or & Golden Boot Race!
  const ballonDorRace = useMemo(() => {
    const base = [
      { name: 'Kylian Mbappe', club: '레알 마드리드', goals: 14, score: 92 },
      { name: 'Erling Haaland', club: '맨체스터 시티', goals: 16, score: 91 },
      { name: 'Lamine Yamal', club: '바르셀로나', goals: 10, score: 89 },
      { name: 'Vinicius Jr', club: '레알 마드리드', goals: 12, score: 88 },
      { name: 'Mohamed Salah', club: '리버풀', goals: 13, score: 87 },
      { name: 'Harry Kane', club: '바이에른 뮌헨', goals: 15, score: 86 },
      { name: 'Son Heung-Min', club: '토트넘', goals: 11, score: 84 },
    ];
    if (mode === 'player' && playerCareer) {
      const myScore = Math.min(
        99,
        Math.round(playerCareer.player.overall * 0.78 + playerCareer.goals * 2.1 + playerCareer.avgRating * 2.2)
      );
      base.push({
        name: `⭐ ${playerCareer.player.name} (나)`,
        club: clubName,
        goals: playerCareer.goals,
        score: myScore,
      });
    } else if (mode === 'manager' && managerCareer) {
      const ace = [...managerCareer.customRoster].sort((a, b) => b.overall - a.overall)[0];
      if (ace) {
        base.push({
          name: `⭐ ${ace.name} (내 구단)`,
          club: clubName,
          goals: Math.max(4, managerCareer.currentRound + 2),
          score: Math.min(98, ace.overall + Math.floor((managerCareer.boardTrust ?? 75) / 14)),
        });
      }
    }
    return base.sort((a, b) => b.score - a.score).slice(0, 8);
  }, [mode, playerCareer, managerCareer, clubName]);

  const feedList =
    mode === 'player'
      ? playerCareer?.mediaFeed ?? []
      : [...(managerCareer?.mediaFeed ?? []), ...(managerCareer?.transferRumors ?? [])];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="relative flex h-[640px] w-full max-w-sm flex-col overflow-hidden rounded-[38px] border-4 border-slate-700 bg-[#090e1a] shadow-[0_0_60px_rgba(56,189,248,0.28)]">
        {/* Smartphone Notch & Status Bar */}
        <div className="flex items-center justify-between bg-slate-950 px-6 pb-2.5 pt-3 text-[11px] font-bold text-slate-300">
          <span>21:45</span>
          <div className="h-4 w-24 rounded-full bg-black border border-slate-800" />
          <div className="flex items-center gap-1.5">
            <span>5G</span>
            <button
              onClick={onClose}
              className="rounded-full bg-white/10 p-1 text-slate-200 hover:bg-rose-500/80"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* App Header */}
        <div className="border-b border-white/10 bg-slate-950/80 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-black text-white">
            <Smartphone className="h-4 w-4 text-sky-400" />
            FOOTBALL LIVE PHONE
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <button
              onClick={() => setTab('sns')}
              className={`rounded-xl py-1.5 text-[11px] font-black transition ${
                tab === 'sns' ? 'bg-sky-400 text-slate-950' : 'bg-white/5 text-slate-300'
              }`}
            >
              💬 팬 SNS
            </button>
            <button
              onClick={() => setTab('news')}
              className={`rounded-xl py-1.5 text-[11px] font-black transition ${
                tab === 'news' ? 'bg-emerald-400 text-slate-950' : 'bg-white/5 text-slate-300'
              }`}
            >
              📰 뉴스/빅매치
            </button>
            <button
              onClick={() => setTab('awards')}
              className={`rounded-xl py-1.5 text-[11px] font-black transition ${
                tab === 'awards' ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-slate-300'
              }`}
            >
              🏆 발롱도르
            </button>
          </div>
        </div>

        {/* Scrollable Phone Screen */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {tab === 'sns' && (
            <div className="rounded-2xl border border-sky-400/35 bg-sky-950/25 p-3 space-y-2">
              <div className="text-[11px] font-black text-sky-300">✍️ 팬들에게 공식 SNS 메시지 올리기</div>
              <div className="flex gap-1.5">
                <input
                  value={customDraft}
                  onChange={(e) => setCustomDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') publishCustomPost(customDraft);
                  }}
                  placeholder="팬들에게 한마디 작성..."
                  className="flex-1 rounded-xl border border-white/15 bg-black/45 px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-400"
                />
                <button
                  onClick={() => publishCustomPost(customDraft)}
                  className="rounded-xl bg-sky-400 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-sky-300"
                >
                  게시
                </button>
              </div>
              <div className="flex flex-wrap gap-1 text-[10px]">
                {[
                  '다음 경기 꼭 승리로 보답하겠습니다! 🔥',
                  '훈련 완료! 컨디션 최상 ⚽💪',
                ].map((quick) => (
                  <button
                    key={quick}
                    onClick={() => publishCustomPost(quick)}
                    className="rounded-lg bg-white/10 px-2 py-0.5 text-slate-200 hover:bg-white/20"
                  >
                    + {quick}
                  </button>
                ))}
              </div>
              {userPosts.map((up, idx) => (
                <div key={idx} className="rounded-xl border border-emerald-400/35 bg-black/40 p-2.5 text-xs">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-black text-emerald-300">
                      ✅ {mode === 'player' ? playerCareer?.player.name ?? '나' : `${clubName} 감독`} (공식)
                    </span>
                    <span className="text-rose-300">❤️ {up.likes.toLocaleString()}</span>
                  </div>
                  <p className="mt-1 text-white">{up.text}</p>
                  <div className="mt-1.5 rounded-lg bg-white/5 px-2 py-1 text-[10px] text-slate-300">
                    💬 <strong className="text-amber-300">베스트 팬 댓글:</strong> {up.fanReply}
                  </div>
                </div>
              ))}
            </div>
          )}
          {tab === 'sns' &&
            snsPosts.map((post, i) => (
              <div key={i} className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="font-black text-white">{post.author}</span>{' '}
                    <span className="text-[10px] text-slate-400">{post.handle}</span>
                  </div>
                  <span className="text-[10px] text-slate-500">{post.time}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-200">{post.text}</p>
                <div className="mt-2.5 flex items-center gap-4 text-[10px] font-bold text-slate-400">
                  <button
                    onClick={() => setLikedIds((prev) => ({ ...prev, [i]: !prev[i] }))}
                    className={`flex items-center gap-1 transition ${
                      likedIds[i] ? 'text-rose-400 scale-105' : 'text-slate-400 hover:text-rose-300'
                    }`}
                  >
                    <Heart className={`h-3 w-3 ${likedIds[i] ? 'fill-rose-400' : ''}`} />{' '}
                    {(post.likes + (likedIds[i] ? 1 : 0)).toLocaleString()}
                  </button>
                  <span className="flex items-center gap-1 text-emerald-400">
                    <Repeat2 className="h-3 w-3" /> {post.rts.toLocaleString()}
                  </span>
                  <button
                    onClick={() =>
                      setRepliedIds((prev) => ({
                        ...prev,
                        [i]:
                          prev[i] ??
                          (mode === 'player'
                            ? '응원 감사합니다! 다음 경기에서도 골로 보답하겠습니다 🔥⚽'
                            : '팬 여러분의 성원 덕분에 팀이 하나로 뭉치고 있습니다! 🏆'),
                      }))
                    }
                    className="flex items-center gap-1 hover:text-sky-300"
                  >
                    <MessageCircle className="h-3 w-3" />{' '}
                    {repliedIds[i] ? '답글 완료' : `답글 (${Math.round(post.rts * 0.4)})`}
                  </button>
                </div>
                {repliedIds[i] && (
                  <div className="mt-2 rounded-xl border border-sky-400/25 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-200">
                    <span className="font-black text-sky-300">내 공식 답글:</span> {repliedIds[i]}
                  </div>
                )}
              </div>
            ))}

          {tab === 'news' && (
            <>
              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-950/20 p-3">
                <div className="flex items-center gap-1.5 text-xs font-black text-emerald-300">
                  <Newspaper className="h-3.5 w-3.5" /> 내 구단 & 속보 타임라인
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-200">
                  {feedList.slice(0, 6).map((item, idx) => (
                    <li key={idx} className="rounded-lg bg-black/30 px-2.5 py-1.5 leading-snug">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="text-xs font-black text-sky-300">🌍 타 리그 금주 빅매치 결과</div>
                <div className="mt-2 space-y-1.5 text-xs">
                  {globalBigMatches.map((m, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg bg-black/30 px-2.5 py-1.5"
                    >
                      <div>
                        <span className="mr-1.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-black text-sky-300">
                          {m.league}
                        </span>
                        <span className="font-bold text-slate-200">{m.match}</span>
                      </div>
                      <span className="font-mono font-black text-amber-300">{m.score}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'awards' && (
            <div className="rounded-2xl border border-amber-400/30 bg-amber-950/20 p-3">
              <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                <Trophy className="h-3.5 w-3.5" /> 발롱도르 & 득점왕 파워 랭킹
              </div>
              <div className="mt-2.5 space-y-1.5">
                {ballonDorRace.map((p, idx) => {
                  const isMe = p.name.startsWith('⭐');
                  return (
                    <div
                      key={p.name}
                      className={`flex items-center justify-between rounded-xl px-2.5 py-2 text-xs ${
                        isMe
                          ? 'border border-amber-400/60 bg-amber-500/20 font-black text-white'
                          : 'bg-black/30 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-5 text-center font-mono font-black ${
                            idx === 0 ? 'text-amber-300' : idx < 3 ? 'text-sky-300' : 'text-slate-400'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-bold">{p.name}</div>
                          <div className="text-[10px] text-slate-400">{p.club}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-black text-amber-300">{p.score} pts</div>
                        <div className="text-[10px] text-emerald-300">⚽ {p.goals}골</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Home Indicator Bar */}
        <div className="flex justify-center bg-slate-950 py-2">
          <div className="h-1 w-28 rounded-full bg-slate-600" />
        </div>
      </div>
    </div>
  );
};

