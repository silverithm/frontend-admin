'use client';

import { useState, useEffect, useMemo, useRef, useCallback, CSSProperties } from 'react';
import { format, addMonths, subMonths, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isSameDay, isToday } from 'date-fns';
import { ko } from 'date-fns/locale';
import { subheaderStyle, subheaderClass } from '@/components/subheaderStyle';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Text } from '@astryxdesign/core/Text';
import { Divider } from '@astryxdesign/core/Divider';
import { Heading } from '@astryxdesign/core/Heading';
import { Icon } from '@astryxdesign/core/Icon';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Badge } from '@astryxdesign/core/Badge';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { CalendarCellBars, ListSkeletonRows } from '@/components/CalendarLoading';
import PageHeader from '@/components/PageHeader';
import MemberItem from '@/components/MemberItem';
import MemberAvatar, { MemberName } from '@/components/MemberAvatar';
import { DetailLine, ScheduleCategoryTag, SchedulePeople, compareScheduleTime, scheduleWhenText } from '@/components/ScheduleDetailParts';
import { VStack, HStack, StackItem } from '@astryxdesign/core/Stack';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { TextInput } from '@astryxdesign/core/TextInput';
import { FiSearch } from 'react-icons/fi';
import ScheduleSearchResults from '@/components/ScheduleSearchResults';
import { TextArea } from '@astryxdesign/core/TextArea';
import { Selector } from '@astryxdesign/core/Selector';
import { MultiSelector } from '@astryxdesign/core/MultiSelector';
import { DateInput } from '@astryxdesign/core/DateInput';
import { TimeInput } from '@astryxdesign/core/TimeInput';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { Popover } from '@astryxdesign/core/Popover';
import ScheduleFilterPanel from '@/components/ScheduleFilterPanel';
import { isMineOnScheduleTab, matchesScheduleFilter, scheduleFilterButtonLabel, type FilterableSchedule } from '@/lib/scheduleFilter';
import type { ISODateString } from '@astryxdesign/core/Calendar';
import type { ISOTimeString } from '@astryxdesign/core/TimeInput';
import { IconClipboardList, IconPlus, IconPaperclip, IconFileText, IconMapPin, IconBell, IconPencil, IconTrash, IconCircleCheck, IconCircleCheckFilled, IconChecklist, IconUserCheck, IconChevronsDown, IconChevronsUp } from '@tabler/icons-react';
import { getSchedules, updateSchedule, deleteSchedule, updateScheduleCompletion, getAllMembers, getScheduleManagerCandidates, getAllVacationRequests, createScheduleTask, updateScheduleTask, updateScheduleTaskCompletion, deleteScheduleTask, getScheduleLabels, createScheduleLabel, updateScheduleLabel, deleteScheduleLabel, getScheduleCategorySettings, updateScheduleCategorySetting, resetScheduleCategorySetting, getDispatchOverrides, saveDispatchOverrides, getCompanyElders } from '@/lib/apiService';
import { createRepeatedSchedules } from '@/lib/scheduleRepeatCreate';
import ScheduleRepeatFields, { EMPTY_REPEAT } from '@/components/ScheduleRepeatFields';
import type { RepeatRule } from '@/lib/scheduleRepeat';
import { Schedule, ScheduleLabel, ScheduleTask, ScheduleCategory, ScheduleCategorySetting, DEFAULT_CATEGORY_SETTINGS, SCHEDULE_CATEGORIES, SCHEDULE_CATEGORY_COLORS, SCHEDULE_COLORS, getScheduleColor, withAlpha, getScheduleTextColor } from '@/types/schedule';
import { useAlert } from './Alert';
import { useConfirm } from './ConfirmDialog';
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
import { getRoleDisplayName, getMemberRoleName } from '@/lib/roleUtils';
import { useDispatchStore } from '@/lib/dispatchStore';
import { useElderAttendanceStore, migrateLegacyAbsences } from '@/lib/elderAttendanceStore';
import { loadDispatchSettings, startDispatchAutoSave } from '@/lib/dispatchSync';
import type { DispatchAssignmentOverride, DispatchDaySummary, RouteType } from '@/types/dispatch';
import type { VacationRequest } from '@/types/vacation';
import type { ElderlyInfo } from '@/types/elderly';
import { getMonthlyDispatchSummary } from '@/lib/dispatchAlgorithm';
import DispatchSettings from './DispatchSettings';
import DispatchBoard from './DispatchBoard';
import DispatchAttendancePanel from './DispatchAttendancePanel';
import { duration } from '@/theme/motion';
import { spring } from '@/theme/springs';
import { useBottomSheetDialog } from '@/hooks/useBottomSheetDialog';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/*
 * 일요일 열 폭 배율(SUNDAY_FR)과 바 좌표 계산은 대시보드 달력과 공유한다 — @/lib/scheduleBars.
 * globals.css의 `.carev-schedcal-cols` grid-template-columns도 같은 비율이어야 한다.
 * 여러 날 일정 바가 이 비율로 계산한 % 좌표에 절대배치되기 때문에, 한쪽만 바꾸면 어긋난다.
 */

// 여러 날 일정을 주 단위로 이어서 표시하기 위한 바 레이아웃 상수
const BAR_HEIGHT = 16;
const BAR_GAP = 2;
const BAR_AREA_TOP = 38; // 셀 패딩 + 날짜 숫자 영역 높이
const MAX_VISIBLE_LANES = 3;
const BAR_EDGE_INSET = 3;
/** 칸 오른쪽 휴무자 칸에 이름을 몇 줄까지 보여줄지 (넘치면 +N) */
const VACATION_MAX_VISIBLE = 4;
/*
 * 휴무자 한 줄의 실측 높이(글자 줄높이 + 줄 사이 gap 1).
 * CalendarVacationPane 내부가 정하는 값이라 여기서 직접 읽을 수 없어, 펼침 모드에서
 * 주 행 높이를 미리 잡을 때 쓰는 근사치로 둔다. 조금 넉넉해도 행이 늘어날 뿐 잘리지 않는다.
 */
const VACATION_ROW_HEIGHT = 17;

/* 달력 격자선. 칸 배경과 구분이 또렷하도록 기본 테두리보다 한 단계 진한 토큰을 쓴다. */
const GRID_LINE = '1px solid var(--color-border-emphasized)';

// 한 주 안에서 일정이 차지하는 구간
interface ScheduleBar {
  schedule: Schedule;
  startCol: number;
  endCol: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
  lane: number;
}

interface WeekBarLayout {
  bars: ScheduleBar[];
  hiddenCounts: Record<string, number>;
  /** 접힘 여부와 무관하게 그 주가 실제로 쓴 줄 수 — 펼침 모드에서 행 높이를 잡는 데 쓴다 */
  laneCount: number;
}

/*
 * 이전·다음 달 자리의 빈 칸.
 *
 * 예전에는 실제 칸처럼 aspect-ratio: 1/1을 줬는데, 칸 폭이 열마다 다르면(특히 좁은 일요일)
 * 높이가 저마다 달라져 아래 구분선이 행 중간에 어긋나 그려졌다. 높이를 행에 맡긴다.
 */
const EMPTY_CELL_STYLE: CSSProperties = {
  height: '100%',
  borderBottom: GRID_LINE,
  borderRight: GRID_LINE,
};

const CARD_STYLE: CSSProperties = {
  background: 'var(--color-background-card)',
  borderRadius: 'var(--radius-element)',
  border: '1px solid var(--color-border)',
  overflow: 'hidden',
};

// 일정 색상 스와치 스타일
// 28 고정 — 칸 폭에 맡기면 640 창에서 40까지 커져 입력칸보다 센 덩어리가 됐다(3차 덜어내기)
const colorSwatchStyle = (selected: boolean, value: string): CSSProperties => ({
  width: 28,
  height: 28,
  flexShrink: 0,
  borderRadius: 'var(--radius-full)',
  padding: 'var(--spacing-0)',
  cursor: 'pointer',
  border: selected ? '2px solid var(--color-border-emphasized)' : '2px solid transparent',
  boxShadow: selected ? '0 0 0 2px var(--color-border)' : undefined,
  transform: selected ? 'scale(1.1)' : undefined,
  backgroundColor: value,
  // 실제로 바뀌는 속성만 명시 — border/boxShadow/transform은 선택 여부에 따라 토글된다
  transition: 'border-color var(--duration-fast-min) var(--ease-standard), box-shadow var(--duration-fast-min) var(--ease-standard), transform var(--duration-fast-min) var(--ease-standard)',
});

interface ScheduleCalendarProps {
  isAdmin?: boolean;
  mode?: 'schedule' | 'dispatch';
  /** 연간일정에서 특정 달을 눌러 들어온 경우 그 달을 펼친 채로 연다. */
  initialMonth?: Date | null;
  /** 대시보드에서 일정을 눌러 들어온 경우 그 일정의 상세를 바로 연다. */
  initialScheduleId?: string | null;
  /** initialScheduleId를 연 뒤 부모에게 알린다 — 같은 일정이 다시 열리지 않게 부모가 비운다. */
  onInitialScheduleOpened?: () => void;
  onNotification?: (message: string, type: 'success' | 'error' | 'info') => void;
}

/** 관리자(시설장) 계정 구분자. MemberDTO.fromAppUser(백엔드)가 내려주는 값과 일치해야 한다. */
const MANAGER_ADMIN_ROLE = 'facility_admin';

/**
 * 담당자 Selector는 members.id/app_user.id가 우연히 겹칠 수 있어 값만으로 구분할 수 없다.
 * "MEMBER:9" / "ADMIN:3"처럼 종류를 값에 함께 인코딩해 옵션을 유일하게 만들고,
 * 제출 시 이 값에서 managerId/managerType을 다시 뽑아낸다. (ScheduleCreateDialog와 같은 규칙)
 */
const managerOptionValue = (member: { id?: number | string; role?: string | null }) => (
  `${member.role === MANAGER_ADMIN_ROLE ? 'ADMIN' : 'MEMBER'}:${member.id}`
);

const managerOptionLabel = (member: { name?: string; role?: string | null; position?: string | null }) => {
  const roleText = member.position || (member.role === MANAGER_ADMIN_ROLE ? '관리자' : undefined);
  return `${member.name}${roleText ? ` (${roleText})` : ''}`;
};

/** 저장된 managerId/managerType으로 담당자 Selector 값("MEMBER:9"/"ADMIN:3")을 복원한다. */
const encodeManagerSelectorValue = (managerId?: number | string | null, managerType?: string | null) => (
  managerId != null && managerId !== '' ? `${managerType === 'ADMIN' ? 'ADMIN' : 'MEMBER'}:${managerId}` : ''
);

interface ScheduleFormData {
  title: string;
  category: ScheduleCategory;
  color: string;
  location: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  isAllDay: boolean;
  sendNotification: boolean;
  participantIds: string[];
  /** 담당자 member id ('' = 미지정) */
  managerId: string;
  /** 커스텀 일정 구분(라벨) id. '' = 기본 카테고리 사용 */
  labelId: string;
}

