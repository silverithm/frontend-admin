/**
 * 채팅 본문의 '@' 표시를 조각으로 나눈다 — 멤버·나·팀·어르신 네 가지 색으로 칠하기 위한 규칙.
 *
 * 메시지는 일반 글로 저장된다("@요양팀 오늘 목욕 순서 확인 @김복순"). 클라이언트가 알고 있는 이름과 맞춰 본다.
 * 경계 규칙(기존 멤버 호출과 같다): 이름 바로 뒤 글자가 글자·숫자이면 그 이름이 아니다.
 * ("@김복순님"은 '김복순' 호출이 아니다 — 서버가 호출·업무로 세는 규칙과 같아야 한다.)
 *
 * 알려진 이름에 안 맞는 '@글자'는 예전처럼 멤버 호출로 칠한다 — 이름이 바뀌었거나 방을 나간 사람의
 * 지난 대화도 그대로 보여야 한다. 앞 글자가 글자·숫자이면(이메일) 호출로 보지 않는다.
 */
export type MentionKind = 'text' | 'member' | 'me' | 'team' | 'elder';

export interface MentionSegment {
  text: string;
  kind: MentionKind;
}

export interface MentionNames {
  members?: readonly string[];
  teams?: readonly string[];
  elders?: readonly string[];
  /** 내 이름 — 나를 부른 호출은 더 진하게 칠한다 */
  myName?: string | null;
}

/** 기본 팀 이름 — 방 정보를 받기 전에도 팀 호출 색이 맞도록 */
export const DEFAULT_TEAM_NAMES = ['사무팀', '간호팀', '요양팀', '지원팀'] as const;

const WORD = /[\p{L}\p{N}]/u;

export function isWordChar(ch: string | undefined): boolean {
  return !!ch && WORD.test(ch);
}

const FALLBACK = /^@[^\s@]{1,20}/;

export function tokenizeMentions(text: string, names: MentionNames = {}): MentionSegment[] {
  if (!text) return [];
  if (!text.includes('@')) return [{ text, kind: 'text' }];

  const known: { name: string; kind: MentionKind }[] = [];
  for (const n of names.teams ?? []) if (n) known.push({ name: n, kind: 'team' });
  for (const n of DEFAULT_TEAM_NAMES) if (!known.some((k) => k.name === n)) known.push({ name: n, kind: 'team' });
  for (const n of names.members ?? []) if (n) known.push({ name: n, kind: n === names.myName ? 'me' : 'member' });
  for (const n of names.elders ?? []) if (n) known.push({ name: n, kind: 'elder' });
  // 긴 이름이 먼저 — "김복" 보다 "김복순"이 이겨야 한다. 같은 길이면 앞에 넣은 종류(팀 > 직원 > 어르신)가 이긴다
  known.sort((a, b) => b.name.length - a.name.length);

  const out: MentionSegment[] = [];
  let plain = '';
  const flush = () => {
    if (plain) out.push({ text: plain, kind: 'text' });
    plain = '';
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch !== '@' || isWordChar(text[i - 1])) {
      plain += ch;
      i += 1;
      continue;
    }

    const hit = known.find((k) => text.startsWith(k.name, i + 1) && !isWordChar(text[i + 1 + k.name.length]));
    if (hit) {
      flush();
      out.push({ text: `@${hit.name}`, kind: hit.kind });
      i += 1 + hit.name.length;
      continue;
    }

    const m = FALLBACK.exec(text.slice(i));
    if (m) {
      flush();
      const name = m[0].slice(1);
      out.push({ text: m[0], kind: names.myName && name === names.myName ? 'me' : 'member' });
      i += m[0].length;
      continue;
    }

    plain += ch;
    i += 1;
  }
  flush();
  return out;
}

/** 이 본문이 나를 부르는지 (내 이름이 경계 규칙에 맞게 @로 들어 있는지) */
export function mentionsMe(text: string, myName?: string | null): boolean {
  if (!myName) return false;
  return tokenizeMentions(text, { members: [myName], myName }).some((s) => s.kind === 'me');
}
