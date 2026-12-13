import DocEditorEmbed from './DocEditorEmbed';

export const metadata = { title: '문서 편집', robots: { index: false, follow: false } };

/** 앱 웹뷰가 여는 공개 편집기 페이지. 로그인 정보는 받지 않고 내용은 앱이 JS 채널로 주고받는다. */
export default function Page() {
  return <DocEditorEmbed />;
}