export default function ScheduleCalendar({ isAdmin = false, mode = 'schedule', initialMonth = null, initialScheduleId = null, onInitialScheduleOpened, onNotification }: ScheduleCalendarProps) {
  // 좁은 화면(640px 미만)에서 삭제·나가기 확인 창을 화면 아래에 붙여 올린다(DESIGN.md "Motion")
  const sheetProps = useBottomSheetDialog();
  const { showAlert, AlertContainer } = useAlert();
  const { confirm, ConfirmContainer } = useConfirm();
  const [currentDate, setCurrentDate] = useState(() => initialMonth ?? new Date());
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  /** 담당자 후보 — 직원 + 관리자(시설장). 참석자 후보(members)와 달리 관리자가 섞여 있다. */
  const [managerCandidates, setManagerCandidates] = useState<any[]>([]);
  // 참석자 고르기 보조 — 직종으로 좁혀 보고, 직종 단위로 한 번에 고른다.
  // 직원이 수십 명인 기관에서 한 명씩 찾아 누르는 게 실제로 가장 번거로운 부분이었다.
  const [participantRoleFilter, setParticipantRoleFilter] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [selectedSchedule, setSelectedSchedule] = useState<Schedule | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [repeat, setRepeat] = useState<RepeatRule>(EMPTY_REPEAT);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState<string>('');

  // 배차 모드 관련 상태
  const { settings: dispatchSettings, seniorAbsences, isHydrated } = useDispatchStore();
  // 출결은 백엔드 elder_attendance가 원본이다 ([[elderAttendanceStore]])
  const { records: dispatchAttendances, loadRange: loadAttendanceRange } = useElderAttendanceStore();
  const [dispatchMonthlySummary, setDispatchMonthlySummary] = useState<Map<string, DispatchDaySummary>>(new Map());
  const [dispatchVacations, setDispatchVacations] = useState<VacationRequest[]>([]);
  /**
   * 배차표에서 손으로 고친 그날치 배치.
   *
   * 노선 설정은 건드리지 않는다 — 오늘 저 차로 옮긴 것이 내일까지 따라가면
   * 며칠 뒤 아무도 이유를 모르는 배차가 된다.
   */
  const [dispatchOverrides, setDispatchOverrides] = useState<DispatchAssignmentOverride[]>([]);
  const [showDispatchSettings, setShowDispatchSettings] = useState(false);
  const [dispatchSubTab, setDispatchSubTab] = useState<'board' | 'calendar'>('board');
  // 배차표와 출결 패널이 같은 날짜·방향을 본다. 각자 들고 있으면 탭을 옮길 때마다 다시 골라야 한다.
  const [dispatchBoardDate, setDispatchBoardDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [dispatchBoardRouteType, setDispatchBoardRouteType] = useState<RouteType>('등원');
  const [dispatchCompanyElders, setDispatchCompanyElders] = useState<ElderlyInfo[]>([]);

  const isDispatchMode = mode === 'dispatch';

  const [formData, setFormData] = useState<ScheduleFormData>({
    title: '',
    category: 'MEETING',
    color: '',
    location: '',
    startDate: '',
    startTime: '09:00',
    endDate: '',
    endTime: '10:00',
    isAllDay: false,
    sendNotification: false,
    participantIds: [],
    managerId: '',
    labelId: '',
  });

  // 기관 커스텀 일정 구분 (이름+색). 고르면 색이 자동으로 따라온다.
  const [customCategories, setCustomCategories] = useState<ScheduleLabel[]>([]);
  // 기본 구분(회의·행사·교육·기타)의 기관별 상태 — 이름·색 변경, 숨김 반영.
  const [baseCategories, setBaseCategories] = useState<ScheduleCategorySetting[]>(DEFAULT_CATEGORY_SETTINGS);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  // id: 커스텀 구분은 라벨 id, 기본 구분 수정 중엔 'base:MEETING' 형식
  const [categoryForm, setCategoryForm] = useState<{ id: string; name: string; color: string }>({ id: '', name: '', color: SCHEDULE_COLORS[0].value });
  const [isCategorySaving, setIsCategorySaving] = useState(false);

  const loadCustomCategories = useCallback(async () => {
    try {
      const data = await getScheduleLabels();
      const list = Array.isArray(data) ? data : (data?.labels || data?.content || data?.data || []);
      setCustomCategories(
        (list as { id: string | number; name: string; color?: string }[]).map((l) => ({
          id: String(l.id),
          name: l.name,
          color: l.color || SCHEDULE_COLORS[0].value,
        })),
      );
    } catch (error) {
      console.error('일정 구분 목록 로드 실패:', error);
    }
  }, []);

  const loadBaseCategories = useCallback(async () => {
    try {
      const data = await getScheduleCategorySettings();
      const list = data?.categories;
      if (Array.isArray(list) && list.length > 0) {
        setBaseCategories(list as ScheduleCategorySetting[]);
      }
    } catch (error) {
      // 설정을 못 불러와도 enum 기본값으로 계속 동작한다
      console.error('기본 구분 설정 로드 실패:', error);
    }
  }, []);

  useEffect(() => {
    loadCustomCategories();
    loadBaseCategories();
  }, [loadCustomCategories, loadBaseCategories]);

  const [togglingScheduleId, setTogglingScheduleId] = useState<string | null>(null);
  const [currentMemberId, setCurrentMemberId] = useState<number | null>(null);
  // 관리자 로그인의 app_user.id — '나'에서 관리자 담당(ADMIN) 일정을 알아보는 데만 쓴다
  const [currentAdminId, setCurrentAdminId] = useState<number | null>(null);
  // 일정 필터: 빈 배열이면 전체 표시. 값 규칙(담당자·일정 구분)은 lib/scheduleFilter.
  // 기관별로 localStorage에 저장해 새로고침·재방문 시에도 유지한다.
  const [scheduleFilterValues, setScheduleFilterValues] = useState<string[]>([]);
  const [isScheduleFilterOpen, setIsScheduleFilterOpen] = useState(false);
  // 일정 검색어 — 비어 있지 않으면 달력 대신 검색 결과(달별)를 보여 준다
  const [scheduleSearch, setScheduleSearch] = useState('');
  const isScheduleSearching = !isDispatchMode && scheduleSearch.trim().length > 0;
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
  // 칸이 낮아 +N으로 접히는 일정·휴무자를 한 번에 모두 펼쳐 보는 토글
  const [isExpanded, setIsExpanded] = useState(false);
  // 달력 칸을 일정/휴무자로 어떻게 나눠 볼지 (대시보드 달력과 선택을 공유한다)
  const [pane, setPane] = useState<CalendarPane>('both');
  const [monthVacations, setMonthVacations] = useState<Map<string, VacationPerson[]>>(new Map());
  // 휴무자 명단은 일정과 따로 받는다 — 일정만 끝나고 휴무자가 늦게 들어와 칸이 한 번 더 튀지 않게 둘 다 기다린다(2026-11-20)
  const [isVacationsLoading, setIsVacationsLoading] = useState(true);
  // 마지막으로 일정을 다 받은 달 — 같은 달을 다시 받을 때(저장·완료·삭제 뒤)는 뼈대를 띄우지 않아
  // 달력이 깜빡이지 않는다. 처음 열 때와 달을 넘길 때만 뼈대.
  const [schedulesMonthKey, setSchedulesMonthKey] = useState<string | null>(null);
  const isCalendarLoading =
    !isDispatchMode &&
    ((isLoading && schedulesMonthKey !== format(currentDate, 'yyyy-MM')) || isVacationsLoading);
  // 할 일 관련
  const [newTaskContent, setNewTaskContent] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('');
  const [taskBusyId, setTaskBusyId] = useState<string | null>(null);
  const [isAddingTask, setIsAddingTask] = useState(false);
  // 할 일 추가 칸 — 예전엔 늘 펼쳐져 상세의 절반을 차지했다. 단추를 눌러야 펼친다
  const [showAddTask, setShowAddTask] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskForm, setEditTaskForm] = useState({ content: '', assigneeMemberId: '' });

  // 달력 날짜 계산
  const calendarDays = useMemo(() => {
    const start = startOfMonth(currentDate);
    const end = endOfMonth(currentDate);
    const days = eachDayOfInterval({ start, end });

    const startDay = start.getDay();
    const paddedDays: (Date | null)[] = Array(startDay).fill(null);

    return [...paddedDays, ...days];
  }, [currentDate]);

  /**
   * 일정 모드 전용 주 단위 배열 — calendarDays(배차 모드가 쓰는 빈칸 패딩)와는 따로 둔다.
   * 지난달·다음달 칸도 실제 날짜로 채워 흐리게 숫자를 보여준다(대시보드 달력과 같은 방식).
   * 빈 칸으로 두면 숫자가 아예 안 보여 달력이 빈 것처럼 읽혔다.
   */
  const calendarWeeks = useMemo(() => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const start = startOfWeek(monthStart, { weekStartsOn: 0 });
    const end = endOfWeek(monthEnd, { weekStartsOn: 0 });
    const days = eachDayOfInterval({ start, end });

    const weeks: Date[][] = [];
    for (let i = 0; i < days.length; i += 7) {
      weeks.push(days.slice(i, i + 7));
    }
    return weeks;
  }, [currentDate]);

  // 일정 데이터 로드
  useEffect(() => {
    if (!isDispatchMode) {
      loadSchedules();
      loadMembers();
    } else {
      // 배차 달력은 일정 API를 쓰지 않는다 — 배차 설정으로 그린다.
      // 여기서 로딩을 닫지 않으면 isLoading이 처음 값(true) 그대로 남아
      // 배차관리 달력이 "달력을 불러오는 중..."에서 영영 안 돌아온다.
      setIsLoading(false);
    }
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
  }, [currentDate, isDispatchMode]);

  // 저장해 둔 보기 선택을 복원한다 (일정만/휴무만/둘 다)
  useEffect(() => {
    setPane(loadCalendarPane());
  }, []);

  const changePane = useCallback((next: CalendarPane) => {
    setPane(next);
    saveCalendarPane(next);
  }, []);

  // 달력 칸에 얹을 그달 휴무자 명단
  useEffect(() => {
    if (isDispatchMode) return;
    let cancelled = false;
    setIsVacationsLoading(true);
    fetchMonthVacations(currentDate)
      .then((map) => {
        if (!cancelled) setMonthVacations(map);
      })
      .catch((error) => {
        console.error('휴무자 명단 로드 실패:', error);
        if (!cancelled) setMonthVacations(new Map());
      })
      .finally(() => {
        if (!cancelled) setIsVacationsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentDate, isDispatchMode]);

  // 배차 모드: 휴무 데이터 로드
  const fetchDispatchVacations = useCallback(async () => {
    try {
      const response = await getAllVacationRequests();
      if (response.requests && Array.isArray(response.requests)) {
        setDispatchVacations(response.requests);
      } else if (response.data) {
        setDispatchVacations(response.data);
      } else if (Array.isArray(response)) {
        setDispatchVacations(response);
      }
    } catch (error) {
      console.error('휴무 데이터 로드 실패:', error);
    }
  }, []);

  // 회원관리 어르신 전체 — 배차표 헤더의 미배정 인원 계산용
  const fetchDispatchCompanyElders = useCallback(async () => {
    try {
      const response = await getCompanyElders();
      const list: ElderlyInfo[] = Array.isArray(response)
        ? response
        : (response?.elders || response?.content || response?.data || []);
      setDispatchCompanyElders(list);
    } catch (error) {
      console.error('어르신 목록 로드 실패:', error);
    }
  }, []);

  /** 보고 있는 날의 수정본을 받아온다 (없으면 빈 배열 = 설정대로) */
  const fetchDispatchOverrides = useCallback(async (date: string) => {
    try {
      const response = await getDispatchOverrides(date);
      const list = Array.isArray(response)
        ? response
        : (response?.assignments || response?.data || []);
      setDispatchOverrides(Array.isArray(list) ? list : []);
    } catch (error) {
      console.error('배차 수정본 조회 실패:', error);
      // 수정본을 못 받아도 배차표는 설정대로 그려져야 한다
      setDispatchOverrides([]);
    }
  }, []);

  useEffect(() => {
    if (!isDispatchMode) return;
    fetchDispatchOverrides(dispatchBoardDate);
  }, [isDispatchMode, dispatchBoardDate, fetchDispatchOverrides]);

  /**
   * 옮긴 결과를 저장한다. 화면은 먼저 바꾸고(끌어놓자마자 움직여야 한다)
   * 저장이 실패하면 되돌린다 — 저장되지 않은 배차를 붙잡고 있으면 안 된다.
   */
  const handleDispatchOverridesChange = async (next: DispatchAssignmentOverride[]) => {
    const previous = dispatchOverrides;
    setDispatchOverrides(next);
    try {
      await saveDispatchOverrides(dispatchBoardDate, next);
      if (next.length === 0) {
        showAlert({ type: 'success', title: '배차표', message: '오늘 배차를 설정대로 되돌렸습니다' });
      }
    } catch (error) {
      console.error('배차 수정본 저장 실패:', error);
      setDispatchOverrides(previous);
      showAlert({ type: 'error', title: '배차표', message: '배차 수정을 저장하지 못했습니다' });
    }
  };

  // 배차 설정은 서버가 원본이다.
  //
  // 이 화면은 예전에 서버를 읽지도 쓰지도 않고 이 브라우저의 localStorage만 봤다.
  // 그래서 관리자가 다른 PC에서 열면 노선이 비어 보였고, 여기서 고친 노선·회차가
  // 직원 앱에 반영되지 않았다. 직원 화면(DispatchManagement)과 같은 동기화를 건다.
  useEffect(() => {
    if (!isDispatchMode) return;
    loadDispatchSettings();
    return startDispatchAutoSave();
  }, [isDispatchMode]);

  useEffect(() => {
    if (isDispatchMode) {
      fetchDispatchVacations();
      fetchDispatchCompanyElders();
      setIsLoading(false);
    }
  }, [isDispatchMode, fetchDispatchVacations, fetchDispatchCompanyElders]);

  // 배차 모드: 월간 요약 계산
  useEffect(() => {
    if (isDispatchMode && isHydrated && dispatchSettings.routes.length > 0) {
      const summary = getMonthlyDispatchSummary(
        currentDate.getFullYear(),
        currentDate.getMonth(),
        dispatchSettings,
        dispatchVacations,
        dispatchAttendances
      );
      setDispatchMonthlySummary(summary);
    }
  }, [isDispatchMode, currentDate, dispatchSettings, dispatchVacations, dispatchAttendances, isHydrated]);

  // 배차 모드: 보고 있는 달의 출결을 한 번에 받는다
  useEffect(() => {
    if (!isDispatchMode) return;
    const first = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const last = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
    loadAttendanceRange(format(first, 'yyyy-MM-dd'), format(last, 'yyyy-MM-dd'));
  }, [isDispatchMode, currentDate, loadAttendanceRange]);

  // 배차설정 JSON에 남아 있던 옛 결석을 백엔드 출결로 한 번만 옮긴다
  useEffect(() => {
    if (!isDispatchMode || !isHydrated) return;
    migrateLegacyAbsences(seniorAbsences, dispatchSettings.seniors);
  }, [isDispatchMode, isHydrated, seniorAbsences, dispatchSettings.seniors]);

  // 배차 날짜별 상태 배경 색상
  const getDispatchStatusColors = (summary: DispatchDaySummary | undefined) => {
    if (!summary || summary.totalRoutes === 0) return { bg: '', border: '' };
    if (summary.isHoliday) return { bg: 'var(--color-background-muted)', border: '' };
    if (summary.noServiceCount > 0) return { bg: 'var(--color-background-red)', border: '' };
    if (summary.substituteCount > 0) return { bg: 'var(--color-background-yellow)', border: '' };
    return { bg: 'var(--color-background-green)', border: '' };
  };

  const loadSchedules = async () => {
    setIsLoading(true);
    try {
      const startDate = format(startOfMonth(currentDate), 'yyyy-MM-dd');
      const endDate = format(endOfMonth(currentDate), 'yyyy-MM-dd');
      const data = await getSchedules(startDate, endDate);
      setSchedules(Array.isArray(data) ? data : data.schedules || []);
      setSchedulesMonthKey(format(currentDate, 'yyyy-MM'));
    } catch (error) {
      console.error('일정 데이터 로드 실패:', error);
      showAlert({ type: 'error', title: '로드 실패', message: '일정 데이터를 불러오지 못했습니다.' });
    } finally {
      setIsLoading(false);
    }
  };

  const loadMembers = async () => {
    let employeeList: any[] = [];
    try {
      const data = await getAllMembers();
      employeeList = Array.isArray(data) ? data : data.members || [];
      setMembers(employeeList);
    } catch (error) {
      console.error('멤버 데이터 로드 실패:', error);
    }
    try {
      const data = await getScheduleManagerCandidates();
      setManagerCandidates(Array.isArray(data) ? data : data.members || []);
    } catch (error) {
      // 관리자 포함 조회가 실패해도 담당자 지정 자체는 직원만으로 계속 동작해야 한다
      console.error('담당자 후보 로드 실패:', error);
      setManagerCandidates(employeeList);
    }
  };

  // 내가 관련된 일정인지 (작성자 / 담당자 / 할 일 담당 / 참석자) — 연간일정과 같은 규칙(lib/scheduleFilter)
  const isMySchedule = (schedule: Schedule) => isMineOnScheduleTab(schedule, {
    email: currentUserEmail,
    memberId: currentMemberId,
    adminId: currentAdminId,
  });

  // 필터의 '나' — 판정과 '나' 옆 완료 수가 같은 함수를 쓴다
  const isMineForFilter = useCallback(
    (schedule: FilterableSchedule) => isMySchedule(schedule as Schedule),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentMemberId, currentAdminId, currentUserEmail],
  );
  // 일정 필터 — 담당자 묶음·일정 구분 묶음 각각 하나라도 맞고, 두 묶음을 다 골랐으면 둘 다 맞아야 보인다.
  const visibleSchedules = useMemo(
    () => (scheduleFilterValues.length === 0
      ? schedules
      : schedules.filter((s) => matchesScheduleFilter(s, scheduleFilterValues, isMineForFilter))),
    [schedules, scheduleFilterValues, isMineForFilter]
  );

  // 날짜에 해당하는 일정 가져오기
  const getSchedulesForDate = (date: Date): Schedule[] => {
    const dateKey = format(date, 'yyyy-MM-dd');
    return visibleSchedules.filter(schedule => {
      const scheduleStart = schedule.startDate.split('T')[0];
      const scheduleEnd = schedule.endDate.split('T')[0];
      return dateKey >= scheduleStart && dateKey <= scheduleEnd;
    });
  };

  // 선택 날짜 상세 패널에서 4번 독립 재계산되던 것을 한 번만 계산해 재사용
  const selectedDateSchedules = useMemo(
    // 하루 안에서는 시각 순(종일 먼저) — 등록한 순서로 두면 09:30·14:00·11:00처럼 뒤섞였다
    () => (selectedDate ? [...getSchedulesForDate(selectedDate)].sort(compareScheduleTime) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedDate, visibleSchedules]
  );

  // 주별 일정 바 레이아웃 계산 (여러 날 일정을 하나의 바로 이어서 표시)
  const weekBarLayouts = useMemo<WeekBarLayout[]>(() => {
    // 펼침 모드에서는 줄 수 제한을 풀어 모든 바를 그린다 (hiddenCounts는 자연히 0이 된다)
    const laneLimit = isExpanded ? Number.POSITIVE_INFINITY : MAX_VISIBLE_LANES;

    const rangeOf = (schedule: Schedule) => ({
      start: schedule.startDate.split('T')[0],
      end: schedule.endDate.split('T')[0],
    });

    // 시작일 빠른 순 → 기간 긴 순 → id 순으로 정렬해 주가 바뀌어도 같은 줄을 유지
    const sorted = [...visibleSchedules].sort((a, b) => {
      const ra = rangeOf(a);
      const rb = rangeOf(b);
      if (ra.start !== rb.start) return ra.start < rb.start ? -1 : 1;
      if (ra.end !== rb.end) return ra.end > rb.end ? -1 : 1;
      return String(a.id).localeCompare(String(b.id));
    });

    return calendarWeeks.map((week) => {
      // 지난달·다음달로 삐져나온 칸(dimmed)에는 바를 얹지 않는다 — 이전엔 빈 칸이라 애초에
      // 없던 자리였다. 실제 날짜가 들어와도 이 달 범위 밖은 계속 null로 둬 동작을 그대로 지킨다.
      const keys = week.map((date) => (isSameMonth(date, currentDate) ? format(date, 'yyyy-MM-dd') : null));
      const bars: ScheduleBar[] = [];
      const hiddenCounts: Record<string, number> = {};
      const laneEnds: number[] = [];

      sorted.forEach((schedule) => {
        const { start, end } = rangeOf(schedule);
        if (end < start) return;

        let startCol = -1;
        let endCol = -1;
        keys.forEach((key, index) => {
          if (!key || key < start || key > end) return;
          if (startCol === -1) startCol = index;
          endCol = index;
        });
        if (startCol === -1) return;

        // 이미 놓인 바와 겹치지 않는 첫 번째 줄에 배치
        let lane = laneEnds.findIndex((laneEnd) => laneEnd < startCol);
        if (lane === -1) lane = laneEnds.length;
        laneEnds[lane] = endCol;

        if (lane < laneLimit) {
          bars.push({
            schedule,
            startCol,
            endCol,
            continuesBefore: start < keys[startCol]!,
            continuesAfter: end > keys[endCol]!,
            lane,
          });
        } else {
          for (let i = startCol; i <= endCol; i++) {
            const key = keys[i];
            if (key) hiddenCounts[key] = (hiddenCounts[key] || 0) + 1;
          }
        }
      });

      return { bars, hiddenCounts, laneCount: laneEnds.length };
    });
  }, [visibleSchedules, calendarWeeks, isExpanded, currentDate]);

  // 이번 달 일정 진행도 — 필터를 걸면 걸린 일정만 센다(대시보드 달력과 같은 규칙).
  // 담당자 한 명을 고르면 곧 그 사람의 이번 달 수행률이다.
  const monthProgress = useMemo(() => {
    const total = visibleSchedules.length;
    const done = visibleSchedules.filter((s) => s.isCompleted).length;
    return { total, done, percent: total > 0 ? Math.round((done / total) * 100) : 0 };
  }, [visibleSchedules]);
  const progressScopeText = scheduleFilterValues.length > 0 ? '필터한 일정' : '이번 달 일정';

  // 골라 둔 담당자가 이번 달 일정에 없을 때 필터 목록에 띄울 이름
  const filterPersonName = useCallback(
    (personKey: string) => (
      managerCandidates.find((m) => managerOptionValue(m) === personKey)?.name
      ?? members.find((m) => `MEMBER:${m.id}` === personKey)?.name
    ),
    [managerCandidates, members],
  );

  // 수정/삭제 권한 (관리자 또는 작성자 본인)
  const canManageSchedule = (schedule: Schedule) =>
    isAdmin || schedule.authorId === currentUserEmail;

  // 수행완료 권한: 담당자가 지정된 일정은 담당자 본인 또는 관리자(대행), 미지정 일정은 관리자/작성자
  //
  // managerId는 담당자 종류(managerType)에 따라 members.id 또는 app_user.id다 — 두 id 공간은
  // 서로 겹칠 수 있어(V1.88 사고: app_user.id=3인 시설장 일정을 members.id=3인 직원이 자기
  // 것으로 오인) managerType이 MEMBER일 때만 currentMemberId(항상 members.id 공간)와 비교한다.
  // ADMIN 담당자 본인 여부는 여기서 판정하지 않는다 — 어차피 admin 계정은 isAdmin=true로
  // 항상 대행 권한이 있어 서버(applyManager와 같은 원칙)와 동일하게 동작한다.
  const canToggleCompletion = (schedule: Schedule) =>
    schedule.managerId != null
      ? isAdmin
        || ((schedule.managerType || 'MEMBER') === 'MEMBER'
            && currentMemberId != null
            && Number(schedule.managerId) === currentMemberId)
      : canManageSchedule(schedule);

  // 할 일이 등록된 일정은 일정 자체를 직접 완료 처리하지 않는다.
  // 담당자들이 할 일을 모두 체크하면 완료된다 (서버 로직과 동일).
  // 목록에서는 taskTotal, 상세에서는 불러온 tasks 배열로 판단한다.
  const hasTasks = (schedule: Schedule) =>
    (schedule.tasks?.length ?? schedule.taskTotal ?? 0) > 0;

  // 수행완료 토글 (낙관적 업데이트 후 실패 시 롤백)
  const handleToggleCompletion = async (schedule: Schedule, completed: boolean) => {
    setTogglingScheduleId(schedule.id);
    const applyState = (value: boolean) => {
      setSchedules((prev) => prev.map((s) => (s.id === schedule.id ? { ...s, isCompleted: value } : s)));
      setSelectedSchedule((prev) => (prev && prev.id === schedule.id ? { ...prev, isCompleted: value } : prev));
    };

    applyState(completed);
    try {
      await updateScheduleCompletion(schedule.id, completed);
      showAlert({
        type: 'success',
        title: completed ? '수행완료' : '완료 해제',
        message: completed ? '일정을 수행완료로 표시했습니다.' : '수행완료를 해제했습니다.',
      });
    } catch (error) {
      console.error('일정 수행완료 변경 실패:', error);
      applyState(!completed);
      showAlert({ type: 'error', title: '변경 실패', message: '수행완료 상태를 변경하지 못했습니다.' });
    } finally {
      setTogglingScheduleId(null);
    }
  };

  // ==================== 할 일(담당자 업무) ====================

  const applyTasksToState = (scheduleId: string, tasks: ScheduleTask[]) => {
    const completedCount = tasks.filter((t) => t.isCompleted).length;
    // 할 일이 하나라도 있으면 전부 완료됐을 때만 일정이 완료 상태다 (서버 로직과 동일)
    const patch = (s: Schedule): Schedule => ({
      ...s,
      tasks,
      taskTotal: tasks.length,
      taskCompleted: completedCount,
      isCompleted: tasks.length > 0 ? completedCount === tasks.length : s.isCompleted,
    });
    setSchedules((prev) => prev.map((s) => (s.id === scheduleId ? patch(s) : s)));
    setSelectedSchedule((prev) => (prev && prev.id === scheduleId ? patch(prev) : prev));
  };

  const currentTasks = (): ScheduleTask[] => selectedSchedule?.tasks || [];

  // 담당자가 지정된 할 일은 담당자 본인 또는 관리자(대행)가 체크할 수 있다. 미지정 항목은 누구나 가능.
  const canCompleteTask = (task: ScheduleTask) =>
    isAdmin || task.assigneeMemberId == null || Number(task.assigneeMemberId) === currentMemberId;

  // 내용 수정/삭제는 관리자, 일정 작성자, 항목 등록자, 담당자 본인
  const canEditTask = (task: ScheduleTask) =>
    isAdmin ||
    task.createdById === currentUserEmail ||
    selectedSchedule?.authorId === currentUserEmail ||
    (task.assigneeMemberId != null && Number(task.assigneeMemberId) === currentMemberId);

  const handleAddTask = async () => {
    if (!selectedSchedule || !newTaskContent.trim()) return;
    setIsAddingTask(true);
    try {
      const res = await createScheduleTask(selectedSchedule.id, {
        content: newTaskContent.trim(),
        assigneeMemberId: newTaskAssignee ? Number(newTaskAssignee) : null,
      });
      const created: ScheduleTask | undefined = res?.task;
      if (created) {
        applyTasksToState(selectedSchedule.id, [...currentTasks(), created]);
      }
      setNewTaskContent('');
      setNewTaskAssignee('');
      setShowAddTask(false);
    } catch (error) {
      console.error('할 일 추가 실패:', error);
      showAlert({ type: 'error', title: '추가 실패', message: '할 일을 추가하지 못했습니다.' });
    } finally {
      setIsAddingTask(false);
    }
  };

  const handleToggleTask = async (task: ScheduleTask, completed: boolean) => {
    if (!selectedSchedule) return;
    setTaskBusyId(task.id);

    const optimistic = currentTasks().map((t) =>
      t.id === task.id ? { ...t, isCompleted: completed } : t
    );
    applyTasksToState(selectedSchedule.id, optimistic);

    try {
      const res = await updateScheduleTaskCompletion(selectedSchedule.id, task.id, completed);
      const updated: ScheduleTask | undefined = res?.task;
      if (updated) {
        applyTasksToState(
          selectedSchedule.id,
          currentTasks().map((t) => (t.id === task.id ? updated : t))
        );
      }
    } catch (error) {
      console.error('할 일 완료 변경 실패:', error);
      applyTasksToState(
        selectedSchedule.id,
        currentTasks().map((t) => (t.id === task.id ? { ...t, isCompleted: !completed } : t))
      );
      showAlert({ type: 'error', title: '변경 실패', message: '수행완료 상태를 변경하지 못했습니다.' });
    } finally {
      setTaskBusyId(null);
    }
  };

  const handleUpdateTask = async () => {
    if (!selectedSchedule || !editingTaskId || !editTaskForm.content.trim()) return;
    setTaskBusyId(editingTaskId);
    try {
      const res = await updateScheduleTask(selectedSchedule.id, editingTaskId, {
        content: editTaskForm.content.trim(),
        assigneeMemberId: editTaskForm.assigneeMemberId ? Number(editTaskForm.assigneeMemberId) : null,
      });
      const updated: ScheduleTask | undefined = res?.task;
      if (updated) {
        applyTasksToState(
          selectedSchedule.id,
          currentTasks().map((t) => (t.id === editingTaskId ? updated : t))
        );
      }
      setEditingTaskId(null);
    } catch (error) {
      console.error('할 일 수정 실패:', error);
      showAlert({ type: 'error', title: '수정 실패', message: '할 일을 수정하지 못했습니다.' });
    } finally {
      setTaskBusyId(null);
    }
  };

  const handleDeleteTask = async (task: ScheduleTask) => {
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
      applyTasksToState(selectedSchedule.id, currentTasks().filter((t) => t.id !== task.id));
    } catch (error) {
      console.error('할 일 삭제 실패:', error);
      showAlert({ type: 'error', title: '삭제 실패', message: '할 일을 삭제하지 못했습니다.' });
    } finally {
      setTaskBusyId(null);
    }
  };

  // 이전/다음 달 이동
  const goToPrevMonth = () => setCurrentDate(subMonths(currentDate, 1));
  const goToNextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const goToToday = () => {
    setCurrentDate(new Date());
    setSelectedDate(new Date());
  };

  // 날짜 클릭 핸들러 - 상세 정보만 표시 (모달 열지 않음)
  const handleDateClick = (date: Date) => {
    setSelectedDate(date);
  };

  // 일정 클릭 핸들러
  const handleScheduleClick = (e: React.MouseEvent | null, schedule: Schedule) => {
    e?.stopPropagation();
    setSelectedSchedule(schedule);
    setShowDetailModal(true);
  };

  // 검색 결과를 누르면 그 날짜로 달력을 옮기고 상세를 연다. 검색어는 지워 달력으로 돌아간다.
  const handleSearchResultSelect = (schedule: Schedule) => {
    const [y, m, d] = schedule.startDate.slice(0, 10).split('-').map(Number);
    const target = new Date(y, m - 1, d);
    setScheduleSearch('');
    setCurrentDate(target);
    setSelectedDate(target);
    handleScheduleClick(null, schedule);
  };

  // 대시보드에서 눌러 들어온 일정 — 그 달 일정을 다 받은 뒤 한 번만 상세를 연다.
  // 못 찾으면(그새 지워졌거나 권한 밖) 조용히 달력만 보여 주고 끝낸다.
  const initialScheduleHandledRef = useRef(false);
  useEffect(() => {
    if (!initialScheduleId || initialScheduleHandledRef.current || isLoading) return;
    const target = schedules.find((s) => String(s.id) === String(initialScheduleId));
    initialScheduleHandledRef.current = true;
    if (target) handleScheduleClick(null, target);
    onInitialScheduleOpened?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialScheduleId, isLoading, schedules]);

  // 일정 생성 모달 열기
  const openCreateModal = (date?: Date) => {
    const targetDate = date || selectedDate || new Date();
    setRepeat(EMPTY_REPEAT);
    setFormData({
      title: '',
      category: 'MEETING',
      color: '',
      location: '',
      startDate: format(targetDate, 'yyyy-MM-dd'),
      startTime: '09:00',
      endDate: format(targetDate, 'yyyy-MM-dd'),
      endTime: '10:00',
      isAllDay: false,
      sendNotification: false,
      participantIds: [],
      managerId: '',
      labelId: '',
    });
    setShowCreateModal(true);
  };

  // ── 일정 구분(커스텀 카테고리) 관리 ──
  const handleSaveCategory = async () => {
    const name = categoryForm.name.trim();
    if (!name) {
      showAlert({ type: 'error', title: '입력 오류', message: '구분 이름을 입력해주세요.' });
      return;
    }
    setIsCategorySaving(true);
    try {
      if (categoryForm.id.startsWith('base:')) {
        // 기본 구분(회의 등)의 이름·색 변경 — 삭제는 없고 기관별 덮어쓰기만 저장된다
        await updateScheduleCategorySetting(categoryForm.id.slice('base:'.length), { name, color: categoryForm.color });
        await loadBaseCategories();
        await loadSchedules(); // 색 폴백이 바뀌므로 달력 색을 갱신한다
      } else if (categoryForm.id) {
        await updateScheduleLabel(categoryForm.id, { name, color: categoryForm.color });
        await loadCustomCategories();
        await loadSchedules();
      } else {
        await createScheduleLabel({ name, color: categoryForm.color });
        await loadCustomCategories();
      }
      setCategoryForm({ id: '', name: '', color: SCHEDULE_COLORS[0].value });
    } catch (error) {
      console.error('일정 구분 저장 실패:', error);
      showAlert({ type: 'error', title: '저장 실패', message: '일정 구분 저장에 실패했습니다.' });
    } finally {
      setIsCategorySaving(false);
    }
  };

  // 기본 구분 숨김/보이기 — 등록 폼 목록에서만 빠지고 기존 일정 표시는 유지된다
  const handleToggleBaseHidden = async (setting: ScheduleCategorySetting) => {
    setIsCategorySaving(true);
    try {
      await updateScheduleCategorySetting(setting.category, { hidden: !setting.hidden });
      if (!setting.hidden && formData.category === setting.category && !formData.labelId) {
        // 지금 폼에 골라둔 구분을 숨겼으면 첫 보이는 구분으로 되돌린다
        const fallback = baseCategories.find((c) => c.category !== setting.category && !c.hidden);
        if (fallback) setFormData(prev => ({ ...prev, category: fallback.category }));
      }
      await loadBaseCategories();
    } catch (error) {
      console.error('기본 구분 숨김 변경 실패:', error);
      showAlert({ type: 'error', title: '변경 실패', message: '기본 구분 변경에 실패했습니다.' });
    } finally {
      setIsCategorySaving(false);
    }
  };

  // 기본 구분을 원래 이름·색·표시 상태로 되돌리기
  const handleResetBaseCategory = async (setting: ScheduleCategorySetting) => {
    setIsCategorySaving(true);
    try {
      await resetScheduleCategorySetting(setting.category);
      if (categoryForm.id === `base:${setting.category}`) {
        setCategoryForm({ id: '', name: '', color: SCHEDULE_COLORS[0].value });
      }
      await loadBaseCategories();
      await loadSchedules();
    } catch (error) {
      console.error('기본 구분 되돌리기 실패:', error);
      showAlert({ type: 'error', title: '되돌리기 실패', message: '기본 구분 되돌리기에 실패했습니다.' });
    } finally {
      setIsCategorySaving(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setIsCategorySaving(true);
    try {
      await deleteScheduleLabel(id);
      // 이미 등록된 일정의 색은 스냅숏이라 그대로 남는다 — 구분만 목록에서 사라진다
      if (categoryForm.id === id) setCategoryForm({ id: '', name: '', color: SCHEDULE_COLORS[0].value });
      if (formData.labelId === id) setFormData(prev => ({ ...prev, labelId: '' }));
      await loadCustomCategories();
    } catch (error) {
      console.error('일정 구분 삭제 실패:', error);
      showAlert({ type: 'error', title: '삭제 실패', message: '일정 구분 삭제에 실패했습니다.' });
    } finally {
      setIsCategorySaving(false);
    }
  };

  // 일정 생성 제출
  const handleSubmitCreate = async () => {
    if (!formData.title.trim()) {
      showAlert({ type: 'error', title: '입력 오류', message: '제목을 입력해주세요.' });
      return;
    }

    // 담당자 값은 "MEMBER:9" / "ADMIN:3"처럼 종류가 인코딩돼 있다 — id 공간이 서로 달라
    // (members.id와 app_user.id) 종류 없이 숫자만 보내면 엉뚱한 사람이 저장될 수 있다.
    const [createManagerType, createManagerIdRaw] = formData.managerId ? formData.managerId.split(':') : [undefined, undefined];

    if (repeat.kind !== 'NONE' && (!repeat.until || repeat.until < formData.startDate)) {
      showAlert({ type: 'error', title: '입력 오류', message: '반복이 끝나는 날을 시작일 뒤로 골라주세요.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createRepeatedSchedules({
        title: formData.title,
        category: formData.category,
        labelId: formData.labelId ? formData.labelId : null,
        color: formData.color,
        location: formData.location || undefined,
        startDate: formData.startDate,
        startTime: formData.isAllDay ? undefined : formData.startTime,
        endDate: formData.endDate,
        endTime: formData.isAllDay ? undefined : formData.endTime,
        isAllDay: formData.isAllDay,
        sendNotification: formData.sendNotification,
        participantIds: formData.participantIds.length > 0 ? formData.participantIds : undefined,
        managerId: createManagerIdRaw ? Number(createManagerIdRaw) : null,
        managerType: createManagerType || null,
      }, repeat);
      if (result.error) {
        if (result.created > 0) loadSchedules();
        throw new Error(`${result.total}건 중 ${result.created}건만 등록했습니다`);
      }


      showAlert({ type: 'success', title: '생성 완료', message: result.total > 1 ? `반복 일정 ${result.total}건이 등록되었습니다.` : '일정이 등록되었습니다.' });
      setShowCreateModal(false);
      loadSchedules();
    } catch (error) {
      console.error('일정 생성 실패:', error);
      showAlert({ type: 'error', title: '생성 실패', message: error instanceof Error && /건 중 \d+건만/.test(error.message) ? `${error.message}. 나머지는 다시 등록해 주세요.` : '일정 생성에 실패했습니다.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // 일정 수정
  const handleEditSchedule = (schedule?: Schedule) => {
    const target = schedule || selectedSchedule;
    if (!target) return;

    setSelectedSchedule(target);
    setFormData({
      title: target.title,
      category: target.category,
      color: target.color || '',
      location: target.location || '',
      startDate: target.startDate.split('T')[0],
      startTime: target.startTime || '09:00',
      endDate: target.endDate.split('T')[0],
      endTime: target.endTime || '10:00',
      isAllDay: target.isAllDay,
      sendNotification: target.sendNotification,
      participantIds: target.participants?.map(p => p.userId) || [],
      managerId: encodeManagerSelectorValue(target.managerId, target.managerType),
      labelId: target.label?.id != null ? String(target.label.id) : (target.labelId != null ? String(target.labelId) : ''),
    });
    setShowDetailModal(false);
    setShowCreateModal(true);
  };

  // 일정 수정 제출
  const handleSubmitUpdate = async () => {
    if (!selectedSchedule) return;
    if (!formData.title.trim()) {
      showAlert({ type: 'error', title: '입력 오류', message: '제목을 입력해주세요.' });
      return;
    }

    // 담당자 값은 "MEMBER:9" / "ADMIN:3"처럼 종류가 인코딩돼 있다 — id 공간이 서로 달라
    // (members.id와 app_user.id) 종류 없이 숫자만 보내면 엉뚱한 사람이 저장될 수 있다.
    const [updateManagerType, updateManagerIdRaw] = formData.managerId ? formData.managerId.split(':') : [undefined, undefined];

    setIsSubmitting(true);
    try {
      await updateSchedule(selectedSchedule.id, {
        title: formData.title,
        category: formData.category,
        labelId: formData.labelId ? formData.labelId : null,
        color: formData.color,
        location: formData.location || undefined,
        startDate: formData.startDate,
        startTime: formData.isAllDay ? undefined : formData.startTime,
        endDate: formData.endDate,
        endTime: formData.isAllDay ? undefined : formData.endTime,
        isAllDay: formData.isAllDay,
        sendNotification: formData.sendNotification,
        participantIds: formData.participantIds.length > 0 ? formData.participantIds : undefined,
        managerId: updateManagerIdRaw ? Number(updateManagerIdRaw) : null,
        managerType: updateManagerType || null,
      });

      showAlert({ type: 'success', title: '수정 완료', message: '일정이 수정되었습니다.' });
      setShowCreateModal(false);
      setSelectedSchedule(null);
      loadSchedules();
    } catch (error) {
      console.error('일정 수정 실패:', error);
      showAlert({ type: 'error', title: '수정 실패', message: '일정 수정에 실패했습니다.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // 일정 삭제
  const handleDeleteSchedule = async () => {
    if (!selectedSchedule) return;

    setIsSubmitting(true);
    try {
      await deleteSchedule(selectedSchedule.id);
      showAlert({ type: 'success', title: '삭제 완료', message: '일정이 삭제되었습니다.' });
      setShowDeleteConfirm(false);
      setShowDetailModal(false);
      setSelectedSchedule(null);
      loadSchedules();
    } catch (error) {
      console.error('일정 삭제 실패:', error);
      showAlert({ type: 'error', title: '삭제 실패', message: '일정 삭제에 실패했습니다.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // 카테고리 한글 변환 — 기관이 바꾼 이름(baseCategories)을 우선한다
  const getCategoryText = (category: ScheduleCategory) => {
    const setting = baseCategories.find(c => c.category === category);
    if (setting) return setting.name;
    const found = SCHEDULE_CATEGORIES.find(c => c.value === category);
    return found?.label || category;
  };

  // 'yyyy-MM-dd' → 'M/d' (타임존 영향 없이 문자열로 변환)
  const formatMonthDay = (dateString: string) => {
    const [, month, day] = dateString.split('T')[0].split('-');
    return `${Number(month)}/${Number(day)}`;
  };

  // 멤버 역할 텍스트
  /**
   * 이름 → 직무 표. 달력 칸의 휴무자 옆에 직무를 붙이는 데 쓴다.
   * 휴무 API가 직무를 주지 않고, 운영 데이터에서 휴무의 user_id는 회원 id와
   * 맞지 않아 이름이 유일한 연결고리다.
   */
  const vacationRoleByName = useMemo(() => {
    const map = new Map<string, string>();
    members.forEach((m) => {
      const name = String(m?.name ?? '').trim();
      const role = getMemberRoleName(m);
      if (name && role) map.set(name, getRoleDisplayName(role));
    });
    return map;
  }, [members]);

  /** 직원 목록에 실제로 등장하는 직종 (역할 관리에서 배정한 값 기준) */
  const memberRoleOptions = useMemo(() => {
    const seen = new Set<string>();
    members.forEach((m) => {
      const role = getMemberRoleName(m);
      if (role) seen.add(role);
    });
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [members]);

  /** 직종 필터를 적용한 참석자 후보. 필터가 비어 있으면 전체 */
  const participantCandidates = useMemo(() => (
    participantRoleFilter.length === 0
      ? members
      : members.filter((m) => participantRoleFilter.includes(getMemberRoleName(m)))
  ), [members, participantRoleFilter]);

  /** 직종 하나를 눌러 그 직종 전원을 한꺼번에 넣거나 뺀다 */
  const toggleRoleParticipants = (role: string) => {
    const ids = members.filter((m) => getMemberRoleName(m) === role).map((m) => String(m.id));
    if (ids.length === 0) return;
    const allSelected = ids.every((id) => formData.participantIds.includes(id));
    setFormData((prev) => ({
      ...prev,
      participantIds: allSelected
        ? prev.participantIds.filter((id) => !ids.includes(id))
        : Array.from(new Set([...prev.participantIds, ...ids])),
    }));
  };

  /**
   * 직원에게 보여줄 직종명.
   *
   * member.role에는 'caregiver' 같은 레거시 키가 남아 있어서 그것만 보면 역할 관리에서
   * 바꾼 직종이 반영되지 않는다. position(역할 관리에서 배정한 직종)을 먼저 본다.
   */
  const getMemberRoleText = (member?: { role?: string | null; position?: string | null }) => {
    const resolved = getMemberRoleName(member);
    return resolved ? getRoleDisplayName(resolved) : undefined;
  };

  // 날짜 숫자 스타일 (오늘 강조 / 주말 색상)
  const getDayNumStyle = (date: Date): CSSProperties => {
    const dayOfWeek = date.getDay();
    if (isToday(date)) {
      return {
        background: 'var(--color-background-teal)',
        color: 'var(--color-text-teal)',
        width: 28,
        height: 28,
        borderRadius: 'var(--radius-full)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        // 날짜는 칸 왼쪽 위에 붙인다 — 가운데 두면 오른쪽 휴무자 칸과 시선이 엉킨다
        marginRight: 'auto',
      };
    }
    if (dayOfWeek === 0) return { color: 'var(--color-text-red)' };
    if (dayOfWeek === 6) return { color: 'var(--color-text-blue)' };
    return { color: 'var(--color-text-primary)' };
  };

  // 배차 모드 날짜 셀
  const renderDispatchDayCell = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const summary = dispatchMonthlySummary.get(dateStr);
    const statusColors = getDispatchStatusColors(summary);
    const isCurrentMonth = isSameMonth(date, currentDate);
    const dayNumStyle = getDayNumStyle(date);

    return (
      <button
        key={dateStr}
        onClick={() => {
          if (isCurrentMonth) {
            // 모달 없이 그 날짜의 배차표로 바로 넘어간다 (날짜 하나 보자고 모달을 또 여는 게 아니라)
            setDispatchBoardDate(dateStr);
            loadAttendanceRange(dateStr, dateStr);
            setDispatchSubTab('board');
          }
        }}
        // 두 분기 값이 같던 무의미 삼항연산자 제거
        className="carev-schedcal-cell"
        disabled={!isCurrentMonth}
        style={{
          // 일정 칸과 같은 이유로 aspect-ratio를 쓰지 않는다 (구분선 어긋남 방지)
          height: '100%',
          padding: 'var(--spacing-2)',
          border: 'none',
          borderBottom: GRID_LINE,
          borderRight: GRID_LINE,
          position: 'relative',
          textAlign: 'left',
          transition: 'background var(--duration-fast)',
          // 이전·다음 달 칸 — 0.3이면 날짜가 1.7:1이라 읽히지 않았다. 0.6이면 #171717 날짜가 흰 바탕 4.6:1
          opacity: !isCurrentMonth ? 0.6 : 1,
          cursor: isCurrentMonth ? 'pointer' : 'default',
          background: isCurrentMonth && statusColors.bg ? statusColors.bg : undefined,
          boxShadow: isToday(date) ? 'inset 0 0 0 2px var(--color-border-teal)' : undefined,
        }}
      >
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
          <span style={dayNumStyle}>
            <Text type="label" weight={isToday(date) ? 'bold' : 'semibold'} color="inherit">{format(date, 'd')}</Text>
          </span>
          {isCurrentMonth && summary?.isHoliday && (
            <div style={{ marginTop: 'var(--spacing-1)', color: 'var(--color-text-secondary)' }}>
              <Text type="supporting" color="inherit" weight="medium">{summary.holidayName}</Text>
            </div>
          )}
          {isCurrentMonth && summary && !summary.isHoliday && summary.totalRoutes > 0 && (
            <div style={{ marginTop: 'var(--spacing-1)', display: 'flex', flexDirection: 'column', gap: 'var(--spacing-0-5)' }}>
              {summary.normalCount > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', color: 'var(--color-text-green)' }}>
                  <span style={{ width: 6, height: 6, borderRadius: 'var(--radius-full)', background: 'var(--color-background-green)', marginRight: 'var(--spacing-1)', flexShrink: 0 }} />
                  <Text type="supporting" color="inherit">{summary.normalCount} 정상</Text>
                </div>
              )}
              {summary.substituteCount > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', color: 'var(--color-text-yellow)' }}>
                  <span style={{ width: 6, height: 6, borderRadius: 'var(--radius-full)', background: 'var(--color-background-yellow)', marginRight: 'var(--spacing-1)', flexShrink: 0 }} />
                  <Text type="supporting" color="inherit">{summary.substituteCount} 대체</Text>
                </div>
              )}
              {summary.noServiceCount > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', color: 'var(--color-text-red)' }}>
                  <span style={{ width: 6, height: 6, borderRadius: 'var(--radius-full)', background: 'var(--color-background-red)', marginRight: 'var(--spacing-1)', flexShrink: 0 }} />
                  <Text type="supporting" color="inherit">{summary.noServiceCount} 미운행</Text>
                </div>
              )}
            </div>
          )}
          {isCurrentMonth && !summary?.isHoliday && (!summary || summary.totalRoutes === 0) && (
            <div style={{ marginTop: 'var(--spacing-1)', color: 'var(--color-text-secondary)', fontStyle: 'italic' }}>
              <Text type="supporting" color="inherit">미설정</Text>
            </div>
          )}
        </div>
      </button>
    );
  };

  // 일정 모드 날짜 셀 (일정 바는 주 단위 오버레이에서 렌더링)
  const renderScheduleDayCell = (date: Date, hiddenCount: number) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const isCurrentMonth = isSameMonth(date, currentDate);
    const isSelected = selectedDate && isSameDay(date, selectedDate);
    const dayNumStyle = getDayNumStyle(date);
    // 로딩 중에는 이전 달 데이터가 새 달 날짜에 얹히지 않게 비운다
    const dayVacations = isCalendarLoading ? [] : monthVacations.get(dateStr) || [];
    // 그날 일정이 하나도 없으면 휴무자가 칸을 통째로 쓴다 (왼쪽 60%가 빈 채로 남지 않게)
    const hasSchedulesToday = getSchedulesForDate(date).length > 0;
    const vacFraction = pane === 'both' && !hasSchedulesToday ? 1 : vacationPaneFraction(pane);

    return (
      <button
        key={dateStr}
        onClick={() => {
          // 지난달·다음달 칸은 날짜 숫자만 보여주는 자리다 — 그 달 일정이 로드돼 있지
          // 않아 눌러도 선택할 게 없다(대시보드 달력과 같은 규칙).
          if (isCurrentMonth) handleDateClick(date);
        }}
        className="carev-schedcal-cell"
        disabled={!isCurrentMonth}
        style={{
          // aspect-ratio를 쓰면 열 폭에 따라 칸 높이가 달라져 구분선이 어긋난다.
          // 높이는 CSS의 min-height가 정하고, 남는 높이는 행을 그대로 채운다.
          height: '100%',
          padding: 'var(--spacing-2)',
          border: 'none',
          borderBottom: GRID_LINE,
          borderRight: GRID_LINE,
          position: 'relative',
          cursor: isCurrentMonth ? 'pointer' : 'default',
          textAlign: 'left',
          // 'all'은 .carev-schedcal-cell의 스코프된 전이(background, box-shadow)를 인라인이 항상 이겨서 덮어썼다.
          // 실제로 바뀌는 두 속성만 같은 지속시간으로 맞춘다.
          transition: 'background var(--duration-fast-min) var(--ease-standard), box-shadow var(--duration-fast-min) var(--ease-standard)',
          opacity: !isCurrentMonth ? 0.6 : 1,
          background: isSelected ? 'var(--color-background-teal)' : undefined,
          boxShadow: isSelected ? 'inset 0 0 0 2px var(--color-border-teal)' : undefined,
        }}
      >
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
          <span style={dayNumStyle}>
            <Text type="label" weight={isToday(date) ? 'bold' : 'medium'} color="inherit">{format(date, 'd')}</Text>
          </span>
        </div>
        {/* 오른쪽(또는 칸 전체) 휴무자 명단 — 지난달·다음달 칸은 숫자만 보여준다 */}
        {isCurrentMonth && isCalendarLoading && (
          <CalendarCellBars
            seed={date.getDate() + date.getMonth() * 3}
            barHeight={BAR_HEIGHT}
            gap={BAR_GAP}
            top={BAR_AREA_TOP}
            inset={BAR_EDGE_INSET}
            index={date.getDay() + Math.floor((date.getDate() - 1) / 7)}
          />
        )}
        {isCurrentMonth && !isCalendarLoading && showsVacations(pane) && (
          <CalendarVacationPane
            people={dayVacations}
            fraction={vacFraction}
            /* 펼침 모드에서는 +N 없이 그날 휴무자를 전원 보여준다 */
            maxVisible={isExpanded ? dayVacations.length : VACATION_MAX_VISIBLE}
            topOffset={BAR_AREA_TOP}
            hasDivider={pane === 'both' && hasSchedulesToday}
            roleByName={vacationRoleByName}
          />
        )}
        {isCurrentMonth && !isCalendarLoading && showsSchedules(pane) && hiddenCount > 0 && (
          <div
            style={{
              position: 'absolute',
              bottom: 'var(--spacing-1)',
              left: 'var(--spacing-2)',
              // 휴무자 칸을 침범하지 않도록 일정 영역 안에서만 표시한다
              width: `calc(${schedulePaneFraction(pane) * 100}% - var(--spacing-4))`,
              color: 'var(--color-text-secondary)',
            }}
          >
            <Text type="supporting" color="inherit" weight="medium">+{hiddenCount}개</Text>
          </div>
        )}
      </button>
    );
  };

  return (
    <>
      <AlertContainer />
      <ConfirmContainer />
      {/* 페이지 제목 — 배차 모드는 편의기능 쪽 묶음이 따로 다뤄 여기선 손대지 않는다.
          달력 높이를 과하게 먹지 않도록 설명 한 줄만 짧게 둔다. */}
      {!isDispatchMode && (
        <div style={{ marginBottom: 'var(--spacing-4)' }}>
          <PageHeader title="월간일정" description="직원 일정과 휴무자를 한 달력에서 함께 확인합니다" />
        </div>
      )}
      {/* 배차 모드: 이 화면만 제목이 없어 편의기능 탭을 눌러 들어와도 지금 뭘 보고
          있는지 안내가 없었다. 다른 편의기능(AI 글쓰기·회의록)과 같은 자리에 맞춘다. */}
      {isDispatchMode && (
        <div style={{ marginBottom: 'var(--spacing-4)' }}>
          <PageHeader title="배차관리" description="차량별 등원·하원 배차를 짜고 출결을 관리합니다." />
        </div>
      )}
      {/* 배차 모드: 서브탭 */}
      {isDispatchMode && (
        <div style={{ marginBottom: 'var(--spacing-4)' }}>
          <SegmentedControl
            value={dispatchSubTab}
            onChange={(v) => setDispatchSubTab(v as 'board' | 'calendar')}
            label="배차 보기 모드"
          >
            <SegmentedControlItem value="board" label="배차표" icon={<Icon icon={IconClipboardList} size="sm" />} />
            <SegmentedControlItem value="calendar" label="달력" icon={<Icon icon="calendar" size="sm" />} />
          </SegmentedControl>
        </div>
      )}

      {/* 배차 모드: 노선배차표 + 출결 패널 (카톡 공지 그대로 한 화면 + 옆에서 바로 출결 체크) */}
      {isDispatchMode && dispatchSubTab === 'board' && (
        <div className="carev-dispatch-board-layout">
          <DispatchBoard
            settings={dispatchSettings}
            vacations={dispatchVacations}
            attendances={dispatchAttendances}
            onNotification={(message, type) =>
              showAlert({ type: type === 'error' ? 'error' : 'success', title: '배차표', message })
            }
            overrides={dispatchOverrides}
            onOverridesChange={handleDispatchOverridesChange}
            date={dispatchBoardDate}
            onDateChange={(d) => {
              setDispatchBoardDate(d);
              loadAttendanceRange(d, d);
            }}
            routeType={dispatchBoardRouteType}
            onRouteTypeChange={setDispatchBoardRouteType}
            companyElders={dispatchCompanyElders}
          />
          <div className="carev-dispatch-board-layout-attendance">
            <DispatchAttendancePanel
              date={dispatchBoardDate}
              routeType={dispatchBoardRouteType}
              settings={dispatchSettings}
              onNotification={(message, type) =>
                showAlert({ type: type === 'error' ? 'error' : 'success', title: '출결', message })
              }
            />
          </div>
        </div>
      )}

      {/* 달력 뷰 (일정 모드 항상 / 배차 모드는 달력 서브탭일 때만) */}
      {(!isDispatchMode || dispatchSubTab === 'calendar') && (
      <div className="carev-schedcal-layout">
        {/* 캘린더 카드 */}
        <div className={!isDispatchMode && selectedDate ? 'carev-schedcal-main carev-schedcal-main--narrow' : 'carev-schedcal-main'}>
          <div className="carev-schedcal-card" style={CARD_STYLE}>
            {/* 캘린더 헤더 — 대시보드 달력 헤더와 같은 문법으로 압축했다.
                읽기만 하는 진행도는 알약 한 덩어리로, 범례는 색 점만 남기고 이름은 title로
                넘겨 두 번째 줄을 통째로 없앤다. 스타일은 대시보드와 공용 클래스를 그대로 쓴다. */}
            {/* 월 이동·필터·보기 전환 컨트롤이 모여 있는 도구 줄 — 초록 면 위에서는 컨트롤이 묻혀 흰 면 + 틸 선으로 둔다(12-19 캡처 확인) */}
            <div style={{ background: 'var(--color-background-card)', borderBottom: '1px solid var(--color-title-rule)', padding: 'var(--spacing-4) var(--spacing-6)', flexShrink: 0 }}>
              <div className="carev-dash-cal-head">
                <Text type="large" as="h2" weight="bold" color="accent">
                  {format(currentDate, 'yyyy년 M월', { locale: ko })}
                </Text>
                <HStack gap={1} vAlign="center">
                  <div style={{ display: 'flex', alignItems: 'center', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-inner)' }}>
                    <Button
                      label="이전 달"
                      variant="ghost"
                      size="sm"
                      isIconOnly
                      icon={<Icon icon="chevronLeft" size="md" />}
                      onClick={goToPrevMonth}
                    />
                    <Button
                      label="다음 달"
                      variant="ghost"
                      size="sm"
                      isIconOnly
                      icon={<Icon icon="chevronRight" size="md" />}
                      onClick={goToNextMonth}
                    />
                  </div>
                  <Button label="오늘" variant="ghost" size="sm" onClick={goToToday} />
                </HStack>
                {/* 일정 모드: 이번 달 수행 진행도 — 곁눈으로 읽는 값이라 알약으로 묶는다 */}
                {!isDispatchMode && (
                  <div className="carev-dash-cal-stat" title={`${progressScopeText} 수행완료 ${monthProgress.percent}%`}>
                    <HStack gap={1.5} vAlign="center">
                      <Icon icon={IconCircleCheckFilled} size="xsm" color="success" />
                      <Text type="supporting" color="secondary" hasTabularNumbers>
                        {monthProgress.done}/{monthProgress.total}
                      </Text>
                      <div
                        role="progressbar"
                        aria-label={`${progressScopeText} 진행도`}
                        aria-valuenow={monthProgress.percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        style={{ width: 48, height: 4, borderRadius: 'var(--radius-full)', background: 'var(--color-background-muted)', overflow: 'hidden' }}
                      >
                        {/* 폭 대신 scaleX를 움직인다 — 폭을 애니메이션하면 매 프레임 레이아웃을 다시 계산한다 */}
                        <div style={{ width: '100%', height: '100%', background: 'var(--color-background-green)', transformOrigin: 'left', transform: `scaleX(${monthProgress.percent / 100})`, transition: 'transform var(--duration-fast) var(--ease-standard)' }} />
                      </div>
                    </HStack>
                  </div>
                )}
                {/* 일정 모드: 카테고리 기본 색상 범례 — 색 점만, 이름은 마우스를 올리면 나온다 */}
                {!isDispatchMode && (
                  <div className="carev-dash-cal-legend">
                    {baseCategories.filter((c) => !c.hidden).map((cat) => (
                      <span key={cat.category} title={`기본 색상 · ${cat.name}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--spacing-1)' }}>
                        <span className="carev-dash-cal-dot" style={{ background: cat.color }} />
                      </span>
                    ))}
                    {customCategories.map((c) => (
                      <span key={`custom-${c.id}`} title={c.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--spacing-1)' }}>
                        <span className="carev-dash-cal-dot" style={{ background: c.color }} />
                      </span>
                    ))}
                  </div>
                )}
                <div className="carev-dash-cal-head-fill" />
                {isDispatchMode ? (
                  <>
                    {/* 배차 범례 — 상태색은 뜻을 바로 읽어야 하므로 이름을 남긴다 */}
                    <HStack gap={3} vAlign="center">
                      <HStack gap={1} vAlign="center">
                        <span style={{ width: 10, height: 10, borderRadius: 'var(--radius-full)', background: 'var(--color-background-green)' }} />
                        <Text type="supporting" color="secondary">정상</Text>
                      </HStack>
                      <HStack gap={1} vAlign="center">
                        <span style={{ width: 10, height: 10, borderRadius: 'var(--radius-full)', background: 'var(--color-background-yellow)' }} />
                        <Text type="supporting" color="secondary">대체</Text>
                      </HStack>
                      <HStack gap={1} vAlign="center">
                        <span style={{ width: 10, height: 10, borderRadius: 'var(--radius-full)', background: 'var(--color-background-red)' }} />
                        <Text type="supporting" color="secondary">운행없음</Text>
                      </HStack>
                      <HStack gap={1} vAlign="center">
                        <span style={{ width: 10, height: 10, borderRadius: 'var(--radius-full)', background: 'var(--color-background-muted)' }} />
                        <Text type="supporting" color="secondary">휴일</Text>
                      </HStack>
                    </HStack>
                    <Button
                      label="배차 설정"
                      variant="primary"
                      size="sm"
                      icon={<Icon icon="wrench" size="sm" />}
                      onClick={() => setShowDispatchSettings(true)}
                    />
                  </>
                ) : (
                  <>
                    {/* 일정/휴무자 보기 토글 — 기본은 둘 다 */}
                    <SegmentedControl
                      value={pane}
                      onChange={(v) => changePane(v as CalendarPane)}
                      label="달력 표시 내용"
                      size="sm"
                    >
                      {CALENDAR_PANE_OPTIONS.map((option) => (
                        <SegmentedControlItem key={option.value} value={option.value} label={option.label} />
                      ))}
                    </SegmentedControl>
                    {/* 이 화면의 유일한 '일정 추가' 진입점이다(상세 패널의 중복 버튼은 없앴다).
                        주 동작이라 접기·담당 업무보다 앞에 둔다 — 줄바꿈이 일어나도
                        먼저 오는 이 버튼이 아니라 뒤의 보조 버튼이 둘째 줄로 밀려난다. */}
                    <Button
                      label="일정 추가"
                      variant="primary"
                      size="sm"
                      icon={<Icon icon={IconPlus} size="sm" />}
                      onClick={() => openCreateModal()}
                    />
                    <Popover
                      isOpen={isScheduleFilterOpen}
                      onOpenChange={setIsScheduleFilterOpen}
                      label="일정 필터"
                      placement="below"
                      alignment="start"
                      content={
                        <ScheduleFilterPanel
                          values={scheduleFilterValues}
                          onChange={updateScheduleFilterValues}
                          labels={customCategories}
                          schedules={schedules}
                          fallbackName={filterPersonName}
                          isMine={isMineForFilter}
                        />
                      }
                    >
                      <Button
                        label={scheduleFilterButtonLabel(scheduleFilterValues, schedules, filterPersonName)}
                        variant={scheduleFilterValues.length > 0 ? 'primary' : 'ghost'}
                        size="sm"
                        icon={<Icon icon={IconUserCheck} size="sm" />}
                      />
                    </Popover>
                    {/* 칸에 안 들어가 +N으로 접힌 일정·휴무자를 한 번에 펼친다 */}
                    <Button
                      label={isExpanded ? '접기' : '펼치기'}
                      variant={isExpanded ? 'primary' : 'ghost'}
                      size="sm"
                      icon={<Icon icon={isExpanded ? IconChevronsUp : IconChevronsDown} size="sm" />}
                      onClick={() => setIsExpanded((v) => !v)}
                    />
                  </>
                )}
              </div>
            </div>

            {/* 일정 검색 — 제목·내용. 입력하면 아래 달력 대신 달별 결과가 나온다 */}
            {!isDispatchMode && (
              <div style={{ padding: 'var(--spacing-3) var(--spacing-6)', borderBottom: GRID_LINE, flexShrink: 0 }}>
                {/* 줄 전체를 채운다 — 달력 카드 양끝과 선이 맞는다 */}
                <TextInput label="일정 검색" isLabelHidden width="100%" placeholder="일정 제목·내용 검색" startIcon={FiSearch} hasClear value={scheduleSearch} onChange={(v) => setScheduleSearch(v)} />
              </div>
            )}

            {isScheduleSearching && (
              <ScheduleSearchResults keyword={scheduleSearch} categoryText={(s) => s.label?.name || getCategoryText(s.category)} onSelect={handleSearchResultSelect} />
            )}
            <div style={{ display: isScheduleSearching ? 'none' : 'contents' }}>
            {/* 요일 헤더 */}
            <div className="carev-schedcal-cols" style={{ borderBottom: GRID_LINE, flexShrink: 0, background: 'var(--color-background-muted)' }}>
              {WEEKDAYS.map((day, index) => (
                <div
                  key={day}
                  style={{
                    padding: 'var(--spacing-3) 0',
                    textAlign: 'center',
                    color: index === 0 ? 'var(--color-text-red)' : index === 6 ? 'var(--color-text-blue)' : 'var(--color-text-primary)',
                  }}
                >
                  <Text type="label" weight="semibold" color="inherit">{day}</Text>
                </div>
              ))}
            </div>

            {/* 배차 모드: 설정 비어있을 때 안내 */}
            {isDispatchMode && isHydrated && dispatchSettings.routes.length === 0 && (
              <div style={{ padding: 'var(--spacing-6)', textAlign: 'center', borderBottom: '1px solid var(--color-border)' }}>
                <div style={{ background: 'var(--color-background-yellow)', border: '1px solid var(--color-border-yellow)', borderRadius: 'var(--radius-inner)', padding: 'var(--spacing-4)' }}>
                  <VStack gap={1} hAlign="center">
                    <Text type="body" weight="medium" color="primary">배차 설정이 필요합니다</Text>
                    <div style={{ color: 'var(--color-text-yellow)' }}>
                      <Text type="supporting" color="inherit">노선, 직원 정보를 먼저 등록해주세요.</Text>
                    </div>
                    <div style={{ marginTop: 'var(--spacing-2)' }}>
                      <Button label="설정하러 가기" variant="primary" size="sm" onClick={() => setShowDispatchSettings(true)} />
                    </div>
                  </VStack>
                </div>
              </div>
            )}

            {/* 캘린더 그리드 */}
            <div className="carev-schedcal-scroll">
            {isDispatchMode ? (
              <div className="carev-schedcal-cols">
                {calendarDays.map((date, index) =>
                  date ? renderDispatchDayCell(date) : <div key={`empty-${index}`} style={EMPTY_CELL_STYLE} />
                )}
              </div>
            ) : (
              // 로딩 중에도 달력 틀(날짜 숫자)은 그대로 두고 칸 안만 뼈대로 채운다. 끝나면 내용이 옅게 떠오른다(2026-11-20)
              <div className={isCalendarLoading ? 'carev-schedcal-weeks' : 'carev-schedcal-weeks carev-content-in'}>
                {calendarWeeks.map((week, weekIndex) => {
                  const layout = weekBarLayouts[weekIndex];
                  /*
                   * 펼침 모드에서는 행이 내용만큼 자라야 한다.
                   * 넓은 화면에서 CSS가 주 행에 flex:1(균등분할)을 주기 때문에, 그대로 두면
                   * 줄을 아무리 늘려도 행 높이가 그대로라 바가 칸 밖으로 넘친다.
                   * 그래서 펼침일 때만 flex를 풀고(0 0 auto) 필요한 높이를 직접 계산해 준다.
                   * 접힘일 때는 style을 주지 않아 기존 동작 그대로다.
                   */
                  let expandedStyle: CSSProperties | undefined;
                  if (isExpanded) {
                    // 일정이 보이는 pane일 때만 바 영역을 높이 계산에 넣는다
                    const barArea = showsSchedules(pane)
                      ? BAR_AREA_TOP + (layout?.laneCount ?? 0) * (BAR_HEIGHT + BAR_GAP) + 8
                      : 0;
                    // 휴무자가 보이는 pane일 때만, 그 주에서 가장 휴무자가 많은 날 기준으로 잡는다
                    const maxPeople = showsVacations(pane)
                      ? week.reduce((max, d) => {
                          if (!d) return max;
                          const count = isCalendarLoading ? 0 : monthVacations.get(format(d, 'yyyy-MM-dd'))?.length ?? 0;
                          return Math.max(max, count);
                        }, 0)
                      : 0;
                    const vacationArea = showsVacations(pane)
                      ? BAR_AREA_TOP + maxPeople * VACATION_ROW_HEIGHT + 8
                      : 0;
                    expandedStyle = {
                      flex: '0 0 auto',
                      minHeight: Math.max(barArea, vacationArea, 120),
                    };
                  }
                  return (
                    <div key={`week-${weekIndex}`} className="carev-schedcal-week" style={expandedStyle}>
                      {/* 지난달·다음달로 삐져나온 칸도 이제 실제 날짜라 빈 칸이 없다 */}
                      {week.map((date) => renderScheduleDayCell(date, layout?.hiddenCounts[format(date, 'yyyy-MM-dd')] || 0))}
                      {/* 여러 날 일정을 하나의 바로 이어서 표시하는 오버레이.
                          휴무자를 같이 볼 때는 칸 오른쪽이 명단 자리라 하루 단위로 끊어 그린다. */}
                      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
                        {!isCalendarLoading && showsSchedules(pane) && layout?.bars.flatMap((bar) =>
                          buildBarSegments(bar, pane, (col) => {
                            const d = week[col];
                            return !!d && (monthVacations.get(format(d, 'yyyy-MM-dd'))?.length ?? 0) > 0;
                          }).map((segment) => {
                          const leftInset = segment.continuesBefore ? 0 : BAR_EDGE_INSET;
                          const rightInset = segment.continuesAfter ? 0 : BAR_EDGE_INSET;
                          const startRadius = segment.continuesBefore ? '0' : 'var(--radius-inner)';
                          const endRadius = segment.continuesAfter ? '0' : 'var(--radius-inner)';
                          const barColor = getScheduleColor(bar.schedule);
                          const isDone = !!bar.schedule.isCompleted;
                          return (
                            <button
                              key={`${bar.schedule.id}-${weekIndex}-${segment.startCol}`}
                              className="carev-schedcal-bar"
                              onClick={(e) => handleScheduleClick(e, bar.schedule)}
                              title={isDone ? `${bar.schedule.title} (수행완료)` : bar.schedule.title}
                              style={{
                                position: 'absolute',
                                top: BAR_AREA_TOP + bar.lane * (BAR_HEIGHT + BAR_GAP),
                                left: `calc(${segment.leftPct}% + ${leftInset}px)`,
                                width: `calc(${segment.widthPct}% - ${leftInset + rightInset}px)`,
                                height: BAR_HEIGHT,
                                display: 'flex',
                                alignItems: 'center',
                                // 일정 제목을 칸 가운데에 둔다 (앞뒤 화살표·완료 아이콘은 제목 옆에 붙는다)
                                justifyContent: 'center',
                                padding: '0 var(--spacing-1-5)',
                                border: isDone ? `1px solid ${barColor}` : 'none',
                                borderRadius: `${startRadius} ${endRadius} ${endRadius} ${startRadius}`,
                                backgroundColor: isDone ? withAlpha(barColor, 0.14) : barColor,
                                /* 완료된 바는 배경이 거의 흰색이라 카테고리 원색을 그대로 글자에
                                   쓰면 노랑 계열에서 읽히지 않는다. 색은 테두리가 이미 전하므로
                                   글자는 대비가 보장된 본문색으로 둔다. */
                                color: isDone ? 'var(--color-text-primary)' : getScheduleTextColor(barColor),
                                opacity: isDone ? 0.85 : 0.9,
                                overflow: 'hidden',
                                whiteSpace: 'nowrap',
                                textAlign: 'center',
                                cursor: 'pointer',
                                pointerEvents: 'auto',
                              }}
                            >
                              {segment.continuesBefore && (
                                <span style={{ flexShrink: 0, marginRight: 'var(--spacing-1)', lineHeight: 'var(--text-display-1-leading)' }}>
                                  <Text type="supporting" color="inherit" weight="bold">◀</Text>
                                </span>
                              )}
                              {isDone && (
                                <span style={{ flexShrink: 0, marginRight: 2, display: 'flex', lineHeight: 'var(--text-display-1-leading)' }}>
                                  <Icon icon={IconCircleCheck} size="xsm" color="inherit" />
                                </span>
                              )}
                              <span style={{ flex: '0 1 auto', minWidth: 0, overflow: 'hidden', textDecoration: isDone ? 'line-through' : 'none' }}>
                                <Text type="supporting" color="inherit" weight="medium" maxLines={1}>
                                  {bar.schedule.title}
                                </Text>
                              </span>
                              {segment.continuesAfter && (
                                <span style={{ flexShrink: 0, marginLeft: 'var(--spacing-1)', lineHeight: 'var(--text-display-1-leading)' }}>
                                  <Text type="supporting" color="inherit" weight="bold">▶</Text>
                                </span>
                              )}
                            </button>
                          );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            </div>
            </div>
          </div>
        </div>

        {/* 선택된 날짜 상세 (우측 패널) - 일정 모드에서만 */}
        <AnimatePresence>
          {!isDispatchMode && selectedDate && (
            <motion.div
              className="carev-schedcal-detail"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: duration.fastMax }}
            >
              <div style={{ ...CARD_STYLE, height: '100%', minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                {/* 헤더 */}
                <div className={subheaderClass} style={{ ...subheaderStyle, padding: 'var(--spacing-5)' }}>
                  <HStack hAlign="between" vAlign="start">
                    <VStack gap={1}>
                      <Text type="large" as="h3" weight="bold" color="accent">
                        {format(selectedDate, 'M월 d일 (EEEE)', { locale: ko })}
                      </Text>
                      {isCalendarLoading ? (
                        <div className="carev-skel-rows" style={{ padding: 'var(--spacing-0-5) 0' }}>
                          <Skeleton width={150} height={14} radius={2} />
                        </div>
                      ) : (
                        <Text type="supporting">
                          {selectedDateSchedules.length}개 일정 · 완료 {selectedDateSchedules.filter((s) => s.isCompleted).length}개
                          {' · '}휴무 {(monthVacations.get(format(selectedDate, 'yyyy-MM-dd')) || []).length}명
                        </Text>
                      )}
                    </VStack>
                    <Button
                      label="닫기"
                      variant="ghost"
                      size="sm"
                      isIconOnly
                      icon={<Icon icon="close" size="md" />}
                      onClick={() => setSelectedDate(null)}
                    />
                  </HStack>
                </div>

                {/* 그날 휴무자 — 달력 칸에서는 이름만 몇 줄 보이므로 여기서 전부 펼친다 */}
                {!isCalendarLoading && (monthVacations.get(format(selectedDate, 'yyyy-MM-dd')) || []).length > 0 && (
                  <div style={{ padding: 'var(--spacing-4) var(--spacing-5) 0' }}>
                    <VStack gap={1.5}>
                      <Text type="label" weight="semibold" color="secondary">휴무자</Text>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--spacing-1)' }}>
                        {(monthVacations.get(format(selectedDate, 'yyyy-MM-dd')) || []).map((person) => (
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
                            {/* 그 직원 사진(2026-11-16) + 이름 + 종류 원 */}
                            <MemberAvatar name={person.name} id={person.userId} size={20} />
                            <Text type="supporting" color="primary">{person.name}</Text>
                            <span style={vacationKindBadgeStyle(person.color)}>{person.short}</span>
                          </span>
                        ))}
                      </div>
                    </VStack>
                  </div>
                )}

                {/* 일정 목록 (스크롤 가능) */}
                <div style={{ padding: 'var(--spacing-5)', flex: 1, overflowY: 'auto' }}>
                  {isCalendarLoading ? (
                    <ListSkeletonRows rows={3} rowHeight={64} />
                  ) : selectedDateSchedules.length > 0 ? (
                    <VStack gap={2} className="carev-content-in">
                      {selectedDateSchedules.map((schedule) => (
                        <div
                          key={schedule.id}
                          className="carev-schedcal-list-item"
                          style={{ width: '100%', padding: 'var(--spacing-3)', borderRadius: 'var(--radius-element)', border: '1px solid var(--color-border)', background: 'var(--color-background-muted)', textAlign: 'left' }}
                        >
                          <button
                            onClick={() => handleScheduleClick(null, schedule)}
                            style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: 'var(--spacing-0)', cursor: 'pointer' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--spacing-2)' }}>
                              <div
                                style={{ width: 10, height: 10, borderRadius: 'var(--radius-full)', marginTop: 'var(--spacing-1-5)', flexShrink: 0, backgroundColor: getScheduleColor(schedule), opacity: schedule.isCompleted ? 0.4 : 1 }}
                              />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ textDecoration: schedule.isCompleted ? 'line-through' : 'none', opacity: schedule.isCompleted ? 0.6 : 1 }}>
                                  <Text type="body" weight="semibold" color="primary" maxLines={1}>{schedule.title}</Text>
                                </div>
                                <div style={{ marginTop: 'var(--spacing-1)' }}>
                                  <HStack gap={1.5} vAlign="center" wrap="wrap">
                                    <Badge variant="neutral" label={schedule.label?.name || getCategoryText(schedule.category)} />
                                    {schedule.isCompleted && <Badge variant="green" label="수행완료" />}
                                    {(schedule.taskTotal || 0) > 0 && !schedule.isCompleted && (
                                      <Badge
                                        variant="neutral"
                                        label={`할 일 ${schedule.taskCompleted || 0}/${schedule.taskTotal}`}
                                      />
                                    )}
                                    <Text type="supporting" hasTabularNumbers>
                                      {schedule.isAllDay ? '종일' : scheduleWhenText(schedule).time}
                                    </Text>
                                    {schedule.startDate.split('T')[0] !== schedule.endDate.split('T')[0] && (
                                      <Text type="supporting" color="secondary">
                                        {formatMonthDay(schedule.startDate)} ~ {formatMonthDay(schedule.endDate)}
                                      </Text>
                                    )}
                                  </HStack>
                                </div>
                                {schedule.location && (
                                  <div style={{ marginTop: 'var(--spacing-0-5)' }}>
                                    <Text type="supporting" color="secondary" maxLines={1}>{schedule.location}</Text>
                                  </div>
                                )}
                                {/* 담당자 사진 + 이름(2026-11-16 — 목록에서 누구 일인지 바로 보이게) */}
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
                            </div>
                          </button>
                          {((!hasTasks(schedule) && canToggleCompletion(schedule)) || canManageSchedule(schedule)) && (
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--spacing-1)', marginTop: 'var(--spacing-2)', paddingTop: 'var(--spacing-2)', borderTop: '1px solid var(--color-border)', flexWrap: 'wrap' }}>
                              {!hasTasks(schedule) && canToggleCompletion(schedule) && (
                                <Button
                                  label={schedule.isCompleted ? '완료 해제' : '수행완료'}
                                  variant={schedule.isCompleted ? 'ghost' : 'primary'}
                                  size="sm"
                                  icon={<Icon icon={IconCircleCheck} size="sm" />}
                                  isLoading={togglingScheduleId === schedule.id}
                                  isDisabled={togglingScheduleId === schedule.id}
                                  onClick={() => handleToggleCompletion(schedule, !schedule.isCompleted)}
                                />
                              )}
                              {canManageSchedule(schedule) && (
                                <>
                                  <Button label="수정" variant="ghost" size="sm" onClick={() => handleEditSchedule(schedule)} />
                                  {/* 되돌릴 수 없는 동작이라 매일 누르는 수행완료·수정과 같은 무게를 주지 않는다.
                                      아이콘만 남겨 덜 두드러지게 하되, 기능은 그대로 키보드로도 닿는다. */}
                                  <IconButton
                                    label="일정 삭제"
                                    icon={<Icon icon={IconTrash} size="sm" />}
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedSchedule(schedule);
                                      setShowDeleteConfirm(true);
                                    }}
                                  />
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </VStack>
                  ) : (
                    <EmptyState
                      icon={<Icon icon="calendar" size="lg" color="disabled" />}
                      title="일정이 없습니다"
                      description="일정 추가 버튼으로 새 일정을 등록하세요"
                    />
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      )}

      {/* 일정 생성/수정 모달 */}
      <Dialog
        isOpen={showCreateModal}
        onOpenChange={(open) => { if (!open) { setShowCreateModal(false); setSelectedSchedule(null); } }}
        purpose="form"
        width={640}
      >
        <Layout
          header={
            <DialogHeader
              title={selectedSchedule ? '일정 수정' : '일정 추가'}
              onOpenChange={(open) => { if (!open) { setShowCreateModal(false); setSelectedSchedule(null); } }}
            />
          }
          content={
            <LayoutContent>
              <VStack gap={4}>
                {/* 제목 */}
                <TextInput
                  label="제목"
                  isRequired
                  value={formData.title}
                  onChange={(value) => setFormData(prev => ({ ...prev, title: value }))}
                  placeholder="일정 제목을 입력하세요"
                />

                {/* 일정 구분 — 기본 구분 + 기관이 직접 만든 구분(색 자동 적용) */}
                <HStack gap={2} vAlign="end">
                  <StackItem size="fill">
                    <Selector
                      label="일정 구분"
                      width="100%"
                      value={formData.labelId ? `label:${formData.labelId}` : formData.category}
                      options={[
                        // 숨긴 기본 구분은 새 일정 목록에서 빠진다 — 수정 중인 일정이 그 구분이면 표시 유지
                        ...baseCategories
                          .filter((c) => !c.hidden || (!formData.labelId && formData.category === c.category))
                          .map((c) => ({ value: c.category, label: c.name })),
                        ...customCategories.map((c) => ({ value: `label:${c.id}`, label: c.name })),
                      ]}
                      onChange={(value) => {
                        const v = String(value);
                        if (v.startsWith('label:')) {
                          const id = v.slice('label:'.length);
                          const picked = customCategories.find((c) => c.id === id);
                          // 커스텀 구분은 자기 색을 데려온다 — 고르는 즉시 색이 세팅된다
                          setFormData(prev => ({
                            ...prev,
                            labelId: id,
                            category: 'OTHER',
                            color: picked?.color || prev.color,
                          }));
                        } else {
                          // 커스텀 구분에서 기본 구분으로 돌아오면 데려왔던 구분색도 내려놓는다
                          setFormData(prev => ({
                            ...prev,
                            category: v as ScheduleCategory,
                            labelId: '',
                            color: prev.labelId ? '' : prev.color,
                          }));
                        }
                      }}
                    />
                  </StackItem>
                  {isAdmin && (
                    <Button
                      label="구분 관리"
                      variant="secondary"
                      onClick={() => {
                        setCategoryForm({ id: '', name: '', color: SCHEDULE_COLORS[0].value });
                        setShowCategoryManager(true);
                      }}
                    />
                  )}
                </HStack>

                {/* 색상 — 기본 구분일 때만. 커스텀 구분은 자기 색이 곧 일정 색이라
                    따로 고를 게 없다 (다른 색을 원하면 구분 관리에서 구분색을 바꾼다). */}
                {!formData.labelId && (<>
                <Divider />
                <VStack gap={1.5}>
                  <Heading level={4} accessibilityLevel={3}>색상</Heading>
                  {/* 없음 + 팔레트 + (팔레트 밖 기존 색이 있으면 그 한 칸) — 좁으면 다음 줄로 */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--spacing-2)' }}>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, color: '' }))}
                      style={{
                        ...colorSwatchStyle(formData.color === '', 'var(--color-background-muted)'),
                        backgroundImage: 'linear-gradient(to top right, transparent calc(50% - 1px), var(--color-border-emphasized) calc(50% - 1px), var(--color-border-emphasized) calc(50% + 1px), transparent calc(50% + 1px))',
                      }}
                      title="색상 없음"
                      aria-label="색상 없음 (카테고리 기본색 사용)"
                    />
                    {SCHEDULE_COLORS.map((color) => (
                      <button
                        key={color.value}
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, color: color.value }))}
                        style={colorSwatchStyle(formData.color === color.value, color.value)}
                        title={color.label}
                        aria-label={color.label}
                      />
                    ))}
                    {/* 라벨 시절에 붙은 색은 이 팔레트 밖일 수 있다. 그 색을 목록에 더해 주지 않으면
                        수정 화면에서 아무 색도 안 고른 것처럼 보인다(저장하면 값은 그대로 유지되지만). */}
                    {formData.color && !SCHEDULE_COLORS.some((c) => c.value === formData.color) && (
                      <button
                        type="button"
                        style={colorSwatchStyle(true, formData.color)}
                        title="지금 쓰는 색"
                        aria-label={`지금 쓰는 색 ${formData.color}`}
                      />
                    )}
                  </div>
                </VStack>
                </>)}

                {/* 장소 */}
                <TextInput
                  label="장소"
                  value={formData.location}
                  onChange={(value) => setFormData(prev => ({ ...prev, location: value }))}
                  placeholder="장소를 입력하세요"
                />

                <Divider />

                {/* 날짜/시간 */}
                <VStack gap={2}>
                  <HStack hAlign="between" vAlign="center">
                    <Heading level={4} accessibilityLevel={3}>날짜/시간</Heading>
                    <CheckboxInput
                      label="종일"
                      value={formData.isAllDay}
                      onChange={(checked) => setFormData(prev => ({ ...prev, isAllDay: checked }))}
                    />
                  </HStack>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-4)' }}>
                    <DateInput
                      label="시작일"
                      value={formData.startDate ? (formData.startDate as ISODateString) : undefined}
                      onChange={(value) => setFormData(prev => ({ ...prev, startDate: value || '' }))}
                    />
                    {!formData.isAllDay && (
                      <TimeInput
                        label="시작 시간"
                        hourFormat="24h"
                        value={formData.startTime ? (formData.startTime as ISOTimeString) : undefined}
                        onChange={(value) => setFormData(prev => ({ ...prev, startTime: value || '' }))}
                      />
                    )}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-4)' }}>
                    <DateInput
                      label="종료일"
                      value={formData.endDate ? (formData.endDate as ISODateString) : undefined}
                      onChange={(value) => setFormData(prev => ({ ...prev, endDate: value || '' }))}
                    />
                    {!formData.isAllDay && (
                      <TimeInput
                        label="종료 시간"
                        hourFormat="24h"
                        value={formData.endTime ? (formData.endTime as ISOTimeString) : undefined}
                        onChange={(value) => setFormData(prev => ({ ...prev, endTime: value || '' }))}
                      />
                    )}
                  </div>
                </VStack>

                {!selectedSchedule && <ScheduleRepeatFields startDate={formData.startDate} value={repeat} onChange={setRepeat} />}

                {/* 알림 */}
                <CheckboxInput
                  label="참석자에게 알림 전송"
                  value={formData.sendNotification}
                  onChange={(checked) => setFormData(prev => ({ ...prev, sendNotification: checked }))}
                />

                {/* 담당자 지정 */}
                <Selector
                  label="담당자"
                  placeholder="담당자 미지정"
                  hasClear
                  value={formData.managerId || null}
                  onChange={(value) => setFormData(prev => ({ ...prev, managerId: value || '' }))}
                  // 업무진행도 담당자 고르기와 같이 얼굴을 붙인다(2026-11-19)
                  options={managerCandidates.map((m) => ({
                    value: managerOptionValue(m),
                    label: managerOptionLabel(m),
                    icon: (
                      <MemberAvatar
                        name={m.name || ''}
                        id={m.id}
                        type={m.role === MANAGER_ADMIN_ROLE ? 'ADMIN' : 'MEMBER'}
                        imageUrl={m.profileImageUrl}
                        size={20}
                      />
                    ),
                  }))}
                />

                <Divider />

                {/* 참석자 선택 — 직종으로 좁혀 보고, 직종 단위로 한꺼번에 고를 수 있다 */}
                <VStack gap={2}>
                  <HStack hAlign="between" vAlign="center">
                    <Heading level={4} accessibilityLevel={3}>참석자</Heading>
                    {formData.participantIds.length > 0 && (
                      <HStack gap={2} vAlign="center">
                        <Text type="supporting" color="accent">{formData.participantIds.length}명 선택됨</Text>
                        <Button
                          label="선택 해제"
                          variant="ghost"
                          size="sm"
                          onClick={() => setFormData((prev) => ({ ...prev, participantIds: [] }))}
                        />
                      </HStack>
                    )}
                  </HStack>

                  {memberRoleOptions.length > 0 && (
                    <>
                      {/* 조회 필터 — 목록에 보이는 직종을 좁힌다 */}
                      <MultiSelector
                        label="직종으로 조회"
                        isLabelHidden
                        size="sm"
                        placeholder="전체 직종"
                        options={memberRoleOptions.map((role) => ({ value: role, label: getRoleDisplayName(role) }))}
                        value={participantRoleFilter}
                        onChange={(values) => setParticipantRoleFilter(values)}
                        triggerDisplay="badges"
                        hasSelectAll
                        selectAllLabel="전체 직종"
                      />

                      {/* 직종 단위 일괄 선택 — 누르면 그 직종 전원이 들어가고, 다시 누르면 빠진다 */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--spacing-1)' }}>
                        {memberRoleOptions.map((role) => {
                          const ids = members.filter((m) => getMemberRoleName(m) === role).map((m) => String(m.id));
                          const allSelected = ids.length > 0 && ids.every((id) => formData.participantIds.includes(id));
                          return (
                            <Button
                              key={role}
                              label={`${getRoleDisplayName(role)} ${ids.length}명`}
                              variant={allSelected ? 'primary' : 'secondary'}
                              size="sm"
                              onClick={() => toggleRoleParticipants(role)}
                            />
                          );
                        })}
                      </div>
                    </>
                  )}

                  {/* 이름을 한 줄에 하나씩 두면 스크롤만 길어진다 — 폭이 되는 만큼 여러 열로 채운다 */}
                  <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--color-border-emphasized)', borderRadius: 'var(--radius-inner)', padding: 'var(--spacing-2)' }}>
                    {participantCandidates.length === 0 ? (
                      <EmptyState title={members.length === 0 ? '직원이 없습니다' : '이 직종에 해당하는 직원이 없습니다'} />
                    ) : (
                      // 이름만 늘어놓으면 누가 누군지 알기 어렵다 — 사진과 직종을 함께 보여준다
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 'var(--spacing-1)' }}>
                        {participantCandidates.map((member) => {
                          const memberId = member.id.toString();
                          const isPicked = formData.participantIds.includes(memberId);
                          return (
                            <MemberItem
                              key={member.id}
                              name={member.name}
                              role={getMemberRoleText(member)}
                              imageUrl={member.profileImageUrl}
                              isSelected={isPicked}
                              density="compact"
                              onClick={() => {
                                setFormData(prev => ({
                                  ...prev,
                                  participantIds: isPicked
                                    ? prev.participantIds.filter(id => id !== memberId)
                                    : [...prev.participantIds, memberId],
                                }));
                              }}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                </VStack>

              </VStack>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end">
                <Button
                  label="취소"
                  variant="ghost"
                  onClick={() => { setShowCreateModal(false); setSelectedSchedule(null); }}
                />
                <Button
                  label={selectedSchedule ? '수정하기' : '추가하기'}
                  variant="primary"
                  isLoading={isSubmitting}
                  isDisabled={isSubmitting || !formData.title}
                  onClick={selectedSchedule ? handleSubmitUpdate : handleSubmitCreate}
                />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      {/* 일정 상세 모달 */}
      <Dialog
        isOpen={showDetailModal && !!selectedSchedule}
        onOpenChange={(open) => { if (!open) { setShowDetailModal(false); setSelectedSchedule(null); } }}
        purpose="info"
        width={640}
      >
        {selectedSchedule && (
          <Layout
            header={
              <DialogHeader
                title={selectedSchedule.title}
                onOpenChange={(open) => { if (!open) { setShowDetailModal(false); setSelectedSchedule(null); setShowAddTask(false); } }}
              />
            }
            content={
              <LayoutContent>
                <VStack gap={5}>
                  {/* 요약 — 분류(일정 색) · 날짜·시간 · 장소. 예전엔 날짜가 할 일 목록 아래에 묻혀 있었다 */}
                  {(() => {
                    const when = scheduleWhenText(selectedSchedule);
                    return (
                      <VStack gap={3}>
                        <HStack gap={2} vAlign="center" wrap="wrap">
                          <ScheduleCategoryTag
                            label={selectedSchedule.label?.name || getCategoryText(selectedSchedule.category)}
                            color={getScheduleColor(selectedSchedule)}
                          />
                          {selectedSchedule.sendNotification && (
                            <Badge variant="neutral" label="알림 전송됨" icon={<Icon icon={IconBell} size="xsm" />} />
                          )}
                        </HStack>
                        <DetailLine icon="calendar">
                          <div>
                            <Text type="body" weight="medium" color="primary">{when.date}</Text>
                          </div>
                          {when.time && (
                            <div>
                              <Text type="supporting" color="secondary" hasTabularNumbers>{when.time}</Text>
                            </div>
                          )}
                        </DetailLine>
                        {selectedSchedule.location && (
                          <DetailLine icon={IconMapPin}>
                            <Text type="body" color="primary">{selectedSchedule.location}</Text>
                          </DetailLine>
                        )}
                      </VStack>
                    );
                  })()}

                  {/* 사람 — 담당·등록·참석을 사진과 함께(예전엔 담당이 첨부 뒤 맨 아래, 작성자는 회색 글자 한 줄) */}
                  {(selectedSchedule.managerName || selectedSchedule.authorName || (selectedSchedule.participants?.length ?? 0) > 0) && (
                    <div style={{ paddingTop: 'var(--spacing-4)', borderTop: '1px solid var(--color-border)' }}>
                      <SchedulePeople schedule={selectedSchedule} members={members} roleOf={getMemberRoleText} />
                    </div>
                  )}

                  {/* 내용 */}
                  {selectedSchedule.content && (
                    <div style={{ whiteSpace: 'pre-wrap', padding: 'var(--spacing-3) var(--spacing-4)', borderRadius: 'var(--radius-inner)', background: 'var(--color-background-muted)' }}>
                      <Text type="body" color="primary">{selectedSchedule.content}</Text>
                    </div>
                  )}

                  {/* 수행 상태 */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--spacing-2)',
                      padding: 'var(--spacing-3)',
                      borderRadius: 'var(--radius-inner)',
                      border: `1px solid ${selectedSchedule.isCompleted ? 'var(--color-border-green)' : 'var(--color-border)'}`,
                      background: selectedSchedule.isCompleted ? 'var(--color-background-green)' : 'var(--color-background-card)',
                    }}
                  >
                    <Icon icon={selectedSchedule.isCompleted ? IconCircleCheckFilled : IconCircleCheck} size="md" color={selectedSchedule.isCompleted ? 'success' : 'tertiary'} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Text type="body" weight="medium" color="primary">
                        {selectedSchedule.isCompleted ? '수행완료' : '진행 예정'}
                      </Text>
                      {!selectedSchedule.isCompleted && selectedSchedule.managerId != null && !canToggleCompletion(selectedSchedule) && (
                        <Text type="supporting" color="secondary">
                          담당자{selectedSchedule.managerName ? `(${selectedSchedule.managerName})` : ''}만 완료 처리할 수 있습니다
                        </Text>
                      )}
                      {selectedSchedule.isCompleted && (selectedSchedule.completedByName || selectedSchedule.completedAt) && (
                        <div style={{ marginTop: 2, fontSize: 'var(--font-size-base)' }}>
                          {selectedSchedule.completedByName ? (
                            <MemberName
                              name={selectedSchedule.completedByName}
                              email={selectedSchedule.completedById}
                              size={20}
                              suffix={selectedSchedule.completedAt ? `· ${format(new Date(selectedSchedule.completedAt), 'M월 d일 HH:mm')}` : undefined}
                            />
                          ) : (
                            <Text type="supporting" color="secondary">
                              {format(new Date(selectedSchedule.completedAt!), 'M월 d일 HH:mm')}
                            </Text>
                          )}
                        </div>
                      )}
                    </div>
                    {/* 할 일이 있으면 완료는 할 일 진행에 따라 자동으로 결정된다 */}
                    {!hasTasks(selectedSchedule) && canToggleCompletion(selectedSchedule) && (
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

                  {/* 할 일 (담당자별 업무) */}
                  {(() => {
                    const tasks = selectedSchedule.tasks || [];
                    const done = tasks.filter((t) => t.isCompleted).length;
                    const percent = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0;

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
                                  {/* 채움은 글자·선 색(success) — 예전 배경용 옅은 초록은 빈 막대와 거의 같아 안 보였다.
                                      할 일을 끝내면 스프링으로 차오른다(2026-11-16, designbookmark 'Checkbox list') */}
                                  <motion.div
                                    initial={false}
                                    animate={{ scaleX: percent / 100 }}
                                    transition={spring.fade}
                                    style={{ width: '100%', height: '100%', background: 'var(--color-success)', transformOrigin: 'left' }}
                                  />
                                </div>
                                <Text type="supporting" weight="semibold" color="primary" hasTabularNumbers>{percent}%</Text>
                              </HStack>
                            )}
                          </HStack>

                          {tasks.length === 0 && !showAddTask && (
                            <Text type="supporting" color="secondary">
                              아직 등록된 할 일이 없습니다. 이 일정에서 해야 할 업무와 담당자를 추가해보세요.
                            </Text>
                          )}

                          {tasks.map((task) => (
                            <div
                              key={task.id}
                              className="carev-task-row"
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
                                    options={[
                                      { value: '', label: '담당자 미지정' },
                                      ...members.map((m) => ({
                                        value: String(m.id),
                                        label: m.name,
                                        icon: <MemberAvatar name={m.name} id={m.id} imageUrl={m.profileImageUrl} size={20} />,
                                      })),
                                    ]}
                                    onChange={(value) => setEditTaskForm((prev) => ({ ...prev, assigneeMemberId: value }))}
                                  />
                                  <HStack gap={2} hAlign="end">
                                    <Button label="취소" variant="ghost" size="sm" onClick={() => setEditingTaskId(null)} />
                                    <Button
                                      label="저장"
                                      variant="primary"
                                      size="sm"
                                      isLoading={taskBusyId === task.id}
                                      isDisabled={taskBusyId === task.id || !editTaskForm.content.trim()}
                                      onClick={handleUpdateTask}
                                    />
                                  </HStack>
                                </VStack>
                              ) : (
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--spacing-2)' }}>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    {/* 끝내면 가로줄이 왼쪽부터 그어진다 — 여러 줄이어도 줄마다(CSS .carev-strike) */}
                                    <div className="carev-task-text" data-done={task.isCompleted ? 'true' : undefined}>
                                      <Text type="body" weight="medium" color="primary"><span className="carev-strike">{task.content}</span></Text>
                                    </div>
                                    <div style={{ marginTop: 'var(--spacing-1-5)', fontSize: 'var(--font-size-base)' }}>
                                      <HStack gap={2} vAlign="center" wrap="wrap">
                                        {task.assigneeName ? (
                                          <MemberName name={task.assigneeName} id={task.assigneeMemberId} type="MEMBER" size={20} />
                                        ) : (
                                          <Badge variant="neutral" label="담당자 미지정" />
                                        )}
                                        {task.isCompleted && task.completedAt && (
                                          <Text type="supporting" color="secondary">
                                            {task.completedByName ? `${task.completedByName} 완료 · ` : '완료 · '}
                                            {format(new Date(task.completedAt), 'M월 d일 HH:mm')}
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
                                        onClick={() => handleToggleTask(task, !task.isCompleted)}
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
                                          onClick={() => handleDeleteTask(task)}
                                        />
                                      </>
                                    )}
                                  </HStack>
                                </div>
                              )}
                            </div>
                          ))}

                          {/* 할 일 추가 — 기관 구성원 누구나. 단추를 눌러야 칸이 펼쳐진다 */}
                          {showAddTask ? (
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
                                  options={[{ value: '', label: '담당자 미지정' }, ...members.map((m) => ({ value: String(m.id), label: m.name }))]}
                                  onChange={setNewTaskAssignee}
                                />
                                <HStack hAlign="end" gap={2}>
                                  <Button
                                    label="취소"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => { setShowAddTask(false); setNewTaskContent(''); setNewTaskAssignee(''); }}
                                  />
                                  <Button
                                    label="할 일 추가"
                                    variant="secondary"
                                    size="sm"
                                    icon={<Icon icon={IconPlus} size="sm" />}
                                    isLoading={isAddingTask}
                                    isDisabled={isAddingTask || !newTaskContent.trim()}
                                    onClick={handleAddTask}
                                  />
                                </HStack>
                              </VStack>
                            </div>
                          ) : (
                            <div>
                              <Button
                                label="할 일 추가"
                                variant="secondary"
                                size="sm"
                                icon={<Icon icon={IconPlus} size="sm" />}
                                onClick={() => setShowAddTask(true)}
                              />
                            </div>
                          )}
                        </VStack>
                      </div>
                    );
                  })()}

                  {/* 첨부파일 */}
                  {selectedSchedule.attachments && selectedSchedule.attachments.length > 0 && (
                    <div style={{ paddingTop: 'var(--spacing-4)', borderTop: '1px solid var(--color-border)' }}>
                      <VStack gap={2}>
                        <Text type="label" weight="medium">첨부파일</Text>
                        {selectedSchedule.attachments.map((attachment) => (
                          <a
                            key={attachment.id}
                            href={attachment.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="carev-schedcal-attach"
                            style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-2)', padding: 'var(--spacing-2)', borderRadius: 'var(--radius-inner)', textDecoration: 'none' }}
                          >
                            <Icon icon={IconFileText} size="sm" color="tertiary" />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <Text type="supporting" color="primary">{attachment.fileName}</Text>
                              <Text type="supporting" color="secondary">{(attachment.fileSize / 1024).toFixed(1)} KB</Text>
                            </div>
                            <Icon icon="externalLink" size="sm" color="tertiary" />
                          </a>
                        ))}
                      </VStack>
                    </div>
                  )}

                </VStack>
              </LayoutContent>
            }
            footer={
              <LayoutFooter hasDivider>
                <HStack hAlign="between" vAlign="center">
                  {(isAdmin || selectedSchedule.authorId === currentUserEmail) ? (
                    <Button label="삭제" variant="destructive" onClick={() => setShowDeleteConfirm(true)} />
                  ) : <div />}
                  <HStack gap={2}>
                    <Button
                      label="닫기"
                      variant="ghost"
                      onClick={() => { setShowDetailModal(false); setSelectedSchedule(null); setShowAddTask(false); }}
                    />
                    {(isAdmin || selectedSchedule.authorId === currentUserEmail) && (
                      <Button label="수정" variant="primary" onClick={() => handleEditSchedule()} />
                    )}
                  </HStack>
                </HStack>
              </LayoutFooter>
            }
          />
        )}
      </Dialog>

      {/* 삭제 확인 모달 */}
      <Dialog
        isOpen={showDeleteConfirm}
        onOpenChange={(open) => { if (!open) setShowDeleteConfirm(false); }}
        purpose="required"
        width={440}
        {...sheetProps}
      >
        <Layout
          header={
            <DialogHeader
              title="일정 삭제"
              subtitle="정말 이 일정을 삭제하시겠습니까?"
              onOpenChange={(open) => { if (!open) setShowDeleteConfirm(false); }}
            />
          }
          content={
            <LayoutContent>
              <Text type="body" color="secondary">이 작업은 되돌릴 수 없습니다.</Text>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end">
                <Button label="취소" variant="ghost" onClick={() => setShowDeleteConfirm(false)} />
                <Button
                  label="삭제"
                  variant="destructive"
                  isLoading={isSubmitting}
                  isDisabled={isSubmitting}
                  onClick={handleDeleteSchedule}
                />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      {/* 일정 구분 관리 — 기관이 직접 구분(이름+색)을 만들고 고친다 */}
      <Dialog isOpen={showCategoryManager} onOpenChange={(o) => { if (!o) setShowCategoryManager(false); }} purpose="form" width={480}>
        <Layout
          header={<DialogHeader title="일정 구분 관리" subtitle="구분을 고르면 일정에 그 색이 자동으로 적용됩니다" onOpenChange={(o) => { if (!o) setShowCategoryManager(false); }} />}
          content={
            <LayoutContent>
              <VStack gap={4}>
                {/* 기본 구분 — enum이라 삭제는 없고 이름·색 변경과 숨김만 된다.
                    숨겨도 이미 등록된 일정의 표시는 그대로 유지된다. */}
                <VStack gap={1}>
                  <Text type="label" weight="medium" color="secondary">기본 구분</Text>
                  <VStack gap={0}>
                    {baseCategories.map((c) => (
                      <div key={c.category} style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-2)', padding: 'var(--spacing-2) 0', borderBottom: '1px solid var(--color-border)', opacity: c.hidden ? 0.45 : 1 }}>
                        <span style={{ width: 12, height: 12, borderRadius: 'var(--radius-full)', background: c.color, flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 'var(--spacing-2)' }}>
                          <Text type="body" weight={categoryForm.id === `base:${c.category}` ? 'semibold' : 'normal'} maxLines={1}>{c.name}</Text>
                          {c.hidden && <Badge variant="neutral" label="숨김" />}
                        </div>
                        {c.customized && (
                          <Button label="되돌리기" variant="ghost" size="sm" isDisabled={isCategorySaving} onClick={() => handleResetBaseCategory(c)} />
                        )}
                        <Button label="수정" variant="ghost" size="sm" onClick={() => setCategoryForm({ id: `base:${c.category}`, name: c.name, color: c.color })} />
                        <Button
                          label={c.hidden ? '보이기' : '숨기기'}
                          variant="ghost"
                          size="sm"
                          isDisabled={isCategorySaving}
                          onClick={() => handleToggleBaseHidden(c)}
                        />
                      </div>
                    ))}
                  </VStack>
                </VStack>

                <VStack gap={1}>
                  <Text type="label" weight="medium" color="secondary">내가 만든 구분</Text>
                  {customCategories.length > 0 ? (
                    <VStack gap={0}>
                      {customCategories.map((c) => (
                        <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-2)', padding: 'var(--spacing-2) 0', borderBottom: '1px solid var(--color-border)' }}>
                          <span style={{ width: 12, height: 12, borderRadius: 'var(--radius-full)', background: c.color, flexShrink: 0 }} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <Text type="body" weight={categoryForm.id === c.id ? 'semibold' : 'normal'} maxLines={1}>{c.name}</Text>
                          </div>
                          <Button label="수정" variant="ghost" size="sm" onClick={() => setCategoryForm({ id: c.id, name: c.name, color: c.color })} />
                          <Button label="삭제" variant="ghost" size="sm" isDisabled={isCategorySaving} onClick={() => handleDeleteCategory(c.id)} />
                        </div>
                      ))}
                    </VStack>
                  ) : (
                    <Text type="supporting" color="secondary">아직 만든 구분이 없습니다. 아래에서 추가해보세요 — 예: 운영, 인사, 회계, 사업</Text>
                  )}
                </VStack>

                <VStack gap={2}>
                  <TextInput
                    label={categoryForm.id ? '구분 이름 수정' : '새 구분 이름'}
                    value={categoryForm.name}
                    onChange={(value) => setCategoryForm(prev => ({ ...prev, name: value }))}
                    placeholder="예: 운영, 인사, 회계, 사업"
                  />
                  <VStack gap={1.5}>
                    <Heading level={4} accessibilityLevel={3}>색상</Heading>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--spacing-2)' }}>
                      {SCHEDULE_COLORS.map((color) => (
                        <button
                          key={color.value}
                          type="button"
                          onClick={() => setCategoryForm(prev => ({ ...prev, color: color.value }))}
                          style={colorSwatchStyle(categoryForm.color === color.value, color.value)}
                          title={color.label}
                          aria-label={color.label}
                        />
                      ))}
                    </div>
                  </VStack>
                </VStack>
              </VStack>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="between" vAlign="center">
                {categoryForm.id ? (
                  <Button label="새로 만들기" variant="ghost" onClick={() => setCategoryForm({ id: '', name: '', color: SCHEDULE_COLORS[0].value })} />
                ) : <span />}
                <HStack gap={2}>
                  <Button label="닫기" variant="secondary" onClick={() => setShowCategoryManager(false)} />
                  <Button label={categoryForm.id ? '수정 저장' : '추가'} variant="primary" isLoading={isCategorySaving} isDisabled={isCategorySaving} onClick={handleSaveCategory} />
                </HStack>
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      {/* 배차 모드: 설정 모달 */}
      <AnimatePresence>
        {isDispatchMode && showDispatchSettings && (
          <DispatchSettings
            isOpen={showDispatchSettings}
            onClose={() => setShowDispatchSettings(false)}
            onNotification={onNotification || (() => {})}
          />
        )}
      </AnimatePresence>
    </>
  );
}
