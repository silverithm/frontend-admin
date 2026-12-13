'use client';

import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { ko } from 'date-fns/locale';
import { FiFileText, FiSearch, FiCheck, FiX, FiCalendar, FiUser, FiAlertCircle, FiTrash2, FiUploadCloud, FiDownload } from 'react-icons/fi';
import { Card } from '@astryxdesign/core/Card';
import { Divider } from '@astryxdesign/core/Divider';
import { RefreshButton } from '@/components/ui/RefreshButton';
import { Button } from '@astryxdesign/core/Button';
import { OutlineDangerButton } from '@/components/ui/OutlineDangerButton';
import { MoreMenu } from '@astryxdesign/core/MoreMenu';
import { Badge } from '@astryxdesign/core/Badge';
import { ApprovalTurnLine } from '@/components/approval/ApprovalTurnLine';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Selector } from '@astryxdesign/core/Selector';
import ApprovalImportDialog from '@/components/approval/ApprovalImportDialog';
import { TextArea } from '@astryxdesign/core/TextArea';
import { DateInput } from '@astryxdesign/core/DateInput';
import type { ISODateString } from '@astryxdesign/core/Calendar';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Icon } from '@astryxdesign/core/Icon';
import { Loading } from '@/components/Loading';
import MemberAvatar from '@/components/MemberAvatar';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { getApprovalRequests, getApprovalRequestById, approveApprovalRequest, rejectApprovalRequest, bulkApproveApprovalRequests, bulkRejectApprovalRequests, getApprovalTemplateById, getApprovalTemplates, cancelApprovalRequest, getApprovalRequesterId } from '@/lib/apiService';
import { UNCATEGORIZED_LABEL } from '@/lib/defaultApprovalTemplates';

/** 서버가 "분류가 비어 있는 문서"로 알아듣는 값 (ApprovalRequestService.UNCATEGORIZED_FILTER) */
const UNCATEGORIZED_QUERY = '__NONE__';
import { useConfirm } from './ConfirmDialog';
import { ApprovalRequest } from '@/types/approval';
import { approvalStatusBadge } from '@/lib/approvalStatus';
import { FormSchema } from '@/types/formSchema';
import ApprovalDetail from './ApprovalDetail';
import SignatureConfirmDialog from './approval/SignatureConfirmDialog';
import { useAlert } from './Alert';
import PageHeader from './PageHeader';
import SectionHeader from './SectionHeader';
import { duration } from '@/theme/motion';
import { formatListDateTime } from '@/lib/formatDate';
import { delegationForStep, openSteps, roleText } from '@/lib/approvalFlow';
import { useReceivedDelegations } from '@/lib/useReceivedDelegations';
import BulkPdfDialog, { BULK_PDF_LIMIT } from '@/components/approval/flow/BulkPdfDialog';

type TabType = 'all' | 'pending' | 'approved' | 'rejected';

interface ApprovalManagementProps {
  /**
   * 결재를 처리할 수 있는 사람인지 (관리자 또는 APPROVAL_MANAGE 보유 직원).
   *
   * false면 같은 목록이 '문서함'으로 열린다 — 열람 권한으로 공유된 문서를 보고 검색만 하며,
   * 직권 처리·삭제 버튼은 나오지 않는다. (내 결재 차례인 문서는 그대로 승인·반려할 수 있다)
   */
  canManage?: boolean;
}

/** 승인 뒤 결재란에 서명이 찍히는 것을 보여 주는 시간 — 도장이 내려앉고(약 0.4초) 잠깐 머문 뒤 닫는다 */
const STAMP_HOLD_MS = 1100;

