'use client';

import MemberAvatar, { MemberName } from '@/components/MemberAvatar';
import { compareScheduleTime, scheduleWhenText } from '@/components/ScheduleDetailParts';
import { useState, useEffect, useMemo, useRef, useCallback, type CSSProperties, type ReactNode } from 'react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, startOfWeek, endOfWeek, isSameMonth, isToday, addMonths, subMonths } from 'date-fns';
import { ko } from 'date-fns/locale';
import { motion } from 'framer-motion';
import '@/styles/staff.css';
import { Text } from '@astryxdesign/core/Text';
import { ClickableRow } from '@/components/ClickableRow';
import DashboardClock from '@/components/DashboardClock';
import { Card } from '@astryxdesign/core/Card';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Icon } from '@astryxdesign/core/Icon';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import DashboardSkeleton from './DashboardSkeleton';
import { CalendarCellBars } from './CalendarLoading';
import { CountUp } from './CountUp';
import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { VStack, HStack, StackItem } from '@astryxdesign/core/Stack';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { Popover } from '@astryxdesign/core/Popover';
import ScheduleFilterPanel from '@/components/ScheduleFilterPanel';
import { matchesScheduleFilter, scheduleFilterButtonLabel, type FilterableSchedule } from '@/lib/scheduleFilter';
import {
  IconUsers,
  IconCalendar,
  IconBell,
  IconCircleCheck,
  IconMoon,
  IconHome,
  IconBan,
  IconSpeakerphone,
  IconFileText,
  IconClock,
  IconMapPin,
  IconAlignLeft,
  IconChevronRight,
  IconX,
  IconCircleCheckFilled,
  IconChecklist,
  IconUserCheck,
  IconNews,
  IconPencil,
  IconTrash,
  IconPlus,
  IconChevronsDown,
  IconChevronsUp,
  IconCalendarPlus,
  IconFilePlus,
  type TablerIcon,
} from '@tabler/icons-react';
import {
  getAllMembers,
  getAllVacationRequests,
  getApprovalRequests,
  getNotices,
  getPendingJoinRequests,
  getSchedules,
  getVacationCalendar,
  getCompanyElderCount,
  getEmployeeAttendanceSummary,
  getElderAttendanceSummary,
  updateScheduleCompletion,
  getMyScheduleTasks,
  updateScheduleTaskCompletion,
  getScheduleTasks,
  createScheduleTask,
  updateScheduleTask,
  deleteScheduleTask, getScheduleLabels, getScheduleCategorySettings } from '@/lib/apiService';
import { getScheduleColor, getScheduleTextColor, withAlpha, SCHEDULE_CATEGORIES, ScheduleCategorySetting, DEFAULT_CATEGORY_SETTINGS } from '@/types/schedule';
import { useConfirm } from '@/components/ConfirmDialog';
import ScheduleCreateDialog from '@/components/ScheduleCreateDialog';
import { buildWeekBarLayouts, WEEK_GRID_COLUMNS } from '@/lib/scheduleBars';
import {
  buildBarSegments,
  loadCalendarPane,
  saveCalendarPane,
  schedulePaneFraction,
  showsSchedules,
  showsVacations,
  vacationPaneFraction,
  CALENDAR_PANE_OPTIONS,
  type CalendarPane,
} from '@/lib/calendarPanes';
import { fetchMonthVacations, vacationKindBadgeStyle, type VacationPerson } from '@/lib/monthVacations';
import CalendarVacationPane from '@/components/CalendarVacationPane';
import type { ScheduleTask } from '@/types/schedule';
import { loadNews, getNewsCategoryMeta, type NewsItem } from '@/components/plaza/newsMock';
import { dedupeNews } from '@/components/plaza/newsDedup';
import { orderDashboardNotices } from '@/lib/dashboardNotices';
import { fetchOfficialNotices, type ApiOfficialNotice } from '@/components/plaza/plazaApi';
import { duration } from '@/theme/motion';
import { getDailyGreeting } from '@/lib/dailyGreeting';
import { buildMemberRoleLookup, getRoleDisplayName } from '@/lib/roleUtils';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Selector } from '@astryxdesign/core/Selector';
import { subheaderStyle } from './subheaderStyle';
import { formatListDate, formatListDateTime, formatAgoOrDate } from '@/lib/formatDate';

interface AdminDashboardProps {
  onTabChange: (tab: string) => void;
  isAdmin?: boolean;
  /** 일정을 누르면 월간일정 탭으로 넘어가 그 일정을 바로 연다. 없으면 대시보드 안에서 상세를 띄운다. */
  onOpenSchedule?: (target: { id: string; startDate: string }) => void;
  /** 직원 화면 맨 위 바로가기('휴무 신청'·'결재 올리기') — 직원(isAdmin=false)일 때만 그린다. 보여 줄 단추를 고른다 */
  quickActions?: Array<'vacation' | 'approval'>;
  onQuickAction?: (action: 'vacation' | 'approval') => void;
}

interface VacationItem {
  id: string;
  status: string;
  userName?: string;
  memberName?: string;
  name?: string;
  vacationType?: string;
  duration?: string;
  date?: string;
  startDate?: string;
}

interface NoticeItem {
  id: string;
  title: string;
  content?: string;
  priority?: string;
  /** 상단 고정 — 대시보드 공지 칸에서 케어브이 [운영] 글보다 앞에 놓는다 */
  isPinned?: boolean;
  status?: string;
  createdAt?: string;
  authorName?: string;
  /** 직원 번호 또는 시설장 이메일 — 작성자 사진 찾기용 */
  authorId?: string;
  viewCount?: number;
}

interface ApprovalItem {
  id: string;
  status?: string;
  title?: string;
  templateName?: string;
  requesterName?: string;
  requesterId?: string;
  createdAt?: string;
}

/**
 * 대시보드 달력에서 여러 날 일정을 잇는 바의 크기.
 * 월간일정 탭보다 셀이 낮아 바를 얇게 잡고 줄 수도 3줄로 제한한다.
 */
const DASH_BAR_HEIGHT = 15;
const DASH_BAR_GAP = 2;
const DASH_BAR_AREA_TOP = 30; // 셀 패딩 + 날짜 숫자 높이
const DASH_BAR_EDGE_INSET = 2;
/** 측정 전(첫 렌더)에 가정하는 행 높이. 데스크톱 5주 달의 기본 밀도다. */
const DASH_CELL_DEFAULT_HEIGHT = 92;
/**
 * 행이 이보다 낮아지면 더 줄이지 않고 안전판 스크롤로 넘긴다.
 * (날짜 숫자 30 + 바 두 줄 15+2+15가 겨우 서는 높이 — 아래 줄 수 최소 2와 짝이다)
 */
const DASH_CELL_FLOOR = 64;
/**
 * 펼침 모드에서 행 높이를 미리 계산할 때 쓰는 휴무자 한 줄 높이.
 * CalendarVacationPane의 한 줄 + 줄 간격(gap 1)을 실측한 근사치다 — 이 값이
 * 실제보다 작으면 펼쳤는데도 아래쪽 이름이 칸 밖으로 잘린다.
 */
const DASH_VACATION_ROW_HEIGHT = 17;
/**
 * 달력은 패널이 주는 높이를 주 수만큼 균등하게 나눠 갖는다. 5주 달에 맞던 고정
 * 높이를 6주 달(예: 2026-08)에 그대로 쓰면 마지막 줄이 잘리므로, 실제 행 높이를
 * 재서 그 높이에 들어가는 만큼만 일정 바·휴무자 줄 수를 편성한다.
 *
 * 줄 수는 2 밑으로 줄이지 않는다 — 1줄이 되면 "보호자 상담 주간" 같은 여러 날
 * 바가 그 줄을 독점해, 같은 주의 단일 일정(소방 안전 교육 등)이 "+1개"로만 접혀
 * 그날 무슨 일정이 있는지 달력에서 보이지 않게 된다. 그만큼 필요한 최소 높이는
 * DASH_CELL_FLOOR가 보장한다.
 */
const dashBarLanesForRow = (rowHeight: number) => (rowHeight >= 88 ? 3 : 2);
const dashVacationRowsForRow = (rowHeight: number) => (rowHeight >= 84 ? 3 : rowHeight >= 66 ? 2 : 1);

/* 달력 격자선. 월간일정 탭과 같은 굵기·색으로 맞춘다. */
const GRID_LINE = '1px solid var(--color-border-emphasized)';

interface ScheduleItem {
  id: string;
  title: string;
  category?: string;
  /** 커스텀 일정 구분(라벨) — 있으면 카테고리 대신 이 이름을 보여준다 */
  label?: { id?: string | number; name?: string; color?: string } | null;
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  isAllDay?: boolean;
  description?: string;
  content?: string;
  location?: string;
  color?: string;
  isCompleted?: boolean;
  completedByName?: string;
  authorId?: string;
  authorName?: string;
  managerId?: number | null;
  managerName?: string | null;
  /** 담당자 종류. "MEMBER"(직원) | "ADMIN"(관리자) */
  managerType?: string | null;
  /** 일정에 등록된 할 일 수 / 그중 완료된 수 */
  taskTotal?: number;
  taskCompleted?: number;
  /** 할 일 — 일정 필터의 담당자 묶음이 할 일 담당자까지 본다 */
  tasks?: { assigneeMemberId?: number | null; assigneeName?: string | null }[];
  /** userId — 참석 직원 번호(사진 찾기용) */
  participants?: { id: number; userId?: string; memberName: string; userName?: string; status?: string }[];
}

interface VacationCalendarItem {
  id: string;
  /** 휴무 신청자 — 대개 직원 번호(사진 찾기용) */
  userId?: string;
  userName?: string;
  memberName?: string;
  name?: string;
  status?: string;
  vacationType?: string;
  duration?: string;
}

interface MemberItem {
  id?: number;
  name?: string;
  status?: string;
  position?: string;
  role?: string;
}

/**
 * 상단 요약 카드(공지사항·전자결재·요양 소식)에 보여줄 줄 수.
 * 대시보드 첫 화면이 스크롤 없이 들어오도록 두 줄로 끊고, 남는 높이는 월간일정에 넘긴다.
 * 나머지는 각 카드의 "전체보기"로 넘어가서 본다.
 */
const PANEL_ROW_LIMIT = 2;

// 아이콘 칩 배경 제거(투명) — 아이콘은 중립 단색으로 통일(너무 튀지 않게)
const iconBox = (_background: string, size = 32, _radius = 8): CSSProperties => ({
  width: size,
  height: size,
  background: 'transparent',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  color: 'var(--color-icon-secondary)',
});

