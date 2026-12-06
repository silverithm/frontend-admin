'use client';

import MemberAvatar, { MemberName } from '@/components/MemberAvatar';
import { compareScheduleTime } from '@/components/ScheduleDetailParts';
import { useState, useEffect, useMemo, useCallback, type CSSProperties, type ReactNode } from 'react';
import { format, startOfMonth, endOfMonth, addDays } from 'date-fns';
import { ko } from 'date-fns/locale';
import { motion } from 'framer-motion';
import '@/styles/staff.css';
import { Text } from '@astryxdesign/core/Text';
import { ClickableRow } from '@/components/ClickableRow';
import DashboardClock from '@/components/DashboardClock';
import { Card } from '@astryxdesign/core/Card';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Icon } from '@astryxdesign/core/Icon';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import DashboardSkeleton from './DashboardSkeleton';
import { CountUp } from './CountUp';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import {
  IconUsers,
  IconCalendar,
  IconCircleCheck,
  IconMoon,
  IconSpeakerphone,
  IconFileText,
  IconClock,
  IconMapPin,
  IconAlignLeft,
  IconChevronRight,
  IconChecklist,
  IconUserCheck,
  IconNews,
  IconPencil,
  IconTrash,
  IconPlus,
  IconCalendarPlus,
  IconFilePlus,
  IconClockCheck,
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
  deleteScheduleTask, getScheduleCategorySettings,
  getAttendanceDaily, getAttendanceSite, getMyAttendanceToday, type AttendanceDailyRow } from '@/lib/apiService';
