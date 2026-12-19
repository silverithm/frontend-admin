import type { CSSProperties } from "react";

/**
 * 카드 머리줄 — 페이지 안쪽 카드·패널의 머리줄 (DESIGN.md "카드 머리줄").
 * 2026-12-19 숲속 원장 "아예 색을 넣고 흰색 글씨로" — 초록 면 + 흰 글자(제목·보조·아이콘·'전체보기' 단추).
 * 면 색은 --color-card-head-background 한 값이 정한다(globals.css). 안쪽 글자·단추 색은 subheaderClass 가 맞추므로
 * 이 스타일을 쓰는 곳은 className={subheaderClass} 를 함께 단다. 카드 안쪽 padding 0 위에서 쓴다.
 * 이력: 2026-11-12 이전 옅은 틸 면 → 면 제거(줄무늬 같다는 의견) → 12-18 틸 글자 + 틸 선 → 12-19 초록 면.
 */
export const subheaderStyle: CSSProperties = {
    background: "var(--color-card-head-background)",
};

/** subheaderStyle 과 짝 — 머리줄 안쪽 글씨·아이콘·단추를 흰색 계열로 맞추는 클래스(globals.css .carev-card-head) */
export const subheaderClass = "carev-card-head";

/** 머리줄 아래 본문의 위쪽 여백 — 선에 붙어 보이지 않게 */
export const subheaderBodyGap = "var(--spacing-3)";

