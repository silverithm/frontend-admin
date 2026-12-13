import type { DocOrientation } from './docConfig';

export interface DocPreset {
  id: string;
  name: string;
  description: string;
  orientation: DocOrientation;
  html: string;
}

const th = (t: string, extra = '') => `<th${extra}><p>${t}</p></th>`;
const td = (inner = '<br>', extra = '') => `<td${extra}><p>${inner}</p></td>`;
const f = (type: string, label: string, extra = '') =>
  `<span data-carev-field="${type}" data-label="${label}" data-required="false"${extra}>${type === 'checkbox' ? '☐' : '    '}</span>`;
const req = (type: string, label: string, extra = '') =>
  `<span data-carev-field="${type}" data-label="${label}" data-required="true"${extra}>    </span>`;

export const DOC_PRESETS: DocPreset[] = [
  {
    id: 'report',
    name: '업무 보고서',
    description: '보고 일자·내용·특이사항을 적는 기본 보고서',
    orientation: 'portrait',
    html:
      `<table data-fit="page"><tbody>` +
      `<tr>${th('보고 일자')}<td><p>${req('date', '보고 일자')}</p></td>${th('작성자')}${td(f('text', '작성자'))}</tr>` +
      `<tr>${th('제목')}<td colspan="3"><p>${req('text', '제목')}</p></td></tr>` +
      `</tbody></table>` +
      `<h3>1. 업무 내용</h3><p><br></p><h3>2. 진행 현황</h3><p><br></p><h3>3. 특이사항</h3><p><br></p>`,
  },
  {
    id: 'leave',
    name: '휴가 신청서',
    description: '기간·종류·사유를 고르는 신청서',
    orientation: 'portrait',
    html:
      `<table data-fit="page"><tbody>` +
      `<tr>${th('신청자')}${td(f('text', '신청자'))}${th('종류')}<td><p>${req('select', '휴가 종류', ' data-options="연차,반차,병가,경조사,기타"')}</p></td></tr>` +
      `<tr>${th('시작일')}<td><p>${req('date', '시작일')}</p></td>${th('종료일')}<td><p>${req('date', '종료일')}</p></td></tr>` +
      `<tr>${th('사유')}<td colspan="3"><p>${req('text', '사유')}</p></td></tr>` +
      `<tr>${th('비상 연락처')}<td colspan="3"><p>${f('text', '비상 연락처')}</p></td></tr>` +
      `</tbody></table>` +
      `<p>위와 같이 휴가를 신청하오니 허락하여 주시기 바랍니다.</p>`,
  },
  {
    id: 'outing',
    name: '외출 신청서',
    description: '외출 시간·장소·용무',
    orientation: 'portrait',
    html:
      `<table data-fit="page"><tbody>` +
      `<tr>${th('신청자')}${td(f('text', '신청자'))}${th('일자')}<td><p>${req('date', '외출 일자')}</p></td></tr>` +
      `<tr>${th('나가는 시각')}${td(f('text', '나가는 시각'))}${th('돌아오는 시각')}${td(f('text', '돌아오는 시각'))}</tr>` +
      `<tr>${th('행선지')}<td colspan="3"><p>${req('text', '행선지')}</p></td></tr>` +
      `<tr>${th('용무')}<td colspan="3"><p>${req('text', '용무')}</p></td></tr>` +
      `</tbody></table>`,
  },
  {
    id: 'expense',
    name: '지출결의서',
    description: '품목별 금액을 적으면 합계가 저절로 계산돼요',
    orientation: 'portrait',
    html:
      `<table data-fit="page"><tbody>` +
      `<tr>${th('지출 일자')}<td><p>${req('date', '지출 일자')}</p></td>${th('지출 목적')}<td colspan="2"><p>${req('text', '지출 목적')}</p></td></tr>` +
      `<tr>${th('번호')}${th('내역')}${th('수량')}${th('단가')}${th('금액')}</tr>` +
      [1, 2, 3, 4].map((n) =>
        `<tr>${td(String(n), ' data-va="middle"')}${td(f('text', '내역'))}${td(f('number', '수량'))}${td(f('number', '단가'))}${td(f('number', '금액', ' data-sum-group="amount"'))}</tr>`,
      ).join('') +
      `<tr>${th('합계', ' colspan="4"')}${td(`<span data-carev-field="number" data-label="합계" data-required="false" data-calc="sum:amount">    </span>`)}</tr>` +
      `</tbody></table>` +
      `<p>위 금액을 지출하고자 하오니 결재하여 주시기 바랍니다.</p>`,
  },
  {
    id: 'minutes',
    name: '회의록',
    description: '회의 이름·일시·장소·참석자를 회의록 기능과 연동해요',
    orientation: 'portrait',
    html:
      `<table data-fit="page"><tbody>` +
      `<tr>${th('회의 이름')}<td data-field-key="meeting_name"><p>${req('text', '회의 이름')}</p></td>${th('일시')}<td data-field-key="meeting_datetime"><p>${req('date', '회의 일시')}</p></td></tr>` +
      `<tr>${th('장소')}<td data-field-key="meeting_place"><p>${f('text', '장소')}</p></td>${th('참석자')}<td data-field-key="meeting_attendees"><p>${f('text', '참석자')}</p></td></tr>` +
      `</tbody></table>` +
      `<h3>회의 내용</h3><table data-fit="page"><tbody><tr><td data-field-key="meeting_content" data-rh="120"><p><br></p></td></tr></tbody></table><h3>결정 사항</h3><p><br></p><h3>다음 할 일</h3><p><br></p>`,
  },
  {
    id: 'checklist',
    name: '점검표',
    description: '항목마다 체크하고 비고를 적는 표',
    orientation: 'landscape',
    html:
      `<table data-fit="page"><tbody>` +
      `<tr>${th('점검 일자')}<td colspan="2"><p>${req('date', '점검 일자')}</p></td>${th('점검자')}${td(f('text', '점검자'))}</tr>` +
      `<tr>${th('번호')}${th('점검 항목')}${th('이상 없음')}${th('조치 필요')}${th('비고')}</tr>` +
      ['소화기 비치·압력', '비상구·복도 적치물', '전기 콘센트·누전', '낙상 위험 바닥', '약품 보관 온도'].map((t, i) =>
        `<tr>${td(String(i + 1), ' data-va="middle"')}${td(t)}${td(f('checkbox', '이상 없음'), ' data-va="middle"')}${td(f('checkbox', '조치 필요'), ' data-va="middle"')}${td()}</tr>`,
      ).join('') +
      `</tbody></table>`,
  },
];
