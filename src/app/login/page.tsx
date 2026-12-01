'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Card } from '@astryxdesign/core/Card';
import { Section } from '@astryxdesign/core/Section';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { Banner } from '@astryxdesign/core/Banner';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Link } from '@astryxdesign/core/Link';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { signin, memberSignin, findPassword, findMemberPassword, startDemo } from '@/lib/apiService';
import { subscriptionService } from '@/services/subscription';
import { useAlert } from '@/components/Alert';
import { LoginType } from '@/types/auth';
import { readReturnPath } from '@/lib/authState';
import NextLink from 'next/link';
import '@/styles/public.css';

export default function LoginPage() {
  const router = useRouter();
  const { showAlert, AlertContainer } = useAlert();
  const [loginType, setLoginType] = useState<LoginType>('admin');
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(false);
  const [showFindPassword, setShowFindPassword] = useState(false);
  const [findPasswordEmail, setFindPasswordEmail] = useState('');
  const [findPasswordLoading, setFindPasswordLoading] = useState(false);
  const [findPasswordMessage, setFindPasswordMessage] = useState('');
  const [findPasswordError, setFindPasswordError] = useState('');
  const [isDemoLoading, setIsDemoLoading] = useState(false);
  // 로그인 뒤 돌아갈 화면 (?redirect=/payment). 요금제의 결제 버튼에서 넘어온 방문자는
  // 로그인하면 구독 확인 화면이 아니라 결제 화면으로 바로 돌아가야 한다.
  const [returnPath, setReturnPath] = useState<string | null>(null);

  useEffect(() => {
    const path = readReturnPath(window.location.search);
    setReturnPath(path);
    // 결제는 관리자만 한다 — 직원 탭이 기억돼 있어도 관리자 탭으로 연다
    // 송영 기사 화면(/drive)은 직원 계정으로 들어온다 — 직원 탭을 그대로 둔다
    if (path && path !== '/drive') setLoginType('admin');
  }, []);

  useEffect(() => {
    // 컴포넌트 마운트 시 저장된 이메일 불러오기
    try {
      const savedEmail = localStorage.getItem('rememberedEmail');
      const isRemembered = localStorage.getItem('rememberEmail') === 'true';
      const savedLoginType = localStorage.getItem('lastLoginType') as LoginType;

      if (savedEmail && isRemembered) {
        setFormData(prev => ({ ...prev, email: savedEmail }));
        setRememberEmail(true);
      }
      if (savedLoginType && (!readReturnPath(window.location.search) || readReturnPath(window.location.search) === '/drive')) {
        setLoginType(savedLoginType);
      }
    } catch (error) {
      console.error('localStorage 접근 오류:', error);
    }
  }, []);

  const handleRememberChange = (checked: boolean) => {
    setRememberEmail(checked);

    // 체크 해제 시 즉시 localStorage에서 삭제
    if (!checked) {
      try {
        localStorage.removeItem('rememberedEmail');
        localStorage.removeItem('rememberEmail');
      } catch (error) {
        console.error('localStorage 삭제 오류:', error);
      }
    }
  };

  const handleStartDemo = async () => {
    setIsDemoLoading(true);
    try {
      // 이미 체험 중인 세션이면 재시작 없이 이어서 진입
      if (localStorage.getItem('isDemoMode') === 'true' && localStorage.getItem('authToken')) {
        router.push('/admin');
        return;
      }
      await startDemo();
      router.push('/admin');
    } catch (error: any) {
      if (error?.status === 429) {
        showAlert({
          type: 'warning',
          title: '체험 요청이 많습니다',
          message: '체험 요청이 많습니다. 잠시 후 다시 시도해주세요.',
        });
      } else {
        showAlert({
          type: 'error',
          title: '체험 시작 실패',
          message: '일시적인 오류입니다. 잠시 후 다시 시도하거나 정식 회원가입을 이용해주세요.',
        });
      }
    } finally {
      setIsDemoLoading(false);
    }
  };

  const checkSubscriptionAndRedirect = async () => {
    try {
      // 구독 정보 확인
      const subscription = await subscriptionService.getMySubscription();

      // 활성 구독이 있으면 관리자 페이지로
      if (subscriptionService.isActive(subscription)) {
        router.push('/admin');
      } else {
        // 만료된 구독이 있으면 관리자 페이지로 (SubscriptionGuard가 처리)
        router.push('/admin');
      }
    } catch (error: any) {

      // 구독이 없는 계정(404) — 무료체험 시작/결제 화면으로. 문구가 아니라 상태 코드로 판단한다
      // (백엔드 메시지 한글화 때 문자열 매칭이 깨져 결제 안내가 통째로 건너뛰어진 적이 있다)
      if (error.status === 404) {
        router.push('/subscription-check');
      } else if (error.status >= 500) {
        // 500 에러 시 에러 메시지 표시 후 랜딩페이지로
        showAlert({
          type: 'error',
          title: '서버 오류',
          message: '서버에 일시적인 문제가 발생했습니다. 잠시 후 다시 시도하거나 고객센터에 문의해주세요.',
          duration: 7000
        });
        setTimeout(() => router.push('/'), 3000);
      } else {
        // 기타 오류 시 관리자 페이지로 (SubscriptionGuard가 처리)
        router.push('/admin');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      // 로그인 타입 저장
      localStorage.setItem('lastLoginType', loginType);

      if (loginType === 'admin') {
        // 관리자 로그인 - Spring Boot 백엔드로 로그인 요청
        await signin(formData.email, formData.password);
        localStorage.setItem('userRole', 'ROLE_ADMIN');
        localStorage.setItem('loginType', 'admin');

        // 아이디 기억하기 처리
        try {
          if (rememberEmail) {
            localStorage.setItem('rememberedEmail', formData.email);
            localStorage.setItem('rememberEmail', 'true');
          } else {
            localStorage.removeItem('rememberedEmail');
            localStorage.removeItem('rememberEmail');
          }
        } catch (error) {
          console.error('localStorage 저장 오류:', error);
        }

        // 결제 화면에서 넘어왔으면 그대로 돌려보낸다 (결제 화면이 구독 상태를 다시 확인한다)
        if (returnPath) {
          router.push(returnPath);
          return;
        }

        // 로그인 성공 후 구독 상태 확인
        await checkSubscriptionAndRedirect();
      } else {
        // 직원 로그인
        await memberSignin(formData.email, formData.password);

        // 아이디 기억하기 처리
        try {
          if (rememberEmail) {
            localStorage.setItem('rememberedEmail', formData.email);
            localStorage.setItem('rememberEmail', 'true');
          } else {
            localStorage.removeItem('rememberedEmail');
            localStorage.removeItem('rememberEmail');
          }
        } catch (error) {
          console.error('localStorage 저장 오류:', error);
        }

        // 직원은 직원 전용 페이지로 이동
        localStorage.setItem('loginType', 'employee');
        router.push(returnPath === '/drive' ? '/drive' : '/employee');
      }
    } catch (error) {
      console.error('로그인 오류:', error);

      // 더 자세한 오류 메시지 표시
      if (error instanceof Error) {
        if (error.message.includes('400')) {
          setError('이메일 또는 비밀번호가 올바르지 않습니다.');
        } else if (error.message.includes('401')) {
          setError('인증에 실패했습니다. 이메일과 비밀번호를 확인해주세요.');
        } else if (error.message.includes('500')) {
          setError('서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
        } else if (error instanceof TypeError) {
          // fetch 자체가 실패(오프라인·연결 끊김) — 예전엔 '로그인 오류: Failed to fetch'가 그대로 떴다
          setError('인터넷 연결을 확인한 뒤 다시 로그인해 주세요.');
        } else if (/로그인 실패: 5\d\d/.test(error.message)) {
          // 502·503·504 — 예전엔 '로그인 오류: 로그인 실패: 502 Bad Gateway'
          setError('서버가 잠시 응답하지 않아요. 잠시 후 다시 로그인해 주세요.');
        } else {
          setError(`로그인 오류: ${error.message}`);
        }
      } else {
        setError('알 수 없는 오류가 발생했습니다.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleFindPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFindPasswordLoading(true);
    setFindPasswordError('');
    setFindPasswordMessage('');

    try {
      // 직원과 관리자는 계정이 다른 표에 있다 — 고른 탭의 주소로 찾아야 한다.
      // (전에는 직원 탭에서도 관리자 주소만 불러, 직원은 웹에서 비밀번호를 찾을 수 없었다)
      if (loginType === 'employee') {
        await findMemberPassword(findPasswordEmail);
      } else {
        await findPassword(findPasswordEmail);
      }
      setFindPasswordMessage('가입된 이메일이라면 재설정 링크를 보냈습니다. 메일의 링크로 30분 안에 새 비밀번호를 정해 주세요.');
      setTimeout(() => {
        setShowFindPassword(false);
        setFindPasswordEmail('');
        setFindPasswordMessage('');
      }, 6000);
    } catch (error) {
      // 가입된 계정이 없으면 직원은 404, 관리자는 422가 온다. 문구가 아니라 상태 코드로 가른다.
      const status = (error as { status?: number }).status;
      if (status === 404 || status === 422) {
        setFindPasswordError(loginType === 'employee'
          ? '이 이메일로 등록된 직원 계정이 없습니다. 관리자 계정이면 관리자 탭에서 찾아 주세요.'
          : '이 이메일로 가입된 관리자 계정이 없습니다. 직원 계정이면 직원 탭에서 찾아 주세요.');
      } else {
        setFindPasswordError('이메일 전송에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      }
    } finally {
      setFindPasswordLoading(false);
    }
  };

  return (
    <>
      <AlertContainer />
      <Section variant="muted" padding={6}>
        <div style={{ minHeight: 'calc(100vh - 2 * var(--spacing-6))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: '100%', maxWidth: 420 }}>
            <VStack gap={5}>
              {/* 브랜드 — 카드 밖 상단 (login-card 템플릿 패턴) */}
              <VStack gap={2} hAlign="center">
                <Image
                  src="/images/logo-text-dark.png"
                  alt="케어브이"
                  width={168}
                  height={56}
                  priority
                />
                {/* 로고 바로 아래 한 줄 소개 — 11~12px 회색은 잘 안 읽혀 한 단계 키우고 진하게 */}
                <p style={{ margin: 0, textAlign: 'center', fontSize: 'var(--font-size-md)', fontWeight: 'var(--font-weight-medium)', color: 'var(--color-text-primary)' }}>
                  장기요양기관 근무 관리 솔루션
                </p>
              </VStack>

              <Card padding={6}>
                <VStack gap={5}>
                  {/* 로그인 타입 토글 */}
                  <VStack gap={2}>
                    <SegmentedControl
                      value={loginType}
                      onChange={(value) => setLoginType(value as LoginType)}
                      label="로그인 유형"
                      layout="fill"
                    >
                      <SegmentedControlItem value="admin" label="관리자" />
                      <SegmentedControlItem value="employee" label="직원" />
                    </SegmentedControl>
                    <Text type="supporting" color="secondary" justify="center">
                      {loginType === 'admin'
                        ? '센터 관리자 계정으로 로그인합니다'
                        : '직원 계정으로 로그인합니다'}
                    </Text>
                  </VStack>

                  {returnPath === '/payment' && (
                    <Banner
                      status="info"
                      title="로그인하면 결제 화면으로 이어집니다"
                      description="결제는 기관 관리자 계정으로 진행합니다."
                    />
                  )}

                  {/* 로그인 폼 */}
                  <form onSubmit={handleSubmit}>
                    <VStack gap={4}>
                      <TextInput
                        label="이메일"
                        type="email"
                        value={formData.email}
                        onChange={(value) => setFormData((prev) => ({ ...prev, email: value }))}
                        placeholder="이메일 주소 입력"
                        htmlName="email"
                        isRequired
                      />

                      <TextInput
                        label="비밀번호"
                        type="password"
                        value={formData.password}
                        onChange={(value) => setFormData((prev) => ({ ...prev, password: value }))}
                        placeholder="비밀번호 입력"
                        htmlName="password"
                        isRequired
                      />

                      <HStack hAlign="between" vAlign="center">
                        <CheckboxInput
                          label="이메일 저장"
                          value={rememberEmail}
                          onChange={handleRememberChange}
                          size="sm"
                        />
                        <Button
                          label="비밀번호 찾기"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            // 로그인 칸에 적어 둔 이메일을 그대로 옮겨 다시 치지 않게 한다
                            if (!findPasswordEmail) setFindPasswordEmail(formData.email);
                            setShowFindPassword(true);
                          }}
                        />
                      </HStack>

                      {error && (
                        <Banner status="error" title={error} />
                      )}

                      <Button
                        label={loginType === 'admin' ? '관리자 로그인' : '직원 로그인'}
                        variant="primary"
                        size="lg"
                        type="submit"
                        isLoading={isLoading}
                        style={{ width: '100%' }}
                      />
                    </VStack>
                  </form>
                </VStack>
              </Card>

              {/* 하단 보조 링크 */}
              <VStack gap={2} hAlign="center">
                <HStack gap={1} hAlign="center" vAlign="center">
                  <Text type="supporting" color="secondary">계정이 없으신가요?</Text>
                  <Link href={returnPath ? `/signup?redirect=${encodeURIComponent(returnPath)}` : '/signup'}>회원가입</Link>
                </HStack>
                {/* 둘 다 같은 모양의 보조 링크(틸 글자, 높이 44px) */}
                <HStack gap={2} hAlign="center" vAlign="center">
                  <NextLink href="/" className="carev-login-link">메인으로</NextLink>
                  <button type="button" className="carev-login-link" disabled={isDemoLoading} onClick={handleStartDemo}>
                    체험하기
                  </button>
                </HStack>
              </VStack>
            </VStack>
          </div>
        </div>
      </Section>

      {/* 비밀번호 찾기 모달 */}
      <Dialog
        isOpen={showFindPassword}
        onOpenChange={(open) => {
          setShowFindPassword(open);
          if (!open) {
            setFindPasswordEmail('');
            setFindPasswordError('');
            setFindPasswordMessage('');
          }
        }}
        purpose="form"
        width={440}
      >
        <form onSubmit={handleFindPassword}>
          <Layout
            header={
              <DialogHeader
                title="비밀번호 찾기"
                onOpenChange={(open) => setShowFindPassword(open)}
              />
            }
            content={
              <LayoutContent>
                <VStack gap={4}>
                  <Text type="supporting">
                    {loginType === 'employee'
                      ? '직원 계정의 이메일 주소를 입력하시면 비밀번호 재설정 링크를 보내드립니다.'
                      : '관리자 계정의 이메일 주소를 입력하시면 비밀번호 재설정 링크를 보내드립니다.'}
                  </Text>
                  <TextInput
                    label="이메일"
                    type="email"
                    value={findPasswordEmail}
                    onChange={(value) => setFindPasswordEmail(value)}
                    placeholder="이메일 주소 입력"
                    isRequired
                  />
                  {findPasswordError && (
                    <Banner status="error" title={findPasswordError} />
                  )}
                  {findPasswordMessage && (
                    <Banner status="success" title={findPasswordMessage} />
                  )}
                </VStack>
              </LayoutContent>
            }
            footer={
              <LayoutFooter hasDivider>
                <HStack gap={2} hAlign="end">
                  <Button
                    label="취소"
                    variant="ghost"
                    onClick={() => setShowFindPassword(false)}
                  />
                  <Button
                    label="전송"
                    variant="primary"
                    type="submit"
                    isLoading={findPasswordLoading}
                  />
                </HStack>
              </LayoutFooter>
            }
          />
        </form>
      </Dialog>
    </>
  );
}
