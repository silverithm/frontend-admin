/**
 * 붙여넣기 정리 — 한글·워드·엑셀·구글 문서에서 복사한 글을 편집기에 맞게 다듬는다.
 * (시안 QA 에서 시험한 규칙: .unlazy/approval-editor/proto/app.js 의 cleanPastedHtml)
 */
export function cleanPastedHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');

  // 1) 엑셀·워드가 <style> 의 클래스로 준 서식을 줄 안으로 옮긴다 (붙여넣을 때 클래스는 사라지므로)
  doc.querySelectorAll('style').forEach((st) => {
    try {
      const sheet = (st as HTMLStyleElement).sheet;
      if (!sheet) return;
      for (const rule of Array.from(sheet.cssRules) as CSSStyleRule[]) {
        if (!('style' in rule)) continue;
        const sel = rule.selectorText;
        if (!sel || (!sel.startsWith('.') && !/^(td|th|p|span)\b/.test(sel))) continue;
        doc.querySelectorAll(sel).forEach((el) => {
          for (const k of ['font-weight', 'color', 'background', 'background-color', 'text-align', 'font-style', 'text-decoration']) {
            const v = rule.style.getPropertyValue(k);
            if (v && !(el as HTMLElement).style.getPropertyValue(k)) (el as HTMLElement).style.setProperty(k, v);
          }
        });
      }
    } catch {
      /* 읽을 수 없는 스타일시트는 건너뛴다 */
    }
  });

  // 글꼴 이름은 기관 통일을 위해 지운다
  doc.querySelectorAll<HTMLElement>('[style]').forEach((e) => e.style.removeProperty('font-family'));

  // 2) 글자 배경색 → 형광펜
  doc.querySelectorAll<HTMLElement>('span[style*="background"]').forEach((s) => {
    const bg = s.style.backgroundColor;
    if (bg && bg !== 'transparent' && bg !== 'white' && !/^rgb\(255, 255, 255\)/.test(bg)) {
      const m = doc.createElement('mark');
      m.setAttribute('data-color', bg);
      m.style.backgroundColor = bg;
      m.innerHTML = s.innerHTML;
      s.innerHTML = '';
      s.append(m);
      s.style.removeProperty('background');
      s.style.removeProperty('background-color');
    }
  });

  // 3) 워드 글머리 문단 → 목록
  let ul: HTMLUListElement | null = null;
  let prev: Element | null = null;
  Array.from(doc.querySelectorAll('p[style*="mso-list"]')).forEach((p) => {
    p.querySelectorAll('[style*="mso-list:Ignore"]').forEach((x) => x.remove());
    if (!ul || prev !== p.previousElementSibling) {
      ul = doc.createElement('ul');
      p.before(ul);
    }
    const li = doc.createElement('li');
    const q = doc.createElement('p');
    q.innerHTML = p.innerHTML.replace(/^[\s ]+/, '');
    li.append(q);
    ul.append(li);
    p.remove();
    prev = ul;
  });

  return doc.body.innerHTML;
}
