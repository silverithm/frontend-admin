'use client';

/**
 * 첫 화면 오른쪽의 로그인 카드. 마케팅 본문과 따로 그려지는 클라이언트 섬이라
 * 본문(H1·섹션)의 서버 렌더링과 검색 노출에는 영향이 없다.
 *
 * - 로그인 전: 관리자/직원 선택 + 이메일·비밀번호 + 회원가입·비밀번호 찾기
 * - 로그인 뒤: 기관·이름·직급, '접속 중', '프로그램 시작', 공지 몇 줄, 로그아웃
 * - 풀린(만료) 세션은 비로그인 카드로 돌아온다 (useHomeSession)
 */
import React from 'react';
import { Card } from '@astryxdesign/core/Card';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Banner } from '@astryxdesign/core/Banner';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Link } from '@astryxdesign/core/Link';
import { Divider } from '@astryxdesign/core/Divider';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { submitLogin, loginErrorMessage, readRememberedLogin } from '@/lib/loginFlow';
import { openProgram } from '@/lib/programWindow';
import type { LoginType } from '@/types/auth';
import { useHomeSession, type HomeSessionUser, type HomeNoticeLine } from './useHomeSession';

function GuestForm({ onLoggedIn }: { onLoggedIn: () => void }) {
    const [loginType, setLoginType] = React.useState<LoginType>('admin');
    const [email, setEmail] = React.useState('');
    const [password, setPassword] = React.useState('');
    const [remember, setRemember] = React.useState(false);
    const [error, setError] = React.useState('');
    const [loading, setLoading] = React.useState(false);

    React.useEffect(() => {
        const saved = readRememberedLogin();
        if (saved.email) {
            setEmail(saved.email);
            setRemember(true);
        }
        if (saved.loginType) setLoginType(saved.loginType);
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            await submitLogin(loginType, email, password, remember);
            onLoggedIn();
        } catch (err) {
            console.error('로그인 오류:', err);
            setError(loginErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} aria-label="케어브이 로그인">
            <VStack gap={4}>
                <VStack gap={1}>
                    <Heading level={2} type="display-3">로그인</Heading>
                    <Text type="supporting" color="secondary">
                        {loginType === 'admin' ? '센터 관리자 계정으로 로그인합니다' : '직원 계정으로 로그인합니다'}
                    </Text>
                </VStack>
                <SegmentedControl
                    value={loginType}
                    onChange={(value) => setLoginType(value as LoginType)}
                    label="로그인 유형"
                    layout="fill"
                >
                    <SegmentedControlItem value="admin" label="관리자" />
                    <SegmentedControlItem value="employee" label="직원" />
                </SegmentedControl>
                <TextInput
                    label="이메일"
                    type="email"
                    value={email}
                    onChange={setEmail}
                    placeholder="이메일 주소 입력"
                    htmlName="email"
                    isRequired
                />
                <TextInput
                    label="비밀번호"
                    type="password"
                    value={password}
                    onChange={setPassword}
                    placeholder="비밀번호 입력"
                    htmlName="password"
                    isRequired
                />
                <CheckboxInput label="이메일 저장" value={remember} onChange={setRemember} size="sm" />
                {error && <Banner status="error" title={error} />}
                <Button
                    label={loginType === 'admin' ? '관리자 로그인' : '직원 로그인'}
                    variant="primary"
                    size="lg"
                    type="submit"
                    isLoading={loading}
                    style={{ width: '100%' }}
                />
                <HStack gap={3} hAlign="center" vAlign="center" wrap="wrap">
                    <Link href="/signup">회원가입</Link>
                    <Text type="supporting" color="secondary" aria-hidden="true">·</Text>
                    <Link href="/login">비밀번호 찾기</Link>
                </HStack>
            </VStack>
        </form>
    );
}

function MemberPanel({
    user,
    notices,
    onSignOut,
}: {
    user: HomeSessionUser;
    notices: HomeNoticeLine[];
    onSignOut: () => void;
}) {
    return (
        <VStack gap={4}>
            <HStack gap={2} vAlign="center">
                <span className="carev-home-live-dot" aria-hidden="true" />
                <Text type="supporting" weight="semibold" color="accent">접속 중</Text>
            </HStack>
            <VStack gap={1}>
                <Heading level={2} type="display-3">{user.companyName || '내 기관'}</Heading>
                <Text color="secondary">
                    {user.name ? `${user.name} (${user.roleLabel})` : user.roleLabel}
                </Text>
            </VStack>
            <Button
                label="프로그램 시작"
                variant="primary"
                size="lg"
                onClick={() => openProgram(user.programPath)}
                style={{ width: '100%' }}
            />
            <Text type="supporting" color="secondary">
                {user.kind === 'admin' ? '관리자 화면' : '직원 화면'}
                <span className="carev-home-only-wide">이 새 창으로 열립니다.</span>
                <span className="carev-home-only-narrow">으로 이동합니다.</span>
            </Text>
            {notices.length > 0 && (
                <>
                    <Divider />
                    <VStack gap={2}>
                        <Text type="supporting" weight="semibold">최근 공지</Text>
                        <ul className="carev-home-notice-list">
                            {notices.map((n) => (
                                <li key={n.id}>{n.title}</li>
                            ))}
                        </ul>
                    </VStack>
                </>
            )}
            <Divider />
            <HStack hAlign="end">
                <Button label="로그아웃" variant="ghost" size="sm" onClick={onSignOut} />
            </HStack>
        </VStack>
    );
}

export default function HomeLoginCard() {
    const { session, signOut, refresh } = useHomeSession();

    return (
        <Card padding={6}>
            <div className="carev-home-login" aria-live="polite">
                {session.status === 'checking' && <div className="carev-home-login-wait" aria-hidden="true" />}
                {session.status === 'guest' && <GuestForm onLoggedIn={refresh} />}
                {session.status === 'member' && (
                    <MemberPanel user={session.user} notices={session.notices} onSignOut={signOut} />
                )}
            </div>
        </Card>
    );
}
