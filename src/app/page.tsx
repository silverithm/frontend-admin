'use client';

/**
 * 랜딩 페이지.
 *
 * 구조는 엔터프라이즈 B2B SaaS 랜딩의 표준 뼈대를 따른다:
 *   1) 5초 가치 제안  2) 신뢰 시그널  3) 문제 제기  4) ROI/비교 근거
 *   5) 기능  6) 워크플로우 데모  7) 실제 화면  8) 요금제  9) 리스크 완화 + CTA
 *
 * 카피는 현재 제품 범위(근무조정·월간일정·전자결재·커뮤니티·채팅·공지·직원 앱)를 기준으로 한다.
 * 과거 마케팅 이미지는 기능이 근무표 단일이던 시절 것이라 쓰지 않고,
 * 제품 화면을 본뜬 컴포넌트 모형(장식용, aria-hidden)으로 대체한다.
 */

import React from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { Section } from '@astryxdesign/core/Section';
import { Card } from '@astryxdesign/core/Card';
import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { Grid } from '@astryxdesign/core/Grid';
import { VStack, HStack, StackItem } from '@astryxdesign/core/Stack';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Icon } from '@astryxdesign/core/Icon';
import { Divider } from '@astryxdesign/core/Divider';
import { AspectRatio } from '@astryxdesign/core/AspectRatio';
import { FiArrowRight, FiCheck, FiFileText, FiLock, FiRefreshCw, FiShield } from 'react-icons/fi';
import Navbar from '@/components/Navbar';
import SiteFooter from '@/components/SiteFooter';
import PartnerCard from '@/components/partners/PartnerCard';
import { getFeaturedAds } from '@/lib/partnerAds';
import { startDemo } from '@/lib/apiService';
import { useAlert } from '@/components/Alert';
import { duration } from '@/theme/motion';
import { readAuthState, type AuthState } from '@/lib/authState';
import { LEGAL_LINKS } from '@/lib/businessInfo';
import { BASIC_PLAN, FREE_TRIAL_DAYS, PLAN_FEATURES } from '@/lib/pricing';
import { LTC_PAGES } from '@/lib/ltcPages';
import VideoFacade from '@/components/public/VideoFacade';
import HomeLoginCard from '@/components/public/HomeLoginCard';

/** 랜딩에 노출할 제휴 기관 — 없으면 섹션 자체를 렌더링하지 않는다. */
const FEATURED_PARTNERS = getFeaturedAds();

/** 기관 수가 적을 때 카드가 넓은 화면 왼쪽에 치우쳐 보이지 않도록 그리드 폭을 좁힌다. */
const partnerGridMaxWidth = (count: number): number => {
    if (count <= 1) return 400;
    if (count === 2) return 740;
    return 1152;
};

const container = (maxWidth = 1152): React.CSSProperties => ({
    width: '100%',
    maxWidth,
    marginLeft: 'auto',
    marginRight: 'auto',
});

const imageClip: React.CSSProperties = {
    borderRadius: 'var(--radius-container)',
    overflow: 'hidden',
};

/** 실제로 확인 가능한 사실만 신뢰 시그널로 쓴다. */
const TRUST_SIGNALS = [
    'iOS · Android 앱 정식 출시',
    '토스페이먼츠 안전 결제',
    '결제 수단 등록 없이 30일 무료',
];

/** 데이터 보안 — 실제 운영 중인 장치만 적는다 (과장 금지, 당연한 것은 뺀다) */
const SECURITY_POINTS = [
    {
        icon: FiShield,
        title: '기관 간 완전 격리',
        description:
            '모든 데이터는 기관 단위로 분리 저장되고, 서버가 모든 요청마다 요청자의 소속 기관을 대조해 검증합니다. 다른 기관의 데이터에는 접근 자체가 차단됩니다.',
    },
    {
        icon: FiLock,
        title: '민감 정보 이중 암호화',
        description:
            '비밀번호는 복호화가 불가능한 단방향 방식으로 저장해 운영자도 볼 수 없고, 결제 키 같은 민감한 값은 별도 암호화 키로 한 번 더 암호화합니다. 서명·직인·첨부 파일은 외부 접근이 차단된 비공개 저장소에 보관합니다.',
    },
    {
        icon: FiFileText,
        title: '모든 변경 이력 기록',
        description:
            '누가 언제 어떤 작업을 했는지 서버에 자동으로 기록됩니다. 이상 징후나 분쟁이 생겨도 감사 기록으로 추적할 수 있습니다.',
    },
    {
        icon: FiRefreshCw,
        title: '매일 자동 백업 · 침입 방어',
        description:
            '기관 데이터는 매일 자동 백업되어 서버와 분리된 외부 저장소에 보관됩니다. 로그인 연속 실패 차단 등 무단 접근 방어와 24시간 서버 모니터링이 상시 동작합니다.',
    },
];

