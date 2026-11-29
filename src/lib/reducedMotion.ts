/**
 * 스크롤 이동 방식 — 동작 줄이기를 켠 사람에게는 부드럽게 굴리지 않고 바로 이동한다.
 * `behavior: 'smooth'`를 코드가 직접 넘기면 CSS(`scroll-behavior: auto`)보다 그 값이 이기므로
 * 직접 거른다.
 */
export function scrollBehavior(): ScrollBehavior {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'smooth';
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}
