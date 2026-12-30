/**
 * EA FC 27 / FC Online Live Korean Play-by-Play Commentary & Broadcast Ticker Engine
 * Supports real-time spoken Korean Web Speech API commentary (optional toggle, default ON with non-blocking queue)
 * AND live broadcast commentary subtitles synced cleanly with MatchHUD!
 */

export type CommentaryEventType =
  | 'kickoff'
  | 'goal'
  | 'late-goal'
  | 'hattrick'
  | 'save'
  | 'woodwork'
  | 'power-shot'
  | 'timed-green'
  | 'skill'
  | 'through-pass'
  | 'tackle'
  | 'yellow-card'
  | 'red-card'
  | 'var-check'
  | 'var-offside'
  | 'var-cancel'
  | 'diving-header'
  | 'corner'
  | 'penalty'
  | 'comeback'
  | 'slide-clean'
  | 'kickoff-pass'
  | 'weather-rain'
  | 'sub-in'
  | 'halftime'
  | 'fulltime';

export interface CommentaryLine {
  id: number;
  speaker: '캐스터' | '해설위원';
  text: string;
  tone: 'normal' | 'hype' | 'drama';
  timestamp: number;
}

type Listener = (line: CommentaryLine | null) => void;

class BroadcastCommentaryEngine {
  public voiceEnabled = true;
  public voiceVolume = 0.72;
  private listeners = new Set<Listener>();
  private lastSpokenAt = 0;
  private lineCounter = 0;
  private currentLine: CommentaryLine | null = null;
  private clearTimer: number | null = null;

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.currentLine);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(line: CommentaryLine | null) {
    this.currentLine = line;
    this.listeners.forEach((fn) => fn(line));
  }

  public setVoiceEnabled(enabled: boolean) {
    this.voiceEnabled = enabled;
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public clear() {
    if (this.clearTimer) {
      window.clearTimeout(this.clearTimer);
      this.clearTimer = null;
    }
    this.emit(null);
  }

  public trigger(
    type: CommentaryEventType,
    ctx: {
      player?: string;
      team?: string;
      home?: string;
      away?: string;
      speedKmh?: number;
      minute?: number;
      scoreText?: string;
      skillName?: string;
    } = {}
  ) {
    const now = Date.now();
    const isHighPriority =
      type === 'goal' ||
      type === 'late-goal' ||
      type === 'hattrick' ||
      type === 'red-card' ||
      type === 'var-cancel' ||
      type === 'fulltime';

    // Throttle chatter so commentary sounds natural and never overlaps robotically!
    if (!isHighPriority && now - this.lastSpokenAt < 3400) return;
    if (isHighPriority && now - this.lastSpokenAt < 900) return;
    this.lastSpokenAt = now;

    const p = ctx.player ?? '선수';
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

    let speaker: '캐스터' | '해설위원' = '캐스터';
    let tone: 'normal' | 'hype' | 'drama' = 'normal';
    let text = '';

    switch (type) {
      case 'kickoff':
        text = pick([
          `${ctx.home ?? '홈팀'} 대 ${ctx.away ?? '원정팀'}! 환호성이 가득한 경기장, 드디어 킥오프됩니다!`,
          `오늘의 빅매치! 양 팀 선수들 최상의 컨디션으로 전반전을 시작합니다!`,
        ]);
        tone = 'hype';
        break;
      case 'goal':
        tone = 'hype';
        text = pick([
          `골~~~!! ${p} 선수의 환상적인 득점!! ${ctx.speedKmh ? `시속 ${ctx.speedKmh}km 대포알이 ` : ''}골망을 찢어버립니다!`,
          `들어갔습니다!! ${p}!! 막을 수 없는 완벽한 피니시입니다!`,
          `골입니다!! ${p} 선수가 결정적인 순간 해결사 본능을 보여줍니다!`,
        ]);
        break;
      case 'late-goal':
        tone = 'drama';
        text = `극장골 터졌습니다!! 후반 막판 ${p}!! 경기장이 떠나갈 듯한 함성입니다! 이게 바로 축구입니다!!`;
        break;
      case 'hattrick':
        tone = 'drama';
        text = `해트트릭 완성!! ${p}!! 오늘 밤 경기장의 주인공은 단 한 사람, ${p} 선수입니다!!`;
        break;
      case 'save':
        tone = 'hype';
        speaker = '해설위원';
        text = pick([
          `미쳤습니다!! ${p} 골키퍼의 동물적인 슈퍼세이브! 이걸 막아냅니다!!`,
          `와~ ${p} 선수의 엄청난 선방! 팀을 완벽하게 구해냅니다!`,
        ]);
        break;
      case 'woodwork':
        tone = 'drama';
        text = pick([
          `아아~! 골대를 강타하고 튕겨 나옵니다!! ${p} 선수 머리를 감싸 쥡니다!`,
          `깡!! 크로스바를 때리는 강력한 슈팅! 정말 아슬아슬했습니다!`,
        ]);
        break;
      case 'timed-green':
        tone = 'hype';
        speaker = '해설위원';
        text = `완벽한 그린 타이밍 피니시!! ${p} 선수, 발등에 제대로 얹혔습니다!`;
        break;
      case 'power-shot':
        tone = 'hype';
        text = pick([
          `${p} 선수의 초강력 파워슛!! ${ctx.speedKmh ? `시속 ${ctx.speedKmh}km!` : ''} 엄청난 탄도입니다!`,
          `대포알 같은 중거리 슈팅! ${p} 선수가 과감하게 때려봤습니다!`,
        ]);
        break;
      case 'skill':
        speaker = '해설위원';
        text = pick([
          `우와~ ${p} 선수의 화려한 ${ctx.skillName ?? '개인기'}! 수비수 중심이 완전히 무너졌습니다!`,
          `환상적인 발재간! ${p} 선수가 좁은 공간을 기술로 빠져나옵니다!`,
        ]);
        break;
      case 'through-pass':
        speaker = '해설위원';
        text = pick([
          `기가 막힌 침투 패스! ${p} 선수의 시야가 정말 넓습니다!`,
          `수비 라인 사이를 정확히 가르는 킬패스입니다!`,
        ]);
        break;
      case 'tackle':
        speaker = '해설위원';
        text = pick([
          `${p} 선수의 깔끔한 태클! 결정적인 위기를 끊어냅니다!`,
          `타이밍 완벽했습니다! 공만 정확하게 빼앗아 오는 수비!`,
        ]);
        break;
      case 'yellow-card':
        tone = 'drama';
        text = `주심의 휘슬! ${p} 선수에게 옐로카드가 주어집니다. 앞으로 조심해야겠습니다.`;
        break;
      case 'red-card':
        tone = 'drama';
        text = `레드카드!! ${p} 선수 즉시 퇴장 명령!! 경기 흐름이 완전히 요동칩니다!`;
        break;
      case 'var-check':
        tone = 'drama';
        text = `잠시만요! VAR실에서 교신이 들어왔습니다. 오프사이드 여부를 정밀 판독 중입니다!`;
        break;
      case 'var-offside':
        tone = 'drama';
        speaker = '해설위원';
        text = pick([
          `반자동 오프사이드 판독 라인이 그려집니다! ${p} 선수, 최종 수비수보다 미세하게 앞서 있었네요!`,
          `VAR 정밀 라인 체크! ${p} 선수의 어깨가 수비 라인을 살짝 넘어갔습니다!`,
        ]);
        break;
      case 'diving-header':
        tone = 'hype';
        speaker = '캐스터';
        text = pick([
          `몸을 날립니다!! ${p} 선수의 환상적인 다이빙 헤더!! 투혼이 느껴지는 슈팅입니다!!`,
          `와~~ ${p}!! 공중으로 몸을 던지며 그대로 꽂아 넣는 다이빙 헤더!!`,
        ]);
        break;
      case 'var-cancel':
        tone = 'drama';
        text = `VAR 판독 결과 노골! 득점이 취소됩니다! 경기장 분위기가 순식간에 얼어붙습니다!`;
        break;
      case 'corner':
        speaker = '캐스터';
        text = pick([
          `코너킥 찬스입니다! 박스 안에 장신 선수들이 모두 올라옵니다!`,
          `세트피스 기회! 날카로운 코너킥이 올라갈 준비를 합니다!`,
        ]);
        break;
      case 'kickoff-pass':
        tone = 'hype';
        speaker = '캐스터';
        text = pick([
          `휘슬이 울렸습니다! 첫 패스 연결과 함께 치열한 승부가 시작됩니다!`,
          `킥오프 패스! 본격적인 공방전이 막을 올립니다!`,
        ]);
        break;
      case 'weather-rain':
        tone = 'drama';
        speaker = '해설위원';
        text = `아, 경기장에 갑작스러운 빗줄기가 쏟아지기 시작합니다! 잔디가 젖어들면서 볼 스피드와 슬라이딩 거리가 더 길어집니다!`;
        break;
      case 'sub-in':
        speaker = '캐스터';
        text = `벤치에서 승부수를 던집니다! ${p} 선수, 체력 100%로 그라운드에 투입됩니다!`;
        break;
      case 'penalty':
        tone = 'drama';
        text = pick([
          `페널티킥 선언!! 경기장 전체가 숨을 죽입니다! 키커와 골키퍼의 숨 막히는 심리전!`,
          `박스 안 반칙! 결정적인 페널티킥이 주어집니다!`,
        ]);
        break;
      case 'comeback':
        tone = 'hype';
        text = `역전골!! ${p} 선수가 경기를 완전히 뒤집어 놓습니다!! 기적 같은 대역전 드라마!!`;
        break;
      case 'slide-clean':
        speaker = '해설위원';
        text = `와! ${p} 선수의 교과서 같은 클린 슬라이딩 태클! 잔디를 가르며 공만 쏙 빼냅니다!`;
        break;
      case 'halftime':
        text = `전반전 종료 휘슬이 울립니다. 현재 스코어 ${ctx.scoreText ?? ''}, 후반전이 더욱 기대됩니다!`;
        break;
      case 'fulltime':
        tone = 'hype';
        text = `경기 종료!! 최종 스코어 ${ctx.scoreText ?? ''}! 정말 명승부였습니다!`;
        break;
    }

    if (!text) return;

    const line: CommentaryLine = {
      id: ++this.lineCounter,
      speaker,
      text,
      tone,
      timestamp: now,
    };
    this.emit(line);

    if (this.clearTimer) window.clearTimeout(this.clearTimer);
    this.clearTimer = window.setTimeout(() => {
      this.emit(null);
    }, isHighPriority ? 5200 : 3800);

    // Non-blocking spoken Korean Web Speech Synthesis (gracefully skipped if browser lacks ko-KR voice)
    if (this.voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        if (isHighPriority) window.speechSynthesis.cancel();
        if (!window.speechSynthesis.speaking) {
          const utter = new SpeechSynthesisUtterance(text.replace(/[~!]/g, ''));
          utter.lang = 'ko-KR';
          utter.rate = tone === 'hype' || tone === 'drama' ? 1.16 : 1.06;
          utter.pitch = speaker === '캐스터' ? 1.08 : 0.94;
          utter.volume = Math.max(0, Math.min(1, this.voiceVolume));
          window.speechSynthesis.speak(utter);
        }
      } catch {
        // Silent fallback to on-screen commentary ticker
      }
    }
  }
}

export const broadcastCommentary = new BroadcastCommentaryEngine();