/** 도입 전 현실 — 페인포인트 (근무표를 넘어 기관 운영 전반) */
const PROBLEMS = [
    '근무표는 엑셀로, 휴무 신청은 전화와 단톡방으로 흩어져 누가 언제 쉬는지 파악이 어렵습니다.',
    '기안문·품의서는 출력해서 도장 받으러 다니고, 결재가 어디까지 갔는지 아무도 모릅니다.',
    '공지·일정·서식 파일이 단톡방에 묻혀서, 평가 시즌마다 자료를 처음부터 다시 찾습니다.',
];

const AFTER_POINTS = [
    '휴무 신청부터 승인, 근무표 반영까지 한 화면에서 끝나고 캘린더에 바로 나타납니다.',
    '전자결재는 결재선 따라 자동으로 흐르고, 승인 즉시 서명·직인이 찍힌 공문이 완성됩니다.',
    '공지·월간일정·자료가 한곳에 쌓여 기관 평가 준비가 기록으로 자동으로 남습니다.',
];

/** 현재 제품 기준 기능 목록 */
const FEATURES = [
    {
        title: '근무조정·휴무 관리',
        description:
            '요양보호사, 사회복지사, 간호조무사 등 기관이 만든 역할 그대로 휴무를 신청받고 승인합니다. 날짜별 인원 현황이 캘린더에 바로 보여 인력 배치 기준 충족 여부를 놓치지 않습니다.',
    },
    {
        title: '월간일정과 할 일 관리',
        description:
            '기관 일정마다 담당자를 지정하고 세부 할 일을 나눠 맡깁니다. 담당자가 직접 수행완료를 체크하니 프로그램 운영·평가 준비가 기록으로 남습니다.',
    },
    {
        title: '전자결재 — 공문·결재선·서명',
        description:
            '표준 기안문 양식으로 문서가 만들어지고, 검토자→결재자 순서의 결재선을 지정할 수 있습니다. 승인 시 등록된 서명과 기관 직인이 자동 날인되고 문서번호가 발급됩니다.',
    },
    {
        title: '공지사항과 실시간 채팅',
        description:
            '전 직원 공지를 한 번에 전달하고, 관리자와 직원이 실시간 채팅으로 소통합니다. 단톡방에 묻히던 업무 연락이 기관 계정 안에서 정리됩니다.',
    },
    {
        title: '케어브이 커뮤니티 — 뉴스·게시판·자료실',
        description:
            '장기요양 정책·평가 뉴스를 모아 보고, 다른 기관 종사자들과 커뮤니티에서 정보를 나눕니다. 서식·평가 자료는 자료실에서 바로 내려받습니다.',
    },
    {
        title: '직원 전용 앱 (iOS·Android)',
        description:
            '직원은 앱에서 휴무 신청, 일정·할 일 확인, 전자결재, 커뮤니티까지 모두 처리합니다. 관리자는 웹에서, 직원은 앱에서 — 각자 편한 곳에서 일합니다.',
    },
];

const PROCESS = [
    {
        step: '01',
        role: '관리자',
        title: '웹사이트 가입',
        description: '장기요양기관 시설장 또는 사무장이 먼저 기관 정보를 등록하며 가입을 완료합니다.',
    },
    {
        step: '02',
        role: '직원',
        title: '앱 가입 요청',
        description: '요양보호사, 사회복지사 등 직원이 앱에서 소속 기관으로 회원가입을 요청합니다.',
    },
    {
        step: '03',
        role: '관리자',
        title: '가입 승인',
        description: '관리자는 요양보호사, 사회복지사 등 직원의 가입 요청을 확인하고 승인합니다.',
    },
    {
        step: '04',
        role: '직원',
        title: '앱 로그인',
        description: '승인 완료 후 요양보호사, 사회복지사 등 모든 직원이 앱에 로그인할 수 있습니다.',
    },
];

