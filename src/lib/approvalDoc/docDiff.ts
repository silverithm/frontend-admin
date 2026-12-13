/** 재기안 차수 사이 본문 비교 — 패키지 없이 LCS 로 만든 글 단위 비교 */

export type DiffPart = { kind: 'same' | 'add' | 'del'; text: string };

/** 단어·공백·기호 단위로 자른다 (한글은 공백 단위로 충분) */
export function tokenize(text: string): string[] {
  return text.match(/\s+|[^\s]+/g) ?? [];
}

/** 두 글의 차이. 연속된 같은 종류는 합친다. 토큰이 너무 많으면 통째로 바뀐 것으로 본다. */
export function diffText(a: string, b: string): DiffPart[] {
  if (a === b) return a ? [{ kind: 'same', text: a }] : [];
  const x = tokenize(a);
  const y = tokenize(b);
  if (x.length * y.length > 4_000_000) {
    return [
      ...(a ? [{ kind: 'del' as const, text: a }] : []),
      ...(b ? [{ kind: 'add' as const, text: b }] : []),
    ];
  }
  const n = x.length;
  const m = y.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: DiffPart[] = [];
  const push = (kind: DiffPart['kind'], text: string) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      push('same', x[i]);
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      push('del', x[i++]);
    } else {
      push('add', y[j++]);
    }
  }
  while (i < n) push('del', x[i++]);
  while (j < m) push('add', y[j++]);
  return out;
}

/** 블록(문단·표 칸) 목록끼리 비교 — 같은 위치가 아니라 가장 닮은 순서로 맞춘다 */
export type BlockDiff =
  | { kind: 'same'; text: string }
  | { kind: 'changed'; parts: DiffPart[] }
  | { kind: 'add'; text: string }
  | { kind: 'del'; text: string };

export function diffBlocks(a: string[], b: string[]): BlockDiff[] {
  const n = a.length;
  const m = b.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const raw: BlockDiff[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      raw.push({ kind: 'same', text: a[i] });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      raw.push({ kind: 'del', text: a[i++] });
    } else {
      raw.push({ kind: 'add', text: b[j++] });
    }
  }
  while (i < n) raw.push({ kind: 'del', text: a[i++] });
  while (j < m) raw.push({ kind: 'add', text: b[j++] });
  // 바로 붙은 삭제+추가는 '고친 문단'으로 묶어 글자 단위로 보여 준다
  const out: BlockDiff[] = [];
  for (let k = 0; k < raw.length; k++) {
    const cur = raw[k];
    const next = raw[k + 1];
    if (cur.kind === 'del' && next && next.kind === 'add') {
      out.push({ kind: 'changed', parts: diffText(cur.text, next.text) });
      k++;
    } else out.push(cur);
  }
  return out;
}
