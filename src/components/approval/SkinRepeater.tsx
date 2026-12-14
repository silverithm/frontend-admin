'use client';

import { FormFieldSchema } from '@/types/formSchema';
import { createEmptyRow } from '@/lib/formSchemaLogic';
import { getFieldSpan } from '@/lib/formSchemaLogic';

/**
 * '문서로 쓰기' 안의 반복 줄 — 종이 안 테두리 표: 머리줄 + 줄마다 칸, 줄 끝 작은 삭제 단추, 표 바로 아래 얇은 '+ 줄 추가'.
 * 값은 폼 보기와 같은 rows 배열을 그대로 쓴다. 좁은 화면에선 표 안에서 가로로 민다.
 */
export default function SkinRepeater({ field, rows, errors, readOnly, onRowsChange, renderCell }: {
  field: FormFieldSchema;
  rows: Record<string, any>[];
  errors: Record<string, string>;
  readOnly: boolean;
  onRowsChange: (rows: any[]) => void;
  renderCell: (sub: FormFieldSchema, rowIndex: number, value: any, onChange: (v: any) => void, error?: string) => React.ReactNode;
}) {
  const subs = field.repeater?.fields ?? [];
  const minRows = field.repeater?.minRows ?? 0;
  const maxRows = field.repeater?.maxRows;
  const canAdd = !readOnly && (maxRows === undefined || rows.length < maxRows);
  const total = subs.reduce((n, s) => n + getFieldSpan(s.width), 0) || 1;
  const groupError = errors[field.id];
  return (
    <div className="carev-doc-rep">
      <div className="carev-doc-section-row">{field.label}{field.required ? ' *' : ''}</div>
      <div className="carev-doc-rep-scroll">
        <table className="carev-doc-rep-table">
          <thead>
            <tr>
              <th className="is-no">번호</th>
              {subs.map((s) => (
                <th key={s.id} style={{ width: `${(getFieldSpan(s.width) / total) * 100}%` }}>{s.label}{s.required ? ' *' : ''}</th>
              ))}
              {!readOnly && <th className="is-del"><span className="carev-sr-only">줄 삭제</span></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <td className="is-no">{i + 1}</td>
                {subs.map((s) => (
                  <td key={s.id} data-type={s.type}>
                    {renderCell(s, i, row?.[s.id], (v) => onRowsChange(rows.map((r, j) => (j === i ? { ...r, [s.id]: v } : r))), errors[`${field.id}.${i}.${s.id}`])}
                  </td>
                ))}
                {!readOnly && (
                  <td className="is-del">
                    {rows.length > minRows && (
                      <button type="button" className="carev-rep-del" aria-label={`${i + 1}번째 줄 지우기`} title="줄 지우기"
                        onClick={() => onRowsChange(rows.filter((_, j) => j !== i))}>×</button>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td className="is-empty" colSpan={subs.length + 2}>아직 줄이 없어요.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {canAdd && (
        <button type="button" className="carev-rep-add" onClick={() => onRowsChange([...rows, createEmptyRow(field)])}>
          + {field.repeater?.addLabel || '줄 추가'}
        </button>
      )}
      {groupError && <div className="carev-rep-err" role="alert">{groupError}</div>}
    </div>
  );
}