/**
 * 요금제 카드. 카드마다 다음 단계로 가는 버튼이 있어야 한다 — 예전에는 가격만 있고
 * 버튼이 없어 랜딩에서 결제 화면으로 가는 길이 없었다(PG 심사가 확인하는 경로).
 * Basic은 로그인 여부와 상관없이 결제 화면으로 보내고, 로그인 안내는 결제 화면이 맡는다.
 */
const PLANS = [
    {
        id: 'trial',
        name: `${FREE_TRIAL_DAYS}일 무료 체험`,
        price: '무료',
        priceNote: '',
        description: `결제 수단 등록 없이 ${FREE_TRIAL_DAYS}일간 모든 기능을 사용해보세요. 체험이 끝나도 자동으로 결제되지 않습니다.`,
        features: PLAN_FEATURES,
        isRecommended: false,
        ctaLabel: `${FREE_TRIAL_DAYS}일 무료로 시작하기`,
    },
    {
        id: 'basic',
        name: BASIC_PLAN.name,
        price: BASIC_PLAN.priceLabel,
        priceNote: '/월 (부가세 포함)',
        description: '매월 자동 결제되는 정기 구독입니다. 한 번 결제하면 결제일부터 1개월 동안 이용하고, 언제든 해지할 수 있으며 해지해도 결제한 기간까지 이용할 수 있습니다.',
        features: PLAN_FEATURES,
        isRecommended: true,
        ctaLabel: `${BASIC_PLAN.name} 결제하기`,
    },
] as const;

/** 요금제 버튼이 갈 곳 — 무료 체험은 로그인한 관리자면 체험 시작 화면, 아니면 가입부터. */
function planDestination(planId: (typeof PLANS)[number]['id'], authState: AuthState): string {
    if (planId === 'basic') return '/payment';
    return authState === 'admin' ? '/subscription-check' : '/signup';
}

const RESOURCES = [
    { href: '/guide', title: '사용 가이드', description: '관리자와 직원의 사용 방법을 단계별로 안내합니다.' },
    { href: '/faq', title: '자주 묻는 질문', description: '가입·휴무·요금에 대한 궁금증을 정리했습니다.' },
    { href: '/blog', title: '블로그', description: '케어브이 사용법과 기능 안내를 글로 정리했습니다.' },
    { href: '/ltc', title: '장기요양 기준표', description: '2026년 주·야간보호 수가, 월 한도액, 본인부담금 계산기를 원문과 대조해 모았습니다.' },
];

/* ─────────────────────────── 제품 화면 모형 (장식용) ───────────────────────────
   과거 마케팅 이미지는 근무표 단일 기능 시절 것이라 폐기했다.
   실제 제품 UI를 본뜬 경량 모형을 코드로 그려 기능 범위를 시각적으로 전달한다. */

const mockFrame: React.CSSProperties = {
    background: 'var(--color-background-card)',
    border: '1px solid var(--color-border)',
    borderRadius: 'var(--radius-container)',
    boxShadow: 'var(--shadow-low)',
    overflow: 'hidden',
};

const mockTitlebar: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--spacing-1-5)',
    padding: '10px 14px',
    borderBottom: '1px solid var(--color-border)',
    background: 'var(--color-background-muted)',
};

/** 히어로: 실제 관리자 대시보드 캡처 (시연 데이터, 기관명은 가명) */
function DashboardPreview() {
    return (
        <div className="carev-home-hero-frame" style={{ ...mockFrame, maxWidth: 1100, marginInline: 'auto', width: '100%' }}>
            <div style={mockTitlebar}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-icon-red)', display: 'inline-block' }} />
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-icon-yellow)', display: 'inline-block' }} />
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-icon-green)', display: 'inline-block' }} />
                <span style={{ marginLeft: 'var(--spacing-2)' }}>
                    <Text type="supporting" color="secondary">carev.kr — 관리자 대시보드</Text>
                </span>
            </div>
            {/* 화면 전체를 줄여 상자에 넣으면 글씨가 6px쯤 돼 읽히지 않는다(Stageshow '상자에 갇힌 그림').
                지금 화면을 이야기가 일어나는 칸(메뉴·오늘 현황·내 할 일·공지·결재·달력 머리)까지만 잘라
                읽히는 크기로 두고, 아래는 옅게 사라지게 해 창이 계속 이어지는 것처럼 보인다. */}
            <div className="carev-home-hero-shot">
                <Image
                    src="/images/dashboard-hero-1121.jpg"
                    alt="케어브이 관리자 대시보드 실제 화면 — 출근·휴무 현황, 공지사항, 전자결재, 요양 소식, 월간일정이 한 화면에 보인다"
                    width={2352}
                    height={1640}
                    sizes="(max-width: 1100px) 100vw, 1100px"
                    style={{ width: '100%', height: 'auto', display: 'block' }}
                    priority
                />
            </div>
        </div>
    );
}

