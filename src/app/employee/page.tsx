'use client';

import { useCallback, useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { logout as apiLogout, getMemberPermissions } from '@/lib/apiService';
import MemberAvatar from '@/components/MemberAvatar';
import { useAlert } from '@/components/Alert';
import EmployeeCalendar from '@/components/EmployeeCalendar';
import { PageHeader } from '@/components/PageHeader';
import VacationCalendar from '@/components/VacationCalendar';
import { PendingVacationApprovals } from '@/components/work/PendingVacationApprovals';
import EmployeeApproval from '@/components/EmployeeApproval';
import NoticeManagement from '@/components/NoticeManagement';
import { ChatManagement } from '@/components/ChatManagement';
import ScheduleCalendar from '@/components/ScheduleCalendar';
import NoticeRollingBanner from '@/components/NoticeRollingBanner';
import { withNextStep } from '@/lib/errorCopy';
import { Badge } from '@astryxdesign/core/Badge';
import '@/styles/shell.css';
import { ChatRail } from '@/components/ChatRail/ChatRail';
import { FloatingChat } from '@/components/FloatingChat/FloatingChat';
import NotificationPopups from '@/components/NotificationPopups';
import { requestNotificationsRefresh, setViewingChatRoom } from '@/lib/alertBus';
import type { NotificationTarget } from '@/lib/notificationGroups';
import type { MyNotification } from '@/lib/apiService';
import TodayTaskReminder from '@/components/TodayTaskReminder';
import AdminDashboard from '@/components/AdminDashboard';
import PlazaManagement from '@/components/plaza/PlazaManagement';
import VoiceBoxEmployee from '@/components/VoiceBoxEmployee';
import ExternalLinksNav from '@/components/ExternalLinksNav';
import ApprovalManagement from '@/components/ApprovalManagement';
import ApprovalTemplateManager from '@/components/ApprovalTemplateManager';
import ApprovalSettingsPanel from '@/components/approval/settings/ApprovalSettingsPanel';
import UserManagement from '@/components/UserManagement';
import CompanyLibrary from '@/components/CompanyLibrary';
import DispatchManagement from '@/components/DispatchManagement';
import EmployeeMeetingMinutes from '@/components/meetingMinutes/EmployeeMeetingMinutes';
import AiPostWriter from '@/components/AiPostWriter';
import Image from 'next/image';
import type { Permission } from '@/types/auth';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Text } from '@astryxdesign/core/Text';
import { Loading } from '@/components/Loading';
import { useToast } from '@astryxdesign/core/Toast';
import { Icon } from '@astryxdesign/core/Icon';
import type { IconType } from '@astryxdesign/core/Icon';
import {
  IconLayoutDashboard,
  IconApps,
  IconBell,
  IconMessageDots,
  IconCalendar,
  IconCalendarStats,
  IconFileText,
  IconUsers,
  IconLogout,
  IconUsersGroup,
  IconMailbox,
  IconFolder,
} from '@tabler/icons-react';

// 탭 구성은 관리자 화면(src/app/admin/page.tsx)과 같은 순서·라벨·아이콘을 따른다.
// 관리자 전용 기능(회원관리·편의기능 등)만 권한으로 항목을 숨긴다.
type MainTab = 'dashboard' | 'notice' | 'chat' | 'schedule' | 'approval' | 'work' | 'members' | 'plaza' | 'voice' | 'tools' | 'library';

/** 알림 카드의 '열기'로 이 화면에서 갈 수 있는 곳 (업무진행도·채팅은 늘 열 수 있다) */
const EMPLOYEE_NOTIFICATION_TARGETS: NotificationTarget[] = ['approval', 'approval_settings', 'notice', 'vacation', 'schedule'];
type ApprovalSubTab = 'submit' | 'management' | 'templates' | 'settings';
// 배차관리는 편의기능 탭으로 옮겨져 더 이상 일정 서브탭이 아니다.
// 편의기능 탭에 들어가는 부가 도구들. 새 편의기능을 붙일 때 여기에 키를 추가한다.
type ToolKey = 'dispatch' | 'aipost' | 'meetingMinutes';