import { summarizeDailyAttendance, attendanceHeadline, attendanceRowId } from '@/lib/dashboardAttendance';
import { seoulToday, toHm } from '@/lib/attendanceDisplay';
import WorkTaskSection from '@/components/WorkTask/WorkTaskSection';
import { FitChips } from '@/components/dashboard/FitChips';
import { useOrgPresenceStore } from '@/lib/orgPresenceStore';
import { getMyChatUserId } from '@/lib/chatIdentity';
import { useVisiblePolling } from '@/lib/useVisiblePolling';
import { getScheduleColor, SCHEDULE_CATEGORIES, ScheduleCategorySetting, DEFAULT_CATEGORY_SETTINGS } from '@/types/schedule';
import { useConfirm } from '@/components/ConfirmDialog';
import ScheduleCreateDialog from '@/components/ScheduleCreateDialog';
import { toVacationPerson, vacationKindBadgeStyle, type RawPerson, type VacationPerson } from '@/lib/monthVacations';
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
  const [tomorrowVacationPeople, setTomorrowVacationPeople] = useState<VacationPerson[]>([]);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  /** 대시보드에서 여는 일정 등록 창의 날짜 — 오늘 */
  const [selectedDate] = useState<Date>(() => new Date());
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
  const [togglingScheduleId, setTogglingScheduleId] = useState<string | null>(null);
  const [myTasks, setMyTasks] = useState<ScheduleTask[]>([]);
  const [taskBusyId, setTaskBusyId] = useState<string | null>(null);
  // null = 아직 불러오는 중 (빈 배열이면 불러오지 못했거나 소식이 없음)
  const [newsItems, setNewsItems] = useState<NewsItem[] | null>(null);
  // 기본 구분의 기관별 상태 (이름·색 변경, 숨김) — 오늘의 일정 줄의 구분명에 반영
  const [baseCategories, setBaseCategories] = useState<ScheduleCategorySetting[]>(DEFAULT_CATEGORY_SETTINGS);
  useEffect(() => {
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
    }
  }, []);

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      // 휴무는 내일까지 받는다 — 휴무자 칸 아래 '내일 휴무' 한 줄
      const tomorrowStr = format(addDays(new Date(), 1), 'yyyy-MM-dd');

      // 직원은 기본 데이터만 로드, 관리자는 전체 데이터 로드
      const apiCalls = isAdmin
        ? [
            getAllMembers(),
            getAllVacationRequests(),
            getApprovalRequests({ status: 'PENDING' }),
            getPendingJoinRequests(),
            getSchedules(todayStr, todayStr),
            getVacationCalendar(todayStr, tomorrowStr),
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
            getVacationCalendar(todayStr, tomorrowStr),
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
          const tomorrowRaw = datesObj[tomorrowStr]?.people || datesObj[tomorrowStr]?.vacations || [];
          setTomorrowVacationPeople(
            tomorrowRaw
              .filter((person) => person.status !== 'rejected')
              .map((person, i) => toVacationPerson(person as RawPerson, i))
              .filter((person): person is VacationPerson => person !== null),
          );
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

  // 대시보드에서 일정을 등록하면 오늘 일정을 다시 받는다
  const reloadTodaySchedules = async () => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    try {
      const raw = await getSchedules(todayStr, todayStr);
      const arr = Array.isArray(raw)
        ? raw
        : ((raw as Record<string, unknown>)?.schedules as unknown[]) ||
          ((raw as Record<string, unknown>)?.content as unknown[]) ||
          [];
      setSchedules(arr as ScheduleItem[]);
    } catch (error) {
      console.error('[Dashboard] 오늘 일정 다시 받기 실패:', error);
    }
  };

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

  const elderAttendanceBase = elderAttendance.total || elderCount;
  const todayWorkingCount = Math.max(visibleMembersCount - todayVacationCount, 0);

  // ==================== 대시보드 칸 (2026-12-01 원장 그림) ====================

  // 업무진행도 칸 — 오른쪽 패널에서 쓰던 것과 같은 목록·창. 담당자 고르기에 기관 명단이 필요하다
  const noop = useCallback(() => {}, []);
  const [chatUserId] = useState<string | null>(() => getMyChatUserId());
  const orgMembers = useOrgPresenceStore((st) => st.members);
  const loadOrgPresence = useOrgPresenceStore((st) => st.load);
  useEffect(() => {
    const companyId = typeof window !== 'undefined' ? localStorage.getItem('companyId') : null;
    if (companyId) void loadOrgPresence(companyId);
  }, [loadOrgPresence]);

  // 출근 칸 — 관리자는 오늘 QR 출퇴근 현황(아침에 사람이 들어오는 대로 1분마다), 직원은 내 오늘 기록
  const [attendanceDaily, setAttendanceDaily] = useState<{ rows: AttendanceDailyRow[]; siteConfigured: boolean } | null>(null);
  const [myAttendance, setMyAttendance] = useState<{ checkInTime: string | null; checkOutTime: string | null; hasRecords: boolean; workedDays: number } | null>(null);
  const loadAttendance = useCallback(async () => {
    if (isAdmin) {
      const [daily, site] = await Promise.allSettled([getAttendanceDaily(seoulToday()), getAttendanceSite()]);
      if (daily.status === 'fulfilled' && Array.isArray(daily.value?.rows)) {
        setAttendanceDaily({
          rows: daily.value.rows,
          siteConfigured: site.status === 'fulfilled' && !!site.value?.configured,
        });
      }
      return;
    }
    try {
      const mine = await getMyAttendanceToday();
      const today = mine?.today ?? null;
      const records = (mine as { records?: { date?: string; checkInTime?: string | null }[] } | null)?.records;
      const list = Array.isArray(records) ? records : [];
      // 이번 달 출근한 날 — 서버가 오늘 기록을 목록에 아직 안 넣었으면 오늘을 더한다
      const days = new Set(list.filter((r) => r?.checkInTime && r.date).map((r) => String(r.date)));
      if (today?.checkInTime && today.date) days.add(today.date);
      setMyAttendance({
        checkInTime: today?.checkInTime ?? null,
        checkOutTime: today?.checkOutTime ?? null,
        hasRecords: !!today?.checkInTime || list.length > 0,
        workedDays: days.size,
      });
    } catch {
      // 받지 못하면 근무 인원 숫자로 둔다
    }
  }, [isAdmin]);
  useVisiblePolling(() => { void loadAttendance(); }, 60_000);
  const attendanceSummary = useMemo(
    () => (attendanceDaily
      ? summarizeDailyAttendance(attendanceDaily.rows, { siteConfigured: attendanceDaily.siteConfigured })
      : null),
    [attendanceDaily],
  );
  const attendanceSub = isAdmin
    ? attendanceSummary?.mode === 'qr' ? attendanceHeadline(attendanceSummary) : '오늘 근무 인원'
    : myAttendance?.hasRecords
      ? myAttendance.checkInTime
        ? myAttendance.checkOutTime ? '오늘 기록을 마쳤어요' : '근무 중'
        : '아직 출근 전'
      : '오늘 근무 인원';

  // 휴무자 칸 — 근무조정 달력과 같은 이름·종류 배지
  const todayVacationPeople = useMemo(
    () => vacationCalendar
      .map((person, i) => toVacationPerson(person as RawPerson, i))
      .filter((person): person is VacationPerson => person !== null),
    [vacationCalendar],
  );

  // 오늘의 일정 칸 — 시각 순(종일 먼저)
  const todaySchedules = useMemo(() => [...schedules].sort(compareScheduleTime), [schedules]);

  // 칸 머리줄 — 공지사항·전자결재·요양 소식 칸과 같은 모양(아이콘 · 제목/보조 · 오른쪽 단추)
  const cardHeader = (opts: { icon: TablerIcon; title: string; sub?: ReactNode; action?: ReactNode }) => (
    <div style={{ ...subheaderStyle, padding: 'var(--spacing-3) var(--spacing-4)' }}>
      <HStack hAlign="between" vAlign="center" gap={2}>
        <HStack gap={2} vAlign="center">
          <div style={iconBox('')}>
            <Icon icon={opts.icon} size="sm" color="inherit" />
          </div>
          <VStack gap={0} align="start">
            <Text type="body" weight="bold" color="primary">{opts.title}</Text>
            {opts.sub != null && <Text type="supporting" color="secondary">{opts.sub}</Text>}
          </VStack>
        </HStack>
        {opts.action}
      </HStack>
    </div>
  );
  // 두 줄을 넘는 알약은 '외 N명' 하나로 — 누르면 그 화면으로 간다
  const moreChip = (tab: string) =>
    function renderMoreChip(hiddenCount: number) {
      return (
        <button type="button" className="carev-dash-more" onClick={() => onTabChange(tab)}>
          <Text type="supporting" color="inherit">외 {hiddenCount}명</Text>
          <Icon icon={IconChevronRight} size="xsm" color="inherit" />
        </button>
      );
    };
  const viewAll = (label: string, tab: string) => (
    <Button
      variant="ghost"
      size="sm"
      label={label}
      endContent={<Icon icon={IconChevronRight} size="xsm" />}
      onClick={() => onTabChange(tab)}
    />
  );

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
      setSchedules((prev) => prev.map((s) => (s.id === schedule.id ? { ...s, isCompleted: value } : s)));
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
    setSchedules((prev) => prev.map((s) => (s.id === scheduleId ? patch(s) : s)));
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

  if (isLoading) {
    // 실제 화면과 같은 틀의 뼈대 — 회색 판 세 장이면 데이터가 들어올 때 구조가 통째로 바뀌어 튄다(2026-11-20)
    return <DashboardSkeleton />;
  }

  return (
    // 높이를 내용 아래로 줄이지 않는다(min-height: auto) — 화면이 낮으면 칸들이 눌리는 대신 대시보드가
    // 아래로 넘어가 본문이 스크롤된다(2026-11-20). 마지막 줄(오늘의 일정·업무진행도)은 .carev-dash-grid가 최소 높이만 내세운다.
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

      {/* 대시보드 칸 배치 — 2026-12-01 숲속 원장 그림.
          ① 출근 · 휴무자  ② 공지사항 · 전자결재 · 요양 소식  ③ 오늘의 일정 · 업무진행도 (오른쪽 채팅은 셸의 패널).
          예전 맨 아래 월간일정 달력은 '오늘의 일정'으로 바뀌었다 — 달력은 '월간일정 열기'로 일정 탭에서 본다.
          마지막 줄(③)이 남는 높이를 다 가져가고 각 칸 안에서 스크롤한다. */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: duration.mediumMin, delay: 0.1 }}
        className="carev-dash-grid"
      >
        {/* 출근 — 관리자는 QR 출퇴근 오늘 현황(누가 몇 시에 왔고 누가 아직인지), QR을 안 쓰는 기관은 근무 인원 숫자.
            직원은 내 출근 기록. 수급자 출석은 아래 한 줄로 함께 둔다(주야간보호 기관이 아침에 보는 숫자). */}
        <div className="carev-dash-a-att">
          <Card padding={0} height="100%">
            <VStack gap={0} height="100%">
              {cardHeader({
                icon: IconClockCheck,
                title: '출근',
                sub: attendanceSub,
                action: isAdmin ? viewAll('전체보기', 'attendance') : undefined,
              })}
              <div className="carev-dash-cardbody carev-dash-cardbody--short">
                {isAdmin && attendanceSummary?.mode === 'qr' ? (
                  attendanceSummary.checkedIn.length === 0 && attendanceSummary.notYet.length === 0 ? (
                    <div className="carev-dash-inset"><Text type="supporting" color="secondary">오늘 출근할 사람이 없어요</Text></div>
                  ) : (
                    /* 아직 안 찍은 사람을 앞에(아침에 먼저 챙길 사람), 그다음 출근한 사람을 출근 시각 순으로 */
                    <FitChips
                      signature={`${attendanceSummary.notYet.map(attendanceRowId).join(',')}|${attendanceSummary.checkedIn.map((r) => `${attendanceRowId(r)}@${r.checkInTime}`).join(',')}`}
                      renderMore={moreChip('attendance')}
                      chips={[
                      ...attendanceSummary.notYet.map((row) => (
                        <span key={`n-${attendanceRowId(row)}`} className="carev-dash-person-pill carev-dash-pill-pending" title={`${row.name} · 아직 출근 전`}>
                          <MemberAvatar name={row.name} id={row.memberId ?? undefined} size={20} />
                          <Text type="supporting" color="primary">{row.name}</Text>
                          <Text type="supporting" color="secondary">아직</Text>
                        </span>
                      )),
                      ...attendanceSummary.checkedIn.map((row) => (
                        <span key={attendanceRowId(row)} className="carev-dash-person-pill" title={`${row.name} · 출근 ${toHm(row.checkInTime)}${row.checkOutTime ? ` · 퇴근 ${toHm(row.checkOutTime)}` : ''}`}>
                          <MemberAvatar name={row.name} id={row.memberId ?? undefined} size={20} />
                          <Text type="supporting" color="primary">{row.name}</Text>
                          <Text type="supporting" color="secondary" hasTabularNumbers>{toHm(row.checkInTime)}</Text>
                        </span>
                      )),
                      ]}
                    />
                  )
                ) : !isAdmin && myAttendance?.hasRecords ? (
                  <div className="carev-dash-inset">
                  <HStack gap={4} vAlign="center" wrap="wrap">
                    <VStack gap={0} align="start">
                      <Text type="supporting" color="secondary">출근</Text>
                      <Text type="large" weight="bold" color="primary" hasTabularNumbers>{myAttendance.checkInTime ? toHm(myAttendance.checkInTime) : '-'}</Text>
                    </VStack>
                    <VStack gap={0} align="start">
                      <Text type="supporting" color="secondary">퇴근</Text>
                      <Text type="large" weight="bold" color="primary" hasTabularNumbers>{myAttendance.checkOutTime ? toHm(myAttendance.checkOutTime) : '-'}</Text>
                    </VStack>
                    {!myAttendance.checkInTime && (
                      <Text type="supporting" color="secondary">앱에서 사무실 QR을 찍으면 기록돼요</Text>
                    )}
                  </HStack>
                  </div>
                ) : (
                  /* QR을 안 쓰는 기관 — 예전 '오늘 현황'의 종사자 숫자(서버 요약 그대로, 근무에는 반차 포함) */
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', alignItems: 'center' }}>
                    {[
                      { label: '총원', value: isAdmin ? employeeAttendanceBase : visibleMembersCount },
                      { label: '근무', value: isAdmin ? employeeAttendance.present : todayWorkingCount },
                      { label: '휴무', value: isAdmin ? employeeAttendance.vacation : todayVacationCount },
                    ].map((stat) => (
                      <div key={stat.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <Text type="large" weight="bold" hasTabularNumbers color="primary">
                          <CountUp value={stat.value} />
                        </Text>
                        <Text type="supporting" color="secondary">{stat.label}</Text>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {!isAdmin && myAttendance?.hasRecords && (
                <div className="carev-dash-cardfoot">
                  <Text type="supporting" color="secondary">이번 달 출근 {myAttendance.workedDays}일</Text>
                </div>
              )}
              {elderAttendanceBase > 0 && (
                <div className="carev-dash-cardfoot">
                  <Text type="supporting" color="secondary" maxLines={1}>
                    수급자 출석 {elderAttendance.present} / {elderAttendanceBase}명
                    {elderAttendance.absent > 0 ? ` · 결석 ${elderAttendance.absent}명` : ''}
                    {elderAttendance.personalPickup > 0 || elderAttendance.personalDropoff > 0
                      ? ` · 개인 등원 ${elderAttendance.personalPickup}명 · 개인 하원 ${elderAttendance.personalDropoff}명`
                      : ''}
                  </Text>
                </div>
              )}
            </VStack>
          </Card>
        </div>

        {/* 휴무자 — 오늘 쉬는 사람 사진·이름·종류(연/반/필…). 숫자만으로는 누가 빠졌는지 몰라 근무조정 탭까지 가야 했다 */}
        <div className="carev-dash-a-off">
          <Card padding={0} height="100%">
            <VStack gap={0} height="100%">
              {cardHeader({
                icon: IconMoon,
                title: '휴무자',
                sub: `오늘 ${todayVacationCount}명`,
                action: viewAll('전체보기', 'work'),
              })}
              <div className="carev-dash-cardbody carev-dash-cardbody--short">
                {todayVacationPeople.length === 0 ? (
                  <div className="carev-dash-inset"><Text type="supporting" color="secondary">오늘 휴무 없음</Text></div>
                ) : (
                  <FitChips
                    signature={todayVacationPeople.map((p) => `${p.id}:${p.short}`).join(',')}
                    renderMore={moreChip('work')}
                    chips={todayVacationPeople.map((person) => {
                      const role = vacationRoleByName.get(person.name);
                      return (
                        <span key={person.id} className="carev-dash-person-pill" title={`${role ? `${role} ` : ''}${person.name} · ${person.kindLabel}`}>
                          <MemberAvatar name={person.name} id={person.userId ?? undefined} size={20} />
                          <Text type="supporting" color="primary">{person.name}</Text>
                          <span style={vacationKindBadgeStyle(person.color)}>{person.short}</span>
                        </span>
                      );
                    })}
                  />
                )}
              </div>
              {/* 내일 쉬는 사람 — 오늘 근무표를 마감하며 내일 빈자리를 미리 본다 */}
              <div className="carev-dash-cardfoot">
                <Text type="supporting" color="secondary" maxLines={1}>
                  {tomorrowVacationPeople.length === 0
                    ? '내일 휴무 없음'
                    : `내일 휴무 ${tomorrowVacationPeople.length}명 · ${tomorrowVacationPeople.map((p) => p.name).join(', ')}`}
                </Text>
              </div>
            </VStack>
          </Card>
        </div>
        {/* 공지사항 — 기관 고정·긴급 → [운영] 1개 → 나머지, 두 줄 */}
        {/* 요양 소식처럼 div로 한 번 감싼다. Card가 격자 칸에 바로 놓이면 height:100%가
            auto 행에서 0으로 풀려, 한 줄 격자(1024px 미만)에서 카드가 선 한 줄로 접힌다 — [#62] */}
        <div className="carev-dash-a-notice">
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

        {/* 전자결재 — 대기 두 줄, 나머지는 '전체보기' */}
        <div className="carev-dash-a-approval">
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

        {/* 요양 소식 */}
        <div className="carev-dash-a-news">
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


        {/* 오늘의 일정 — 시각 순(종일 먼저). 줄마다 분류·장소·담당과 담당 사진(오늘 일정 알림·앱 오늘 일정과 같은 모양).
            누르면 월간일정 탭에서 그 일정을 연다. 내가 맡은 할 일이 있으면 아래에 '내 할 일'로 이어 둔다. */}
        <div className="carev-dash-a-today">
          <Card padding={0} height="100%">
            <VStack gap={0} height="100%">
              {cardHeader({
                icon: IconCalendar,
                title: '오늘의 일정',
                sub: `${format(new Date(), 'M월 d일 (EEE)', { locale: ko })} · ${todaySchedules.length}건`,
                action: (
                  <HStack gap={1} vAlign="center">
                    <Button
                      variant="ghost"
                      size="sm"
                      label="등록"
                      icon={<Icon icon={IconPlus} size="sm" />}
                      onClick={() => setShowCreateSchedule(true)}
                    />
                    {viewAll('월간일정 열기', 'schedule')}
                  </HStack>
                ),
              })}
              <div className="carev-dash-cardbody">
                {todaySchedules.length === 0 ? (
                  <div className="carev-dash-empty">
                    <EmptyState
                      isCompact
                      title="오늘 일정이 없습니다"
                      icon={<Icon icon={IconClock} size="lg" color="secondary" />}
                    />
                  </div>
                ) : (
                  <VStack gap={1}>
                    {todaySchedules.map((schedule) => {
                      const sub = [
                        schedule.label?.name || getCategoryLabel(schedule.category),
                        schedule.location?.trim() || null,
                        schedule.managerName ? `${schedule.managerName} 담당` : null,
                      ].filter(Boolean).join(' · ');
                      return (
                        <ClickableRow
                          key={schedule.id}
                          label={`일정 열기: ${schedule.title}`}
                          className="carev-dash-row"
                          style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--spacing-3)', padding: 'var(--spacing-2)', borderRadius: 'var(--radius-element)' }}
                          onClick={() => openSchedule(schedule)}
                        >
                          {/* 시각은 제목 줄과 같은 높이에 — 두 줄 가운데에 두면 제목과 분류 사이에 떠 보였다 */}
                          <div style={{ minWidth: 44, flexShrink: 0 }}>
                            <Text type="body" weight="semibold" color={schedule.isCompleted ? 'secondary' : 'primary'} hasTabularNumbers>
                              {schedule.isAllDay ? '종일' : (schedule.startTime || '').slice(0, 5) || '-'}
                            </Text>
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <HStack gap={1.5} vAlign="center">
                              <Text type="body" weight="semibold" color={schedule.isCompleted ? 'secondary' : 'primary'} maxLines={1}>{schedule.title}</Text>
                              {schedule.isCompleted && <Badge variant="green" label="완료" />}
                            </HStack>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, minWidth: 0 }}>
                              <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: getScheduleColor(schedule) }} />
                              <Text type="supporting" color="secondary" maxLines={1}>{sub}</Text>
                            </div>
                          </div>
                          {schedule.managerName && (
                            <div style={{ alignSelf: 'center', flexShrink: 0 }}>
                              <MemberAvatar
                                name={schedule.managerName}
                                id={schedule.managerId}
                                type={schedule.managerType}
                                size={32}
                              />
                            </div>
                          )}
                        </ClickableRow>
                      );
                    })}
                  </VStack>
                )}

                {/* 내 할 일 — 담당자로 지정된 이번 달 할 일을 여기서 바로 완료 처리한다 */}
                {myTasks.length > 0 && (
                  <div className="carev-dash-mytasks">
                    <Text type="label" weight="semibold" color="secondary" className="carev-dash-inset">
                      내 할 일 · 미완료 {myTasks.filter((t) => !t.isCompleted).length}건 / 전체 {myTasks.length}건
                    </Text>
                    <VStack gap={0}>
                      {[...myTasks]
                        .sort((a, b) => Number(a.isCompleted) - Number(b.isCompleted))
                        .map((task) => (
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
                )}
              </div>
            </VStack>
          </Card>
        </div>

        {/* 업무진행도 — 예전엔 오른쪽 패널 아래 칸이었다. 원장 그림대로 본문으로 옮기고, 오른쪽 패널은 대시보드에서 채팅이 된다 */}
        <div className="carev-dash-a-work">
          <Card padding={0} height="100%">
            <VStack gap={0} height="100%">
              <WorkTaskSection
                variant="card"
                meId={chatUserId}
                members={orgMembers}
                isOpen
                onToggle={noop}
                openTaskId={null}
                onOpenedTask={noop}
                renderHeader={({ inProgressCount, onCreate }) =>
                  cardHeader({
                    icon: IconChecklist,
                    title: '업무진행도',
                    sub: inProgressCount == null ? '불러오는 중' : `진행 중 ${inProgressCount}건`,
                    action: (
                      <Button
                        variant="ghost"
                        size="sm"
                        label="등록"
                        icon={<Icon icon={IconPlus} size="sm" />}
                        onClick={onCreate}
                      />
                    ),
                  })
                }
              />
            </VStack>
          </Card>
        </div>
      </motion.div>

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
        onCreated={() => { void reloadTodaySchedules(); }}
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