/** 비교 카드: 수기 운영 → 케어브이 */
function BeforeAfterMock() {
    return (
        <div style={{ ...mockFrame, padding: 'var(--spacing-6)' }} aria-hidden="true">
            <VStack gap={4}>
                <VStack gap={1}>
                    <Text type="supporting" color="secondary">지금까지</Text>
                    <Text type="large" color="secondary" hasStrikethrough>
                        엑셀 근무표 · 종이 결재 · 단톡방 공지
                    </Text>
                </VStack>
                <HStack gap={2} vAlign="center">
                    <Icon icon="arrowDown" size="sm" color="accent" />
                    <Text type="supporting" color="secondary">케어브이로 바꾸면</Text>
                </HStack>
                <VStack gap={1}>
                    <Text type="display-2" weight="bold" color="accent">한 곳에서, 5분이면</Text>
                    <Text color="secondary">
                        휴무 승인·전자결재·공지·일정이 웹과 앱으로 이어집니다.
                    </Text>
                </VStack>
            </VStack>
        </div>
    );
}

/** 실제 화면 미리보기 — 운영 화면 캡처 (시연용 데모 데이터, 가명 처리) */
const PREVIEWS = [
    {
        src: '/images/preview-work-1121.jpg',
        width: 880,
        height: 660,
        title: '근무조정 캘린더',
        description: '역할별 휴무 현황과 승인 흐름이 달력에 바로 보입니다',
        alt: '근무조정 캘린더 화면 — 날짜마다 휴무자 얼굴·이름과 휴무 종류(연차·반차 등)',
    },
    {
        src: '/images/preview-approval.jpg',
        width: 1200,
        height: 925,
        title: '전자결재 공문',
        description: '결재선 승인마다 서명이, 최종 승인에 직인이 찍힙니다',
        alt: '전자결재 표준 기안문 — 문서번호, 기안·검토·결재 결재란과 품의 내용 표',
    },
    {
        src: '/images/preview-plaza-1121.jpg',
        width: 868,
        height: 652,
        title: '케어브이 커뮤니티',
        description: '요양 뉴스·게시판·자료실이 한곳에 모입니다',
        alt: '케어브이 커뮤니티 위젯 — 인기글, 요양 소식, 최신글, 새 자료 목록',
    },
];