export default function EmployeePage() {
  const router = useRouter();
  const { showAlert, AlertContainer } = useAlert();
  const [activeMainTab, setActiveMainTab] = useState<MainTab>('dashboard');
  // 탭이 바뀌면 문서 제목도 따라 바꾼다 — 스크린리더·브라우저 탭·기록에서 지금 화면을 알 수 있게(포커스는 옮기지 않는다)
  useEffect(() => {
    const names: Record<string, string> = { plaza: '커뮤니티', dashboard: '대시보드', notice: '공지사항', chat: '채팅', schedule: '일정', approval: '전자결재', work: '근무조정', attendance: '출퇴근', voice: '고충·건의함', library: '자료실', members: '회원관리', tools: '편의기능', lab: '실험실' };
    document.title = `${names[activeMainTab] ?? '관리'} | 케어브이`;
  }, [activeMainTab]);
  // ── 화면 껍데기 보강(2026-11-16) — 관리자 화면(admin/page.tsx)과 같은 방식 ──
  const [sideNavEl, setSideNavEl] = useState<HTMLElement | null>(null);
  const [mobileNavEl, setMobileNavEl] = useState<HTMLElement | null>(null);
  useEdgeFade(sideNavEl, 'y');
  useEdgeFade(mobileNavEl, 'x');
  // 탭이 바뀌면 고른 탭을 줄 가운데로 — 처음 그릴 때는 움직이지 않는다
  const mobileTabDidMount = useRef(false);
  useEffect(() => {
    if (!mobileTabDidMount.current) { mobileTabDidMount.current = true; return; }
    const target = mobileNavEl?.querySelector<HTMLElement>("[data-tab-active='true']");
    target?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: scrollBehavior() });
  }, [activeMainTab, mobileNavEl]);
  const [approvalSubTab, setApprovalSubTab] = useState<ApprovalSubTab>('submit');
  /** 대시보드 바로가기에서 온 '열 창' 의도 — 해당 탭이 창을 열고 나면 비운다 */
  const [pendingOpen, setPendingOpen] = useState<'vacation' | 'approval' | null>(null);
  /** 대시보드에서 누른 일정 — 일정 탭이 열리면 그 달로 가서 상세를 띄우고 비운다 */
  const [scheduleFocusMonth, setScheduleFocusMonth] = useState<Date | null>(null);
  const [scheduleFocusId, setScheduleFocusId] = useState<string | null>(null);
  // 편의기능 탭을 처음 열었을 때 보여줄 도구 — 권한을 읽기 전 임시값이며, 아래 effect에서
  // 배차 권한이 있으면 'dispatch'(기존 동작 유지)로, 없으면 'meetingMinutes'로 한 번만 확정한다.
  const [activeTool, setActiveTool] = useState<ToolKey>('meetingMinutes');
  const toolInitializedRef = useRef(false);
  const [userName, setUserName] = useState('');
  /** 직원 로그인 때 userId에 직원 번호가 남는다 — 사이드바 아래 내 사진 찾기용 */
  const [myMemberId, setMyMemberId] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [permissions, setPermissions] = useState<Permission[]>([]);
  /** 근무조정 관리 권한이 있을 때 보는 달 (관리자 화면과 같은 달력을 쓴다) */
  const [workDate, setWorkDate] = useState(new Date());
  /** 승인·반려 뒤 달력을 다시 그리게 하는 값 */
  const [workRefreshKey, setWorkRefreshKey] = useState(0);
  /* 오른쪽 채팅 레일 — 관리자 화면에만 있던 것을 직원 화면에도 똑같이 둔다.
     어느 탭을 보고 있든 누가 접속해 있는지가 보여야 한다는 이유는 두 화면이 같다. */
  const [railRoomId, setRailRoomId] = useState<number | null>(null);
  const [activeChatRoomId, setActiveChatRoomId] = useState<number | null>(null);
  // 채팅 탭에서 지금 펼쳐 보고 있는 방 — 알림 카드가 이 방의 새 메시지는 띄우지 않는다
  useEffect(() => {
    setViewingChatRoom('tab', activeMainTab === 'chat' ? activeChatRoomId : null);
  }, [activeMainTab, activeChatRoomId]);
  const [chatUnread, setChatUnread] = useState(0);
  const [isClient, setIsClient] = useState(false);
  const toast = useToast();

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (!isClient) return;
    const name = localStorage.getItem('userName') || '직원';
    const company = localStorage.getItem('companyName') || '';
    setUserName(name);
    setCompanyName(company);
    setMyMemberId(localStorage.getItem('userId'));
    // 배차 권한이 있으면 기존처럼 '배차관리'가 먼저 뜨고, 없는 직원만 '회의록'이 먼저 뜬다.
    // 권한을 아직 모르는 시점에 한 번만 정하고, 이후 권한이 새로고침돼도 사용자가 고른 탭을 덮어쓰지 않는다.
    const initTool = (perms: Permission[]) => {
      if (toolInitializedRef.current) return;
      toolInitializedRef.current = true;
      setActiveTool(perms.includes('SCHEDULE_DISPATCH') ? 'dispatch' : 'meetingMinutes');
    };

    try {
      const storedPerms = localStorage.getItem('permissions');
      if (storedPerms) {
        const parsed = JSON.parse(storedPerms) as Permission[];
        setPermissions(parsed);
        initTool(parsed);
      }
    } catch {
      setPermissions([]);
    }

    // 관리자가 변경한 권한을 재로그인 없이 반영하기 위해 서버에서 최신 권한 재조회
    const userId = localStorage.getItem('userId');
    const loginType = localStorage.getItem('loginType');
    if (userId && loginType === 'employee') {
      getMemberPermissions(userId)
        .then((data) => {
          const freshPerms = (data?.permissions || []) as Permission[];
          setPermissions(freshPerms);
          localStorage.setItem('permissions', JSON.stringify(freshPerms));
          // localStorage에 캐시된 권한이 없어 위에서 못 정했을 경우를 대비한 두 번째 기회
          initTool(freshPerms);
        })
        .catch(() => {
          // 조회 실패 시 로그인 시점에 저장된 권한 유지
        });
    }
  }, [isClient]);

  const hasPermission = (perm: Permission) => permissions.includes(perm);
  const hasAnyPermission = (...perms: Permission[]) => perms.some(p => permissions.includes(p));

  const handleLogout = async () => {
    try {
      await apiLogout();
      router.push('/login');
    } catch (error) {
      console.error('로그아웃 오류:', error);
      showAlert({
        type: 'error',
        title: '로그아웃 실패',
        message: '로그아웃 중 오류가 발생했습니다.',
      });
    }
  };

  // 채팅 화면에 내려주는 콜백이라 렌더마다 새로 만들면 안 된다 — 신분이 바뀌면
  // 그쪽 effect가 다시 돌아 방을 통째로 다시 받는다(스크롤이 맨 아래로 튄다).
  const showNotification = useCallback((message: string, type: 'success' | 'error' | 'info') => {
    // Astryx Toast는 'info'|'error' 두 타입만 지원한다 — success/info는 info로 매핑.
    toast({ body: type === 'error' ? withNextStep(message) : message, type: type === 'error' ? 'error' : 'info' });
  }, [toast]);

  /** 같은 방을 다시 지목해도 채팅 화면이 반응하도록 지목할 때마다 올린다 */
  const [railRoomNonce, setRailRoomNonce] = useState(0);
  /** 알림 카드의 '열기' — 알림 종류에 맞는 화면으로 옮긴다 (업무·채팅 창은 그 뒤 패널·말풍선이 연다) */
  const openFromNotification = (target: NotificationTarget, n: MyNotification) => {
    switch (target) {
      case 'work_task':
        // 업무 창은 오른쪽 패널이 연다 — 채팅 탭에서는 패널이 숨어 있으니 대시보드로 돌아간다
        if (activeMainTab === 'chat') setActiveMainTab('dashboard');
        return;
      case 'chat':
        // 채팅 탭에서는 그 화면에서 방을 연다(말풍선은 채팅 탭에 없다). 다른 탭이면 말풍선이 연다
        if (activeMainTab === 'chat' && n.relatedEntityId != null) openChatRoom(n.relatedEntityId);
        return;
      case 'approval': setActiveMainTab('approval'); return;
      case 'approval_settings': setApprovalSubTab('settings'); setActiveMainTab('approval'); return;
      case 'notice': setActiveMainTab('notice'); return;
      case 'vacation': setActiveMainTab('work'); return;
      case 'schedule': setActiveMainTab('schedule'); return;
      default: return;
    }
  };

  const openChatRoom = (roomId: number) => {
    setRailRoomId(roomId);
    setRailRoomNonce((n) => n + 1);
    setActiveMainTab('chat');
  };

  /** 새 메시지 토스트 — 관리자 화면과 같이 '이동' 버튼으로 그 방까지 데려간다 (전엔 알림만 뜨고 갈 곳이 없었다) */

  if (!isClient) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--color-background-card)' }}>
        <Loading size="page" height="100vh" label="화면을 준비하는 중..." />
      </div>
    );
  }

  // 편의기능 탭의 도구 목록 — 권한이 있는 도구만 노출한다.
  const toolItems = ([
    ...(hasPermission('SCHEDULE_DISPATCH') ? [
      { key: 'dispatch' as const, label: '배차관리' },
    ] : []),
    // 회의록은 참석자로 지정된 사람만 서버가 걸러 보여주므로 권한 게이팅 없이 항상 노출한다.
    { key: 'meetingMinutes' as const, label: '회의록' },
    // AI 글쓰기 — 사진을 찍는 사람이 선생님이라 직원에게도 열어야 의미가 있는 기능이다.
    // 대응하는 세부 권한이 없고 남의 데이터를 건드리지도 않으므로 회의록과 같이 권한 게이팅 없이 낸다.
    { key: 'aipost' as const, label: 'AI 글쓰기' },
  ] as { key: ToolKey; label: string }[]);

  // 관리자 화면과 같은 순서: 커뮤니티를 맨 위에 두고 그 아래가 기관 업무 메뉴다.
  const TABS = ([
    { key: 'plaza', label: '커뮤니티', icon: IconUsersGroup },
    { key: 'dashboard', label: '대시보드', icon: IconLayoutDashboard },
    { key: 'notice', label: '공지사항', icon: IconBell },
    { key: 'chat', label: '채팅', icon: IconMessageDots },
    { key: 'schedule', label: '일정', icon: IconCalendar },
    { key: 'approval', label: '전자결재', icon: IconFileText },
    { key: 'work', label: '근무조정', icon: IconCalendarStats },
    // 고충·건의함 — 직원 본인이 제출하는 화면이라 관리자 화면과 달리 권한 검사 없이 항상 연다
    { key: 'voice', label: '고충·건의함', icon: IconMailbox },
    // 자료실 — 관리자 화면과 동일하게 열람은 누구나, 업로드·삭제만 별도 권한(canManage)으로 가린다.
    // 전용 권한이 없어 기본적으로 모두에게 연다.
    { key: 'library', label: '자료실', icon: IconFolder },
    // 권한이 있는 경우에만 회원관리 탭 표시
    ...(hasAnyPermission('MEMBER_VIEW', 'MEMBER_MANAGE') ? [
      { key: 'members', label: '회원관리', icon: IconUsers },
    ] : []),
    // 편의기능 — 부가 도구를 모으는 자리. 도구가 하나도 없으면 탭 자체를 숨긴다.
    ...(toolItems.length > 0 ? [
      { key: 'tools', label: '편의기능', icon: IconApps },
    ] : []),
  ] as { key: string; label: string; icon: IconType }[]);

  return (
    <>
      <AlertContainer />
      <a className="carev-skip" href="#main-content">본문으로 건너뛰기</a>
      <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--color-background-muted)' }}>
        {/* 사이드바 (데스크탑) */}
        <aside className="carev-emp-sidebar" style={{ flexDirection: 'column', width: 224, background: 'var(--color-background-card)', borderRight: '1px solid var(--color-border)', position: 'fixed', top: 0, bottom: 0, left: 0, zIndex: 30 }}>
          {/* 로고 */}
          <div className="carev-header-band" style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-3)', padding: '0 var(--spacing-6)', height: 'var(--carev-header-height)', background: 'var(--color-header-background)', borderBottom: '1px solid var(--color-header-border)', flexShrink: 0 }}>
            <Image src="/images/carev-favicon.png" alt="케어브이" width={32} height={32} style={{ borderRadius: 'var(--radius-inner)' }} />
            <div>
              <Text as="p" type="body" weight="bold" color="primary">케어브이</Text>
              {companyName && <Text as="p" type="supporting" color="secondary" maxLines={1} style={{ color: 'var(--color-header-text-secondary)' }}>{companyName}</Text>}
            </div>
          </div>

          {/* 네비게이션 */}
          <nav ref={setSideNavEl} className="carev-edgefade-y" style={{ flex: 1, overflowY: 'auto', padding: 'var(--spacing-4) var(--spacing-3)', display: 'flex', flexDirection: 'column', gap: 'var(--spacing-1)' }}>
            <Text as="p" type="supporting" weight="semibold" color="secondary">메뉴</Text>
            {TABS.map((tab) => (
              <div key={tab.key}>
                <Button
                  label={tab.label}
                  variant={activeMainTab === tab.key ? 'secondary' : 'ghost'}
                  size="md"
                  onClick={() => setActiveMainTab(tab.key as MainTab)}
                  icon={<Icon icon={tab.icon} size="sm" color={activeMainTab === tab.key ? 'accent' : 'primary'} />}
                  endContent={tab.key === 'chat' && chatUnread > 0 ? <PopBadge label={chatUnread > 99 ? '99+' : String(chatUnread)} /> : undefined}
                  style={{ width: '100%', justifyContent: 'flex-start' }}
                />
              </div>
            ))}
          </nav>

          {/* 사이드바 하단 */}
          <div className="carev-sidebar-foot" style={{ background: 'var(--color-sidebar-foot-background)', padding: 'var(--spacing-3) 0', display: 'flex', flexDirection: 'column', gap: 'var(--spacing-1)', flexShrink: 0 }}>
            <ExternalLinksNav />
            <div style={{ padding: 'var(--spacing-2) var(--spacing-3)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-2)' }}>
                {/* 내 사진(2026-11-18) — 예전엔 사람 모양 아이콘. 사진이 없으면 이름 첫 글자 */}
                <span style={{ display: 'flex', flexShrink: 0, borderRadius: 'var(--radius-full)', background: 'var(--color-background-card)' }}><MemberAvatar name={userName || '직원'} id={myMemberId} size={32} /></span>
                <div style={{ minWidth: 0 }}>
                  <Text as="p" type="supporting" weight="medium" color="primary" maxLines={1}>{userName}</Text>
                  <Text as="p" type="supporting" color="secondary">직원</Text>
                </div>
              </div>
            </div>
            <Button
              label="로그아웃"
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              icon={<Icon icon={IconLogout} size="sm" color="secondary" />}
              style={{ width: '100%', justifyContent: 'flex-start' }}
            />
          </div>
        </aside>

        {/* 모바일 헤더 (lg 미만) */}
        <header className="carev-emp-mobile-header carev-header-band" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 30, background: 'var(--color-header-background)', borderBottom: '1px solid var(--color-header-border)', boxShadow: 'var(--shadow-low)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 var(--spacing-4)', height: 52 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-2)' }}>
              <Image src="/images/carev-favicon.png" alt="케어브이" width={26} height={26} style={{ borderRadius: 'var(--radius-inner)' }} />
              <div>
                <Text as="span" type="body" weight="bold" color="primary">케어브이</Text>
                {companyName && <Text as="p" type="supporting" color="secondary" maxLines={1} style={{ color: 'var(--color-header-text-secondary)' }}>{companyName}</Text>}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-2)' }}>
              <IconButton
                label="로그아웃"
                variant="ghost"
                size="sm"
                tooltip="로그아웃"
                onClick={handleLogout}
                icon={<Icon icon={IconLogout} size="sm" color="secondary" />}
              />
            </div>
          </div>
          <div className="carev-tabfade">
          <nav ref={setMobileNavEl} className="scrollbar-hide carev-edgefade-x" style={{ display: 'flex', overflowX: 'auto', padding: '0 var(--spacing-2)', marginBottom: -1 }}>
            {TABS.map((tab) => (
              <span key={tab.key} data-tab-active={activeMainTab === tab.key} style={{ display: 'inline-flex', flexShrink: 0 }}>
                <Button
                  label={tab.label}
                  variant={activeMainTab === tab.key ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveMainTab(tab.key as MainTab)}
                  // 휴대폰에서는 둥근 채팅 단추를 숨기므로 안 읽은 수는 상단 탭이 알린다
                  endContent={tab.key === 'chat' && chatUnread > 0 ? <PopBadge label={chatUnread > 99 ? '99+' : String(chatUnread)} /> : undefined}
                  style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                />
              </span>
            ))}
          </nav>
          </div>
        </header>

        {/* 메인 콘텐츠 영역 */}
        <div className="carev-emp-content" style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100dvh', minHeight: 0 }}>
          {/* 공지사항 롤링 배너 */}
          <div className="carev-emp-rolling">
            {/* 폰 폭에서는 대시보드 탭에서만 보인다 */}
            <div className={activeMainTab === 'dashboard' ? undefined : 'carev-hide-phone'}>
              <NoticeRollingBanner
                onNoticeClick={() => setActiveMainTab('notice')}
                autoScrollInterval={5000}
                maxNotices={5}
              />
            </div>
          </div>

          {/* 메인 콘텐츠 */}
          <div className="carev-emp-body">
          <main id="main-content" tabIndex={-1} className="carev-shell-main" style={{ flexGrow: 1, minWidth: 0, minHeight: 0, overflowY: 'auto', width: '100%', padding: 'var(--spacing-4) var(--spacing-3)', display: 'flex', flexDirection: 'column' }}>
            {/* 탭별 콘텐츠 — 탭 키로 래퍼가 다시 마운트될 때 .carev-enter(globals.css 반응 C)가
                200ms 동안 6px 아래에서 떠오르며 나타난다. 나가는 쪽은 움직이지 않는다(기다리게 하지 않는다). */}
            <>
              {activeMainTab === 'dashboard' ? (
                <div
                  key="dashboard"
                  className="carev-enter"
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                >
                  <AdminDashboard onTabChange={(tab) => setActiveMainTab(tab as MainTab)} isAdmin={false}
                    // 근무조정 관리 권한이 있으면 근무조정 탭이 관리자 달력이라 휴무 신청 창이 없다 — 단추를 빼 둔다
                    quickActions={hasPermission('WORK_MANAGE') ? ['approval'] : ['vacation', 'approval']}
                    onQuickAction={(action) => {
                      setPendingOpen(action);
                      if (action === 'vacation') setActiveMainTab('work');
                      else { setApprovalSubTab('submit'); setActiveMainTab('approval'); }
                    }}
                    onOpenSchedule={({ id, startDate }) => {
                    const d = new Date(`${startDate.slice(0, 10)}T00:00:00`);
                    setScheduleFocusMonth(Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), 1));
                    setScheduleFocusId(id);
                    setActiveMainTab('schedule');
                  }} />
                </div>
              ) : activeMainTab === 'notice' ? (
                <div
                  key="notice"
                  className="carev-enter"
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                >
                  {/* 직원은 NOTICE_MANAGE 권한 보유 여부가 공지 관리 권한이다 */}
                  <NoticeManagement canManage={hasPermission('NOTICE_MANAGE')} />
                </div>
              ) : activeMainTab === 'chat' ? (
                <div
                  key="chat"
                  className="carev-enter"
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                >
                  {/* ChatManagement의 isAdmin prop은 실제로는 "채팅방 생성·삭제 권한"이다. 전용 채팅 권한이 없어
                      공지 관리 권한(NOTICE_MANAGE)을 대신 기준으로 쓰고 있다 — 기존 동작 유지, 이 컴포넌트는 다른
                      작업자가 수정 중이라 손대지 않는다. */}
                  <ChatManagement onNotification={showNotification} isAdmin={hasPermission('NOTICE_MANAGE')} initialRoomId={railRoomId} initialRoomNonce={railRoomNonce} onUnreadChange={setChatUnread} onActiveRoomChange={setActiveChatRoomId} />
                </div>
              ) : activeMainTab === 'schedule' ? (
                <div
                  key="schedule"
                  className="carev-enter"
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                >
                  <ScheduleCalendar isAdmin={hasPermission('SCHEDULE_MANAGE')} mode="schedule" initialMonth={scheduleFocusMonth} initialScheduleId={scheduleFocusId} onInitialScheduleOpened={() => setScheduleFocusId(null)} onNotification={showNotification} />
                </div>
              ) : activeMainTab === 'tools' ? (
                <div
                  key={`tools-${activeTool}`}
                  className="carev-enter"
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                >
                  {/* 도구가 둘 이상이 되면 전환 바를 띄운다 */}
                  {toolItems.length > 1 && (
                    <div style={{ display: 'flex', gap: 'var(--spacing-2)', marginBottom: 'var(--spacing-4)' }}>
                      {toolItems.map((tool) => (
                        <Button
                          key={tool.key}
                          label={tool.label}
                          variant={activeTool === tool.key ? 'secondary' : 'ghost'}
                          size="sm"
                          onClick={() => setActiveTool(tool.key)}
                        />
                      ))}
                    </div>
                  )}
                  {/* 새 편의기능은 여기에 분기를 추가한다 */}
                  {activeTool === 'dispatch' && hasPermission('SCHEDULE_DISPATCH') && (
                    <DispatchManagement onNotification={showNotification} />
                  )}
                  {activeTool === 'meetingMinutes' && (
                    <EmployeeMeetingMinutes onNotification={showNotification} />
                  )}
                  {activeTool === 'aipost' && (
                    <AiPostWriter companyName={companyName} onNotification={showNotification} />
                  )}
                </div>
              ) : activeMainTab === 'approval' ? (
                <div
                  key="approval"
                  className="carev-enter"
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                >
                  {/*
                    서브탭은 항상 보인다.
                    결재 권한이 없는 직원도 열람 대상으로 지정된 문서(회의록 등)를 봐야 하므로
                    같은 목록 화면을 '문서함'이라는 이름으로 열어준다 — 목록에 무엇이 담기는지는
                    서버가 열람 권한으로 거른다.
                  */}
                  <div style={{ display: 'flex', gap: 'var(--spacing-2)', marginBottom: 'var(--spacing-4)' }}>
                    <Button
                      label="결재 신청"
                      variant={approvalSubTab === 'submit' ? 'secondary' : 'ghost'}
                      size="sm"
                      onClick={() => setApprovalSubTab('submit')}
                    />
                    <Button
                      label={hasPermission('APPROVAL_MANAGE') ? '결재 관리' : '문서함'}
                      variant={approvalSubTab === 'management' ? 'secondary' : 'ghost'}
                      size="sm"
                      onClick={() => setApprovalSubTab('management')}
                    />
                    {hasPermission('APPROVAL_TEMPLATE') && (
                      <Button
                        label="양식 관리"
                        variant={approvalSubTab === 'templates' ? 'secondary' : 'ghost'}
                        size="sm"
                        onClick={() => setApprovalSubTab('templates')}
                      />
                    )}
                    <Button
                      label="결재 설정"
                      variant={approvalSubTab === 'settings' ? 'secondary' : 'ghost'}
                      size="sm"
                      onClick={() => setApprovalSubTab('settings')}
                    />
                  </div>
                  {approvalSubTab === 'submit' ? (
                    <EmployeeApproval
                      autoOpenNew={pendingOpen === 'approval'}
                      onAutoOpened={() => setPendingOpen(null)}
                    />
                  ) : approvalSubTab === 'management' ? (
                    <ApprovalManagement canManage={hasPermission('APPROVAL_MANAGE')} />
                  ) : approvalSubTab === 'templates' ? (
                    // 이 서브탭 버튼 자체가 APPROVAL_TEMPLATE 권한으로 가려져 있어 항상 true지만, 의도를 명시적으로 남긴다
                    <ApprovalTemplateManager canManage={hasPermission('APPROVAL_TEMPLATE')} />
                  ) : approvalSubTab === 'settings' ? (
                    <ApprovalSettingsPanel isAdmin={false} />
                  ) : null}
                </div>
              ) : activeMainTab === 'plaza' ? (
                <div
                  key="plaza"
                  className="carev-enter"
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                >
                  <PlazaManagement />
                </div>
              ) : activeMainTab === 'voice' ? (
                <div
                  key="voice"
                  className="carev-enter"
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                >
                  <VoiceBoxEmployee />
                </div>
              ) : activeMainTab === 'work' ? (
                <div
                  key="work"
                  className="carev-enter"
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                >
                  {/* 다른 탭은 본문 맨 위에 제목이 있는데 이 탭만 없었다 — 관리자 근무조정과 같은 자리 */}
                  <div style={{ marginBottom: 'var(--spacing-3)', flexShrink: 0 }}>
                    <PageHeader
                      title="근무조정"
                      description={hasPermission('WORK_MANAGE')
                        ? '휴무 신청을 확인하고 근무표를 조정합니다'
                        : '휴무를 신청하고 달력에서 휴무 현황을 확인합니다'}
                    />
                  </div>
                  {/* 근무조정 관리 권한(WORK_MANAGE)을 받은 직원은 관리자와 같은 달력을 보고
                      승인까지 한다. 권한을 켜 줘도 승인할 자리가 없어 "관리자랑 근무 조정
                      승인하는 기능을 쓸 수 없다"는 제보가 있었다. */}
                  {hasPermission('WORK_MANAGE') ? (
                      <div className="carev-admin-work-layout">
                          <div className="carev-admin-work-calendar">
                              <VacationCalendar
                                  // 승인·반려 뒤 달력을 다시 그린다
                                  key={workRefreshKey}
                                  currentDate={workDate}
                                  setCurrentDate={setWorkDate}
                                  isAdmin
                              />
                          </div>
                          <div className="carev-admin-work-side">
                              <PendingVacationApprovals
                                  currentDate={workDate}
                                  onChanged={() => setWorkRefreshKey(k => k + 1)}
                                  onNotification={showNotification}
                              />
                          </div>
                      </div>
                  ) : (
                      <EmployeeCalendar
                        autoOpenRequest={pendingOpen === 'vacation'}
                        onAutoOpened={() => setPendingOpen(null)}
                      />
                  )}
                </div>
              ) : activeMainTab === 'library' ? (
                <div
                  key="library"
                  className="carev-enter"
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                >
                  {/* 전용 권한이 없어 열람은 모두 열고, 업로드·삭제만 canManage=false로 막는다(관리자만 자료 관리) */}
                  <CompanyLibrary canManage={false} onNotification={showNotification} />
                </div>
              ) : activeMainTab === 'members' ? (
                <div
                  key="members"
                  className="carev-enter"
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                >
                  <UserManagement
                    onNotification={showNotification}
                    canManage={hasPermission('MEMBER_MANAGE')}
                  />
                </div>
              ) : null}
            </>
          </main>

          {/* 채팅 탭에서는 패널을 그리지 않는다 — 다만 언마운트는 하지 않는다. 안 읽은 수 폴링이
              사이드바 채팅 배지와 채팅 탭 안의 '다른 방' 새 메시지 알림에 계속 필요하다.
              다른 탭의 새 메시지는 오른쪽 아래 말풍선(FloatingChat)이 직접 알린다. */}
          <ChatRail
            hidden={activeMainTab === 'chat'}
            currentRoomId={activeMainTab === 'chat' ? activeChatRoomId : null}
            onUnreadChange={setChatUnread}
            // 다른 방에 새 메시지가 오면 알림 카드가 바로 다시 받는다(검은 토스트 대신)
      onNewMessage={() => requestNotificationsRefresh()}
          />
          </div>

          {/* 대화는 오른쪽 아래 말풍선에서 — 채팅 탭에서는 화면 안에 같은 대화가 있어 띄우지 않는다 */}
          {activeMainTab !== 'chat' && <FloatingChat />}

          {/* 확인할 때까지 떠 있는 알림 — 오른쪽 위 */}
          <NotificationPopups targets={EMPLOYEE_NOTIFICATION_TARGETS} onOpen={openFromNotification} />

        </div>

        {/* 오늘 담당 일정을 아직 체크하지 않았으면 우측 아래에 알림 */}
        <TodayTaskReminder onOpenSchedule={() => setActiveMainTab('schedule')} />
      </div>
    </>
  );
}