export default function AdminDashboard({ onTabChange, isAdmin = true, onOpenSchedule, quickActions, onQuickAction }: AdminDashboardProps) {
  const { confirm, ConfirmContainer } = useConfirm();
  const [isLoading, setIsLoading] = useState(true);
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [vacationRequests, setVacationRequests] = useState<VacationItem[]>([]);
  const [approvalRequests, setApprovalRequests] = useState<ApprovalItem[]>([]);
  const [pendingJoinRequests, setPendingJoinRequests] = useState<unknown[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  // 접속 시 오늘 일정 알림 (하루 1회)
  const [showTodayScheduleAlert, setShowTodayScheduleAlert] = useState(false);
  const [vacationCalendar, setVacationCalendar] = useState<VacationCalendarItem[]>([]);
  const [todayVacationCount, setTodayVacationCount] = useState(0);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [monthlySchedules, setMonthlySchedules] = useState<ScheduleItem[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  /** 대시보드에서 바로 여는 일정 등록 다이얼로그 */
  const [showCreateSchedule, setShowCreateSchedule] = useState(false);
  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleItem | null>(null);
  /** 일정 클릭 — 월간일정으로 바로 넘어가 그 일정을 연다 (현장 요청). 연결이 없는 화면에선 여기서 상세를 띄운다. */
  const openSchedule = (schedule: ScheduleItem) => {
    if (onOpenSchedule && schedule.startDate) {
      onOpenSchedule({ id: String(schedule.id), startDate: schedule.startDate });
      return;
    }
    setSelectedSchedule(schedule);
  };
  const [showDaySchedules, setShowDaySchedules] = useState(false);
  // 일정 상세 모달의 할 일 관리 (월간일정 탭과 동일한 UX)
  const [detailTasks, setDetailTasks] = useState<ScheduleTask[] | null>(null);
  const [newTaskContent, setNewTaskContent] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskForm, setEditTaskForm] = useState({ content: '', assigneeMemberId: '' });
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [elderCount, setElderCount] = useState(0);
  const [employeeAttendance, setEmployeeAttendance] = useState<{
    total: number; present: number; absent: number; vacation: number; vacationNames: string[];
  }>({ total: 0, present: 0, absent: 0, vacation: 0, vacationNames: [] });
  const [elderAttendance, setElderAttendance] = useState({ total: 0, present: 0, absent: 0, personalPickup: 0, personalDropoff: 0 });
  const [currentUserEmail, setCurrentUserEmail] = useState('');
  const [currentMemberId, setCurrentMemberId] = useState<number | null>(null);
  // 관리자 로그인의 app_user.id — '나'에서 관리자 담당(ADMIN) 일정을 알아보는 데만 쓴다
  const [currentAdminId, setCurrentAdminId] = useState<number | null>(null);
  const [togglingScheduleId, setTogglingScheduleId] = useState<string | null>(null);
  const [myTasks, setMyTasks] = useState<ScheduleTask[]>([]);
  const [taskBusyId, setTaskBusyId] = useState<string | null>(null);
  // null = 아직 불러오는 중 (빈 배열이면 불러오지 못했거나 소식이 없음)
  const [newsItems, setNewsItems] = useState<NewsItem[] | null>(null);
  // 기관 커스텀 일정 구분 — 범례에 색 점으로 함께 보여준다
  const [customCategories, setCustomCategories] = useState<{ id: string; name: string; color: string }[]>([]);
  // 기본 구분의 기관별 상태 (이름·색 변경, 숨김) — 범례·구분명 표시에 반영
  const [baseCategories, setBaseCategories] = useState<ScheduleCategorySetting[]>(DEFAULT_CATEGORY_SETTINGS);
  useEffect(() => {
    getScheduleLabels()
      .then((data) => {
        const list = Array.isArray(data) ? data : (data?.labels || data?.content || data?.data || []);
        setCustomCategories((list as { id: string | number; name: string; color?: string }[]).map((l) => ({ id: String(l.id), name: l.name, color: l.color || 'var(--color-background-muted)' })));
      })
      .catch(() => setCustomCategories([]));
    getScheduleCategorySettings()
      .then((data) => {
        if (Array.isArray(data?.categories) && data.categories.length > 0) {
          setBaseCategories(data.categories as ScheduleCategorySetting[]);
        }
      })
      .catch(() => {
        // 설정을 못 불러와도 enum 기본값으로 계속 동작한다
      });
  }, []);

  // 달력이 보고 있는 달 (월간일정 탭처럼 앞뒤로 넘길 수 있다)
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => startOfMonth(new Date()));
  const [isMonthLoading, setIsMonthLoading] = useState(false);
  // 일정 필터: 빈 배열이면 전체 표시. 값 규칙(담당자·일정 구분)은 lib/scheduleFilter.
  // 월간일정 탭(ScheduleCalendar)과 같은 규칙 — 기관별로 localStorage에 저장한다.
  const [scheduleFilterValues, setScheduleFilterValues] = useState<string[]>([]);
  const [isScheduleFilterOpen, setIsScheduleFilterOpen] = useState(false);
  const scheduleFilterStorageKey = () => {
    if (typeof window === 'undefined') return null;
    const companyId = localStorage.getItem('companyId');
    return companyId ? `carev.scheduleFilter.${companyId}` : null;
  };
  useEffect(() => {
    const key = scheduleFilterStorageKey();
    if (!key) return;
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setScheduleFilterValues(parsed);
      }
    } catch {
      // 저장값이 깨져 있으면 무시하고 전체 보기로 시작한다
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const updateScheduleFilterValues = (values: string[]) => {
    setScheduleFilterValues(values);
    const key = scheduleFilterStorageKey();
    if (key) {
      try {
        localStorage.setItem(key, JSON.stringify(values));
      } catch {
        // 저장 실패는 무시 — 필터는 이번 세션에서만 유지된다
      }
    }
  };
  // 달력 칸을 일정/휴무자로 어떻게 나눠 볼지 (월간일정 탭과 선택을 공유한다)
  const [pane, setPane] = useState<CalendarPane>('both');
  // 칸이 낮아 "+N개"·"+N"으로 접힌 것들을 한 번에 다 펼쳐 보는 모드.
  // 켜면 행이 내용만큼 자라고, 패널 높이를 넘는 만큼은 주 영역이 스크롤한다.
  const [isCalExpanded, setIsCalExpanded] = useState(false);
  const [monthVacations, setMonthVacations] = useState<Map<string, VacationPerson[]>>(new Map());
  // 케어브이 시스템 공지 — 광장에 [운영]으로 올린 글을 기관 공지 위에 함께 보여준다
  const [officialNotices, setOfficialNotices] = useState<ApiOfficialNotice[]>([]);

  // 공지 칸 줄 순서 — 기관 고정·긴급 → [운영] 1개(14일 안) → 나머지 기관 공지 (lib/dashboardNotices)
  const dashboardNoticeRows = useMemo(
    () => orderDashboardNotices(notices, officialNotices, PANEL_ROW_LIMIT),
    [notices, officialNotices],
  );

  useEffect(() => {
    let cancelled = false;
    fetchOfficialNotices(3).then((items) => {
      if (!cancelled) setOfficialNotices(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadNews().then((items) => {
      if (!cancelled) setNewsItems(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setCurrentUserEmail(localStorage.getItem('userEmail') || '');
      // userId는 직원 로그인이면 members.id, 관리자 로그인이면 app_user.id다. 두 번호는 겹칠 수 있어
      // 관리자 번호를 직원 번호로 쓰면 같은 번호 직원의 일정·할 일이 '나'로 잡혔다(2026-11-09).
      const storedId = Number(localStorage.getItem('userId'));
      const validId = Number.isFinite(storedId) && storedId > 0 ? storedId : null;
      const isEmployeeLogin = localStorage.getItem('loginType') === 'employee';
      setCurrentMemberId(isEmployeeLogin ? validId : null);
      setCurrentAdminId(isEmployeeLogin ? null : validId);
    }
  }, []);

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      const todayStr = format(new Date(), 'yyyy-MM-dd');

      // 달력에 얹는 월간 일정·휴무자는 보고 있는 달이 바뀔 때마다 따로 불러온다(아래 useEffect)
      // 직원은 기본 데이터만 로드, 관리자는 전체 데이터 로드
      const apiCalls = isAdmin
        ? [
            getAllMembers(),
            getAllVacationRequests(),
            getApprovalRequests({ status: 'PENDING' }),
            getPendingJoinRequests(),
            getSchedules(todayStr, todayStr),
            getVacationCalendar(todayStr, todayStr),
            getNotices(),
            getCompanyElderCount(),
            getEmployeeAttendanceSummary(todayStr),
            getElderAttendanceSummary(todayStr),
          ]
        : [
            getAllMembers(),
            Promise.resolve({ requests: [] }),
            Promise.resolve({ approvals: [] }),
            Promise.resolve([]),
            getSchedules(todayStr, todayStr),
            // 직원 대시보드에도 오늘 출근·휴무 현황을 보여준다
            getVacationCalendar(todayStr, todayStr),
            getNotices(),
            Promise.resolve({ count: 0 }),
            Promise.resolve({ total: 0, present: 0, absent: 0, vacation: 0, vacationNames: [] }),
            Promise.resolve({ total: 0, present: 0, absent: 0, personalPickup: 0, personalDropoff: 0 }),
          ];
      const results = await Promise.allSettled(apiCalls);

      // Helper to safely extract array from API response
      const extractArray = (d: unknown, ...keys: string[]): unknown[] => {
        if (Array.isArray(d)) return d;
        if (d && typeof d === 'object') {
          const obj = d as Record<string, unknown>;
          for (const key of keys) {
            if (Array.isArray(obj[key])) return obj[key] as unknown[];
          }
        }
        return [];
      };

      // 디버그용 console.log 제거 — 실패 로그(console.error)만 남긴다
      results.forEach((r, i) => {
        if (r.status === 'rejected') {
          console.error(`[Dashboard] API[${i}] failed:`, r.reason);
        }
      });

      if (results[0].status === 'fulfilled') {
        setMembers(extractArray(results[0].value, 'members', 'content', 'data') as MemberItem[]);
      }

      if (results[1].status === 'fulfilled') {
        const arr = extractArray(results[1].value, 'requests', 'content', 'data');
        setVacationRequests(arr as VacationItem[]);
      }

      if (results[2].status === 'fulfilled') {
        const arr = extractArray(results[2].value, 'approvals', 'content', 'data');
        setApprovalRequests(arr as ApprovalItem[]);
      }

      if (results[3].status === 'fulfilled') {
        setPendingJoinRequests(extractArray(results[3].value, 'requests', 'content', 'data'));
      }

      if (results[4].status === 'fulfilled') {
        const arr = extractArray(results[4].value, 'schedules', 'content', 'data');
        setSchedules(arr as ScheduleItem[]);
        // 접속 시 오늘 일정 알림 — 하루에 한 번만 띄운다
        const alertKey = `todayScheduleAlertShown:${todayStr}`;
        if (arr.length > 0 && typeof window !== 'undefined' && localStorage.getItem(alertKey) !== '1') {
          setShowTodayScheduleAlert(true);
        }
      }

      if (results[5].status === 'fulfilled') {
        const d = results[5].value as Record<string, unknown>;
        // getVacationCalendar returns { dates: { "2026-02-27": { people: [...], count: N } } }
        if (d && d.dates && typeof d.dates === 'object') {
          const datesObj = d.dates as Record<
            string,
            {
              people?: VacationCalendarItem[];
              vacations?: VacationCalendarItem[];
              count?: number;
              totalVacationers?: number;
            }
          >;
          const todayData = datesObj[todayStr];
          if (todayData) {
            const rawPeople = todayData.people || todayData.vacations || [];
            const visiblePeople = rawPeople.filter((person) => person.status !== 'rejected');
            const visibleCount = rawPeople.length > 0
              ? visiblePeople.length
              : typeof todayData.totalVacationers === 'number'
                ? todayData.totalVacationers
                : typeof todayData.count === 'number'
                  ? todayData.count
                  : visiblePeople.length;

            setVacationCalendar(visiblePeople as VacationCalendarItem[]);
            setTodayVacationCount(visibleCount);
          } else {
            setVacationCalendar([]);
            setTodayVacationCount(0);
          }
        } else if (Array.isArray(d)) {
          const visiblePeople = (d as VacationCalendarItem[]).filter((person) => person.status !== 'rejected');
          setVacationCalendar(visiblePeople);
          setTodayVacationCount(visiblePeople.length);
        } else {
          setVacationCalendar([]);
          setTodayVacationCount(0);
        }
      }

      if (results[6].status === 'fulfilled') {
        const arr = extractArray(results[6].value, 'notices', 'content', 'data');
        setNotices(arr as NoticeItem[]);
      }

      if (results[7].status === 'fulfilled') {
        const d = results[7].value as Record<string, unknown>;
        const count = typeof d?.count === 'number' ? d.count : 0;
        setElderCount(count);
      }

      if (results[8].status === 'fulfilled') {
        const d = results[8].value as Record<string, unknown>;
        if (d && typeof d.total === 'number') {
          const num = (v: unknown) => (typeof v === 'number' ? v : 0);
          setEmployeeAttendance({
            total: num(d.total),
            present: num(d.present),
            absent: num(d.absent),
            vacation: num(d.vacation),
            // 구버전 서버는 이름을 내려주지 않는다 — 그때는 숫자만 보여준다
            vacationNames: Array.isArray(d.vacationNames) ? (d.vacationNames as string[]) : [],
          });
        }
      }

      if (results[9].status === 'fulfilled') {
        const d = results[9].value as Record<string, number>;
        if (d && typeof d.total === 'number') {
          setElderAttendance({
            total: d.total || 0,
            present: d.present || 0,
            absent: d.absent || 0,
            // 차량을 타지 않고 보호자가 직접 모시고 오가는 인원 — 아침에 배차와 함께 봐야 하는 숫자다
            personalPickup: d.personalPickup || 0,
            personalDropoff: d.personalDropoff || 0,
          });
        }
      }

      setIsLoading(false);
    };

    loadData();
  }, [isAdmin]);

  // 저장해 둔 보기 선택을 복원한다 (일정만/휴무만/둘 다)
  useEffect(() => {
    setPane(loadCalendarPane());
  }, []);

  const changePane = (next: CalendarPane) => {
    setPane(next);
    saveCalendarPane(next);
  };

  // 등록 다이얼로그에서 일정을 만들면 이 값을 올려 아래 effect가 같은 달을 다시 읽는다
  const [monthReloadKey, setMonthReloadKey] = useState(0);
  const reloadCalendarMonth = () => setMonthReloadKey((key) => key + 1);

  // 달력이 보고 있는 달의 일정·휴무자. 달을 넘길 때마다 다시 불러온다.
  useEffect(() => {
    let cancelled = false;
    const monthStartStr = format(startOfMonth(calendarMonth), 'yyyy-MM-dd');
    const monthEndStr = format(endOfMonth(calendarMonth), 'yyyy-MM-dd');

    setIsMonthLoading(true);
    Promise.allSettled([getSchedules(monthStartStr, monthEndStr), fetchMonthVacations(calendarMonth)])
      .then(([scheduleResult, vacationResult]) => {
        if (cancelled) return;
        if (scheduleResult.status === 'fulfilled') {
          const raw = scheduleResult.value;
          const arr = Array.isArray(raw)
            ? raw
            : ((raw as Record<string, unknown>)?.schedules as unknown[]) ||
              ((raw as Record<string, unknown>)?.content as unknown[]) ||
              [];
          setMonthlySchedules(arr as ScheduleItem[]);
        } else {
          console.error('[Dashboard] 월간일정 로드 실패:', scheduleResult.reason);
          setMonthlySchedules([]);
        }
        setMonthVacations(vacationResult.status === 'fulfilled' ? vacationResult.value : new Map());
        setIsMonthLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // monthReloadKey: 일정 등록 직후 새로고침 신호
  }, [calendarMonth, monthReloadKey]);

  const pendingVacationCount = vacationRequests.filter(
    (v) => v.status === 'pending' || v.status === 'PENDING'
  ).length;
  const hasMemberStatus = members.some((member) => typeof member.status === 'string' && member.status.length > 0);
  const activeMembersCount = members.filter((member) => {
    if (!member.status) return true;
    const normalizedStatus = member.status.toLowerCase();
    return normalizedStatus === 'active' || normalizedStatus === 'approved';
  }).length;
  const visibleMembersCount = hasMemberStatus ? activeMembersCount : members.length;
  const employeeAttendanceBase = employeeAttendance.total || visibleMembersCount;

  // 오늘 일정 알림 닫기 — 같은 날 다시 띄우지 않는다
  const dismissTodayScheduleAlert = () => {
    setShowTodayScheduleAlert(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem(`todayScheduleAlertShown:${format(new Date(), 'yyyy-MM-dd')}`, '1');
    }
  };

  /**
   * 이름 → 직무 표. 휴무 API가 직무를 주지 않아 회원 목록에서 이름으로 찾는다
   * (운영 데이터에서 휴무의 user_id는 회원 id와 맞지 않아 이름이 유일한 연결고리다).
   */
  const vacationRoleByName = useMemo(() => {
    const lookup = buildMemberRoleLookup(members);
    const map = new Map<string, string>();
    lookup.byName.forEach((role, name) => {
      if (role) map.set(name, getRoleDisplayName(role));
    });
    return map;
  }, [members]);

  // 오늘 휴무자 명단 — 회원 목록에서 직종(직책)을 찾아 "요양보호사 김영희" 형식으로 만든다
  const todayVacationRosterText = (() => {
    const lookup = buildMemberRoleLookup(members);
    return vacationCalendar
      .map((person) => {
        const name = (person.memberName || person.userName || person.name || '').trim();
        if (!name) return '';
        // lookup에는 'caregiver' 같은 원본 키가 담긴다 — 화면에는 등록된 직종명으로 보여준다
        const role = lookup.byName.get(name) || '';
        const roleLabel = role ? getRoleDisplayName(role) : '';
        return roleLabel ? `${roleLabel} ${name}` : name;
      })
      .filter(Boolean)
      .join(', ');
  })();
  const elderAttendanceBase = elderAttendance.total || elderCount;
  // 개인 등·하원이나 휴무자 중 하나라도 있으면 현황 카드 아래 한 줄을 쓴다(양쪽 동시에).
  const hasStatusNote =
    employeeAttendance.vacationNames.length > 0 ||
    elderAttendance.personalPickup > 0 ||
    elderAttendance.personalDropoff > 0;
  const todayWorkingCount = Math.max(visibleMembersCount - todayVacationCount, 0);

  // 내가 관련된 일정인지 (작성자 / 담당자 / 참석자 / 내 할 일이 걸린 일정)
  // 월간일정 탭(ScheduleCalendar)의 '내 업무만'과 같은 규칙이다.
  const isMySchedule = (schedule: ScheduleItem) => {
    if (schedule.authorId && schedule.authorId === currentUserEmail) return true;
    if (currentAdminId != null && schedule.managerType === 'ADMIN'
        && Number(schedule.managerId) === currentAdminId) return true;
    if (currentMemberId == null) return false;
    // managerId는 managerType이 MEMBER일 때만 members.id 공간이다 — ADMIN이면 app_user.id라
    // currentMemberId(항상 members.id)와 비교하면 우연히 겹칠 수 있다(V1.88 사고 참고).
    if (schedule.managerId != null && (schedule.managerType || 'MEMBER') === 'MEMBER'
        && Number(schedule.managerId) === currentMemberId) return true;
    if (myTasks.some((task) => String(task.scheduleId) === String(schedule.id))) return true;
    return !!schedule.participants?.some((p) => {
      const participant = p as { memberId?: number; userId?: number; id?: number };
      return Number(participant.memberId ?? participant.userId ?? participant.id) === currentMemberId;
    });
  };

  // 필터의 '나' — 판정과 '나' 옆 완료 수가 같은 함수를 쓴다
  const isMineForFilter = useCallback(
    (schedule: FilterableSchedule) => isMySchedule(schedule as ScheduleItem),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentMemberId, currentAdminId, currentUserEmail, myTasks],
  );
  // 일정 필터 — 담당자 묶음·일정 구분 묶음 각각 하나라도 맞고, 두 묶음을 다 골랐으면 둘 다 맞아야 보인다.
  const visibleMonthlySchedules = useMemo(
    () => (scheduleFilterValues.length === 0
      ? monthlySchedules
      : monthlySchedules.filter((s) => matchesScheduleFilter(s, scheduleFilterValues, isMineForFilter))),
    [monthlySchedules, scheduleFilterValues, isMineForFilter],
  );

  const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');
  const selectedDayVacations = monthVacations.get(selectedDateStr) || [];
  const selectedSchedules = visibleMonthlySchedules.filter((s) => {
    const start = s.startDate?.substring(0, 10);
    const end = s.endDate?.substring(0, 10);
    if (start && end) {
      return selectedDateStr >= start && selectedDateStr <= end;
    }
    return start === selectedDateStr;
    // 시각 순(종일 먼저) — 등록 순서대로 두면 타임라인이 09:30·14:00·11:00처럼 뒤섞였다
  }).sort(compareScheduleTime);

  const monthlySchedulesByDay = useMemo(() => {
    const dayMap = new Map<string, ScheduleItem[]>();
    const push = (key: string, schedule: ScheduleItem) => {
      const list = dayMap.get(key);
      if (list) list.push(schedule);
      else dayMap.set(key, [schedule]);
    };

    visibleMonthlySchedules.forEach((schedule) => {
      const start = schedule.startDate?.substring(0, 10);
      const end = schedule.endDate?.substring(0, 10);

      if (!start) return;

      if (!end || end < start) {
        push(start, schedule);
        return;
      }

      const cursor = new Date(`${start}T00:00:00`);
      const endDate = new Date(`${end}T00:00:00`);

      while (cursor <= endDate) {
        push(format(cursor, 'yyyy-MM-dd'), schedule);
        cursor.setDate(cursor.getDate() + 1);
      }
    });

    return dayMap;
  }, [visibleMonthlySchedules]);

  // 골라 둔 담당자가 이번 달 일정에 없을 때 필터 목록에 띄울 이름
  const filterPersonName = useCallback(
    (personKey: string) => members.find((m) => `MEMBER:${m.id}` === personKey)?.name,
    [members],
  );

  // 보고 있는 달의 일정 진행도
  const monthlyProgress = useMemo(() => {
    const total = visibleMonthlySchedules.length;
    const done = visibleMonthlySchedules.filter((s) => s.isCompleted).length;
    return { total, done, percent: total > 0 ? Math.round((done / total) * 100) : 0 };
  }, [visibleMonthlySchedules]);

  // 내 할 일 로드 (이번 달 기준)
  useEffect(() => {
    const loadMyTasks = async () => {
      try {
        const monthStartStr = format(startOfMonth(new Date()), 'yyyy-MM-dd');
        const monthEndStr = format(endOfMonth(new Date()), 'yyyy-MM-dd');
        const data = await getMyScheduleTasks(monthStartStr, monthEndStr);
        const list = Array.isArray(data) ? data : (data?.tasks || []);
        setMyTasks(list as ScheduleTask[]);
      } catch (error) {
        console.error('[Dashboard] 내 할 일 로드 실패:', error);
        setMyTasks([]);
      }
    };
    loadMyTasks();
  }, []);

  // 내 할 일 완료 토글 (낙관적 업데이트 후 실패 시 롤백)
  const handleToggleMyTask = async (task: ScheduleTask, completed: boolean) => {
    setTaskBusyId(task.id);
    const apply = (value: boolean) =>
      setMyTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, isCompleted: value } : t)));

    apply(completed);
    try {
      await updateScheduleTaskCompletion(String(task.scheduleId), task.id, completed);
    } catch (error) {
      console.error('[Dashboard] 할 일 완료 변경 실패:', error);
      apply(!completed);
    } finally {
      setTaskBusyId(null);
    }
  };

  const getCategoryLabel = (category?: string) =>
    baseCategories.find((c) => c.category === category)?.name ||
    SCHEDULE_CATEGORIES.find((c) => c.value === category)?.label || category || '';

  // 수정/삭제 권한 (관리자 또는 작성자 본인)
  const canManageSchedule = (schedule: ScheduleItem) =>
    isAdmin || (!!schedule.authorId && schedule.authorId === currentUserEmail);

  // 수행완료 권한: 담당자가 지정된 일정은 담당자 본인만, 미지정 일정은 관리자/작성자
  // (월간일정 화면 ScheduleCalendar와 동일한 규칙)
  //
  // managerId는 managerType이 MEMBER일 때만 members.id 공간이다 — ADMIN이면 app_user.id라
  // currentMemberId(항상 members.id)와 비교하면 우연히 겹칠 수 있다(V1.88 사고 참고).
  const canToggleCompletion = (schedule: ScheduleItem) =>
    schedule.managerId != null
      ? (schedule.managerType || 'MEMBER') === 'MEMBER' && Number(schedule.managerId) === currentMemberId
      : canManageSchedule(schedule);

  // 할 일이 등록된 일정은 일정 자체를 직접 완료 처리하지 않는다.
  // 담당자들이 할 일을 모두 체크하면 완료된다 (서버 로직과 동일).
  const hasTasks = (schedule: ScheduleItem) => (schedule.taskTotal || 0) > 0;

  // 수행완료 토글 (낙관적 업데이트 후 실패 시 롤백)
  const handleToggleCompletion = async (schedule: ScheduleItem, completed: boolean) => {
    setTogglingScheduleId(schedule.id);
    const applyState = (value: boolean) => {
      setMonthlySchedules((prev) => prev.map((s) => (s.id === schedule.id ? { ...s, isCompleted: value } : s)));
      setSelectedSchedule((prev) => (prev && prev.id === schedule.id ? { ...prev, isCompleted: value } : prev));
    };

    applyState(completed);
    try {
      await updateScheduleCompletion(schedule.id, completed);
    } catch (error) {
      console.error('[Dashboard] 수행완료 변경 실패:', error);
      applyState(!completed);
    } finally {
      setTogglingScheduleId(null);
    }
  };

  // ==================== 일정 상세 모달: 할 일 (월간일정 탭과 동일한 규칙) ====================

  const selectedScheduleId = selectedSchedule?.id ?? null;

  // 모달이 열리면 할 일 목록을 로드하고, 닫히면 입력 상태를 정리한다
  useEffect(() => {
    if (!selectedScheduleId) {
      setDetailTasks(null);
      setEditingTaskId(null);
      setNewTaskContent('');
      setNewTaskAssignee('');
      return;
    }
    let cancelled = false;
    getScheduleTasks(selectedScheduleId)
      .then((res) => {
        if (!cancelled) setDetailTasks(((res?.tasks || []) as ScheduleTask[]));
      })
      .catch((error) => {
        console.error('[Dashboard] 할 일 목록 로드 실패:', error);
        if (!cancelled) setDetailTasks([]);
      });
    return () => { cancelled = true; };
  }, [selectedScheduleId]);

  // 할 일 변경을 상세 모달·달력 위젯의 집계(taskTotal/완료 여부)에 함께 반영
  const applyDetailTasks = (scheduleId: string, tasks: ScheduleTask[]) => {
    setDetailTasks(tasks);
    const done = tasks.filter((t) => t.isCompleted).length;
    const patch = (s: ScheduleItem): ScheduleItem => ({
      ...s,
      taskTotal: tasks.length,
      taskCompleted: done,
      isCompleted: tasks.length > 0 ? done === tasks.length : s.isCompleted,
    });
    setMonthlySchedules((prev) => prev.map((s) => (s.id === scheduleId ? patch(s) : s)));
    setSelectedSchedule((prev) => (prev && prev.id === scheduleId ? patch(prev) : prev));
  };

  // 담당자가 지정된 할 일은 담당자 본인만 체크할 수 있다. 미지정 항목은 누구나 가능.
  const canCompleteTask = (task: ScheduleTask) =>
    task.assigneeMemberId == null || Number(task.assigneeMemberId) === currentMemberId;

  // 내용 수정/삭제는 관리자, 일정 작성자, 항목 등록자, 담당자 본인
  const canEditTask = (task: ScheduleTask) =>
    isAdmin ||
    task.createdById === currentUserEmail ||
    selectedSchedule?.authorId === currentUserEmail ||
    (task.assigneeMemberId != null && Number(task.assigneeMemberId) === currentMemberId);

  const handleAddDetailTask = async () => {
    if (!selectedSchedule || !newTaskContent.trim()) return;
    setIsAddingTask(true);
    try {
      const res = await createScheduleTask(selectedSchedule.id, {
        content: newTaskContent.trim(),
        assigneeMemberId: newTaskAssignee ? Number(newTaskAssignee) : null,
      });
      const created: ScheduleTask | undefined = res?.task;
      if (created) applyDetailTasks(selectedSchedule.id, [...(detailTasks || []), created]);
      setNewTaskContent('');
      setNewTaskAssignee('');
    } catch (error) {
      console.error('[Dashboard] 할 일 추가 실패:', error);
    } finally {
      setIsAddingTask(false);
    }
  };

  const handleToggleDetailTask = async (task: ScheduleTask, completed: boolean) => {
    if (!selectedSchedule) return;
    setTaskBusyId(task.id);
    const before = detailTasks || [];
    applyDetailTasks(selectedSchedule.id, before.map((t) => (t.id === task.id ? { ...t, isCompleted: completed } : t)));
    try {
      const res = await updateScheduleTaskCompletion(selectedSchedule.id, task.id, completed);
      const updated: ScheduleTask | undefined = res?.task;
      if (updated) {
        applyDetailTasks(selectedSchedule.id, before.map((t) => (t.id === task.id ? updated : t)));
      }
    } catch (error) {
      console.error('[Dashboard] 할 일 완료 변경 실패:', error);
      applyDetailTasks(selectedSchedule.id, before);
    } finally {
      setTaskBusyId(null);
    }
  };

  const handleUpdateDetailTask = async () => {
    if (!selectedSchedule || !editingTaskId || !editTaskForm.content.trim()) return;
    setTaskBusyId(editingTaskId);
    try {
      const res = await updateScheduleTask(selectedSchedule.id, editingTaskId, {
        content: editTaskForm.content.trim(),
        assigneeMemberId: editTaskForm.assigneeMemberId ? Number(editTaskForm.assigneeMemberId) : null,
      });
      const updated: ScheduleTask | undefined = res?.task;
      if (updated) {
        applyDetailTasks(selectedSchedule.id, (detailTasks || []).map((t) => (t.id === editingTaskId ? updated : t)));
      }
      setEditingTaskId(null);
    } catch (error) {
      console.error('[Dashboard] 할 일 수정 실패:', error);
    } finally {
      setTaskBusyId(null);
    }
  };

  const handleDeleteDetailTask = async (task: ScheduleTask) => {
    if (!selectedSchedule) return;
    const confirmed = await confirm({
      title: '할 일 삭제',
      message: '이 할 일을 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.',
      confirmText: '삭제',
      type: 'danger',
    });
    if (!confirmed) return;
    setTaskBusyId(task.id);
    try {
      await deleteScheduleTask(selectedSchedule.id, task.id);
      applyDetailTasks(selectedSchedule.id, (detailTasks || []).filter((t) => t.id !== task.id));
    } catch (error) {
      console.error('[Dashboard] 할 일 삭제 실패:', error);
    } finally {
      setTaskBusyId(null);
    }
  };

  const monthlyCalendarDays = useMemo(() => {
    const monthStart = startOfMonth(calendarMonth);
    const monthEnd = endOfMonth(calendarMonth);
    const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
    const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

    const cells = days.map((day) => {
      const dayStr = format(day, 'yyyy-MM-dd');
      const daySchedules = monthlySchedulesByDay.get(dayStr) || [];

      return {
        date: day,
        dayStr,
        inMonth: isSameMonth(day, calendarMonth),
        todayFlag: isToday(day),
        dayOfWeek: day.getDay(),
        scheduleCount: daySchedules.length,
        daySchedules,
      };
    });

    // 주 단위로 잘라서 담는다. 여러 날 일정을 한 줄로 잇는 바가 주 안에서 좌표를 잡기 때문이다.
    const weeks: (typeof cells)[] = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }

    return { weeksCount: weeks.length, days: cells, weeks };
  }, [monthlySchedulesByDay, calendarMonth]);

  // 주 영역이 실제로 받은 높이. 행 높이 = 이 값 ÷ 주 수 — 여기에 맞춰 셀 안 밀도를 고른다.
  // 로딩 스켈레톤 ↔ 본문 전환으로 노드가 새로 붙어도 놓치지 않게 callback ref로 관찰한다.
  const [weeksAreaHeight, setWeeksAreaHeight] = useState(0);
  const weeksAreaObserver = useRef<ResizeObserver | null>(null);
  const weeksAreaRef = useCallback((el: HTMLDivElement | null) => {
    weeksAreaObserver.current?.disconnect();
    weeksAreaObserver.current = null;
    if (!el) return;
    // 첫 측정은 즉시 한다 — 백그라운드 탭은 렌더링이 멈춰 ResizeObserver 첫 전달이 보류된다
    setWeeksAreaHeight(el.clientHeight);
    const observer = new ResizeObserver((entries) => {
      const height = entries[0]?.contentRect.height;
      if (typeof height === 'number') setWeeksAreaHeight(height);
    });
    observer.observe(el);
    weeksAreaObserver.current = observer;
  }, []);

  const dashRowHeight = weeksAreaHeight > 0
    ? Math.max(weeksAreaHeight / monthlyCalendarDays.weeksCount, DASH_CELL_FLOOR)
    : DASH_CELL_DEFAULT_HEIGHT;
  // 펼침 모드에서는 줄 수 상한을 없앤다. buildWeekBarLayouts는 `lane < maxLanes`,
  // CalendarVacationPane은 `people.length > limit` 비교라 Infinity를 그대로 받아준다.
  const dashMaxBarLanes = isCalExpanded ? Number.POSITIVE_INFINITY : dashBarLanesForRow(dashRowHeight);
  const dashVacationMaxVisible = isCalExpanded ? Number.POSITIVE_INFINITY : dashVacationRowsForRow(dashRowHeight);

  /**
   * 주별 바 레이아웃. 월간일정 탭과 같은 규칙으로 여러 날 일정을 하나로 잇는다.
   * 대시보드 셀은 월간일정보다 낮아서 줄 수만 더 좁게 잡는다.
   */
  const monthlyWeekBars = useMemo(
    () =>
      buildWeekBarLayouts(
        visibleMonthlySchedules,
        monthlyCalendarDays.weeks.map((week) => week.map((cell) => cell.dayStr)),
        dashMaxBarLanes,
      ),
    [visibleMonthlySchedules, monthlyCalendarDays, dashMaxBarLanes],
  );

  if (isLoading) {
    // 실제 화면과 같은 틀의 뼈대 — 회색 판 세 장이면 데이터가 들어올 때 구조가 통째로 바뀌어 튄다(2026-11-20)
    return <DashboardSkeleton />;
  }

  return (
    // 높이를 내용 아래로 줄이지 않는다(min-height: auto) — 화면이 낮으면 칸들이 눌리는 대신 대시보드가
    // 아래로 넘어가 본문이 스크롤된다(2026-11-20). 달력 칸은 .carev-dash-panel-cal이 최소 높이만 내세운다.
    <div className="carev-dash-root" style={{ display: 'flex', flex: 1, flexDirection: 'column', gap: 'var(--spacing-3)', paddingBottom: 'var(--spacing-4)' }}>
      {/* 1. Header Bar */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: duration.fastMax }}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
      >
        {/* 폰 폭에서는 날짜가 인사말 아래 줄로 내려간다 — 한 줄에 같이 끼우면 둘 다 낱말 중간에서 잘렸다
            ("(월요/일)", "(1577-/1389)"). 전화번호는 한 덩어리로 둔다. */}
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Text type="body" weight="bold" color="primary">
            {keepPhoneNumbersTogether(getDailyGreeting())}
          </Text>
          <Text type="supporting" color="secondary">
            {format(new Date(), 'yyyy년 M월 d일 (EEEE)', { locale: ko })}
          </Text>
        </HStack>
        {/* 1초마다 갱신되는 시계만 별도 컴포넌트로 분리 — 대시보드 전체 리렌더 방지 */}
        <DashboardClock />
      </motion.div>

      {/* 직원이 가장 자주 하는 두 가지 — 탭을 두세 번 지나지 않고 바로 신청 창으로 간다 */}
      {!isAdmin && onQuickAction && quickActions && quickActions.length > 0 && (
        <div className="carev-quick">
          {quickActions.includes('vacation') && (
            <button type="button" className="carev-quick-btn" onClick={() => onQuickAction('vacation')}>
              <Icon icon={IconCalendarPlus} size="md" />
              휴무 신청
            </button>
          )}
          {quickActions.includes('approval') && (
            <button type="button" className="carev-quick-btn" onClick={() => onQuickAction('approval')}>
              <Icon icon={IconFilePlus} size="md" />
              결재 올리기
            </button>
          )}
        </div>
      )}

      {/* 오늘 현황 — 수급자(총원·출석·결석)와 종사자(총원·근무·휴무).
          문을 열 때 제일 먼저 봐야 하는 숫자라 맨 위에 두되, 한 줄 높이로만 쓴다.
          카드 두 장으로 나눠 뒀더니 종사자 쪽에만 휴무 이름 줄이 붙는 날
          수급자 카드가 같은 높이로 늘어나 아래가 텅 비었다 — 그래서 한 장으로 합쳤다.
          숫자는 서버 요약을 그대로 쓴다(직접 세지 않는다). 종사자 '근무'에는 반차가 포함된다. */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: duration.mediumMin, delay: 0.1 }}
        style={{ marginBottom: 'var(--spacing-3)' }}
      >
        <Card padding={4}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', rowGap: 'var(--spacing-2)' }}>
            {[
              {
                key: 'elder',
                title: '수급자',
                stats: [
                  { label: '총원', value: elderAttendanceBase, tone: 'normal' },
                  { label: '출석', value: elderAttendance.present, tone: 'normal' },
                  { label: '결석', value: elderAttendance.absent, tone: 'alert' },
                ],
              },
              {
                key: 'staff',
                title: '종사자',
                stats: [
                  { label: '총원', value: employeeAttendanceBase, tone: 'normal' },
                  { label: '근무', value: employeeAttendance.present, tone: 'normal' },
                  { label: '휴무', value: employeeAttendance.vacation, tone: 'normal' },
                ],
              },
            ].map((group, gi) => (
              <div
                key={group.key}
                style={{
                  paddingRight: gi === 0 ? 'var(--spacing-4)' : 0,
                  paddingLeft: gi === 0 ? 0 : 'var(--spacing-4)',
                  borderLeft: gi === 0 ? 'none' : '1px solid var(--color-border)',
                }}
              >
                {/* 제목은 왼쪽에 고정하고, 남는 폭은 세 숫자가 똑같이 나눠 갖는다 */}
                <HStack gap={3} vAlign="center">
                  <StackItem size="static">
                    <Text type="supporting" weight="semibold" color="secondary">{group.title}</Text>
                  </StackItem>
                  <StackItem size="fill">
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', alignItems: 'center' }}>
                      {group.stats.map((stat) => (
                        <div
                          key={stat.label}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            /* 자리 비운 숫자만 붉게 — 0인 날은 조용히 둔다 */
                            color: stat.tone === 'alert' && stat.value > 0 ? 'var(--color-text-red)' : undefined,
                          }}
                        >
                          <Text type="large" weight="bold" hasTabularNumbers color={stat.tone === 'alert' && stat.value > 0 ? 'inherit' : 'primary'}>
                            {/* 처음 보일 때만 0에서 값까지 센다(400ms). 갱신·동작 줄이기·0은 바로 값 */}
                            <CountUp value={stat.value} />
                          </Text>
                          <Text type="supporting" color="secondary">{stat.label}</Text>
                        </div>
                      ))}
                    </div>
                  </StackItem>
                </HStack>
              </div>
            ))}

            {/* 아래 한 줄은 좌우가 같이 나거나 같이 없다 — 한쪽만 나면 반대쪽이 빈칸으로 남는다.
                왼쪽은 개인 등·하원(차량을 타지 않는 인원), 오른쪽은 오늘 쉬는 사람 이름.
                숫자만으로는 누가 없는지 몰라 근무조정 탭까지 가야 했다. */}
            {hasStatusNote && (
              <div style={{ gridColumn: '1', paddingRight: 'var(--spacing-4)' }}>
                <Text type="supporting" color="secondary" maxLines={2}>
                  {elderAttendance.personalPickup > 0 || elderAttendance.personalDropoff > 0
                    ? `개인 등원 ${elderAttendance.personalPickup}명 · 개인 하원 ${elderAttendance.personalDropoff}명`
                    : '개인 등·하원 없음'}
                </Text>
              </div>
            )}
            {hasStatusNote && (
              <div
                style={{
                  gridColumn: '2',
                  paddingLeft: 'var(--spacing-4)',
                  borderLeft: '1px solid var(--color-border)',
                }}
              >
                {employeeAttendance.vacationNames.length > 0 ? (
                  // 오늘 휴무인 사람 얼굴(2026-11-18) — 이름만 늘어놓으면 누가 빠졌는지 한눈에 안 들어온다.
                  // 출결 응답에는 이름만 와서, 같은 날 휴무 목록의 직원 번호로 사진을 찾는다
                  <div className="carev-dash-offtoday">
                    <Text type="supporting" color="secondary">오늘 휴무</Text>
                    {employeeAttendance.vacationNames.slice(0, 6).map((name, i) => (
                      <span key={`${name}-${i}`} className="carev-dash-offtoday-person">
                        <MemberAvatar
                          name={name}
                          id={vacationCalendar.find((v) => (v.userName || v.memberName || v.name) === name)?.userId}
                          size={20}
                        />
                        <Text type="supporting" color="primary">{name}</Text>
                      </span>
                    ))}
                    {employeeAttendance.vacationNames.length > 6 && (
                      <Text type="supporting" color="secondary">외 {employeeAttendance.vacationNames.length - 6}명</Text>
                    )}
                  </div>
                ) : (
                  <Text type="supporting" color="secondary">오늘 휴무 없음</Text>
                )}
              </div>
            )}
          </div>
        </Card>
      </motion.div>

      {/* 3. Three-panel grid: 공지사항, 전자결재, 월간일정(하단 전체) */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: duration.mediumMin, delay: 0.15 }}
        className={myTasks.length > 0 ? "carev-dash-panels carev-dash-panels--tasks" : "carev-dash-panels"}
        style={{ display: 'grid', gap: 'var(--spacing-3)', flex: 1 }}
      >
        {/* 내 할 일 — 담당자로 지정된 업무를 여기서 바로 완료 처리한다 */}
        {myTasks.length > 0 && (
          <div className="carev-dash-panel-full">
            <Card padding={0} height="100%">
              <VStack gap={0} height="100%">
                <div style={{ ...subheaderStyle, padding: 'var(--spacing-3) var(--spacing-4)' }}>
                  <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
                    <HStack gap={2} vAlign="center">
                      <div style={{ ...iconBox('var(--color-background-blue)'), color: 'var(--color-text-blue)' }}>
                        <Icon icon={IconChecklist} size="sm" color="inherit" />
                      </div>
                      <VStack gap={0} align="start">
                        <Text type="body" weight="bold" color="primary">내 할 일</Text>
                        <Text type="supporting" color="secondary">
                          {format(new Date(), 'M월', { locale: ko })} · 미완료 {myTasks.filter((t) => !t.isCompleted).length}건 / 전체 {myTasks.length}건
                        </Text>
                      </VStack>
                    </HStack>
                    <Button
                      variant="ghost"
                      size="sm"
                      label="월간일정 열기"
                      endContent={<Icon icon={IconChevronRight} size="xsm" />}
                      onClick={() => onTabChange('schedule')}
                    />
                  </HStack>
                </div>

                <div style={{ padding: 'var(--spacing-3) var(--spacing-4) var(--spacing-4)', overflowY: 'auto', flex: 1, minHeight: 0 }}>
                  <VStack gap={0}>
                    {[...myTasks]
                      .sort((a, b) => Number(a.isCompleted) - Number(b.isCompleted))
                      .map((task) => (
                        /* 줄마다 테두리 상자를 두르면 카드 안에 카드가 한 겹 더 생긴다(옆 공지·결재 칸은
                           상자 없이 줄로 쌓는다). 상자는 빼고 줄 사이에 머리카락 선만 긋는다. */
                        <div
                          key={task.id}
                          className="carev-dash-task-row"
                          data-done={task.isCompleted ? 'true' : undefined}
                        >
                          <Icon
                            icon={task.isCompleted ? 'success' : IconUserCheck}
                            size="sm"
                            color={task.isCompleted ? 'success' : 'secondary'}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            {/* [#12] 끝난 일은 줄 전체를 흐리게(opacity) 했더니 보조 글씨가 흰 바탕에서
                                2.8:1로 떨어졌다. 흐리기 대신 제목을 보조색+취소선으로 물러나게 한다. */}
                            <div className="carev-dash-task-title">
                              <Text as="p" type="body" weight="semibold" color="inherit" maxLines={1}>{task.content}</Text>
                            </div>
                            <Text as="p" type="supporting" color="secondary" maxLines={1}>
                              {task.scheduleTitle || ''}
                              {task.scheduleStartDate ? ` · ${formatListDate(task.scheduleStartDate)}` : ''}
                            </Text>
                          </div>
                          <div style={{ flexShrink: 0 }}>
                            <Button
                              label={task.isCompleted ? '완료 해제' : '완료'}
                              variant={task.isCompleted ? 'ghost' : 'primary'}
                              size="sm"
                              isLoading={taskBusyId === task.id}
                              isDisabled={taskBusyId === task.id}
                              onClick={() => handleToggleMyTask(task, !task.isCompleted)}
                            />
                          </div>
                        </div>
                      ))}
                  </VStack>
                </div>
              </VStack>
            </Card>
          </div>
        )}

        {/* Top-Left: 공지사항 — 3개가 보이는 높이, 나머지는 스크롤 */}
        {/* 요양 소식처럼 div로 한 번 감싼다. Card가 격자 칸에 바로 놓이면 height:100%가
            auto 행에서 0으로 풀려, 한 줄 격자(1024px 미만)에서 카드가 선 한 줄로 접힌다 — [#62] */}
        <div>
        <Card padding={0} height="100%">
          <VStack gap={0} height="100%">
            <div style={{ ...subheaderStyle, padding: 'var(--spacing-3) var(--spacing-4)' }}>
              <HStack hAlign="between" vAlign="center">
                <HStack gap={2} vAlign="center">
                  <div style={{ ...iconBox('var(--color-background-yellow)'), color: 'var(--color-text-yellow)' }}>
                    <Icon icon={IconSpeakerphone} size="sm" color="inherit" />
                  </div>
                  <VStack gap={0} align="start">
                    <Text type="body" weight="bold" color="primary">공지사항</Text>
                    <Text type="supporting" color="secondary">{notices.length + officialNotices.length}개</Text>
                  </VStack>
                </HStack>
                <Button
                  variant="ghost"
                  size="sm"
                  label="전체보기"
                  endContent={<Icon icon={IconChevronRight} size="xsm" />}
                  onClick={() => onTabChange('notice')}
                />
              </HStack>
            </div>

            <div style={{ padding: 'var(--spacing-3) var(--spacing-4) var(--spacing-4)', overflowY: 'auto', flex: 1, minHeight: 0 }}>
              {notices.length === 0 && officialNotices.length === 0 ? (
                <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <EmptyState
                    isCompact
                    title="공지사항이 없습니다"
                    icon={<Icon icon={IconSpeakerphone} size="lg" color="secondary" />}
                  />
                </div>
              ) : (
                <VStack gap={1}>
                  {/* 줄 순서: 기관의 고정·긴급 공지 → 케어브이 [운영] 글 1개(14일 안) → 나머지 기관 공지.
                      [운영] 글이 자리를 먼저 차지해 기관 공지가 가려지던 문제를 고쳤다. */}
                  {dashboardNoticeRows.map((row) =>
                    row.source === 'official' ? (
                      /* 케어브이 시스템 공지 — 광장 [운영] 글.
                         admin 안에 광장 탭이 있으므로 새 탭으로 나가지 않고 그 탭에서 연다.
                         PlazaManagement가 마운트될 때 ?post= 를 읽으므로 먼저 주소에 심어둔다. */
                      <ClickableRow
                      key={`official-${row.notice.id}`}
                      label={`케어브이 공지 열기: ${row.notice.title}`}
                      className="carev-dash-row"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--spacing-2)', borderRadius: 'var(--radius-element)' }}
                      onClick={() => {
                        const url = new URL(window.location.href);
                        url.searchParams.set('post', String(row.notice.id));
                        window.history.replaceState(null, '', url);
                        onTabChange('plaza');
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <HStack gap={2} vAlign="center">
                          <Badge variant="neutral" label="운영" />
                          <Text type="body" weight="semibold" color="primary" maxLines={1}>{row.notice.title}</Text>
                        </HStack>
                        <Text type="supporting" color="secondary">
                          {row.notice.displayAuthor} · {row.notice.createdAt ? formatListDate(row.notice.createdAt) : ''}
                        </Text>
                      </div>
                    </ClickableRow> 
                    ) : (
                      <ClickableRow
                      key={row.notice.id}
                      label={`공지사항으로 이동: ${row.notice.title}`}
                      className="carev-dash-row"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--spacing-2)', borderRadius: 'var(--radius-element)' }}
                      onClick={() => onTabChange('notice')}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <HStack gap={2} vAlign="center">
                          {row.notice.isPinned && <Badge variant="neutral" label="고정" />}
                          {row.notice.priority === 'HIGH' && <Badge variant="red" label="긴급" />}
                          <Text type="body" weight="semibold" color="primary" maxLines={1}>{row.notice.title}</Text>
                        </HStack>
                        <HStack gap={1} vAlign="center">
                          {/* 서버가 작성자를 '관리자'로 고정하는 때는 사진을 붙이지 않는다(공지 화면과 같은 규칙) */}
                          {row.notice.authorName && row.notice.authorName !== '관리자' && (
                            <MemberAvatar
                              name={row.notice.authorName}
                              id={row.notice.authorId?.includes('@') ? undefined : row.notice.authorId}
                              email={row.notice.authorId?.includes('@') ? row.notice.authorId : undefined}
                              size={20}
                            />
                          )}
                          <Text type="supporting" color="secondary">
                            {row.notice.authorName && `${row.notice.authorName} · `}
                            {row.notice.createdAt ? formatListDate(row.notice.createdAt) : ''}
                          </Text>
                        </HStack>
                      </div>
                    </ClickableRow>
                    ),
                  )}
                </VStack>
              )}
            </div>
          </VStack>
        </Card>
        </div>

        {/* Top-Right: 전자결재 — 3개가 보이는 높이, 나머지는 스크롤 */}
        <div>
        <Card padding={0} height="100%">
          <VStack gap={0} height="100%">
            <div style={{ ...subheaderStyle, padding: 'var(--spacing-3) var(--spacing-4)' }}>
              <HStack hAlign="between" vAlign="center">
                <HStack gap={2} vAlign="center">
                  <div style={{ ...iconBox('var(--color-background-purple)'), color: 'var(--color-text-purple)' }}>
                    <Icon icon={IconFileText} size="sm" color="inherit" />
                  </div>
                  <VStack gap={0} align="start">
                    <Text type="body" weight="bold" color="primary">전자결재</Text>
                    <Text type="supporting" color="secondary">대기 {approvalRequests.length}건</Text>
                  </VStack>
                </HStack>
                <Button
                  variant="ghost"
                  size="sm"
                  label="전체보기"
                  endContent={<Icon icon={IconChevronRight} size="xsm" />}
                  onClick={() => onTabChange('approval')}
                />
              </HStack>
            </div>

            <div style={{ padding: 'var(--spacing-3) var(--spacing-4) var(--spacing-4)', overflowY: 'auto', flex: 1, minHeight: 0 }}>
              {approvalRequests.length === 0 ? (
                <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <EmptyState
                    isCompact
                    title="대기 중인 결재가 없습니다"
                    icon={<Icon icon={IconCircleCheck} size="lg" color="secondary" />}
                  />
                </div>
              ) : (
                <VStack gap={1}>
                  {approvalRequests.slice(0, PANEL_ROW_LIMIT).map((approval) => (
                    <ClickableRow
                      key={approval.id}
                      label={`전자결재로 이동: ${approval.title || approval.templateName || '결재 요청'}`}
                      className="carev-dash-row"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--spacing-2)', borderRadius: 'var(--radius-element)' }}
                      onClick={() => onTabChange('approval')}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Text as="p" type="body" weight="semibold" color="primary" maxLines={1}>
                          {approval.title || approval.templateName || '결재 요청'}
                        </Text>
                        <HStack gap={1} vAlign="center">
                          {approval.requesterName && (
                            <MemberAvatar name={approval.requesterName} id={approval.requesterId} size={20} />
                          )}
                          <Text type="supporting" color="secondary">
                            {approval.requesterName && `${approval.requesterName} · `}
                            {approval.createdAt ? formatListDate(approval.createdAt) : ''}
                          </Text>
                        </HStack>
                      </div>
                      <div style={{ flexShrink: 0 }}>
                        <Badge variant="yellow" label="대기" />
                      </div>
                    </ClickableRow>
                  ))}
                </VStack>
              )}
            </div>
          </VStack>
        </Card>
        </div>

        {/* 요양 소식 — 데스크탑 와이드에선 3번째 열, 그 외엔 전체 폭 */}
        <div className="carev-dash-panel-news">
          <Card padding={0} height="100%">
            <VStack gap={0} height="100%">
              <div style={{ ...subheaderStyle, padding: 'var(--spacing-3) var(--spacing-4)' }}>
                <HStack hAlign="between" vAlign="center">
                  <HStack gap={2} vAlign="center">
                    <div style={{ ...iconBox('var(--color-background-teal)'), color: 'var(--color-text-teal)' }}>
                      <Icon icon={IconNews} size="sm" color="inherit" />
                    </div>
                    <VStack gap={0} align="start">
                      <Text type="body" weight="bold" color="primary">요양 소식</Text>
                      <Text type="supporting" color="secondary">오늘의 업계 뉴스</Text>
                    </VStack>
                  </HStack>
                  <Button
                    variant="ghost"
                    size="sm"
                    label="전체보기"
                    endContent={<Icon icon={IconChevronRight} size="xsm" />}
                    onClick={() => onTabChange('plaza')}
                  />
                </HStack>
              </div>

              <div style={{ padding: 'var(--spacing-3) var(--spacing-4) var(--spacing-4)', overflowY: 'auto', flex: 1, minHeight: 0 }}>
                {newsItems !== null && newsItems.length === 0 && (
                  <Text type="supporting" color="secondary">요양 소식을 불러오지 못했습니다. 잠시 뒤 다시 확인해 주세요.</Text>
                )}
                <VStack gap={1}>
                  {dedupeNews(newsItems ?? []).slice(0, PANEL_ROW_LIMIT).map((news) => {
                    const meta = getNewsCategoryMeta(news.category);
                    return (
                      <a
                        key={news.id}
                        className="carev-dash-row"
                        style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-2)', padding: 'var(--spacing-2)', borderRadius: 'var(--radius-element)', textDecoration: 'none', color: 'inherit' }}
                        href={news.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <div style={{ flexShrink: 0 }}>
                          <Badge variant={meta.badgeVariant} label={meta.label} />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Text as="p" type="body" weight="semibold" color="primary" maxLines={1}>{news.title}</Text>
                          <Text type="supporting" color="secondary">
                            {news.source} · {formatAgoOrDate(news.publishedAt)}
                          </Text>
                        </div>
                      </a>
                    );
                  })}
                </VStack>
              </div>
            </VStack>
          </Card>
        </div>

        {/* Bottom: 월간일정 (하단 전체 폭) */}
        <div className="carev-dash-panel-full carev-dash-panel-cal">
          <Card padding={0} height="100%">
            <VStack gap={0} height="100%">
                  <div style={{ ...subheaderStyle, padding: 'var(--spacing-3) var(--spacing-4)' }}>
                    {/* [#10] 제목 줄과 조작 줄을 명확히 나눈다.
                        '월간일정 열기'는 다른 패널의 '전체보기'와 같은 자리(제목 줄 오른쪽)로
                        옮겨, 조작이 몰린 아래 줄에서 혼자 떨어져 보이던 문제를 없앤다. */}
                    <HStack hAlign="between" vAlign="center" gap={2} wrap="wrap">
                      <HStack gap={2} vAlign="center">
                        <div style={{ ...iconBox('var(--color-background-green)'), color: 'var(--color-text-green)' }}>
                          <Icon icon={IconCalendar} size="sm" color="inherit" />
                        </div>
                        <VStack gap={0} align="start">
                          <Text type="body" weight="bold" color="primary">월간일정</Text>
                          <Text type="supporting" color="secondary">
                            {format(calendarMonth, 'yyyy년 M월', { locale: ko })}{isMonthLoading ? '' : ` · ${visibleMonthlySchedules.length}건`}
                            {isMonthLoading ? ' · 불러오는 중' : ''}
                          </Text>
                        </VStack>
                      </HStack>
                      <Button variant="ghost" size="sm" label="월간일정 열기" endContent={<Icon icon={IconChevronRight} size="xsm" />} onClick={() => onTabChange('schedule')} />
                    </HStack>

                    <div className="carev-dash-cal-head" style={{ marginTop: 'var(--spacing-2)' }}>
                      <HStack gap={1} vAlign="center">
                        <div style={{ display: 'flex', alignItems: 'center', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-inner)' }}>
                          <IconButton label="이전 달" variant="ghost" size="sm" icon={<Icon icon="chevronLeft" size="sm" />} onClick={() => setCalendarMonth((prev) => startOfMonth(subMonths(prev, 1)))} />
                          <IconButton label="다음 달" variant="ghost" size="sm" icon={<Icon icon="chevronRight" size="sm" />} onClick={() => setCalendarMonth((prev) => startOfMonth(addMonths(prev, 1)))} />
                        </div>
                        {/* 칸이 낮아 접힌 일정·휴무자를 한 번에 다 펼친다 */}
                        <Button
                          label={isCalExpanded ? '접기' : '펼치기'}
                          variant={isCalExpanded ? 'primary' : 'ghost'}
                          size="sm"
                          icon={<Icon icon={isCalExpanded ? IconChevronsUp : IconChevronsDown} size="sm" />}
                          onClick={() => setIsCalExpanded((v) => !v)}
                        />
                        <Button label="오늘" variant="ghost" size="sm" onClick={() => { setCalendarMonth(startOfMonth(new Date())); setSelectedDate(new Date()); }} />
                      </HStack>
                      {/* 읽기만 하는 숫자 둘을 한 덩어리로 묶는다 */}
                      <div className="carev-dash-cal-stat">
                        <button type="button" onClick={() => onTabChange('work')} title={todayVacationRosterText || '오늘 휴무자 없음'} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
                          <HStack gap={1} vAlign="center">
                            <span style={{ display: 'flex', color: 'var(--color-text-yellow)' }}>
                              <Icon icon={IconMoon} size="xsm" color="inherit" />
                            </span>
                            <Text type="supporting" color="secondary">휴무</Text>
                            <Text type="supporting" weight="bold" color="primary" hasTabularNumbers>{todayVacationCount}</Text>
                          </HStack>
                        </button>
                        <span className="carev-dash-cal-stat-sep" />
                        <HStack gap={1.5} vAlign="center">
                          <Icon icon={IconCircleCheckFilled} size="xsm" color="success" />
                          <Text type="supporting" color="secondary" hasTabularNumbers>{monthlyProgress.done}/{monthlyProgress.total}</Text>
                          <div role="progressbar" aria-label={scheduleFilterValues.length > 0 ? "필터한 일정 진행도" : "이번 달 일정 진행도"} aria-valuenow={monthlyProgress.percent} aria-valuemin={0} aria-valuemax={100} style={{ width: 48, height: 4, borderRadius: 'var(--radius-full)', background: 'var(--color-background-muted)', overflow: 'hidden' }}>
                            <div style={{ width: '100%', height: '100%', background: 'var(--color-background-green)', transformOrigin: 'left', transform: `scaleX(${monthlyProgress.percent / 100})`, transition: 'transform var(--duration-fast) var(--ease-standard)' }} />
                          </div>
                        </HStack>
                      </div>
                      {/* 범례는 색 점 — 이름은 마우스를 올리면 나온다.
                          점 앞에 '분류' 글자를 붙여 뜻 없는 점으로 보이지 않게 한다([#10]).
                          셀의 모바일용 도트(carev-dash-cal-dots)와 같은 클래스를 쓰면 이 규칙이
                          그쪽 미디어쿼리를 덮어 데스크탑에서 도트가 바 위에 겹쳐 되살아난다. */}
                      <span title="일정 분류 색상 — 점에 마우스를 올리면 이름이 보입니다">
                        <HStack gap={1} vAlign="center">
                          <Text type="supporting" color="secondary">분류</Text>
                          <div className="carev-dash-cal-legend">
                            {baseCategories.filter((c) => !c.hidden).map((cat) => (
                              <span key={cat.category} title={cat.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--spacing-1)' }}>
                                <span className="carev-dash-cal-dot" style={{ background: cat.color }} />
                              </span>
                            ))}
                            {customCategories.map((c) => (
                              <span key={`custom-${c.id}`} title={c.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--spacing-1)' }}>
                                <span className="carev-dash-cal-dot" style={{ background: c.color }} />
                              </span>
                            ))}
                          </div>
                        </HStack>
                      </span>
                      <div className="carev-dash-cal-head-fill" />
                      <SegmentedControl value={pane} onChange={(v) => changePane(v as CalendarPane)} label="달력 표시 내용" size="sm">
                        {CALENDAR_PANE_OPTIONS.map((option) => (
                          <SegmentedControlItem key={option.value} value={option.value} label={option.label} />
                        ))}
                      </SegmentedControl>
                      <Popover
                        isOpen={isScheduleFilterOpen}
                        onOpenChange={setIsScheduleFilterOpen}
                        label="일정 필터"
                        placement="below"
                        alignment="end"
                        content={
                          <ScheduleFilterPanel
                            values={scheduleFilterValues}
                            onChange={updateScheduleFilterValues}
                            labels={customCategories}
                            schedules={monthlySchedules}
                            fallbackName={filterPersonName}
                            isMine={isMineForFilter}
                          />
                        }
                      >
                        <Button
                          label={scheduleFilterButtonLabel(scheduleFilterValues, monthlySchedules, filterPersonName)}
                          variant={scheduleFilterValues.length > 0 ? 'primary' : 'ghost'}
                          size="sm"
                          icon={<Icon icon={IconUserCheck} size="sm" />}
                        />
                      </Popover>
                    </div>
                  </div>

              {/* 격자는 월간일정 탭과 같은 규칙 — 칸마다 아래·오른쪽 선을 긋고 바깥은 테두리로 닫는다.
                  칸 사이 여백(gap)을 쓰던 예전 방식은 선이 없어 날짜 경계가 흐릿했다. */}
              <div style={{ padding: 'var(--spacing-3) var(--spacing-4)', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1,
                    minHeight: 0,
                    border: GRID_LINE,
                    borderRadius: 'var(--radius-inner)',
                    overflow: 'hidden',
                  }}
                >
                <div style={{ display: 'grid', gridTemplateColumns: WEEK_GRID_COLUMNS, flexShrink: 0, borderBottom: GRID_LINE, background: 'var(--color-background-muted)' }}>
                  {['일','월','화','수','목','금','토'].map((d) => (
                    <div key={d} style={{ display: 'flex', height: 28, alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)', color: d === '일' ? 'var(--color-text-red)' : d === '토' ? 'var(--color-text-blue)' : 'var(--color-text-primary)' }}>{d}</div>
                  ))}
                </div>
                {/* 주 단위로 감싼다 — 여러 날 일정을 이어 그리는 바가 주 안에서 좌표를 잡기 때문.
                    행이 바닥값보다 낮아질 만큼 패널이 낮으면 잘리는 대신 스크롤한다 (월간일정 탭과 같은 안전판) */}
                <div ref={weeksAreaRef} className={isMonthLoading ? undefined : 'carev-content-in'} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflowY: 'auto' }}>
                {monthlyCalendarDays.weeks.map((week, weekIndex) => {
                  const layout = monthlyWeekBars[weekIndex];
                  // 펼침 모드에서는 행이 높이를 나눠 갖는 대신, 그 주에 실제로 그려야 하는
                  // 바 줄 수·휴무자 수만큼 키운다. 안 보이는 쪽(일정만/휴무만 보기)은 계산에서 뺀다.
                  let expandedMinHeight = DASH_CELL_DEFAULT_HEIGHT;
                  if (isCalExpanded) {
                    const laneCount = showsSchedules(pane) ? (layout?.laneCount ?? 0) : 0;
                    const barArea = DASH_BAR_AREA_TOP + laneCount * (DASH_BAR_HEIGHT + DASH_BAR_GAP) + 8;
                    const maxPeople = showsVacations(pane)
                      ? week.reduce((max, cell) => Math.max(max, monthVacations.get(cell.dayStr)?.length || 0), 0)
                      : 0;
                    const vacationArea = DASH_BAR_AREA_TOP + maxPeople * DASH_VACATION_ROW_HEIGHT + 8;
                    expandedMinHeight = Math.max(barArea, vacationArea, DASH_CELL_DEFAULT_HEIGHT);
                  }
                  return (
                <div
                  key={`week-${weekIndex}`}
                  style={{
                    position: 'relative',
                    display: 'grid',
                    gridTemplateColumns: WEEK_GRID_COLUMNS,
                    // 접힘: 남는 높이를 주끼리 나눠 갖는다 / 펼침: 내용이 요구하는 만큼 고정으로 자란다
                    flex: isCalExpanded ? '0 0 auto' : 1,
                    minHeight: isCalExpanded ? expandedMinHeight : DASH_CELL_FLOOR,
                  }}
                >
                  {week.map(({ date, dayStr, inMonth, todayFlag, dayOfWeek, scheduleCount, daySchedules }) => {
                    const hiddenCount = layout?.hiddenCounts[dayStr] || 0;
                    // 달을 넘기는 동안은 이전 달 데이터를 새 달 날짜에 얹지 않는다 — 뼈대만 보인다(2026-11-20)
                    const dayVacations = isMonthLoading ? [] : monthVacations.get(dayStr) || [];
                    const isLastWeek = weekIndex === monthlyCalendarDays.weeks.length - 1;
                    return (
                      <button
                        key={date.toISOString()}
                        type="button"
                        onClick={() => {
                          if (!inMonth) return;
                          setSelectedDate(date);
                          setShowDaySchedules(true);
                        }}
                        className={!inMonth ? undefined : todayFlag ? 'carev-dash-cal-cell carev-dash-cal-cell-today' : 'carev-dash-cal-cell carev-dash-cal-cell-day'}
                        style={{
                          position: 'relative', display: 'flex', height: '100%', minHeight: DASH_CELL_FLOOR,
                          flexDirection: 'column', alignItems: 'stretch', gap: 'var(--spacing-0-5)', padding: 'var(--spacing-1)', textAlign: 'left',
                          /* [#3] '오늘' 칸을 통째로 민트로 칠하면 큰 면적이 가장 먼저 눈에 들어온다.
                             칸 배경은 빼고, 날짜 숫자의 원형 배지(아래)만으로 오늘을 표시한다. */
                          background: 'transparent',
                          border: 'none',
                          // 격자선 — 마지막 열·마지막 주는 바깥 테두리와 겹치므로 긋지 않는다
                          borderRight: dayOfWeek === 6 ? 'none' : GRID_LINE,
                          borderBottom: isLastWeek ? 'none' : GRID_LINE,
                          opacity: inMonth ? 1 : 0.6,
                          cursor: !inMonth ? 'default' : 'pointer',
                        }}
                        disabled={!inMonth}
                      >
                        <span
                          style={{
                            // 날짜는 칸 왼쪽 위에 붙인다 (오른쪽은 휴무자 자리)
                            display: 'flex', height: 22, width: 22, flexShrink: 0, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start', borderRadius: 'var(--radius-full)', fontSize: 'var(--font-size-sm)',
                            ...(
                              !inMonth ? { color: 'var(--color-text-gray)' } :
                              todayFlag ? { background: 'var(--color-background-green)', fontWeight: 'var(--font-weight-bold)', color: 'var(--color-text-green)' } :
                              dayOfWeek === 0 ? { fontWeight: 'var(--font-weight-medium)', color: 'var(--color-text-red)' } :
                              dayOfWeek === 6 ? { fontWeight: 'var(--font-weight-medium)', color: 'var(--color-text-blue)' } :
                              { fontWeight: 'var(--font-weight-medium)', color: 'var(--color-text-primary)' }
                            ),
                          }}
                        >
                          {format(date, 'd')}
                        </span>
                        {/* 오른쪽(또는 칸 전체) 휴무자 명단 */}
                        {isMonthLoading && inMonth && (
                          <CalendarCellBars
                            seed={date.getDate() + date.getMonth() * 3}
                            barHeight={DASH_BAR_HEIGHT}
                            gap={DASH_BAR_GAP}
                            top={DASH_BAR_AREA_TOP}
                            inset={DASH_BAR_EDGE_INSET}
                            index={weekIndex + dayOfWeek}
                          />
                        )}
                        {!isMonthLoading && showsVacations(pane) && inMonth && (
                          <CalendarVacationPane
                            people={dayVacations}
                            // 그날 일정이 없으면 휴무자가 칸을 통째로 쓴다 (왼쪽이 빈 채로 남지 않게)
                            fraction={pane === 'both' && scheduleCount === 0 ? 1 : vacationPaneFraction(pane)}
                            maxVisible={dashVacationMaxVisible}
                            topOffset={DASH_BAR_AREA_TOP}
                            hasDivider={pane === 'both' && scheduleCount > 0}
                            roleByName={vacationRoleByName}
                          />
                        )}
                        {!isMonthLoading && showsSchedules(pane) && scheduleCount > 0 && inMonth && (
                          <>
                            {/* 모바일: 도트 표시 (일정 색상 그대로) */}
                            <div className="carev-dash-cal-dots" style={{ alignItems: 'center', justifyContent: 'flex-start', gap: 'var(--spacing-0-5)' }}>
                              {/* 펼침 모드면 도트도 전부 — 모바일에서 "+N"만 남는 걸 피한다 */}
                              {daySchedules.slice(0, isCalExpanded ? daySchedules.length : 3).map((schedule, i) => (
                                <div
                                  key={`${schedule.id}-dot-${i}`}
                                  style={{
                                    height: 5,
                                    width: 5,
                                    borderRadius: 'var(--radius-full)',
                                    background: getScheduleColor(schedule),
                                    opacity: schedule.isCompleted ? 0.35 : 1,
                                  }}
                                />
                              ))}
                              {!isCalExpanded && scheduleCount > 3 && (
                                <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 'var(--font-weight-bold)', lineHeight: 'var(--text-display-1-leading)', color: 'var(--color-text-gray)' }}>+{scheduleCount - 3}</span>
                              )}
                            </div>
                            {/* 데스크탑: 일정 제목은 주 단위 바 오버레이가 그린다(여러 날 일정을 한 줄로 잇기 위해).
                                여기서는 줄 수 제한에 걸려 못 그린 개수만 셀 아래에 남긴다. */}
                            {hiddenCount > 0 && (
                              // 행이 낮으면 이 자리가 바 오버레이와 겹친다 — z-index와 바탕색을 줘서
                              // 바 위에서도 읽히게 한다. 안 그러면 "숨은 일정이 있다"는 표시 자체가 숨는다.
                              <div className="carev-dash-cal-chips" style={{ position: 'relative', zIndex: 1, marginTop: 'auto', justifyContent: 'flex-start', width: `calc(${schedulePaneFraction(pane) * 100}% - var(--spacing-1))` }}>
                                {/* 문구는 월간일정 달력과 같게 — 같은 뜻인데 다르게 적으면 다른 수로 읽힌다 */}
                                <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 'var(--font-weight-bold)', color: 'var(--color-text-gray)', background: 'var(--color-background-card)', borderRadius: 'var(--radius-inner)', padding: '0 var(--spacing-0-5)' }}>
                                  +{hiddenCount}개
                                </span>
                              </div>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}

                  {/* 여러 날 일정을 하나의 바로 이어서 표시하는 오버레이 (월간일정 탭과 같은 규칙) */}
                  <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} className="carev-dash-cal-bars">
                    {!isMonthLoading && showsSchedules(pane) && layout?.bars.flatMap((bar) =>
                      buildBarSegments(bar, pane, (col) => {
                        const day = week[col];
                        return !!day && (monthVacations.get(day.dayStr)?.length ?? 0) > 0;
                      }).map((segment) => {
                      const schedule = bar.schedule;
                      const color = getScheduleColor(schedule);
                      const done = !!schedule.isCompleted;
                      const leftInset = segment.continuesBefore ? 0 : DASH_BAR_EDGE_INSET;
                      const rightInset = segment.continuesAfter ? 0 : DASH_BAR_EDGE_INSET;
                      const startRadius = segment.continuesBefore ? '0' : 'var(--radius-inner)';
                      const endRadius = segment.continuesAfter ? '0' : 'var(--radius-inner)';
                      return (
                        <button
                          key={`${schedule.id}-${weekIndex}-${segment.startCol}`}
                          type="button"
                          title={done ? `${schedule.title} (수행완료)` : schedule.title}
                          onClick={(e) => {
                            e.stopPropagation();
                            openSchedule(schedule);
                          }}
                          style={{
                            position: 'absolute',
                            top: DASH_BAR_AREA_TOP + bar.lane * (DASH_BAR_HEIGHT + DASH_BAR_GAP),
                            left: `calc(${segment.leftPct}% + ${leftInset}px)`,
                            width: `calc(${segment.widthPct}% - ${leftInset + rightInset}px)`,
                            height: DASH_BAR_HEIGHT,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 'var(--spacing-0-5)',
                            padding: '0 var(--spacing-1)',
                            /* 월간일정 탭과 같은 규칙 — 아직 수행하지 않은 일정은 진한 색으로
                               칠해 한눈에 남은 일이 보이게 하고, 수행완료는 연한 배경 + 테두리로
                               물러나게 한다 (현장 요청: "수행하지 않은 예정 업무는 진한 색으로").
                               글자는 [#11]에서 키운 크기를 유지하고, 진한 배경 위 글자색은
                               배경 밝기에 맞춰 대비가 나는 색을 고른다. */
                            border: done ? `1px solid ${color}` : '1px solid transparent',
                            borderRadius: `${startRadius} ${endRadius} ${endRadius} ${startRadius}`,
                            background: done ? withAlpha(color, 0.14) : color,
                            color: done ? 'var(--color-text-primary)' : getScheduleTextColor(color),
                            opacity: done ? 0.85 : 0.9,
                            fontSize: 'var(--font-size-sm)',
                            fontWeight: 'var(--font-weight-medium)',
                            lineHeight: '15px',
                            overflow: 'hidden',
                            whiteSpace: 'nowrap',
                            cursor: 'pointer',
                            pointerEvents: 'auto',
                          }}
                        >
                          {segment.continuesBefore && <span style={{ flexShrink: 0 }}>◀</span>}
                          {done && <Icon icon={IconCircleCheckFilled} size="xsm" color="inherit" />}
                          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: done ? 'line-through' : 'none' }}>
                            {schedule.title}
                          </span>
                          {segment.continuesAfter && <span style={{ flexShrink: 0 }}>▶</span>}
                        </button>
                      );
                      })
                    )}
                  </div>
                </div>
                  );
                })}
                </div>
                </div>
              </div>
            </VStack>
          </Card>
        </div>
      </motion.div>

      {/* 날짜별 일정 목록 */}
      <Dialog
        isOpen={showDaySchedules}
        onOpenChange={(open) => { if (!open) setShowDaySchedules(false); }}
        purpose="info"
        width={480}
      >
        <Layout
          header={
            <DialogHeader
              title={isToday(selectedDate) ? '오늘의 일정' : format(selectedDate, 'M월 d일 (EEEE)', { locale: ko })}
              subtitle={`총 ${selectedSchedules.length}개의 일정 · 완료 ${selectedSchedules.filter((s) => s.isCompleted).length}개 · 휴무 ${selectedDayVacations.length}명`}
              onOpenChange={(open) => { if (!open) setShowDaySchedules(false); }}
            />
          }
          content={
            <LayoutContent>
              {/* 그날 휴무자 — 달력 칸에는 몇 명만 보이므로 여기서 전부 펼친다 */}
              {selectedDayVacations.length > 0 && (
                <div style={{ marginBottom: 'var(--spacing-4)' }}>
                  <VStack gap={1.5}>
                    <Text type="label" weight="semibold" color="secondary">휴무자</Text>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--spacing-1)' }}>
                      {selectedDayVacations.map((person) => (
                        <span
                          key={person.id}
                          title={`${person.name} · ${person.kindLabel}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '2px var(--spacing-2) 2px 2px',
                            borderRadius: 'var(--radius-full)',
                            border: '1px solid var(--color-border)',
                            background: 'var(--color-background-muted)',
                          }}
                        >
                          {/* 그 직원 사진(2026-11-16) + 이름 + 종류 원 — 월간일정 날짜 패널과 같은 알약 */}
                          <MemberAvatar name={person.name} id={person.userId} size={20} />
                          <Text type="supporting" color="primary">{person.name}</Text>
                          <span style={vacationKindBadgeStyle(person.color)}>{person.short}</span>
                        </span>
                      ))}
                    </div>
                  </VStack>
                </div>
              )}
              {selectedSchedules.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 'var(--spacing-3)', padding: 'var(--spacing-8) 0' }}>
                  <EmptyState
                    isCompact
                    title={`${format(selectedDate, 'M월 d일')} 일정이 없습니다`}
                    icon={<Icon icon={IconClock} size="lg" color="secondary" />}
                  />
                </div>
              ) : (
                <VStack gap={0}>
                  {selectedSchedules.map((schedule, idx) => (
                    /* ClickableRow(button) 안에 '수행완료' Button이 중첩되던 자리 —
                       중첩 버튼은 보조기술에서 안쪽 버튼이 사라진다. 완료 버튼을 행 밖 형제로 빼고
                       클릭 영역(ClickableRow)은 내용까지만 감싼다. */
                    <div
                      key={schedule.id}
                      className="carev-dash-timeline"
                      style={{ display: 'flex', gap: 'var(--spacing-1)', borderRadius: 'var(--radius-inner)', padding: '0 var(--spacing-2)', margin: '0 calc(var(--spacing-2) * -1)' }}
                    >
                    <ClickableRow
                      label={`일정 상세 보기: ${schedule.title}`}
                      style={{ display: 'flex', gap: 'var(--spacing-3)', flex: 1, minWidth: 0 }}
                      onClick={() => {
                        setShowDaySchedules(false);
                        openSchedule(schedule);
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
                        <div style={{ width: 10, height: 10, borderRadius: 'var(--radius-full)', background: getScheduleColor(schedule), boxShadow: `0 0 0 4px ${withAlpha(getScheduleColor(schedule), 0.15)}`, flexShrink: 0, marginTop: 'var(--spacing-1-5)', opacity: schedule.isCompleted ? 0.4 : 1 }} />
                        {idx < selectedSchedules.length - 1 && (
                          <div style={{ width: 2, flex: 1, background: 'var(--color-background-muted)', margin: 'var(--spacing-1) 0' }} />
                        )}
                      </div>
                      <div style={{ paddingBottom: 'var(--spacing-4)', flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-2)' }}>
                          <Text type="supporting" weight="semibold" color="accent" hasTabularNumbers>
                            {schedule.isAllDay ? '종일' : scheduleWhenText(schedule).time}
                          </Text>
                          {(schedule.label?.name || schedule.category) && <Badge variant="neutral" label={schedule.label?.name || getCategoryLabel(schedule.category)} />}
                          {schedule.isCompleted && <Badge variant="green" label="수행완료" />}
                          {hasTasks(schedule) && !schedule.isCompleted && (
                            <Badge
                              variant="neutral"
                              label={`할 일 ${schedule.taskCompleted || 0}/${schedule.taskTotal}`}
                            />
                          )}
                        </div>
                        <div style={{ marginTop: 'var(--spacing-0-5)', textDecoration: schedule.isCompleted ? 'line-through' : 'none', opacity: schedule.isCompleted ? 0.6 : 1 }}>
                          <Text as="p" type="body" weight="semibold" color="primary" maxLines={1}>{schedule.title}</Text>
                        </div>
                        {schedule.location && (
                          <Text as="p" type="supporting" color="secondary" maxLines={1}>{schedule.location}</Text>
                        )}
                        {/* 담당자 사진 + 이름(2026-11-16) */}
                        {schedule.managerName && (
                          <div style={{ marginTop: 'var(--spacing-1-5)', fontSize: 'var(--font-size-base)' }}>
                            <MemberName
                              name={schedule.managerName}
                              id={schedule.managerId}
                              type={schedule.managerType}
                              size={20}
                              suffix="담당"
                            />
                          </div>
                        )}
                      </div>
                      <div style={{ flexShrink: 0, alignSelf: 'center', display: 'flex', alignItems: 'center' }}>
                        <Icon icon={IconChevronRight} size="sm" color="secondary" />
                      </div>
                    </ClickableRow>
                    {!hasTasks(schedule) && canToggleCompletion(schedule) && (
                      <div style={{ flexShrink: 0, alignSelf: 'center', display: 'flex' }}>
                        <Button
                          variant={schedule.isCompleted ? 'secondary' : 'primary'}
                          size="sm"
                          label={schedule.isCompleted ? '완료 해제' : '수행완료'}
                          isLoading={togglingScheduleId === schedule.id}
                          isDisabled={togglingScheduleId === schedule.id}
                          onClick={() => handleToggleCompletion(schedule, !schedule.isCompleted)}
                        />
                      </div>
                    )}
                    </div>
                  ))}
                </VStack>
              )}
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="between" vAlign="center">
                <Button
                  label="월간일정 전체보기"
                  variant="ghost"
                  onClick={() => {
                    setShowDaySchedules(false);
                    onTabChange('schedule');
                  }}
                />
                <HStack gap={2}>
                  <Button
                    label="닫기"
                    variant="secondary"
                    onClick={() => setShowDaySchedules(false)}
                  />
                  {/* 탭 이동 없이 이 자리에서 바로 등록한다 — 날짜는 이미 채워져 있다 */}
                  <Button
                    label="일정 추가"
                    variant="primary"
                    icon={<Icon icon={IconPlus} size="sm" />}
                    onClick={() => {
                      setShowDaySchedules(false);
                      setShowCreateSchedule(true);
                    }}
                  />
                </HStack>
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      {/* 일정 상세 — 월간일정(ScheduleCalendar)과 같은 Astryx Dialog를 쓴다.
          Dialog가 backdrop·ESC·포커스 트랩·애니메이션을 자체 처리한다. */}
      <Dialog
        isOpen={!!selectedSchedule}
        onOpenChange={(open) => { if (!open) setSelectedSchedule(null); }}
        purpose="info"
        width={640}
      >
        {selectedSchedule && (
          <Layout
            header={
              <DialogHeader
                title={selectedSchedule.title}
                subtitle={selectedSchedule.label?.name || (selectedSchedule.category ? getCategoryLabel(selectedSchedule.category) : undefined)}
                onOpenChange={(open) => { if (!open) setSelectedSchedule(null); }}
              />
            }
            content={
              <LayoutContent>
              <VStack gap={4} align="stretch">
                {/* 상태 배지 */}
                {selectedSchedule.isAllDay && (
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <Badge variant="neutral" label="종일" />
                  </HStack>
                )}

                {/* 수행 상태 — 월간일정 탭 상세 모달과 동일 */}
                {(() => {
                  const liveTasks = detailTasks || [];
                  const liveHasTasks = detailTasks ? liveTasks.length > 0 : hasTasks(selectedSchedule);
                  return (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--spacing-2)',
                        padding: 'var(--spacing-3)',
                        borderRadius: 'var(--radius-inner)',
                        border: `1px solid ${selectedSchedule.isCompleted ? 'var(--color-border-green)' : 'var(--color-border)'}`,
                        background: selectedSchedule.isCompleted ? 'var(--color-background-green)' : 'var(--color-background-muted)',
                      }}
                    >
                      <Icon icon={IconCircleCheck} size="md" color={selectedSchedule.isCompleted ? 'success' : 'tertiary'} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Text type="body" weight="medium" color="primary">
                          {selectedSchedule.isCompleted ? '수행완료' : '진행 예정'}
                        </Text>
                        {selectedSchedule.isCompleted && selectedSchedule.completedByName && (
                          <Text type="supporting" color="secondary">{selectedSchedule.completedByName} 완료</Text>
                        )}
                        {!selectedSchedule.isCompleted && liveHasTasks && (
                          <Text type="supporting" color="secondary">
                            담당자가 할 일을 모두 체크하면 완료됩니다
                          </Text>
                        )}
                        {!selectedSchedule.isCompleted && !liveHasTasks && selectedSchedule.managerId != null && !canToggleCompletion(selectedSchedule) && (
                          <Text type="supporting" color="secondary">
                            담당자{selectedSchedule.managerName ? `(${selectedSchedule.managerName})` : ''}만 완료 처리할 수 있습니다
                          </Text>
                        )}
                      </div>
                      {!liveHasTasks && canToggleCompletion(selectedSchedule) && (
                        <Button
                          label={selectedSchedule.isCompleted ? '완료 해제' : '수행완료 체크'}
                          variant={selectedSchedule.isCompleted ? 'secondary' : 'primary'}
                          size="sm"
                          isLoading={togglingScheduleId === selectedSchedule.id}
                          isDisabled={togglingScheduleId === selectedSchedule.id}
                          onClick={() => handleToggleCompletion(selectedSchedule, !selectedSchedule.isCompleted)}
                        />
                      )}
                    </div>
                  );
                })()}

                {/* 할 일 (담당자별 업무) — 월간일정 탭과 동일 */}
                {(() => {
                  const tasks = detailTasks || [];
                  const done = tasks.filter((t) => t.isCompleted).length;
                  const percent = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0;
                  const assigneeOptions = [
                    { value: '', label: '담당자 미지정' },
                    ...members
                      .filter((m) => m.id != null && m.name)
                      .map((m) => ({ value: String(m.id), label: m.name as string })),
                  ];

                  return (
                    <div style={{ paddingTop: 'var(--spacing-4)', borderTop: '1px solid var(--color-border)' }}>
                      <VStack gap={3}>
                        <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
                          <HStack gap={2} vAlign="center">
                            <Icon icon={IconChecklist} size="md" color="tertiary" />
                            <Text type="label" weight="medium">할 일</Text>
                          </HStack>
                          {tasks.length > 0 && (
                            <HStack gap={2} vAlign="center">
                              <Text type="supporting" color="secondary" hasTabularNumbers>
                                진행 {done}/{tasks.length}
                              </Text>
                              <div
                                role="progressbar"
                                aria-label="할 일 진행도"
                                aria-valuenow={percent}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                style={{ width: 100, height: 6, borderRadius: 'var(--radius-full)', background: 'var(--color-background-muted)', overflow: 'hidden' }}
                              >
                                <div style={{ width: '100%', height: '100%', background: 'var(--color-background-green)', transformOrigin: 'left', transform: `scaleX(${percent / 100})`, transition: 'transform var(--duration-fast) var(--ease-standard)' }} />
                              </div>
                              <Text type="supporting" weight="semibold" color="primary" hasTabularNumbers>{percent}%</Text>
                            </HStack>
                          )}
                        </HStack>

                        {detailTasks === null ? (
                          <Text type="supporting" color="secondary">할 일을 불러오는 중...</Text>
                        ) : tasks.length === 0 ? (
                          <Text type="supporting" color="secondary">
                            아직 등록된 할 일이 없습니다. 이 일정에서 해야 할 업무와 담당자를 추가해보세요.
                          </Text>
                        ) : null}

                        {tasks.map((task) => (
                          <div
                            key={task.id}
                            style={{
                              padding: 'var(--spacing-3)',
                              borderRadius: 'var(--radius-inner)',
                              border: `1px solid ${task.isCompleted ? 'var(--color-border-green)' : 'var(--color-border)'}`,
                              background: task.isCompleted ? 'var(--color-background-green)' : 'var(--color-background-card)',
                            }}
                          >
                            {editingTaskId === task.id ? (
                              <VStack gap={2}>
                                <TextInput
                                  label="할 일 내용"
                                  isLabelHidden
                                  value={editTaskForm.content}
                                  onChange={(value) => setEditTaskForm((prev) => ({ ...prev, content: value }))}
                                  placeholder="할 일 내용"
                                />
                                <Selector
                                  label="담당자"
                                  isLabelHidden
                                  width="100%"
                                  value={editTaskForm.assigneeMemberId}
                                  options={assigneeOptions}
                                  onChange={(value) => setEditTaskForm((prev) => ({ ...prev, assigneeMemberId: value ?? '' }))}
                                />
                                <HStack gap={2} hAlign="end">
                                  <Button label="취소" variant="ghost" size="sm" onClick={() => setEditingTaskId(null)} />
                                  <Button
                                    label="저장"
                                    variant="primary"
                                    size="sm"
                                    isLoading={taskBusyId === task.id}
                                    isDisabled={taskBusyId === task.id || !editTaskForm.content.trim()}
                                    onClick={handleUpdateDetailTask}
                                  />
                                </HStack>
                              </VStack>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--spacing-2)' }}>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ textDecoration: task.isCompleted ? 'line-through' : 'none', opacity: task.isCompleted ? 0.65 : 1 }}>
                                    <Text type="body" weight="medium" color="primary">{task.content}</Text>
                                  </div>
                                  <div style={{ marginTop: 'var(--spacing-1)' }}>
                                    <HStack gap={1.5} vAlign="center" wrap="wrap">
                                      {task.assigneeName ? (
                                        <span className="carev-dash-person-pill">
                                          <MemberAvatar name={task.assigneeName} id={task.assigneeMemberId} size={20} />
                                          <Text type="supporting" color="primary">{task.assigneeName}</Text>
                                        </span>
                                      ) : (
                                        <Badge variant="neutral" label="담당자 미지정" />
                                      )}
                                      {task.isCompleted && task.completedAt && (
                                        <Text type="supporting" color="secondary">
                                          {task.completedByName ? `${task.completedByName} · ` : ''}
                                          {formatListDateTime(task.completedAt)}
                                        </Text>
                                      )}
                                    </HStack>
                                  </div>
                                </div>
                                <HStack gap={1} vAlign="center">
                                  {canCompleteTask(task) && (
                                    <Button
                                      label={task.isCompleted ? '완료 해제' : '완료'}
                                      variant={task.isCompleted ? 'ghost' : 'primary'}
                                      size="sm"
                                      isLoading={taskBusyId === task.id}
                                      isDisabled={taskBusyId === task.id}
                                      onClick={() => handleToggleDetailTask(task, !task.isCompleted)}
                                    />
                                  )}
                                  {canEditTask(task) && (
                                    <>
                                      <Button
                                        label="할 일 수정"
                                        variant="ghost"
                                        size="sm"
                                        isIconOnly
                                        icon={<Icon icon={IconPencil} size="sm" />}
                                        onClick={() => {
                                          setEditingTaskId(task.id);
                                          setEditTaskForm({
                                            content: task.content,
                                            assigneeMemberId: task.assigneeMemberId ? String(task.assigneeMemberId) : '',
                                          });
                                        }}
                                      />
                                      <Button
                                        label="할 일 삭제"
                                        variant="ghost"
                                        size="sm"
                                        isIconOnly
                                        icon={<Icon icon={IconTrash} size="sm" />}
                                        isDisabled={taskBusyId === task.id}
                                        onClick={() => handleDeleteDetailTask(task)}
                                      />
                                    </>
                                  )}
                                </HStack>
                              </div>
                            )}
                          </div>
                        ))}

                        {/* 할 일 추가 — 기관 구성원 누구나 */}
                        <div style={{ padding: 'var(--spacing-3)', borderRadius: 'var(--radius-inner)', background: 'var(--color-background-muted)' }}>
                          <VStack gap={2}>
                            <TextInput
                              label="할 일 추가"
                              value={newTaskContent}
                              onChange={setNewTaskContent}
                              placeholder="예) 소방점검표 작성"
                            />
                            <Selector
                              label="담당자"
                              width="100%"
                              value={newTaskAssignee}
                              options={assigneeOptions}
                              onChange={(value) => setNewTaskAssignee(value ?? '')}
                            />
                            <HStack hAlign="end">
                              <Button
                                label="할 일 추가"
                                variant="secondary"
                                size="sm"
                                icon={<Icon icon={IconPlus} size="sm" />}
                                isLoading={isAddingTask}
                                isDisabled={isAddingTask || !newTaskContent.trim()}
                                onClick={handleAddDetailTask}
                              />
                            </HStack>
                          </VStack>
                        </div>
                      </VStack>
                    </div>
                  );
                })()}
                {/* 날짜 */}
                <HStack gap={3} vAlign="start">
                  <div style={{ ...iconBox('var(--color-background-teal)'), color: 'var(--color-text-teal)', marginTop: 'var(--spacing-0-5)' }}>
                    <Icon icon={IconCalendar} size="sm" color="inherit" />
                  </div>
                  <VStack gap={0} align="start">
                    <Text type="supporting" weight="medium" color="secondary">날짜</Text>
                    <Text type="body" weight="medium" color="primary">
                      {selectedSchedule.startDate ? format(new Date(selectedSchedule.startDate), 'yyyy년 M월 d일 (EEEE)', { locale: ko }) : '-'}
                      {selectedSchedule.endDate && selectedSchedule.startDate !== selectedSchedule.endDate && (
                        <> ~ {format(new Date(selectedSchedule.endDate), 'M월 d일 (EEEE)', { locale: ko })}</>
                      )}
                    </Text>
                  </VStack>
                </HStack>

                {/* 시간 */}
                {!selectedSchedule.isAllDay && (selectedSchedule.startTime || selectedSchedule.endTime) && (
                  <HStack gap={3} vAlign="start">
                    <div style={{ ...iconBox('var(--color-background-purple)'), color: 'var(--color-text-purple)', marginTop: 'var(--spacing-0-5)' }}>
                      <Icon icon={IconClock} size="sm" color="inherit" />
                    </div>
                    <VStack gap={0} align="start">
                      <Text type="supporting" weight="medium" color="secondary">시간</Text>
                      <Text type="body" weight="medium" color="primary">
                        {selectedSchedule.startTime || ''}
                        {selectedSchedule.endTime && ` ~ ${selectedSchedule.endTime}`}
                      </Text>
                    </VStack>
                  </HStack>
                )}

                {/* 장소 */}
                {selectedSchedule.location && (
                  <HStack gap={3} vAlign="start">
                    <div style={{ ...iconBox('var(--color-background-green)'), color: 'var(--color-text-green)', marginTop: 'var(--spacing-0-5)' }}>
                      <Icon icon={IconMapPin} size="sm" color="inherit" />
                    </div>
                    <VStack gap={0} align="start">
                      <Text type="supporting" weight="medium" color="secondary">장소</Text>
                      <Text type="body" weight="medium" color="primary">{selectedSchedule.location}</Text>
                    </VStack>
                  </HStack>
                )}

                {/* 설명 */}
                {(selectedSchedule.description || selectedSchedule.content) && (
                  <HStack gap={3} vAlign="start">
                    <div style={{ ...iconBox('var(--color-background-yellow)'), color: 'var(--color-text-yellow)', marginTop: 'var(--spacing-0-5)' }}>
                      <Icon icon={IconAlignLeft} size="sm" color="inherit" />
                    </div>
                    <VStack gap={0} align="start">
                      <Text type="supporting" weight="medium" color="secondary">설명</Text>
                      <Text type="body" color="primary"><span style={{ whiteSpace: 'pre-wrap' }}>{selectedSchedule.description || selectedSchedule.content}</span></Text>
                    </VStack>
                  </HStack>
                )}

                {/* 담당자 — 참석자와 구분 표시 */}
                {selectedSchedule.managerName && (
                  <HStack gap={3} vAlign="start">
                    <div style={{ ...iconBox('var(--color-background-teal)'), color: 'var(--color-text-teal)', marginTop: 'var(--spacing-0-5)' }}>
                      <Icon icon={IconUsers} size="sm" color="inherit" />
                    </div>
                    <VStack gap={1} align="start">
                      <Text type="supporting" weight="medium" color="secondary">담당자</Text>
                      {/* 사진 달린 이름(2026-11-18) — 월간일정 상세와 같은 모양 */}
                      <MemberName
                        name={selectedSchedule.managerName}
                        id={selectedSchedule.managerId}
                        type={selectedSchedule.managerType}
                        size={24}
                      />
                    </VStack>
                  </HStack>
                )}

                {/* 참석자 */}
                {selectedSchedule.participants && selectedSchedule.participants.length > 0 && (
                  <HStack gap={3} vAlign="start">
                    <div style={{ ...iconBox('var(--color-background-red)'), color: 'var(--color-text-red)', marginTop: 'var(--spacing-0-5)' }}>
                      <Icon icon={IconUsers} size="sm" color="inherit" />
                    </div>
                    <VStack gap={1} align="start">
                      <Text type="supporting" weight="medium" color="secondary">참석자</Text>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--spacing-1-5)' }}>
                        {selectedSchedule.participants.map((p, i) => (
                          <span key={i} className="carev-dash-person-pill">
                            <MemberAvatar name={p.memberName || p.userName || '참석자'} id={p.userId} size={20} />
                            <Text type="supporting" color="primary">{p.memberName || p.userName || '참석자'}</Text>
                          </span>
                        ))}
                      </div>
                    </VStack>
                  </HStack>
                )}
              </VStack>
              </LayoutContent>
            }
            footer={
              <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end" vAlign="center">
                <Button
                  label="월간일정에서 보기"
                  variant="ghost"
                  onClick={() => {
                    const target = selectedSchedule;
                    setSelectedSchedule(null);
                    if (target?.startDate && onOpenSchedule) onOpenSchedule({ id: String(target.id), startDate: target.startDate });
                    else onTabChange('schedule');
                  }}
                />
                <Button
                  label="닫기"
                  variant="secondary"
                  onClick={() => setSelectedSchedule(null)}
                />
              </HStack>
              </LayoutFooter>
            }
          />
        )}
      </Dialog>

      {/* 접속 시 오늘 일정 알림 — 하루 1회 */}
      <Dialog
        isOpen={showTodayScheduleAlert}
        onOpenChange={(o) => { if (!o) dismissTodayScheduleAlert(); }}
        purpose="info"
        width={440}
      >
        <Layout
          header={
            <DialogHeader
              title={`오늘 일정 ${schedules.length}건`}
              onOpenChange={(o) => { if (!o) dismissTodayScheduleAlert(); }}
            />
          }
          content={
            <LayoutContent>
              <VStack gap={3}>
                <Text type="supporting" color="secondary">
                  {format(new Date(), 'M월 d일 (EEEE)', { locale: ko })} 예정된 일정입니다.
                </Text>
                {/* 시각 순(종일 먼저)으로 다섯 줄까지 — 줄마다 분류·장소·담당과 담당 사진(2026-11-16, 앱 오늘 일정과 같은 모양).
                    예전엔 등록 순서라 시각이 뒤섞였고 시각·제목만 있었다. */}
                <div>
                  {[...schedules].sort(compareScheduleTime).slice(0, 5).map((schedule, idx) => {
                    const sub = [
                      schedule.label?.name || getCategoryLabel(schedule.category),
                      schedule.location?.trim() || null,
                      schedule.managerName ? `${schedule.managerName} 담당` : null,
                    ].filter(Boolean).join(' · ');
                    return (
                      <div
                        key={schedule.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 'var(--spacing-3)',
                          padding: 'var(--spacing-2-5, 10px) 0',
                          borderTop: idx === 0 ? 'none' : '1px solid var(--color-border)',
                        }}
                      >
                        <div style={{ minWidth: 44, flexShrink: 0 }}>
                          <Text type="body" weight="semibold" color="primary" hasTabularNumbers>
                            {schedule.isAllDay ? '종일' : (schedule.startTime || '').slice(0, 5) || '-'}
                          </Text>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Text type="body" weight="semibold" color="primary" maxLines={1}>{schedule.title}</Text>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, minWidth: 0 }}>
                            <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: getScheduleColor(schedule) }} />
                            <Text type="supporting" color="secondary" maxLines={1}>{sub}</Text>
                          </div>
                        </div>
                        {schedule.managerName && (
                          <MemberAvatar
                            name={schedule.managerName}
                            id={schedule.managerId}
                            type={schedule.managerType}
                            size={32}
                          />
                        )}
                      </div>
                    );
                  })}
                  {schedules.length > 5 && (
                    <div style={{ paddingTop: 'var(--spacing-2)' }}>
                      <Text type="supporting" color="secondary">외 {schedules.length - 5}건</Text>
                    </div>
                  )}
                </div>
              </VStack>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end">
                <Button label="닫기" variant="ghost" onClick={dismissTodayScheduleAlert} />
                <Button
                  label="일정 보기"
                  variant="primary"
                  onClick={() => { dismissTodayScheduleAlert(); onTabChange('schedule'); }}
                />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      <ConfirmContainer />
      <ScheduleCreateDialog
        isOpen={showCreateSchedule}
        initialDate={selectedDate}
        onClose={() => setShowCreateSchedule(false)}
        onCreated={reloadCalendarMonth}
      />
    </div>
  );
}

/** 문장 안 전화번호(괄호 포함)를 줄바꿈 없이 한 덩어리로 — "(1577-" / "1389)"처럼 하이픈에서 갈리지 않게 */
function keepPhoneNumbersTogether(text: string): ReactNode {
  const parts = text.split(/(\(?\d{2,4}-\d{3,4}(?:-\d{4})?\)?)/);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} style={{ whiteSpace: 'nowrap' }}>
        {part}
      </span>
    ) : (
      part
    ),
  );
}