export default function LandingPage() {
    const router = useRouter();
    const { showAlert, AlertContainer } = useAlert();
    const [isDemoLoading, setIsDemoLoading] = React.useState(false);
    // 로그인 상태는 마운트 후에만 알 수 있다 — 첫 렌더는 비로그인으로 그려 하이드레이션을 맞춘다
    const [authState, setAuthState] = React.useState<AuthState>('guest');

    React.useEffect(() => {
        setAuthState(readAuthState());
    }, []);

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

    return (
        <main className="carev-public-page carev-home" style={{ minHeight: '100vh', background: 'var(--color-background-surface)' }}>
            <AlertContainer />
            <Navbar />

            {/* ── 1. 5초 가치 제안 ── */}
            <Section variant="transparent" padding={4} paddingBlock={10}>
                <div style={container(1100)}>
                    {/* LCP 요소(H1·히어로 이미지)가 opacity:0으로 첫 페인트되면 LCP가 애니메이션 종료
                        시점까지 밀린다 — 히어로만 opacity 없이 transform으로만 등장시킨다. */}
                    <motion.div
                        initial={{ y: 16 }}
                        animate={{ y: 0 }}
                        transition={{ duration: duration.mediumMax }}
                    >
                        <VStack gap={10}>
                            <div className="carev-home-hero">
                            <VStack gap={6} hAlign="start">
                                <VStack gap={3} hAlign="start">
                                    <Heading level={1} type="display-1" justify="start" textWrap="balance">
                                        장기요양기관 운영, 케어브이 하나로
                                    </Heading>
                                    <div style={{ maxWidth: 680 }}>
                                        <Text
                                            type="large"
                                            color="secondary"
                                            justify="start"
                                            textWrap="balance"
                                            display="block"
                                        >
                                            근무표·휴무 관리부터 월간일정, 전자결재, 공지·채팅, 기관 커뮤니티까지.
                                            관리자는 웹에서, 직원은 앱에서 일합니다.
                                        </Text>
                                    </div>
                                </VStack>

                                <VStack gap={3} hAlign="start">
                                    <HStack gap={3} wrap="wrap" hAlign="start">
                                        <Button
                                            label="30일 무료로 시작하기"
                                            variant="primary"
                                            size="lg"
                                            href="/signup"
                                            endContent={<Icon icon={FiArrowRight} size="sm" color="inherit" />}
                                        />
                                        <Button
                                            label="로그인"
                                            variant="secondary"
                                            size="lg"
                                            href="/login"
                                        />
                                        <Button
                                            label="커뮤니티 둘러보기"
                                            variant="ghost"
                                            size="lg"
                                            href="/plaza"
                                        />
                                    </HStack>

                                    {/* 2. 신뢰 시그널 — CTA 바로 아래에서 망설임을 줄인다 */}
                                    <HStack gap={4} wrap="wrap" hAlign="start">
                                        {TRUST_SIGNALS.map((signal) => (
                                            <HStack key={signal} gap={1} vAlign="center">
                                                <Icon icon={FiCheck} size="xsm" color="accent" />
                                                <Text type="supporting" color="secondary">
                                                    {signal}
                                                </Text>
                                            </HStack>
                                        ))}
                                    </HStack>
                                </VStack>
                            </VStack>
                            <HomeLoginCard />
                            </div>

                            <DashboardPreview />
                        </VStack>
                    </motion.div>
                </div>
            </Section>

            {/* ── 3~4. 문제 제기 + ROI 근거 ── */}
            <Section variant="muted" padding={4} paddingBlock={10}>
                <div style={container(1000)}>
                    <div>
                        <Grid columns={{ minWidth: 320, repeat: 'fit', max: 2 }} gap={8} align="center">
                            <VStack gap={5}>
                                <VStack gap={2}>
                                    <Heading level={2} type="display-2" textWrap="balance">
                                        아직 엑셀과 단톡방으로 기관을 운영하고 계신가요?
                                    </Heading>
                                    <Text type="large" color="secondary" textWrap="balance">
                                        근무표·결재·공지가 흩어져 있으면, 바뀔 때마다 처음부터 다시 맞춰야 합니다.
                                    </Text>
                                </VStack>

                                <VStack gap={3}>
                                    {PROBLEMS.map((problem) => (
                                        <HStack key={problem} gap={2} vAlign="start">
                                            <span style={{ paddingTop: 'var(--spacing-1)' }}>
                                                <Icon icon="close" size="xsm" color="error" />
                                            </span>
                                            <Text color="secondary">{problem}</Text>
                                        </HStack>
                                    ))}
                                </VStack>

                                <Divider />

                                <VStack gap={3}>
                                    <Text weight="semibold">케어브이로 바꾸면</Text>
                                    {AFTER_POINTS.map((point) => (
                                        <HStack key={point} gap={2} vAlign="start">
                                            <span style={{ paddingTop: 'var(--spacing-1)' }}>
                                                <Icon icon={FiCheck} size="xsm" color="accent" />
                                            </span>
                                            <Text color="secondary">{point}</Text>
                                        </HStack>
                                    ))}
                                </VStack>
                            </VStack>

                            <BeforeAfterMock />
                        </Grid>
                    </div>
                </div>
            </Section>

            {/* ── 5. 기능 ── */}
            <Section id="features" variant="transparent" padding={4} paddingBlock={10}>
                <div style={container(1000)}>
                    <VStack gap={8}>
                        <VStack gap={2}>
                            <Heading level={2} type="display-2" textWrap="balance">
                                장기요양기관 운영에 필요한 기능
                            </Heading>
                            <Text type="large" color="secondary">
                                기관 평가 대비까지 고려해 설계했습니다
                            </Text>
                        </VStack>

                        {/* Section의 full-bleed 구분선(음수 마진)이 위 부제와 겹치는 문제가 있어
                            일반 행 + Divider 조합으로 그린다. */}
                        <VStack gap={0}>
                            <Divider />
                            {FEATURES.map((feature) => (
                                <div key={feature.title}>
                                    <div style={{ paddingBlock: 'var(--spacing-5)' }}>
                                        <div>
                                            <Grid columns={{ minWidth: 260, repeat: 'fit', max: 2 }} gap={4}>
                                                <Heading level={3} type="display-3">
                                                    {feature.title}
                                                </Heading>
                                                <Text color="secondary">{feature.description}</Text>
                                            </Grid>
                                        </div>
                                    </div>
                                    <Divider />
                                </div>
                            ))}
                        </VStack>
                    </VStack>
                </div>
            </Section>

            {/* ── 6. 워크플로우 데모 ── */}
            <Section id="process" variant="muted" padding={4} paddingBlock={10}>
                <div style={container(1000)}>
                    <VStack gap={8}>
                        <VStack gap={2}>
                            <Heading level={2} type="display-2" textWrap="balance">
                                도입은 4단계면 끝납니다
                            </Heading>
                            <Text type="large" color="secondary">
                                관리자가 먼저 가입하고, 직원이 합류합니다
                            </Text>
                        </VStack>

                        <Grid columns={{ minWidth: 220, repeat: 'fit' }} gap={4}>
                            {PROCESS.map((item) => (
                                <div key={item.step} style={{ height: '100%' }}>
                                    <Card padding={5} height="100%">
                                        <VStack gap={3}>
                                            <HStack gap={2} vAlign="center">
                                                <Text type="display-3" weight="bold" color="accent">
                                                    {item.step}
                                                </Text>
                                                <Text type="supporting" color="secondary">
                                                    {item.role}
                                                </Text>
                                            </HStack>
                                            <VStack gap={1}>
                                                <Heading level={3} type="display-3">
                                                    {item.title}
                                                </Heading>
                                                <Text type="supporting" color="secondary">
                                                    {item.description}
                                                </Text>
                                            </VStack>
                                        </VStack>
                                    </Card>
                                </div>
                            ))}
                        </Grid>

                        <VStack gap={3}>
                            <AspectRatio ratio={16 / 9} style={imageClip}>
                                <VideoFacade videoId="x2cJedS6vaU" title="케어브이 가입 및 승인 절차 안내" />
                            </AspectRatio>
                            <Text type="supporting" color="secondary" justify="center">
                                가입부터 승인까지 영상으로 확인해보세요
                            </Text>
                        </VStack>
                    </VStack>
                </div>
            </Section>

            {/* ── 7. 실제 화면 ── */}
            <Section variant="transparent" padding={4} paddingBlock={10}>
                <div style={container(1000)}>
                    <VStack gap={6}>
                        <VStack gap={2}>
                            <Heading level={2} type="display-2" textWrap="balance">
                                주요 화면 미리보기
                            </Heading>
                            <Text type="large" color="secondary">
                                근무·결재·소통이 실제로 이렇게 흘러갑니다
                            </Text>
                        </VStack>
                        <Grid columns={{ minWidth: 280, repeat: 'fit' }} gap={4}>
                            {PREVIEWS.map((preview) => (
                                <div key={preview.title} style={{ height: '100%' }}>
                                    <VStack gap={3} height="100%">
                                        <AspectRatio ratio={4 / 3} style={{ ...imageClip, border: '1px solid var(--color-border)', boxShadow: 'var(--shadow-low)' }}>
                                            <Image
                                                src={preview.src}
                                                alt={preview.alt}
                                                fill
                                                sizes="(max-width: 768px) 100vw, 360px"
                                                style={{ objectFit: 'cover', objectPosition: 'left top' }}
                                            />
                                        </AspectRatio>
                                        <VStack gap={0.5}>
                                            <Text weight="semibold">{preview.title}</Text>
                                            <Text type="supporting" color="secondary">
                                                {preview.description}
                                            </Text>
                                        </VStack>
                                    </VStack>
                                </div>
                            ))}
                        </Grid>
                    </VStack>
                </div>
            </Section>

            {/* ── 함께하고 있는 기관 ── */}
            {FEATURED_PARTNERS.length > 0 && (
                <Section variant="transparent" padding={4} paddingBlock={10}>
                    <div style={container()}>
                        <VStack gap={6}>
                            <VStack gap={2} hAlign="center">
                                <Heading level={2} type="display-2" justify="center" textWrap="balance">
                                    함께하고 있는 기관
                                </Heading>
                                <Text type="large" color="secondary" justify="center" textWrap="balance">
                                    현장에서 어르신을 돌보는 기관들을 소개합니다
                                </Text>
                            </VStack>

                            {/* 기관이 적을 때 카드가 왼쪽에 치우치지 않도록 폭을 좁혀 가운데 정렬한다. */}
                            <div style={container(partnerGridMaxWidth(FEATURED_PARTNERS.length))}>
                                <Grid columns={{ minWidth: 280, repeat: 'fit', max: 3 }} gap={4} align="start">
                                    {FEATURED_PARTNERS.map((ad) => (
                                        <PartnerCard key={ad.id} ad={ad} variant="compact" />
                                    ))}
                                </Grid>
                            </div>

                            <HStack gap={3} wrap="wrap" hAlign="center">
                                <Button label="기관 전체 보기" variant="secondary" href="/partners" />
                                <Button label="광고 문의하기" variant="ghost" href="/partners#inquiry" />
                            </HStack>
                        </VStack>
                    </div>
                </Section>
            )}

            {/* ── 8. 요금제 ── */}
            <Section id="pricing" variant="muted" padding={4} paddingBlock={10}>
                <div style={container(880)}>
                    <VStack gap={8}>
                        <VStack gap={2} hAlign="center">
                            <Heading level={2} type="display-2" justify="center" textWrap="balance">
                                합리적인 요금제
                            </Heading>
                            <Text type="large" color="secondary" justify="center">
                                30일 무료 체험 후 결정하세요
                            </Text>
                        </VStack>

                        <Grid columns={{ minWidth: 280, repeat: 'fit' }} gap={4}>
                            {PLANS.map((plan) => (
                                <Card
                                    key={plan.name}
                                    padding={6}
                                    height="100%"
                                    variant={plan.isRecommended ? 'teal' : 'default'}
                                >
                                    <VStack gap={4} height="100%">
                                        <VStack gap={1}>
                                            <Text type="supporting" color="secondary">
                                                {plan.name}
                                            </Text>
                                            <HStack gap={1} vAlign="end">
                                                <Text type="display-1" weight="bold">
                                                    {plan.price}
                                                </Text>
                                                {plan.priceNote && (
                                                    <Text color="secondary">{plan.priceNote}</Text>
                                                )}
                                            </HStack>
                                        </VStack>

                                        <Text color="secondary">{plan.description}</Text>

                                        <Divider />

                                        {/* 남는 높이를 목록이 먹어야 두 카드의 버튼이 같은 줄에 선다 */}
                                        <StackItem size="fill">
                                            <VStack gap={2}>
                                                {plan.features.map((feature) => (
                                                    <HStack key={feature} gap={2} vAlign="center">
                                                        <Icon icon={FiCheck} size="sm" color="accent" />
                                                        <Text color="secondary">{feature}</Text>
                                                    </HStack>
                                                ))}
                                            </VStack>
                                        </StackItem>

                                        <Button
                                            label={plan.ctaLabel}
                                            variant={plan.isRecommended ? 'primary' : 'secondary'}
                                            size="lg"
                                            href={planDestination(plan.id, authState)}
                                            style={{ width: '100%' }}
                                        />
                                    </VStack>
                                </Card>
                            ))}
                        </Grid>

                        <Text type="supporting" color="secondary" justify="center">
                            결제는 토스페이먼츠로 안전하게 처리됩니다. 해지·환불 기준은{' '}
                            <a href={LEGAL_LINKS.refund} style={{ color: 'var(--color-text-accent)' }}>
                                요금·환불 정책
                            </a>
                            에서 확인할 수 있습니다.
                        </Text>
                    </VStack>
                </div>
            </Section>

            {/* ── 데이터 보안 — "우리 기관 데이터는 어떻게 저장되나요?"에 대한 답 ── */}
            <Section id="security" variant="transparent" padding={4} paddingBlock={10} dividers={['top']}>
                <div style={container(1000)}>
                    <VStack gap={6}>
                        <VStack gap={2} hAlign="center">
                            <Heading level={2} type="display-2" justify="center" textWrap="balance">
                                &ldquo;우리 기관 데이터는 안전한가요?&rdquo;
                            </Heading>
                            <Text type="large" color="secondary" justify="center" textWrap="balance">
                                가장 많이 받는 질문입니다. 네카라쿠배 IT 기업 출신 개발자가 엔터프라이즈 보안 기준으로
                                직접 만들고 운영합니다.
                            </Text>
                        </VStack>
                        <Grid columns={{ minWidth: 260, repeat: 'fit', max: 2 }} gap={4}>
                            {SECURITY_POINTS.map((point) => (
                                <div key={point.title} style={{ height: '100%' }}>
                                    <Card padding={5} height="100%">
                                        <VStack gap={2}>
                                            <HStack gap={2} vAlign="center">
                                                <Icon icon={point.icon} size="md" color="accent" />
                                                <Heading level={3} type="display-3">
                                                    {point.title}
                                                </Heading>
                                            </HStack>
                                            <Text color="secondary">{point.description}</Text>
                                        </VStack>
                                    </Card>
                                </div>
                            ))}
                        </Grid>
                    </VStack>
                </div>
            </Section>

            {/* ── 9. 리스크 완화 + 최종 CTA ── */}
            <Section variant="transparent" padding={4} paddingBlock={10}>
                <div style={container(720)}>
                    <VStack gap={5} hAlign="center">
                        <VStack gap={2} hAlign="center">
                            <Heading level={2} type="display-2" justify="center" textWrap="balance">
                                오늘 가입하고, 이번 달 운영부터 바꿔보세요
                            </Heading>
                            <Text type="large" color="secondary" justify="center" textWrap="balance">
                                결제 수단을 등록하지 않아도 30일 동안 모든 기능을 쓸 수 있습니다.
                            </Text>
                        </VStack>
                        <HStack gap={3} wrap="wrap" hAlign="center">
                            <Button
                                label="30일 무료로 시작하기"
                                variant="primary"
                                size="lg"
                                href="/signup"
                                endContent={<Icon icon={FiArrowRight} size="sm" color="inherit" />}
                            />
                            <Button
                                label="문의하기"
                                variant="secondary"
                                size="lg"
                                href="/contact"
                            />
                            <Button
                                label="로그인 없이 체험하기"
                                variant="ghost"
                                size="lg"
                                isLoading={isDemoLoading}
                                onClick={handleStartDemo}
                            />
                        </HStack>
                    </VStack>
                </div>
            </Section>

            {/* ── 더 알아보기 ── */}
            <Section variant="muted" padding={4} paddingBlock={8}>
                <div style={container(1000)}>
                    {/* 네 장이 1000px 한 줄에 들어가도록 최소 폭을 220으로 — 260이면 마지막 한 장이 혼자 다음 줄로 떨어진다 */}
                    <Grid columns={{ minWidth: 220, repeat: 'fit' }} gap={4}>
                        {RESOURCES.map((item) => (
                            <ClickableCard
                                key={item.href}
                                label={item.title}
                                href={item.href}
                                padding={5}
                                height="100%"
                            >
                                <VStack gap={2}>
                                    <Heading level={3} type="display-3">
                                        {item.title}
                                    </Heading>
                                    <Text type="supporting" color="secondary">
                                        {item.description}
                                    </Text>
                                </VStack>
                            </ClickableCard>
                        ))}
                    </Grid>

                    {/* 기준표 바로가기 — 홈에서 기준표로 가는 링크가 허브 카드 1개뿐이라, 구글이 새 기준표를
                        '참조 페이지 없음'으로 두고 몇 주씩 읽어 가지 않았다(2026-11-26 서치콘솔 URL 검사).
                        목록은 ltcPages.ts를 그대로 쓰므로 새 기준표를 등록하면 여기에도 생긴다. */}
                    <nav aria-label="장기요양 기준표" className="carev-home-ltc-links">
                        <Text weight="semibold">장기요양 기준표</Text>
                        <ul>
                            {LTC_PAGES.map((page) => (
                                <li key={page.path}>
                                    <Link href={page.path}>
                                        <Text type="supporting" color="inherit">{page.title}</Text>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </nav>
                </div>
            </Section>

            {/* ── 푸터 ── */}
            <SiteFooter />
        </main>
    );
}