/** 메뉴 숫자 배지 — 숫자 자체가 단서라 튀는 움직임은 두지 않는다. */
function PopBadge({ label }: { label: string }) {
  return (
    <span className='carev-badge-pop'>
      <Badge variant='error' label={label} />
    </span>
  );
}

/** 동작 줄이기를 켠 사람에게는 스크롤도 부드럽게 하지 않는다 */
function scrollBehavior(): ScrollBehavior {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

/** 스크롤 영역이 그쪽으로 더 밀릴 때만 data-fade-start / data-fade-end 를 붙인다(globals가 아닌 styles/shell.css 의 페이드가 읽는다).
  DOM 속성만 만지므로 다시 그리지 않는다. 안쪽 목록이 바뀌어도(하위 메뉴 펼침) 다시 잰다. */
function useEdgeFade(el: HTMLElement | null, axis: 'x' | 'y') {
  useEffect(() => {
    if (!el) return;
    const update = () => {
      const pos = axis === 'x' ? el.scrollLeft : el.scrollTop;
      const size = axis === 'x' ? el.scrollWidth : el.scrollHeight;
      const view = axis === 'x' ? el.clientWidth : el.clientHeight;
      el.toggleAttribute('data-fade-start', pos > 1);
      el.toggleAttribute('data-fade-end', pos + view < size - 1);
    };
    const timers: ReturnType<typeof setTimeout>[] = [];
    const settle = () => {
      update();
      // 높이가 움직이는 동안과 끝난 뒤에 한 번씩 더
      timers.push(setTimeout(update, 200), setTimeout(update, 450));
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const mo = new MutationObserver(settle);
    mo.observe(el, { childList: true, subtree: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      ro.disconnect();
      mo.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [el, axis]);
}