export default function ApprovalManagement({ canManage = true }: ApprovalManagementProps) {
  const { showAlert, AlertContainer } = useAlert();
  const { confirm, ConfirmContainer } = useConfirm();
  const [activeTab, setActiveTab] = useState<TabType>('pending');
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedApproval, setSelectedApproval] = useState<ApprovalRequest | null>(null);
  const [selectedTemplateSchema, setSelectedTemplateSchema] = useState<FormSchema | undefined>(undefined);
  const [selectedTemplateType, setSelectedTemplateType] = useState<string | undefined>(undefined);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  /** PDF 모아 받기 — 처리할 문서를 고르는 일괄 승인과 따로, 목록의 어떤 문서든 고른다 */
  const [pdfMode, setPdfMode] = useState(false);
  const [pdfIds, setPdfIds] = useState<Set<string>>(new Set());
  const [showBulkPdf, setShowBulkPdf] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  /**
   * 실제로 서버에 보내는 검색어. 입력값(searchQuery)과 따로 둔다.
   *
   * 한 글자마다 서버를 부르면 한글이 아예 안 쳐진다 — "ㄱ"을 누른 순간 조회가 돌고
   * 화면이 다시 그려지면서 조합 중이던 글자가 끊긴다(자음 하나만 남는다).
   * 타이핑이 멎고 300ms 뒤에만 조회한다.
   */
  const [appliedSearch, setAppliedSearch] = useState('');
  /** 첫 로딩에만 화면 전체를 로딩으로 바꾼다 — 검색 중에는 목록만 흐려진다 */
  const [isFirstLoad, setIsFirstLoad] = useState(true);
  /** 양식 목록 (양식별 필터 + 대분류 목록에 쓴다) */
  const [templates, setTemplates] = useState<{ id: string; name: string; category: string }[]>([]);
  /** 대분류 필터 ('' = 전체) */
  const [categoryFilter, setCategoryFilter] = useState('');
  /** 양식 필터 ('' = 전체) */
  const [templateFilter, setTemplateFilter] = useState('');
  const [dateFilter, setDateFilter] = useState({
    startDate: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    endDate: format(endOfMonth(new Date()), 'yyyy-MM-dd'),
  });
  const [showBulkRejectModal, setShowBulkRejectModal] = useState(false);
  /** 과거 문서 이관 마법사 */
  const [showImport, setShowImport] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const [userId] = useState(() => typeof window !== 'undefined' ? localStorage.getItem('userId') || '' : '');
  const [userName] = useState(() => typeof window !== 'undefined' ? localStorage.getItem('userName') || '' : '');

  const [stats, setStats] = useState({ all: 0, pending: 0, approved: 0, rejected: 0 });

  // 결재선 차례 판단용 내 결재자 ID (admin_<id> 또는 memberId)
  const [myApproverId, setMyApproverId] = useState('');
  // 목록 퀵 승인 대상 (서명 다이얼로그)
  const [quickApproveTarget, setQuickApproveTarget] = useState<ApprovalRequest | null>(null);

  useEffect(() => {
    setMyApproverId(getApprovalRequesterId());
  }, []);

  // 결재선이 있으면 내 차례일 때만, 없으면(legacy) canManage(관리자 또는 APPROVAL_MANAGE 보유)일 때만 처리 가능
  // — 열람만 가능한 직원에게 legacy 문서의 승인/반려 버튼이 노출되던 문제 수정
  const receivedDelegations = useReceivedDelegations(myApproverId);

  /** 이 문서에서 내가 대결로 처리할 수 있는 열린 단계 (내 차례가 아니고 받은 위임이 맞을 때) */
  const delegatedStepOf = (approval: ApprovalRequest) => {
    if (approval.status !== 'PENDING' || receivedDelegations.length === 0) return undefined;
    const open = openSteps(approval.approvalLine);
    if (open.some((step) => step.approverId === myApproverId)) return undefined;
    return open.find((step) => !!delegationForStep(step, approval.templateId, receivedDelegations, Date.now()));
  };

  const isActionable = (approval: ApprovalRequest) => {
    if (approval.status !== 'PENDING') return false;
    if (!approval.approvalLine || approval.approvalLine.length === 0) return canManage;
    // 함께 결재(병렬) 묶음이면 묶음 안 누구든 자기 단계를 처리할 수 있다
    return openSteps(approval.approvalLine).some((step) => step.approverId === myApproverId) || !!delegatedStepOf(approval);
  };

  // 직권 승인 전 경고 — 건너뛰게 될 남은 결재 단계를 알려주고 확인받는다
  const confirmForceApprove = async (approval: ApprovalRequest) => {
    const remaining = (approval.approvalLine || [])
      .filter((step) => step.status === 'PENDING' && step.approverId !== myApproverId)
      .map((step) => `${roleText(step.roleLabel)} ${step.approverName}`);
    return confirm({
      title: '직권 승인',
      message: `아직 처리되지 않은 결재 단계가 남아 있습니다.\n남은 단계: ${remaining.join(' → ')}\n\n남은 단계를 건너뛰고 즉시 최종 승인합니다. 계속하시겠습니까?`,
      confirmText: '직권 승인',
      type: 'warning',
    });
  };

  // 결재선 진행 배지 텍스트 (결재선 없으면 null)
  const getLineProgress = (approval: ApprovalRequest) => {
    if (!approval.approvalLine || approval.approvalLine.length === 0) return null;
    const approved = approval.approvalLine.filter((step) => step.status === 'APPROVED').length;
    return `결재 ${approved}/${approval.approvalLine.length}`;
  };

  // 타이핑이 멎은 뒤에만 검색어를 반영한다 (한글 조합이 끊기지 않게)
  useEffect(() => {
    const timer = setTimeout(() => setAppliedSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    loadApprovals();
  }, [activeTab, dateFilter, appliedSearch, categoryFilter, templateFilter]);

  // 대분류 필터용 — 결재 문서에는 templateId만 있어 양식 목록에서 분류를 끌어온다
  useEffect(() => {
    (async () => {
      try {
        const response = await getApprovalTemplates();
        const list = (response.templates || []) as { id: string | number; name: string; category?: string | null }[];
        setTemplates(list.map((template) => ({
          id: String(template.id),
          name: template.name,
          category: (template.category || '').trim() || UNCATEGORIZED_LABEL,
        })));
      } catch (error) {
        // 분류를 못 불러와도 결재 처리는 그대로 되어야 하므로 조용히 넘어간다
        console.error('양식 분류 로드 실패:', error);
      }
    })();
  }, []);

  /** 등록된 양식에 쓰이는 대분류 (양식 등록 순서를 따름) */
  const visibleCategories = useMemo(() => {
    const seen: string[] = [];
    for (const template of templates) {
      if (!seen.includes(template.category)) seen.push(template.category);
    }
    return seen;
  }, [templates]);

  /** 대분류를 고르면 그 분류의 양식만 고를 수 있게 좁힌다 */
  const templateOptions = useMemo(
    () => templates
      .filter((template) => !categoryFilter || template.category === categoryFilter)
      .map((template) => ({ value: template.id, label: template.name })),
    [templates, categoryFilter],
  );

  // 걸러내기는 서버가 한다 — 기간 밖이나 다른 분류의 문서는 애초에 내려오지 않는다
  const visibleApprovals = approvals;
  // 필터·탭이 바뀌어 안 보이게 된 문서는 선택에서 제외해 센다
  const pdfTargets = visibleApprovals.filter((a) => pdfIds.has(String(a.id)));

  // 전체 선택 체크박스가 렌더마다 같은 필터를 3번 반복 계산하던 것을 한 번으로 줄인다
  const selectableApprovals = useMemo(
    () => visibleApprovals.filter(isActionable),
    [visibleApprovals, myApproverId],
  );

  const loadApprovals = async () => {
    setIsLoading(true);
    try {
      const response = await getApprovalRequests({
        status: activeTab === 'all' ? 'ALL' : activeTab.toUpperCase(),
        startDate: dateFilter.startDate,
        endDate: dateFilter.endDate,
        searchQuery: appliedSearch || undefined,
        templateId: templateFilter || undefined,
        // 미분류는 "분류가 비어 있는 문서"라 서버가 알아듣는 약속된 값으로 바꿔 보낸다
        category: categoryFilter
          ? (categoryFilter === UNCATEGORIZED_LABEL ? UNCATEGORIZED_QUERY : categoryFilter)
          : undefined,
      });
      setApprovals(response.approvals || []);
      if (response.stats) {
        setStats({
          all: (response.stats.pending || 0) + (response.stats.approved || 0) + (response.stats.rejected || 0),
          pending: response.stats.pending || 0,
          approved: response.stats.approved || 0,
          rejected: response.stats.rejected || 0,
        });
      }
      setSelectedIds(new Set());
      setPdfIds(new Set());
      return true;
    } catch (error) {
      console.error('결재 목록 로드 실패:', error);
      return false;
    } finally {
      setIsLoading(false);
      setIsFirstLoad(false);
    }
  };

  const handleOpenDetail = async (approval: ApprovalRequest) => {
    setSelectedApproval(approval);
    setSelectedTemplateSchema(undefined);
    setSelectedTemplateType(undefined);

    if (approval.templateId) {
      try {
        const response = await getApprovalTemplateById(approval.templateId);
        // 응답은 { template: {...} } 래퍼로 온다 — 직접 읽으면 스키마가 항상 undefined가 되어
        // 폼 문서 상세가 폴백 테이블(영문 필드 id)로 렌더링되는 버그가 있었다.
        const template = response?.template ?? response;
        if (template) {
          // HWP 파일 양식(file)과 폼 양식(form)의 상세보기가 다르다
          setSelectedTemplateType(template.templateType);
          if (template.formSchema) {
            const schema: FormSchema = typeof template.formSchema === 'string'
              ? JSON.parse(template.formSchema)
              : template.formSchema;
            setSelectedTemplateSchema(schema);
          }
        }
      } catch (error) {
        // templateId가 없거나 조회 실패 시 schema 없이 진행
        console.error('템플릿 스키마 로드 실패:', error);
      }
    }
  };

  const handleSelectAll = () => {
    // 화면에 보이는 것만 선택한다 — 대분류로 걸러낸 문서까지 일괄 처리되면 안 된다
    const actionableApprovals = visibleApprovals.filter(isActionable);
    if (selectedIds.size === actionableApprovals.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(actionableApprovals.map(a => a.id)));
    }
  };

  const handleSelectOne = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const handleApprove = async (id: string | number, options?: { signatureBase64?: string; comment?: string; force?: boolean }) => {
    setIsProcessing(true);
    try {
      await approveApprovalRequest(String(id), options);
      // 상세를 보며 승인했으면 결재란에 서명이 찍히는 것을 보여 주고 닫는다(2026-11-16 '도장').
      // 예전에는 승인 즉시 창이 닫혀 내 서명이 들어갔는지 볼 수 없었다. 못 불러오면 예전처럼 바로 닫는다.
      if (selectedApproval && String(selectedApproval.id) === String(id)) {
        try {
          const updated = await getApprovalRequestById(String(id));
          if (updated) {
            setSelectedApproval(updated);
            await new Promise((resolve) => setTimeout(resolve, STAMP_HOLD_MS));
          }
        } catch {
          // 다시 불러오기 실패 — 도장 없이 닫는다
        }
      }
      showAlert({ type: 'success', title: '승인 완료', message: '결재가 승인되었습니다.' });
      loadApprovals();
      setSelectedApproval(null);
      setQuickApproveTarget(null);
    } catch (error) {
      console.error('승인 실패:', error);
      const message = error instanceof Error && error.message ? error.message : '결재 승인에 실패했습니다.';
      showAlert({ type: 'error', title: '승인 실패', message });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async (id: string | number, reason: string, options?: { force?: boolean }) => {
    if (!reason.trim()) {
      showAlert({ type: 'warning', title: '사유 필요', message: '반려 사유를 입력해주세요.' });
      return;
    }
    setIsProcessing(true);
    try {
      await rejectApprovalRequest(String(id), reason, options);
      showAlert({ type: 'success', title: '반려 완료', message: '결재가 반려되었습니다.' });
      loadApprovals();
      setSelectedApproval(null);
    } catch (error) {
      console.error('반려 실패:', error);
      showAlert({ type: 'error', title: '반려 실패', message: '결재 반려에 실패했습니다.' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBulkApprove = async () => {
    if (selectedIds.size === 0) {
      showAlert({ type: 'warning', title: '선택 필요', message: '승인할 결재를 선택해주세요.' });
      return;
    }
    setIsProcessing(true);
    try {
      await bulkApproveApprovalRequests(Array.from(selectedIds));
      showAlert({ type: 'success', title: '일괄 승인 완료', message: `${selectedIds.size}건의 결재가 승인되었습니다.` });
      loadApprovals();
    } catch (error) {
      console.error('일괄 승인 실패:', error);
      showAlert({ type: 'error', title: '일괄 승인 실패', message: '결재 승인에 실패했습니다.' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBulkReject = async () => {
    if (!rejectReason.trim()) {
      showAlert({ type: 'warning', title: '사유 필요', message: '반려 사유를 입력해주세요.' });
      return;
    }
    setIsProcessing(true);
    try {
      await bulkRejectApprovalRequests(Array.from(selectedIds), rejectReason);
      showAlert({ type: 'success', title: '일괄 반려 완료', message: `${selectedIds.size}건의 결재가 반려되었습니다.` });
      setShowBulkRejectModal(false);
      setRejectReason('');
      loadApprovals();
    } catch (error) {
      console.error('일괄 반려 실패:', error);
      showAlert({ type: 'error', title: '일괄 반려 실패', message: '결재 반려에 실패했습니다.' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = async (id: string | number) => {
    const confirmed = await confirm({
      title: '결재 삭제',
      message: '이 결재 요청을 삭제하시겠습니까?\n삭제된 결재는 복구할 수 없습니다.',
      confirmText: '삭제',
      cancelText: '취소',
      type: 'danger',
    });
    if (!confirmed) return;

    setIsProcessing(true);
    try {
      await cancelApprovalRequest(String(id));
      showAlert({ type: 'success', title: '삭제 완료', message: '결재 요청이 삭제되었습니다.' });
      setSelectedApproval(null);
      loadApprovals();
    } catch (error) {
      console.error('결재 삭제 실패:', error);
      showAlert({ type: 'error', title: '삭제 실패', message: '결재 삭제에 실패했습니다.' });
    } finally {
      setIsProcessing(false);
    }
  };

  // 첫 로딩에만 화면을 로딩으로 덮는다.
  // 검색할 때마다 덮으면 입력창이 통째로 사라졌다 나타나서 글자를 칠 수 없다.
  if (isLoading && isFirstLoad) {
    return (
      <Loading variant="rows" label="결재 목록을 불러오는 중..." />
    );
  }

  return (
    <>
      <AlertContainer />
      <ConfirmContainer />
      {showBulkPdf && (
        <BulkPdfDialog
          approvals={pdfTargets}
          onClose={() => { setShowBulkPdf(false); setPdfMode(false); setPdfIds(new Set()); }}
        />
      )}
      <ApprovalImportDialog
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        onImported={loadApprovals}
      />
      {/* 셸이 flex 컬럼으로 감싸므로 남은 높이를 모두 차지한다 */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0, flexDirection: 'column', gap: 'var(--spacing-5)' }}>
        {/* 헤더 — 제목·설명·액션 규격은 PageHeader가 정한다 (화면마다 달랐던 것을 통일) */}
        <PageHeader
          title={canManage ? '전자결재 관리' : '문서함'}
          description={
            canManage
              ? '직원들의 결재 요청을 처리합니다'
              : '열람 권한이 있는 결재 문서를 보고 검색합니다'
          }
          actions={
            <HStack gap={2} vAlign="center">
              {canManage && (
                <Button
                  label="대량 문서 업로드"
                  variant="secondary"
                  size="sm"
                  icon={<Icon icon={FiUploadCloud} size="sm" />}
                  onClick={() => setShowImport(true)}
                />
              )}
              {(pdfMode || visibleApprovals.length > 0) && (
                <Button
                  label={pdfMode ? 'PDF 고르기 끝내기' : 'PDF로 모아 받기'}
                  variant="secondary"
                  size="sm"
                  icon={<Icon icon={FiDownload} size="sm" />}
                  onClick={() => { setPdfMode((on) => !on); setPdfIds(new Set()); setSelectedIds(new Set()); }}
                />
              )}
              <RefreshButton onRefresh={loadApprovals} isDisabled={isProcessing} />
            </HStack>
          }
        />

        {/* 탭 네비게이션 */}
        <div style={{ alignSelf: 'flex-start', flexShrink: 0, maxWidth: '100%', overflowX: 'auto' }}>
        <SegmentedControl
          value={activeTab}
          onChange={(value) => setActiveTab(value as TabType)}
          label="결재 상태 필터"
        >
          <SegmentedControlItem value="all" label={`전체 (${stats.all})`} />
          <SegmentedControlItem value="pending" label={`진행중 (${stats.pending})`} />
          <SegmentedControlItem value="approved" label={`승인됨 (${stats.approved})`} />
          <SegmentedControlItem value="rejected" label={`반려됨 (${stats.rejected})`} />
        </SegmentedControl>
        </div>

        {/* 필터 영역 — muted는 캔버스와 같은 회색이라 카드 밖에서는 아무것도 구분되지 않았다.
            흰 표면(기본 Card)으로 올려 "회색 바닥 위의 흰 영역"이라는 위계를 만든다. */}
        <Card padding={3}>
          {/* 좁은 화면에서 날짜 필터+검색이 가로로 넘치지 않도록 줄바꿈 허용 (밀도는 유지, 넘칠 때만 다음 줄로) */}
          <HStack gap={3} vAlign="end" hAlign="between" wrap="wrap">
            <HStack gap={2} vAlign="end">
              <DateInput
                label="시작일"
                value={dateFilter.startDate as ISODateString}
                onChange={(value) => setDateFilter(prev => ({ ...prev, startDate: value || '' }))}
              />
              <DateInput
                label="종료일"
                value={dateFilter.endDate as ISODateString}
                onChange={(value) => setDateFilter(prev => ({ ...prev, endDate: value || '' }))}
              />
              {/* 양식 필터는 기간과 같은 '범위를 좁히는 조건'이라 날짜 옆에 둔다.
                  아래 따로 떨어져 있을 때는 목록을 좁히는 손잡이가 두 곳에 나뉘어 있었다. */}
              {templateOptions.length > 1 && (
                <div style={{ width: 220 }}>
                  <Selector
                    label="양식"
                    placeholder="양식 전체"
                    value={templateFilter}
                    options={templateOptions}
                    hasClear
                    hasSearch={templateOptions.length > 8}
                    searchPlaceholder="양식 이름 검색"
                    onChange={(value) => setTemplateFilter(value || '')}
                  />
                </div>
              )}
            </HStack>
            <div style={{ flex: 1, minWidth: 200 }}>
              <TextInput
                label="검색"
                isLabelHidden width="100%"
                startIcon={FiSearch}
                value={searchQuery}
                onChange={(value) => setSearchQuery(value)}
                placeholder="제목, 기안자, 양식, 결재자, 열람자, 첨부파일, 내용 검색"
              />
            </div>
          </HStack>
        </Card>

        {/* 기안 종류(대분류) 필터 — 분류가 둘 이상일 때만 노출 */}
        {visibleCategories.length > 1 && (
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Text type="supporting" color="secondary">기안 종류</Text>
            <Button
              label="전체"
              variant={categoryFilter === '' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => { setCategoryFilter(''); setTemplateFilter(''); }}
            />
            {visibleCategories.map((category) => (
              <Button
                key={category}
                label={category}
                variant={categoryFilter === category ? 'secondary' : 'ghost'}
                size="sm"
                // 분류를 바꾸면 그 분류에 없는 양식이 선택된 채로 남지 않게 양식 필터를 푼다
                onClick={() => { setCategoryFilter(category); setTemplateFilter(''); }}
              />
            ))}
          </HStack>
        )}

        {/* 일괄 액션 */}
        {pdfMode && (
          <Card padding={3}>
            <HStack gap={3} vAlign="center" hAlign="between" wrap="wrap">
              <Text type="supporting" color="secondary">
                {pdfTargets.length > 0 ? `${pdfTargets.length}건 선택됨 (한 번에 최대 ${BULK_PDF_LIMIT}건)` : `받을 문서를 골라 주세요 (한 번에 최대 ${BULK_PDF_LIMIT}건)`}
              </Text>
              <HStack gap={2}>
                <Button
                  label="선택한 문서 PDF 받기"
                  variant="primary"
                  size="sm"
                  icon={<Icon icon={FiDownload} size="sm" />}
                  isDisabled={pdfTargets.length === 0}
                  onClick={() => setShowBulkPdf(true)}
                />
              </HStack>
            </HStack>
          </Card>
        )}

        {!pdfMode && selectedIds.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Card variant="teal" padding={3}>
              <HStack hAlign="between" vAlign="center">
                <Text weight="medium" color="accent">
                  {selectedIds.size}건 선택됨
                </Text>
                <HStack gap={2}>
                  <Button
                    label="일괄 승인"
                    variant="primary"
                    size="sm"
                    icon={<Icon icon={FiCheck} />}
                    isDisabled={isProcessing}
                    onClick={handleBulkApprove}
                  />
                  <Button
                    label="일괄 반려"
                    variant="destructive"
                    size="sm"
                    icon={<Icon icon={FiX} />}
                    isDisabled={isProcessing}
                    onClick={() => setShowBulkRejectModal(true)}
                  />
                </HStack>
              </HStack>
            </Card>
          </motion.div>
        )}

        {/* 결재 목록 */}
        {visibleApprovals.length > 0 ? (
          <VStack gap={3}>
            {/* 목록 제목 — 페이지 제목(19px)과 문서 제목(13px) 사이가 비어 있어 목록이
                어디서 시작하는지 알 수 없었다. 16px 한 단을 넣어 계단을 만든다.
                건수는 필터를 적용한 뒤 실제로 보이는 수라 위쪽 탭의 숫자와는 다르다.
                전체 선택 체크박스는 이 줄 오른쪽으로 옮겨 목록이 한 줄 덜 밀리게 했다. */}
            <SectionHeader
              title={
                activeTab === 'pending' ? '진행 중인 결재'
                  : activeTab === 'approved' ? '승인된 결재'
                  : activeTab === 'rejected' ? '반려된 결재'
                  : '전체 결재'
              }
              count={visibleApprovals.length}
              action={
                pdfMode ? (
                  <CheckboxInput
                    label="전체 선택"
                    value={visibleApprovals.length > 0 && pdfTargets.length === Math.min(visibleApprovals.length, BULK_PDF_LIMIT)}
                    onChange={() => setPdfIds(
                      pdfTargets.length === Math.min(visibleApprovals.length, BULK_PDF_LIMIT)
                        ? new Set()
                        : new Set(visibleApprovals.slice(0, BULK_PDF_LIMIT).map((a) => String(a.id)))
                    )}
                  />
                ) : activeTab === 'pending' && selectableApprovals.length > 0 ? (
                  <CheckboxInput
                    label="전체 선택"
                    value={selectedIds.size === selectableApprovals.length}
                    onChange={handleSelectAll}
                  />
                ) : undefined
              }
            />

            {/* 결재 목록 — 예전에는 문서 하나하나가 독립된 카드라 회색 바닥 위에 흰 덩어리가
                수십 개 떠 있었고, 그래서 어디까지가 한 건인지 오히려 읽기 어려웠다.
                하나의 표면 안에 구분선으로 나눈다(Astryx Card 지침: 카드는 기본 그룹핑
                도구가 아니다). 행 사이 여백이 사라진 만큼 한 화면에 더 많이 들어온다. */}
            <Card padding={0}>
              <VStack gap={0}>
            {visibleApprovals.map((approval, rowIndex) => {
              return (
                <motion.div
                  key={approval.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: duration.fast }}
                >
                  {rowIndex > 0 && <Divider />}
                  <div className="carev-row" style={{ padding: 'var(--spacing-4)' }}>
                    {/* 좁은 화면에서 정보/버튼 행이 가로로 넘치지 않도록 줄바꿈 허용 + 정보 블록이 실제로 줄어들 수 있게 minWidth 0 */}
                    <HStack hAlign="between" vAlign="center" gap={4} wrap="wrap">
                      <HStack gap={3} vAlign="start" style={{ minWidth: 0, flex: 1 }}>
                        {/* 선택할 수 있는 건이 하나라도 있으면 모든 행이 같은 자리에서 시작한다.
                            예전에는 체크박스가 붙은 행만 제목이 오른쪽으로 밀려, 카드를 없애고
                            한 표면에 모으자 왼쪽 모서리가 눈에 띄게 들쭉날쭉해졌다.
                            고를 수 없는 행은 같은 크기의 빈 칸으로 자리만 맞춘다. */}
                        {(pdfMode || selectableApprovals.length > 0) && (
                          <div style={{ paddingTop: 'var(--spacing-1)', flexShrink: 0 }}>
                            {pdfMode ? (
                              <CheckboxInput
                                label="PDF로 받을 문서 선택"
                                isLabelHidden
                                value={pdfIds.has(String(approval.id))}
                                isDisabled={!pdfIds.has(String(approval.id)) && pdfTargets.length >= BULK_PDF_LIMIT}
                                onChange={() => setPdfIds((current) => {
                                  const next = new Set(current);
                                  const key = String(approval.id);
                                  if (next.has(key)) next.delete(key); else next.add(key);
                                  return next;
                                })}
                              />
                            ) : approval.status === 'PENDING' && isActionable(approval) ? (
                              <CheckboxInput
                                label="선택"
                                isLabelHidden
                                value={selectedIds.has(approval.id)}
                                onChange={() => handleSelectOne(approval.id)}
                              />
                            ) : (
                              <div aria-hidden style={{ visibility: 'hidden', pointerEvents: 'none' }}>
                                <CheckboxInput label="자리" isLabelHidden value={false} onChange={() => {}} />
                              </div>
                            )}
                          </div>
                        )}
                        {/* 제목 영역을 누르면 상세가 열린다 — 키보드(Tab·Enter·Space)로도 열린다.
                            승인·반려·⋯·체크박스는 이 영역 밖의 형제라 서로의 클릭을 가로채지 않는다. */}
                        <div
                          className="carev-row-open"
                          role="button"
                          tabIndex={0}
                          aria-label={`${approval.title} 상세 열기`}
                          onClick={() => handleOpenDetail(approval)}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenDetail(approval);
                            }
                          }}
                          style={{ display: 'flex', gap: 'var(--spacing-3)', alignItems: 'flex-start', minWidth: 0, flex: 1 }}
                        >
                        <Icon icon={FiFileText} size="md" color="secondary" />
                        <VStack gap={1} style={{ minWidth: 0 }}>
                          <HStack gap={2} vAlign="center">
                            <Text type="body" weight="semibold" color="primary">{approval.title}</Text>
                            <Badge {...approvalStatusBadge(approval.status)} />
                            {getLineProgress(approval) && (
                              <Badge variant="neutral" label={getLineProgress(approval)!} />
                            )}
                          </HStack>
                          {/* 기안자·양식·날짜 — 예전에는 세로 세 줄이었다. 한 건이 네 줄을
                              차지하는 데다 전부 같은 11px 회색이라 화면이 글자밭처럼 보였다.
                              같은 정보를 같은 순서로 한 줄에 눕히고, 항목 사이를 세로 선으로
                              끊는다. 좁은 화면에서는 알아서 다음 줄로 넘어간다. */}
                          <HStack gap={2} vAlign="center" wrap="wrap">
                            <HStack gap={1} vAlign="center">
                              <MemberAvatar name={approval.requesterName} id={approval.requesterId} size={20} />
                              <Text type="supporting" color="secondary">{approval.requesterName}</Text>
                            </HStack>
                            {/* 세로 선은 부모 높이를 따라가는데 이 줄은 높이가 정해져 있지 않아
                                아무것도 보이지 않았다. 글자 한 줄만큼으로 고정한다. */}
                            <Divider orientation="vertical" style={{ height: 'var(--spacing-3)', alignSelf: 'center' }} />
                            <HStack gap={1} vAlign="center">
                              <Icon icon={FiFileText} size="sm" color="tertiary" />
                              <Text type="supporting" color="secondary">{approval.templateName}</Text>
                              {approval.isImported && (
                                <Badge variant="neutral" label={approval.externalDocNumber
                                  ? `이관 · ${approval.externalDocNumber}`
                                  : '이관'} />
                              )}
                            </HStack>
                            {/* 세로 선은 부모 높이를 따라가는데 이 줄은 높이가 정해져 있지 않아
                                아무것도 보이지 않았다. 글자 한 줄만큼으로 고정한다. */}
                            <Divider orientation="vertical" style={{ height: 'var(--spacing-3)', alignSelf: 'center' }} />
                            <HStack gap={1} vAlign="center">
                              <Icon icon={FiCalendar} size="sm" color="tertiary" />
                              <Text type="supporting" color="secondary">
                                {formatListDateTime(approval.createdAt)}
                              </Text>
                            </HStack>
                            {delegatedStepOf(approval) && (
                              <Badge variant="purple" label="대결" />
                            )}
                            {/* 진행중 문서는 지금 누구 차례인지 목록에서 바로 보인다(예전 '○○님 결재 대기 중' 글을 대신한다) */}
                            {approval.status === 'PENDING' && approval.approvalLine && approval.approvalLine.length > 0 && (
                              <>
                                <Divider orientation="vertical" style={{ height: 'var(--spacing-3)', alignSelf: 'center' }} />
                                <ApprovalTurnLine status={approval.status} approvalLine={approval.approvalLine} />
                              </>
                            )}
                          </HStack>
                        </VStack>
                        </div>
                      </HStack>
                      {/* 액션 열 — 줄마다 버튼 조합(상세보기만 / 상세보기+승인+반려 / 상세보기+더보기)이
                          달라 왼쪽 시작점이 들쭉날쭉했다. 폭을 고정하고 오른쪽으로 정렬해
                          내용이 달라도 오른쪽 끝이 항상 같은 줄에 선다. */}
                      <HStack gap={2} vAlign="center" hAlign="end" style={{ minWidth: 176, flexShrink: 0 }}>
                        {/* 승인·반려 자리는 늘 확보 — ⋯가 모든 행에서 같은 x에 선다 */}
                        <div style={{ minWidth: 136, display: 'flex', justifyContent: 'flex-end', gap: 'var(--spacing-2)' }}>
                          {approval.status === 'PENDING' && isActionable(approval) && (
                          <>
                            {/* 내 차례인 문서 — 정상 흐름, 1차 액션으로 그대로 노출 */}
                            <Button
                              label="승인"
                              variant="primary"
                              size="sm"
                              icon={<Icon icon={FiCheck} />}
                              isDisabled={isProcessing}
                              onClick={() => setQuickApproveTarget(approval)}
                            />
                            <OutlineDangerButton
                              label="반려"
                              size="sm"
                              icon={<Icon icon={FiX} />}
                              isDisabled={isProcessing}
                              onClick={() => handleOpenDetail(approval)}
                            />
                          </>
                        )}
                        </div>
                        <div style={{ width: 32, flexShrink: 0 }}>
                        {/* 되돌릴 수 없는 삭제와, 내 차례가 아닌 문서의 직권 처리는 매 줄에
                            늘 보이는 1차 버튼이 아니라 더보기(⋯) 메뉴 하나로 모은다. */}
                        {canManage && (
                          <MoreMenu
                            label="더 보기"
                            items={[
                              ...(approval.status === 'PENDING' && canManage && !isActionable(approval)
                                ? [
                                    {
                                      label: '직권 승인',
                                      icon: FiCheck,
                                      isDisabled: isProcessing,
                                      onClick: async () => {
                                        if (!(await confirmForceApprove(approval))) return;
                                        setQuickApproveTarget(approval);
                                      },
                                    },
                                    {
                                      label: '직권 반려',
                                      icon: FiX,
                                      isDisabled: isProcessing,
                                      onClick: () => handleOpenDetail(approval),
                                    },
                                  ]
                                : []),
                              ...(canManage
                                ? [
                                    {
                                      label: '삭제',
                                      icon: FiTrash2,
                                      isDisabled: isProcessing,
                                      onClick: () => handleDelete(approval.id),
                                    },
                                  ]
                                : []),
                            ]}
                          />
                        )}
                        </div>
                      </HStack>
                    </HStack>
                  </div>
                </motion.div>
              );
            })}
              </VStack>
            </Card>
          </VStack>
        ) : (
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <Card padding={10} height="100%">
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <EmptyState
                  icon={<Icon icon={FiFileText} size="lg" />}
                  title="결재 요청이 없습니다"
                  description={
                    categoryFilter
                      ? `'${categoryFilter}' 종류만 보고 있습니다`
                      : '직원이 결재를 올리면 여기에 보입니다'
                  }
                  actions={
                    categoryFilter
                      ? <Button label="전체 보기" variant="secondary" size="sm" onClick={() => setCategoryFilter('')} />
                      : undefined
                  }
                />
              </div>
            </Card>
          </div>
        )}
      </div>

      {/* 결재 상세 모달 */}
      <AnimatePresence>
        {selectedApproval && (
          <ApprovalDetail
            approval={selectedApproval}
            onApprove={handleApprove}
            onReject={handleReject}
            onDelete={handleDelete}
            onClose={() => { setSelectedApproval(null); setSelectedTemplateSchema(undefined); setSelectedTemplateType(undefined); }}
            templateSchema={selectedTemplateSchema}
            templateType={selectedTemplateType}
            isProcessing={isProcessing}
            canManage={canManage}
          />
        )}
      </AnimatePresence>

      {/* 목록 퀵 승인 — 서명 확인 */}
      <SignatureConfirmDialog
        isOpen={!!quickApproveTarget}
        isProcessing={isProcessing}
        showComment={!!quickApproveTarget?.approvalLine?.length}
        onClose={() => setQuickApproveTarget(null)}
        onConfirm={(signatureBase64, comment) => {
          if (quickApproveTarget) {
            handleApprove(quickApproveTarget.id, {
              ...(signatureBase64 ? { signatureBase64 } : {}),
              ...(comment ? { comment } : {}),
              // 내 차례가 아닌 건은 관리자 직권 승인으로 처리
              ...(isActionable(quickApproveTarget) ? {} : { force: true }),
            });
          }
        }}
      />

      {/* 일괄 반려 모달 */}
      <Dialog
        isOpen={showBulkRejectModal}
        onOpenChange={(open) => { if (!open) { setShowBulkRejectModal(false); setRejectReason(''); } }}
        purpose="required"
        width={440}
      >
        <Layout
          header={
            <DialogHeader
              title="일괄 반려"
              onOpenChange={(open) => { if (!open) { setShowBulkRejectModal(false); setRejectReason(''); } }}
            />
          }
          content={
            <LayoutContent>
              <VStack gap={4}>
                <HStack gap={3} vAlign="start">
                  <Icon icon={FiAlertCircle} color="error" size="lg" />
                  <Text type="supporting" color="secondary">
                    {selectedIds.size}건의 결재를 반려합니다. 반려 사유를 입력해주세요.
                  </Text>
                </HStack>
                <TextArea
                  label="반려 사유"
                  isRequired
                  value={rejectReason}
                  onChange={(value) => setRejectReason(value)}
                  placeholder="반려 사유를 입력해주세요"
                  rows={4}
                />
              </VStack>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end">
                <Button
                  label="취소"
                  variant="ghost"
                  isDisabled={isProcessing}
                  onClick={() => { setShowBulkRejectModal(false); setRejectReason(''); }}
                />
                <Button
                  label="반려하기"
                  variant="destructive"
                  icon={<Icon icon={FiX} />}
                  isLoading={isProcessing}
                  isDisabled={isProcessing}
                  onClick={handleBulkReject}
                />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>
    </>
  );
}
