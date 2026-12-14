/**
 * '문서로 쓰기(시험용)' — 폼 양식을 문서 모양으로 쓰는 작업 공간용 도우미.
 */

const filled = (v: unknown): boolean => v !== '' && v !== null && v !== undefined;

/** 쓴 내용이 하나라도 있는가 — 닫기 전에 "저장하지 않은 글이 있어요"를 띄울지 정한다. 빈 반복 줄·빈 체크 목록은 쓴 것으로 세지 않는다 */
export function hasAnyFormValue(formData: Record<string, unknown> | null | undefined): boolean {
  if (!formData) return false;
  return Object.values(formData).some((v) => {
    if (Array.isArray(v)) {
      return v.some((item) => (item && typeof item === 'object' ? Object.values(item as Record<string, unknown>).some(filled) : filled(item)));
    }
    return filled(v);
  });
}
