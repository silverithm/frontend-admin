'use client';

import { FIELD_TYPE_LABEL } from '@/lib/approvalDoc/docConfig';
import { GROUP_RE } from '@/lib/approvalDoc/docConfig';
import type { FieldAttrs } from '../extensions/FieldNode';

/** 양식 만들기에서 채울 칸을 눌렀을 때 오른쪽에 뜨는 속성 패널 */
export function FieldPanel({
  attrs,
  groups,
  onChange,
  onDelete,
  onClose,
}: {
  attrs: FieldAttrs;
  /** 문서 안에 이미 있는 합계 묶음 이름들 */
  groups: string[];
  onChange: (patch: Partial<FieldAttrs>) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const groupBad = !!attrs.group && !GROUP_RE.test(attrs.group);
  return (
    <aside className="carev-field-panel" aria-label="채울 칸 속성">
      <div className="carev-field-panel-head">
        <strong>{FIELD_TYPE_LABEL[attrs.type]} 칸</strong>
        <button type="button" onClick={onClose} aria-label="속성 닫기">닫기</button>
      </div>
      <label>
        <span>이름 (직원에게 보이는 안내)</span>
        <input value={attrs.label} maxLength={40} onChange={(e) => onChange({ label: e.target.value })} placeholder="예: 휴가 시작일" />
      </label>
      <label className="is-inline">
        <input type="checkbox" checked={attrs.required} onChange={(e) => onChange({ required: e.target.checked })} />
        <span>꼭 써야 해요 (비우면 올릴 수 없어요)</span>
      </label>
      {attrs.type === 'select' && (
        <label>
          <span>고를 수 있는 것 (쉼표로 나눠 주세요)</span>
          <input value={attrs.options} maxLength={500} onChange={(e) => onChange({ options: e.target.value })} placeholder="연차, 반차, 병가" />
        </label>
      )}
      {attrs.type === 'number' && (
        <>
          <label>
            <span>합계 묶음에 넣기</span>
            <input
              list="carev-groups" value={attrs.group ?? ''} maxLength={20}
              onChange={(e) => onChange((() => { const v = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); return v ? { group: v, calc: null } : { group: null }; })())}
              placeholder="예: amount (영문 소문자·숫자)"
              aria-invalid={groupBad}
            />
            <datalist id="carev-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
            {groupBad && <em className="carev-err">영문 소문자·숫자·밑줄만, 20자까지 쓸 수 있어요.</em>}
          </label>
          <label>
            <span>이 칸을 합계 칸으로 쓰기</span>
            <select
              value={attrs.calc ?? ''}
              onChange={(e) => onChange({ calc: e.target.value || null, group: e.target.value ? null : attrs.group })}
            >
              <option value="">아니요 (직접 입력)</option>
              {attrs.calc && !groups.some((g) => `sum:${g}` === attrs.calc) && <option value={attrs.calc}>{attrs.calc.replace('sum:', '‘')}’ 묶음의 합계 (더할 칸 없음)</option>}
              {groups.map((g) => <option key={g} value={`sum:${g}`}>‘{g}’ 묶음의 합계</option>)}
            </select>
          </label>
        </>
      )}
      <button type="button" className="carev-danger" onClick={onDelete}>이 칸 지우기</button>
    </aside>
  );
}
