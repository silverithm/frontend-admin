'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { FiPlus, FiFileText, FiEye, FiDownload, FiChevronRight, FiEdit3, FiSearch, FiPrinter } from 'react-icons/fi';
import { Card } from '@astryxdesign/core/Card';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { TextInput } from '@astryxdesign/core/TextInput';
import { DateInput } from '@astryxdesign/core/DateInput';
import type { ISODateString } from '@astryxdesign/core/Calendar';
import { Selector } from '@astryxdesign/core/Selector';
import type { SelectorOptionType } from '@astryxdesign/core/Selector';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { TabList, Tab } from '@astryxdesign/core/TabList';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Center } from '@astryxdesign/core/Center';
import { Divider } from '@astryxdesign/core/Divider';
import { ApprovalTurnLine } from '@/components/approval/ApprovalTurnLine';
import ClickableRow from './ClickableRow';
import { FileInput } from '@astryxdesign/core/FileInput';
import { Text } from '@astryxdesign/core/Text';
import PageHeader from './PageHeader';
import { parseDefaultApprovalLine } from '@/lib/approvalLine';
import { groupLine, roleText, toLinePayload } from '@/lib/approvalFlow';
import ApprovalFlowExtras from './approval/flow/ApprovalFlowExtras';
import { ComposeLinksDialog } from './approval/flow/FlowDialogs';
import { linkTitle } from '@/lib/approvalLinks';
import { Icon } from '@astryxdesign/core/Icon';
import { Loading } from '@/components/Loading';
import MemberAvatar from '@/components/MemberAvatar';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { logApprovalAudit, updateApprovalLinks, getApprovalRequestById, getActiveApprovalTemplates, getMyApprovalRequests, createApprovalRequest, updateApprovalDraft, submitApprovalDraft, cancelApprovalRequest, updateApprovalAttachment, getApprovalRequesterId, uploadFileToServer, getApprovalSettings, type ApprovalRequestPayload } from '@/lib/apiService';
import { ApprovalLink, ApprovalLineEntry, ApprovalRequest, ApprovalStatus, ApproverCandidate } from '@/types/approval';
import { approvalStatusBadge } from '@/lib/approvalStatus';
import { ApprovalTemplate } from '@/types/approvalTemplate';
import { useAlert } from './Alert';
import { useConfirm } from './ConfirmDialog';
import DocComposer, { clearDocBackup } from './approval/doc/DocComposer';
import DocWorkspace from './approval/doc/DocWorkspace';
import { compressImage } from './approval/doc/docImageUtils';
import { docHtmlToFormValues, formToDocHtml, hasFileField } from '@/lib/approvalDoc/formToDoc';
import ComposeModeToggle, { COMPOSE_MODE_KEY, type ComposeMode } from './approval/ComposeModeToggle';
import DocRevisionCompare from './approval/doc/DocRevisionCompare';
import { buildDocFormData, extractFieldInfos, isDocFormData, parseDocSchema, type DocSchema } from '@/lib/approvalDoc/docModel';
import { firstMissingRequired } from '@/lib/approvalDoc/docCalc';
import { sanitizeDocHtml } from './approval/doc/docSanitize';
import FormRenderer from './approval/FormRenderer';
import OfficialDocument from './approval/OfficialDocument';
import { useBlankFormPrint } from './approval/useBlankFormPrint';
import { canPrintBlankForm } from '@/lib/blankForm';
import MySignatureCard from './approval/MySignatureCard';
import DocumentViewerModal from './DocumentViewerModal';
import { duration } from '@/theme/motion';
import { UNCATEGORIZED_LABEL } from '@/lib/defaultApprovalTemplates';
import { formatListDateTime } from '@/lib/formatDate';
import { pickLiveFormData } from '@/lib/retiredFields';
import type { FormSchema } from '@/types/formSchema';

type TabType = 'templates' | 'my-approvals';
type ApprovalFilterType = 'all' | 'pending' | 'approved' | 'rejected';

interface EmployeeApprovalProps {
  /** 대시보드 바로가기에서 넘어온 '새 기안 작성 창 열기' 의도 — 열고 나면 onAutoOpened로 알린다 */
  autoOpenNew?: boolean;
  onAutoOpened?: () => void;
}

export default function EmployeeApproval({ autoOpenNew = false, onAutoOpened }: EmployeeApprovalProps = {}) {
  const { showAlert, AlertContainer } = useAlert();
  const { confirm, ConfirmContainer } = useConfirm();
  const [activeTab, setActiveTab] = useState<TabType>('my-approvals');
  const [approvalFilter, setApprovalFilter] = useState<ApprovalFilterType>('all');
  /** 내 결재 내역의 기안 종류 필터 ('' = 전체) */
  const [categoryFilter, setCategoryFilter] = useState('');
  /** 양식 다운로드 탭의 기안 종류 필터 ('' = 전체) */
  const [templateFilter, setTemplateFilter] = useState('');
  /**
   * 내 결재 내역 검색어. 결재 관리는 같은 검색을 서버에 넘기지만 여기는 내 문서만
   * 받아 오므로(getMyApprovalRequests) 화면에서 거른다 — 서버를 한 번 더 부르지
   * 않으니 타이핑하는 대로 바로 걸러진다.
   */
  const [searchQuery, setSearchQuery] = useState('');
  /** 내 결재 내역 기간 필터 ('' = 제한 없음). 기안일 기준 */
  const [dateFilter, setDateFilter] = useState({ startDate: '', endDate: '' });
  /** 양식 다운로드 탭의 양식 이름 검색어 */
  const [templateSearch, setTemplateSearch] = useState('');
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showNewApproval, setShowNewApproval] = useState(false);
  // 대시보드 '결재 올리기' 바로가기 — 탭이 열리면 새 기안 창을 바로 띄우고 의도를 비운다
  useEffect(() => {
    if (!autoOpenNew) return;
    setShowNewApproval(true);
    onAutoOpened?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenNew]);
  const [templates, setTemplates] = useState<ApprovalTemplate[]>([]);
  const [selectedApproval, setSelectedApproval] = useState<ApprovalRequest | null>(null);

  // 기안 작성 폼 상태
  const [approvalForm, setApprovalForm] = useState({
    templateId: '' as string,
    title: '',
    file: null as File | null,
  });
  const [formData, setFormData] = useState<Record<string, any> | null>(null);
  // 폼 양식을 '문서로 쓰기(시험용)'로도 쓸 수 있는 기관인가, 어느 쪽으로 쓰는가(사용자별로 기억 — 기본은 폼)
  const [docEnabledRaw, setDocEnabledRaw] = useState(false);
  const [docEnabled, setDocEnabled] = useState(false);
  const [composeMode, setComposeModeState] = useState<ComposeMode>('form');
  /** 폼에 이미 올린 사진을 문서 그림(데이터 주소)으로 옮겨 둔 것 — 칸 id → 그림 */
  const [docImages, setDocImages] = useState<Record<string, string>>({});
  /** 서버에 doc_mode 로 저장된 임시저장을 이어 쓰는 중인가 — 폼으로 되돌려 저장할 때 docMode:false 를 명시해 보낸다 */
  const serverDocDraft = useRef(false);
  // 쓰는 방식을 바꿀 때마다 올려서, 폼/문서 양쪽 FormRenderer 가 최신 formData 로 다시 시작하게 한다(닫혀 있던 쪽이 옛 값을 쥐고 있지 않게)
  const [modeEpoch, setModeEpoch] = useState(0);
  useEffect(() => {
    let alive = true;
    getApprovalSettings().then((st) => { if (alive) setDocEnabledRaw(st.docEnabled); }).catch(() => {});
    try { if (localStorage.getItem(COMPOSE_MODE_KEY) === 'doc') setComposeModeState('doc'); } catch { /* 저장소를 못 쓰면 폼으로 */ }
    return () => { alive = false; };
  }, []);
  // 설정 응답이 작성 도중에 도착해도 쓰던 창이 갑자기 바뀌지 않게, 작성 창이 닫혀 있을 때만 반영한다
  useEffect(() => { if (!showNewApproval) setDocEnabled(docEnabledRaw); }, [docEnabledRaw, showNewApproval]);
  /** 문서 → 폼: 채울 칸 값은 같은 칸 id 로 옮기고, 그 밖에 고친 글·서식·표는 사라지니 먼저 묻는다 */
  const setComposeMode = async (m: ComposeMode, opts?: { remember?: boolean }) => {
    if (m === composeMode) return;
    if (m === 'form' && showNewApproval && selectedTemplateSchema && isDocFormData(formData)) {
      const values = docHtmlToFormValues(formData.__doc, selectedTemplateSchema);
      const plain = (h: string) => sanitizeDocHtml(h).replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
      // 글 말고 사진·표 줄·목록이 늘거나 줄었는지도 본다 — 글이 같아도 이런 것은 폼으로 옮겨지지 않는다
      const shape = (h: string) => `${(h.match(/<img\b/g) ?? []).length}/${(h.match(/<tr\b/g) ?? []).length}/${(h.match(/<(ul|ol)\b/g) ?? []).length}`;
      const regen = formToDocHtml(selectedTemplateSchema, values);
      const lossless = plain(regen) === plain(formData.__doc) && shape(regen) === shape(formData.__doc);
      if (!lossless) {
        const goOn = await confirm({
          title: '폼으로 돌아갈까요?',
          message: '채울 칸에 쓴 값은 그대로 옮겨요. 하지만 문서에서 따로 고친 글·글자 모양·표는 사라져요.',
          confirmText: '폼으로 돌아가기',
          cancelText: '문서로 계속 쓰기',
        });
        if (!goOn) return;
      }
      setFormData(values);
    }
    setDocImages({});
    setComposeModeState(m);
    setModeEpoch((n) => n + 1);
    if (opts?.remember !== false) { try { localStorage.setItem(COMPOSE_MODE_KEY, m); } catch { /* noop */ } }
  };
  const [approvalLine, setApprovalLine] = useState<ApproverCandidate[]>([]);
  const [showSignatureManager, setShowSignatureManager] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  /** 올리기 전 완성 모양 확인 */
  const [showPreview, setShowPreview] = useState(false);
  /** 이어쓰는 중인 임시저장 문서 id — 새로 쓰는 중이면 null */
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  /** 기안 작성 중 고른 관련 문서 — 고르지 않았으면(linksTouched=false) 상신·임시저장 때 건드리지 않는다 */
  const [composeLinks, setComposeLinks] = useState<ApprovalLink[]>([]);
  const [linksTouched, setLinksTouched] = useState(false);
  // 이어쓰기에서 관련 문서를 늦게 불러올 때, 그 사이 닫았거나 사용자가 고른 경우 덮어쓰지 않기 위한 표시
  const linksSeq = useRef(0);
  const linksTouchedRef = useRef(false);
  const [showLinksDialog, setShowLinksDialog] = useState(false);
  /** 문서형 — 서버에 저장된 문서 버전. 다른 곳(앱·다른 탭)에서 고쳤는지 알아내는 데 쓴다 */
  const [docRev, setDocRev] = useState<number | null>(null);
  /** 자동저장·수동저장이 같은 최신 버전을 보도록 — 돌아오는 응답으로 곧바로 갱신한다 */
  const docRevRef = React.useRef<number | null>(null);
  const autoSaveP = React.useRef<Promise<void> | null>(null);
  /** 문서형 — 다른 곳에서 먼저 고쳐서 저장이 막혔을 때 */
  const [docConflict, setDocConflict] = useState(false);
  /** 작성 창을 닫을 때마다 올린다 — 닫은 뒤 늦게 돌아온 저장·상신 응답이 다음 기안의 상태를 건드리지 못하게 한다 */
  const composeSession = React.useRef(0);
  /** 마지막으로 서버에 저장된 제목 — 이어쓰기 중 제목만 고친 것도 '저장 안 한 글'로 센다 */
  const savedTitle = React.useRef('');
  // 화면을 떠나면 아직 안 돌아온 저장·상신 응답은 무효
  React.useEffect(() => () => { composeSession.current += 1; }, []);
  /** 반려된 기안을 고쳐 쓰는 중이면 그 원본. 작성 화면에 반려 사유를 띄우는 데 쓴다 */
  const [revisedFrom, setRevisedFrom] = useState<ApprovalRequest | null>(null);

  // 문서 뷰어/웹 작성 모달 상태 — authoring이면 편집 후 저장 시 파일로 첨부,
  // templateId가 있으면 저장 시 해당 양식으로 새 기안 작성 모달을 자동으로 열고,
  // approvalId가 있으면 진행중 기안의 첨부파일을 서버에 바로 교체한다
  const [viewer, setViewer] = useState<{
    fileUrl: string;
    fileName: string;
    authoring?: boolean;
    templateId?: string;
    approvalId?: string;
  } | null>(null);

  const [userId, setUserId] = useState('');
  const [companyName, setCompanyName] = useState('');

  const { printBlankForm, printElement: blankFormPrintElement } = useBlankFormPrint(companyName);

  /** 손으로 채울 빈 서식 — 결재란은 작성 화면과 같은 기본 결재선(본인 제외) 칸 수 */
  const handlePrintBlankForm = (template: ApprovalTemplate) => {
    printBlankForm(template, parseDefaultApprovalLine(template.defaultApprovalLine, userId).length);
  };

  // 클라이언트에서만 userId를 설정 (SSR 하이드레이션 불일치 방지)
  useEffect(() => {
    setUserId(getApprovalRequesterId());
    setCompanyName(
      localStorage.getItem('companyName') || localStorage.getItem('organizationName') || ''
    );
  }, []);

  // 상세 공문 렌더용 폼 스키마 (선택된 기안의 양식)
  const selectedApprovalSchema = (() => {
    if (!selectedApproval) return undefined;
    const template = templates.find(t => String(t.id) === String(selectedApproval.templateId));
    if (!template?.formSchema) return undefined;
    try {
      return typeof template.formSchema === 'string'
        ? JSON.parse(template.formSchema)
        : template.formSchema;
    } catch {
      return undefined;
    }
  })();

  // 데이터 로드
  useEffect(() => {
    if (userId) {
      loadApprovals();
      loadTemplates();
    }
  }, [userId]);

  const loadApprovals = async () => {
    setIsLoading(true);
    try {
      const response = await getMyApprovalRequests(userId);
      setApprovals(response.approvals || []);
    } catch (error) {
      console.error('결재 목록 로드 실패:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadTemplates = async () => {
    try {
      const response = await getActiveApprovalTemplates();
      setTemplates(response.templates || []);
    } catch (error) {
      console.error('양식 템플릿 로드 실패:', error);
    }
  };

  /** 결재 문서의 기안 종류 — 문서에는 templateId만 있어 양식에서 분류를 끌어온다 */
  const categoryOf = (approval: ApprovalRequest) => {
    const template = templates.find((t) => String(t.id) === String(approval.templateId));
    return (template?.category || '').trim() || UNCATEGORIZED_LABEL;
  };

  /** 내 결재 내역에 등장하는 기안 종류 */
  const approvalCategories = useMemo(() => {
    const seen: string[] = [];
    for (const approval of approvals) {
      const category = categoryOf(approval);
      if (!seen.includes(category)) seen.push(category);
    }
    return seen;
  }, [approvals, templates]);

  /** 양식 다운로드 탭에서 쓰는 분류 목록 (활성 양식 기준) */
  const templateCategories = useMemo(() => {
    const seen: string[] = [];
    for (const template of templates) {
      const category = (template.category || '').trim() || UNCATEGORIZED_LABEL;
      if (!seen.includes(category)) seen.push(category);
    }
    return seen;
  }, [templates]);

  /** 기안일이 기간 안에 있는지. 값이 비어 있는 쪽은 제한 없음으로 둔다 */
  const isWithinDateFilter = (approval: ApprovalRequest) => {
    if (!dateFilter.startDate && !dateFilter.endDate) return true;
    // createdAt은 시각까지 있어 'yyyy-MM-dd' 비교를 위해 날짜 부분만 자른다
    const day = format(new Date(approval.createdAt), 'yyyy-MM-dd');
    if (dateFilter.startDate && day < dateFilter.startDate) return false;
    if (dateFilter.endDate && day > dateFilter.endDate) return false;
    return true;
  };

  /** 제목·양식·기안 종류에서 찾는다 — 결재 관리 검색과 같은 자리를 본다 */
  const matchesSearch = (approval: ApprovalRequest) => {
    const keyword = searchQuery.trim().toLowerCase();
    if (!keyword) return true;
    return [approval.title, approval.templateName, categoryOf(approval)]
      .some((field) => (field || '').toLowerCase().includes(keyword));
  };

  // 필터링된 결재 목록
  const filteredApprovals = approvals.filter(approval => {
    if (categoryFilter && categoryOf(approval) !== categoryFilter) return false;
    if (!isWithinDateFilter(approval)) return false;
    if (!matchesSearch(approval)) return false;
    if (approvalFilter === 'all') return true;
    if (approvalFilter === 'pending') return approval.status === 'PENDING';
    if (approvalFilter === 'approved') return approval.status === 'APPROVED';
    if (approvalFilter === 'rejected') return approval.status === 'REJECTED';
    return true;
  });

  /** 필터를 하나라도 걸었는지 — 빈 목록 문구를 가르는 데 쓴다 */
  const hasActiveFilter = Boolean(
    searchQuery.trim() || dateFilter.startDate || dateFilter.endDate || categoryFilter,
  );

  /** 양식 다운로드 탭에서 분류 필터와 이름 검색이 적용된 양식 목록 */
  const filteredTemplates = useMemo(() => {
    const keyword = templateSearch.trim().toLowerCase();
    return templates
      .filter((t) => !templateFilter || ((t.category || '').trim() || UNCATEGORIZED_LABEL) === templateFilter)
      .filter((t) => !keyword || [t.name, t.category].some((field) => (field || '').toLowerCase().includes(keyword)));
  }, [templates, templateFilter, templateSearch]);

  /**
   * 양식 선택 드롭다운 옵션 — 기안 종류(대분류)별 섹션으로 묶는다.
   * 분류가 하나뿐이면 섹션 머리글이 오히려 방해되므로 평평한 목록으로 둔다.
   */
  const templateSelectorOptions = useMemo((): SelectorOptionType[] => {
    if (templateCategories.length <= 1) {
      return templates.map((t) => ({ value: String(t.id), label: t.name }));
    }
    return templateCategories.map((category) => ({
      type: 'section' as const,
      title: category,
      options: templates
        .filter((t) => ((t.category || '').trim() || UNCATEGORIZED_LABEL) === category)
        .map((t) => ({ value: String(t.id), label: t.name })),
    }));
  }, [templates, templateCategories]);

  // 상태 카운트 — 기안 종류 필터가 걸려 있으면 그 안에서만 센다 (탭 숫자와 목록이 어긋나지 않게)
  const getStatusCount = (status?: ApprovalStatus) => {
    const scoped = categoryFilter ? approvals.filter((a) => categoryOf(a) === categoryFilter) : approvals;
    if (!status) return scoped.length;
    return scoped.filter(a => a.status === status).length;
  };

  // 파일 크기 포맷
  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  // 양식 다운로드
  const handleDownloadTemplate = async (template: ApprovalTemplate) => {
    try {
      const downloadUrl = `/api/v1/files/download?path=${encodeURIComponent(template.fileUrl)}&fileName=${encodeURIComponent(template.fileName)}`;
      const token = localStorage.getItem('authToken');

      const response = await fetch(downloadUrl, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        throw new Error('파일 다운로드 실패');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = template.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      showAlert({
        type: 'success',
        title: '다운로드 완료',
        message: `${template.fileName} 파일이 다운로드되었습니다.`,
      });
    } catch (error) {
      console.error('파일 다운로드 실패:', error);
      showAlert({
        type: 'error',
        title: '다운로드 실패',
        message: '파일 다운로드에 실패했습니다.',
      });
    }
  };

  // S3 URL에서 상대 경로 추출 (carev/ 이후 부분)
  const extractRelativePath = (url: string): string => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      // https://bucket.s3.region.amazonaws.com/carev/attachments/file.pdf -> attachments/file.pdf
      const match = url.match(/\/carev\/(.+)$/);
      if (match) return match[1];
    }
    return url;
  };

  // 첨부파일 다운로드
  const handleDownloadAttachment = async (fileUrl: string, fileName: string) => {
    try {
      // S3 URL인 경우 상대 경로로 변환
      const relativePath = extractRelativePath(fileUrl);

      const downloadUrl = `/api/v1/files/download?path=${encodeURIComponent(relativePath)}&fileName=${encodeURIComponent(fileName)}`;
      const token = localStorage.getItem('authToken');

      const response = await fetch(downloadUrl, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        throw new Error('파일 다운로드 실패');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      if (selectedApproval) void logApprovalAudit(selectedApproval.id, 'DOWNLOAD', fileName);
    } catch (error) {
      console.error('파일 다운로드 실패:', error);
      showAlert({
        type: 'error',
        title: '다운로드 실패',
        message: '파일 다운로드에 실패했습니다.',
      });
    }
  };

  // HWP/HWPX 파일 여부 (웹에서 바로 작성 가능한 형식)
  const isHwpFile = (name?: string) => !!name && /\.hwpx?$/i.test(name);

  // 진행중 기안의 첨부파일을 서버에 교체 (업로드 → 교체 API)
  const replaceApprovalAttachment = async (approvalId: string, file: File) => {
    const uploaded = await uploadFileToServer(file);
    if (!uploaded) throw new Error('파일 업로드 실패');
    await updateApprovalAttachment(approvalId, userId, {
      attachmentUrl: uploaded.filePath,
      attachmentFileName: uploaded.fileName,
      attachmentFileSize: uploaded.fileSize,
    });
    return uploaded;
  };

  // 웹 에디터에서 작성 완료한 문서를 첨부파일로 등록
  // (양식 탭에서 열었다면 해당 양식으로 새 기안 작성 모달을 자동으로 연다)
  const handleEditorSave = async (file: File) => {
    // 진행중 기안 첨부 수정 모드: 서버에 바로 반영
    if (viewer?.approvalId) {
      const approvalId = viewer.approvalId;
      try {
        await replaceApprovalAttachment(approvalId, file);
        setViewer(null);
        setSelectedApproval(null);
        loadApprovals();
        showAlert({
          type: 'success',
          title: '첨부파일 수정 완료',
          message: `수정한 문서(${file.name})가 결재 요청에 반영되었습니다.`,
        });
      } catch (error) {
        console.error('첨부파일 수정 실패:', error);
        showAlert({
          type: 'error',
          title: '수정 실패',
          message: error instanceof Error ? error.message : '첨부파일 수정에 실패했습니다.',
        });
      }
      return;
    }

    const templateId = viewer?.templateId;
    setApprovalForm(prev => ({
      ...prev,
      ...(templateId ? { templateId } : {}),
      file,
    }));
    setViewer(null);
    if (templateId) {
      setShowNewApproval(true);
      showAlert({
        type: 'success',
        title: '작성 완료',
        message: `작성한 문서(${file.name})가 첨부되었습니다. 제목을 입력하고 제출하면 기안이 완료됩니다.`,
      });
    } else {
      showAlert({
        type: 'success',
        title: '작성 완료',
        message: `작성한 문서(${file.name})가 첨부되었습니다. 제출 버튼을 눌러 기안을 완료하세요.`,
      });
    }
  };

  // Ctrl+S/자동 저장: 조용히 갱신 (모달 전환/알림 없음)
  const handleEditorAutoSave = (file: File) => {
    // 진행중 기안 첨부 수정 모드: 서버에 조용히 반영 (실패해도 닫을 때 재시도됨)
    if (viewer?.approvalId) {
      replaceApprovalAttachment(viewer.approvalId, file)
        .then(() => loadApprovals())
        .catch((error) => console.warn('첨부 자동 저장 실패 (닫을 때 재시도):', error));
      return;
    }

    const templateId = viewer?.templateId;
    setApprovalForm(prev => ({
      ...prev,
      ...(templateId ? { templateId } : {}),
      file,
    }));
  };

  // 결재 신청 제출 (file 타입 또는 hybrid의 파일 파트)
  const handleSubmitApproval = async () => {
    if (!approvalForm.templateId) {
      showAlert({ type: 'error', title: '입력 오류', message: '양식을 선택해주세요.' });
      return;
    }
    if (!approvalForm.title.trim()) {
      showAlert({ type: 'error', title: '입력 오류', message: '제목을 입력해주세요.' });
      return;
    }

    const templateType = selectedTemplateInfo?.templateType ?? 'file';
    const needsFile = templateType === 'file' || templateType === 'hybrid';

    if (needsFile && !approvalForm.file) {
      showAlert({ type: 'error', title: '입력 오류', message: '작성한 양식 파일을 첨부해주세요.' });
      return;
    }
    if (approvalLine.length === 0) {
      showAlert({
        type: 'error',
        title: '결재선 미지정 양식',
        message: '이 양식에는 결재선이 지정되어 있지 않습니다. 양식 관리에서 결재선을 지정한 후 다시 시도해주세요.',
      });
      return;
    }

    // 문서로 쓴 기안: 필수 칸이 비었는지, 양식 그대로인지 올리기 전에 확인한다
    if (isDocFlow) {
      const missing = firstMissingRequired(extractFieldInfos(currentDocHtml));
      if (missing) {
        showAlert({ type: 'error', title: '빈 칸이 있어요', message: `‘${missing.label}’ 칸은 꼭 채워야 해요.` });
        return;
      }
      if (selectedDocSchema && sanitizeDocHtml(currentDocHtml) === sanitizeDocHtml(selectedDocSchema.docHtml)) {
        const goOn = await confirm({
          title: '양식 그대로예요',
          message: '아무 내용도 쓰지 않은 양식 그대로예요. 이대로 올릴까요?',
          confirmText: '그대로 올리기',
          cancelText: '더 쓰기',
        });
        if (!goOn) return;
      }
    }

    setIsSubmitting(true);
    const session = composeSession.current;
    try {
      if (autoSaveP.current) await autoSaveP.current;
      let uploadResult: { filePath: string; fileName: string; fileSize: number } | null = null;

      if (needsFile && approvalForm.file) {
        uploadResult = await uploadFileToServer(approvalForm.file);
        if (!uploadResult) {
          throw new Error('파일 업로드 실패');
        }
      }

      await saveOrSubmit({
        templateId: Number(approvalForm.templateId),
        title: approvalForm.title,
        ...(outgoingFormData() ? { formData: outgoingFormData()! } : {}),
        ...(uploadResult ? {
          attachmentUrl: uploadResult.filePath,
          attachmentFileName: uploadResult.fileName,
          attachmentFileSize: uploadResult.fileSize,
        } : {}),
        approvalLine: buildApprovalLinePayload(),
        // 반려 건을 고쳐 올리는 중이면 원본에 잇는다 — 서버가 다음 차수로 기록한다
        ...(revisedFrom ? { revisedFromId: Number(revisedFrom.id) } : {}),
        ...(isDocFlow && editingDraftId && docRevRef.current != null ? { expectedDocRev: docRevRef.current } : {}),
        ...docModePart(),
      });

      if (isDocFlow) clearDocBackup(docBackupTarget);
      // 제출하는 사이 화면을 떠났거나 다른 기안으로 바뀌었다면 그 화면은 건드리지 않는다
      if (session !== composeSession.current) { loadApprovals(); return; }
      showAlert({
        type: 'success',
        title: '제출 완료',
        message: '결재 요청이 성공적으로 제출되었습니다.',
      });

      closeNewApprovalModal();
      loadApprovals();
      setActiveTab('my-approvals');
    } catch (error) {
      if (session !== composeSession.current) return;
      if ((error as { code?: string }).code === 'DOC_CONFLICT') {
        setDocConflict(true);
        showAlert({
          type: 'warning',
          title: '다른 곳에서 고쳤어요',
          message: '이 문서를 앱이나 다른 창에서 먼저 고쳐 저장했어요. 쓴 내용은 그대로 있으니 복사해 둔 뒤 문서를 다시 열어 주세요.',
        });
        return;
      }
      console.error('결재 요청 제출 실패:', error);
      showAlert({
        type: 'error',
        title: '제출 실패',
        message: '결재 요청 제출에 실패했습니다.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // form/hybrid 타입: FormRenderer의 onSubmit 콜백
  const handleFormRendererSubmit = async (data: Record<string, any>) => {
    if (!approvalForm.templateId) {
      showAlert({ type: 'error', title: '입력 오류', message: '양식을 선택해주세요.' });
      return;
    }
    if (!approvalForm.title.trim()) {
      showAlert({ type: 'error', title: '입력 오류', message: '제목을 입력해주세요.' });
      return;
    }

    const templateType = selectedTemplateInfo?.templateType ?? 'file';

    if (templateType === 'hybrid' && !approvalForm.file) {
      showAlert({ type: 'error', title: '입력 오류', message: '혼합 양식은 파일 첨부도 필요합니다.' });
      return;
    }
    if (approvalLine.length === 0) {
      showAlert({
        type: 'error',
        title: '결재선 미지정 양식',
        message: '이 양식에는 결재선이 지정되어 있지 않습니다. 양식 관리에서 결재선을 지정한 후 다시 시도해주세요.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      let uploadResult: { filePath: string; fileName: string; fileSize: number } | null = null;

      if (templateType === 'hybrid' && approvalForm.file) {
        uploadResult = await uploadFileToServer(approvalForm.file);
        if (!uploadResult) {
          throw new Error('파일 업로드 실패');
        }
      }

      await saveOrSubmit({
        templateId: Number(approvalForm.templateId),
        title: approvalForm.title,
        formData: data,
        ...(uploadResult ? {
          attachmentUrl: uploadResult.filePath,
          attachmentFileName: uploadResult.fileName,
          attachmentFileSize: uploadResult.fileSize,
        } : {}),
        approvalLine: buildApprovalLinePayload(),
        // 반려 건을 고쳐 올리는 중이면 원본에 잇는다 — 서버가 다음 차수로 기록한다
        ...(revisedFrom ? { revisedFromId: Number(revisedFrom.id) } : {}),
      });

      showAlert({
        type: 'success',
        title: '제출 완료',
        message: '결재 요청이 성공적으로 제출되었습니다.',
      });

      clearDocBackup(docBackupTarget); // 문서로 쓰다 폼으로 돌아와 올린 경우 남은 문서 백업은 지운다
      closeNewApprovalModal();
      loadApprovals();
      setActiveTab('my-approvals');
    } catch (error) {
      console.error('결재 요청 제출 실패:', error);
      showAlert({
        type: 'error',
        title: '제출 실패',
        message: '결재 요청 제출에 실패했습니다.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // 결재 취소
  const handleCancelApproval = async (id: string | number) => {
    const confirmed = await confirm({
      title: '기안 취소',
      message: '이 결재 요청을 취소하시겠습니까?\n취소된 기안은 복구할 수 없습니다.',
      confirmText: '취소하기',
      cancelText: '돌아가기',
      type: 'danger',
    });
    if (!confirmed) return;

    try {
      await cancelApprovalRequest(String(id));
      showAlert({
        type: 'success',
        title: '취소 완료',
        message: '결재 요청이 취소되었습니다.',
      });
      loadApprovals();
      setSelectedApproval(null);
    } catch (error) {
      console.error('결재 취소 실패:', error);
      showAlert({
        type: 'error',
        title: '취소 실패',
        message: '결재 요청 취소에 실패했습니다.',
      });
    }
  };

  // 모달 닫기
  const closeNewApprovalModal = () => {
    composeSession.current += 1;
    savedTitle.current = '';
    setShowNewApproval(false);
    setApprovalForm({ templateId: '', title: '', file: null });
    setFormData(null);
    setApprovalLine([]);
    setEditingDraftId(null);
    setRevisedFrom(null);
    setComposeLinks([]);
    setLinksTouched(false);
    linksTouchedRef.current = false;
    linksSeq.current += 1;
    serverDocDraft.current = false;
    setDocImages({});
    // 문서로 쓴 기안을 열려고 잠깐 바꿨던 쓰는 방식은 기억해 둔 값으로 되돌린다
    try { setComposeModeState(localStorage.getItem(COMPOSE_MODE_KEY) === 'doc' ? 'doc' : 'form'); } catch { /* noop */ }
    docRevRef.current = null;
    setDocRev(null);
    setDocConflict(false);
  };

  /** 고른 관련 문서를 저장한 문서에 연결한다. 실패해도 상신·임시저장은 이미 끝났으므로 알리기만 한다 */
  const applyComposeLinks = async (id: unknown) => {
    if (!linksTouched || id == null) return;
    try {
      await updateApprovalLinks(String(id), composeLinks.map((link) => link.id));
    } catch (error) {
      console.warn('관련 문서 연결 실패:', error);
      showAlert({ type: 'warning', title: '관련 문서', message: '문서는 저장됐지만 관련 문서를 연결하지 못했어요. 상세 화면에서 다시 연결해 주세요.' });
    }
  };

  /**
   * 임시저장. 상신과 달리 결재선·첨부가 아직 비어 있어도 저장된다 —
   * 다 갖춰야 저장할 수 있으면 '중간까지 써두기'라는 목적 자체가 사라진다.
   * 제목만 있으면 나중에 목록에서 찾을 수 있으므로 제목만 요구한다.
   */
  const lastSavedDocHtml = React.useRef<string | null>(null);
  /** 서버가 돌려준 문서 버전을 받아 둔다 — 다음 저장 때 '내가 마지막으로 본 버전'으로 보낸다 */
  const syncDocRev = (res: unknown) => {
    const obj = ((res as { approval?: unknown })?.approval ?? res) as { docRev?: unknown } | undefined;
    if (typeof obj?.docRev === 'number') { docRevRef.current = obj.docRev; setDocRev(obj.docRev); }
  };

  /** 문서형 — 쓰던 기안을 접고 다른 양식을 고른다. 서버에 올라간 임시저장본·문서 번호까지 모두 새 기안처럼 비운다 */
  const changeDocTemplate = async () => {
    if (docWorkspaceDirty) {
      const goOn = await confirm({
        title: '다른 양식으로 바꿀까요?',
        message: '지금 쓰던 글은 사라져요. 임시저장해 두면 나중에 이어 쓸 수 있어요.',
        confirmText: '바꾸기',
        cancelText: '계속 쓰기',
      });
      if (!goOn) return;
    }
    const keepTitle = approvalForm.title;
    closeNewApprovalModal();   // 임시저장 번호·문서 버전·충돌 표시·진행 중 응답까지 한꺼번에 비운다
    setShowNewApproval(true);
    setApprovalForm((prev) => ({ ...prev, title: keepTitle }));
  };

  const handleSaveDraft = async () => {
    if (!approvalForm.templateId) {
      showAlert({ type: 'error', title: '입력 오류', message: '양식을 선택해주세요.' });
      return;
    }
    if (!approvalForm.title.trim()) {
      showAlert({ type: 'error', title: '입력 오류', message: '나중에 찾을 수 있도록 제목을 입력해주세요.' });
      return;
    }

    setIsSavingDraft(true);
    const session = composeSession.current;
    try {
      if (autoSaveP.current) await autoSaveP.current; // 자동저장이 끝난 뒤의 최신 버전으로 저장
      // 임시저장에서는 파일을 다시 올리지 않는다 — 저장할 때마다 같은 파일이 쌓인다.
      // 첨부는 상신할 때 확정한다.
      const payload = {
        templateId: Number(approvalForm.templateId),
        title: approvalForm.title,
        ...(outgoingFormData() ? { formData: outgoingFormData()! } : {}),
        approvalLine: buildApprovalLinePayload(),
        ...docModePart(),
      };

      if (editingDraftId) {
        const saved = await updateApprovalDraft(editingDraftId, {
          ...payload,
          ...(isDocFlow && docRevRef.current != null ? { expectedDocRev: docRevRef.current } : {}),
        });
        if (session === composeSession.current) syncDocRev(saved);
        await applyComposeLinks(editingDraftId);
      } else {
        const response = await createApprovalRequest({ ...payload, draft: true });
        const createdId = (response?.approval ?? response)?.id;
        // 저장하는 사이 창을 닫았으면 새 기안에 옛 문서 번호를 물려주지 않는다
        if (session !== composeSession.current) { loadApprovals(); return; }
        if (createdId != null) setEditingDraftId(String(createdId));
        await applyComposeLinks(createdId);
        syncDocRev(response);
      }
      if (session !== composeSession.current) { loadApprovals(); return; }
      savedTitle.current = approvalForm.title;
      serverDocDraft.current = inDocMode;
      if (isDocFlow) {
        lastSavedDocHtml.current = currentDocHtml;
        setDocConflict(false);
        // 저장하는 동안 더 쓴 내용이 있으면 그 브라우저 백업은 남긴다
        if (autoLatest.current.html === currentDocHtml) clearDocBackup(docBackupTarget);
      }

      showAlert({
        type: 'success',
        title: '임시저장 완료',
        message: '내 결재함에서 이어서 작성할 수 있습니다.',
      });
      loadApprovals();
    } catch (error) {
      // 문서형 — 다른 곳(앱·다른 탭)에서 먼저 고쳐 저장된 경우. 덮어쓰지 않고 알린다.
      if (session !== composeSession.current) return;
      if ((error as { code?: string }).code === 'DOC_CONFLICT') {
        setDocConflict(true);
        showAlert({
          type: 'warning',
          title: '다른 곳에서 고쳤어요',
          message: '이 문서를 앱이나 다른 창에서 먼저 고쳐 저장했어요. 지금 쓴 내용은 그대로 두었으니, 내용을 따로 복사해 둔 뒤 문서를 다시 열어 주세요.',
        });
        return;
      }
      console.error('임시저장 실패:', error);
      showAlert({
        type: 'error',
        title: '임시저장 실패',
        message: error instanceof Error ? error.message : '임시저장에 실패했습니다.',
      });
    } finally {
      setIsSavingDraft(false);
    }
  };

  /** 고쳐 올린 새 차수가 존재하는 원본 id 모음 — 목록 안에서만 계산한다(추가 조회 없음) */
  const revisedAwayIds = useMemo(
    () => new Set(approvals.map((a) => (a.revisedFromId != null ? String(a.revisedFromId) : '')).filter(Boolean)),
    [approvals],
  );

  /**
   * 새 기안을 쓸 때 이전에 올린 기안을 바탕으로 시작한다 — 같은 양식·제목·내용을 복사해 새 기안으로 연다.
   * 반려 기안 고쳐 올리기와 달리 원본과 이어지지 않는다(revisedFrom 없음). 첨부파일은 복사하지 않고,
   * 결재선은 그 양식의 지금 기본 결재선을 따른다(양식을 고친 뒤에도 옛 결재선이 되살아나지 않게).
   * 지금 열려 있는 양식 목록에 없는(사라진) 양식의 기안은 고를 수 없다.
   */
  const reusableApprovals = useMemo(() => {
    const live = new Set(templates.map((t) => String(t.id)));
    return approvals
      .filter((a) => a.status !== 'DRAFT' && a.templateId != null && live.has(String(a.templateId)))
      .slice(0, 30);
  }, [approvals, templates]);

  const copyFromPrevious = (approvalId: string) => {
    const source = approvals.find((a) => String(a.id) === approvalId);
    if (!source) return;
    const picked = templates.find((t) => String(t.id) === String(source.templateId));
    setApprovalForm({ templateId: String(source.templateId ?? ''), title: source.title ?? '', file: null });
    // 그 뒤에 양식에서 지운 항목의 값은 가져오지 않는다 — 새 기안에 보이지도 고치지도 못하는 값이 따라붙는다
    setFormData(pickLiveFormData(parseTemplateSchema(picked?.formSchema), parseFormData(source.formData)));
    try {
      setApprovalLine(parseDefaultApprovalLine<ApproverCandidate>(picked?.defaultApprovalLine, getApprovalRequesterId()));
    } catch {
      setApprovalLine([]);
    }
  };

  /** 문서로 쓴 기안(docMode)을 폼 양식으로 열 때는 쓴 모양 그대로 문서로 연다 — 기억해 둔 쓰는 방식은 바꾸지 않는다 */
  const openInSavedMode = (approval: ApprovalRequest, data: Record<string, any> | null): Record<string, any> | null => {
    if (!(approval.docMode || isDocFormData(data))) return data;
    const tpl = templates.find((t) => String(t.id) === String(approval.templateId));
    if (tpl?.templateType !== 'form' && tpl?.templateType !== 'hybrid') return data;
    if (docEnabled && isDocFormData(data)) {
      setComposeModeState('doc');
      setModeEpoch((n) => n + 1);
      return data;
    }
    // 이 기관이 문서로 쓰기를 쓸 수 없으면 채울 칸 값만 폼으로 옮겨 연다 — 문서 본문이 폼 값에 섞이지 않게
    const schema = parseTemplateSchema(tpl.formSchema);
    return isDocFormData(data) && schema ? docHtmlToFormValues(data.__doc, schema) : data;
  };

  /** 임시저장 문서를 작성 모달로 다시 불러온다 */
  const openDraft = (approval: ApprovalRequest) => {
    savedTitle.current = approval.title ?? '';
    setEditingDraftId(String(approval.id));
    docRevRef.current = typeof approval.docRev === 'number' ? approval.docRev : null;
    setDocRev(docRevRef.current);
    setDocConflict(false);
    setApprovalForm({
      templateId: String(approval.templateId ?? ''),
      title: approval.title ?? '',
      file: null,
    });
    const draftData = parseFormData(approval.formData);
    serverDocDraft.current = !!approval.docMode || isDocFormData(draftData);
    setFormData(openInSavedMode(approval, draftData));
    setApprovalLine(toApproverCandidates(approval));
    setComposeLinks([]);
    setLinksTouched(false);
    linksTouchedRef.current = false;
    const seq = ++linksSeq.current;
    setShowNewApproval(true);
    // 이어쓰는 문서에 이미 붙여 둔 관련 문서를 불러온다 — 못 불러와도 이어쓰기는 그대로(고르지 않으면 건드리지 않는다)
    getApprovalRequestById(String(approval.id))
      .then((response) => {
        if (linksSeq.current !== seq || linksTouchedRef.current) return;
        setComposeLinks(((response?.approval ?? response) as ApprovalRequest)?.links ?? []);
      })
      .catch(() => {});
  };

  /**
   * 반려된 기안을 고쳐서 다시 올린다.
   *
   * 같은 문서를 되살려 상신하지 않는 이유: 반려는 지워지면 안 되는 기록이다.
   * 무엇이 반려됐고 왜 반려됐는지가 남아 있어야 다시 올린 문서가 설명된다.
   * 그래서 내용만 복사해 '새 기안'으로 열고(editingDraftId 없음), 원본은 반려 상태로 둔다.
   */
  const reviseRejected = (approval: ApprovalRequest) => {
    setEditingDraftId(null);
    setApprovalForm({
      templateId: String(approval.templateId ?? ''),
      title: approval.title ?? '',
      // 첨부는 복사하지 않는다 — 파일은 서버에 있고, 고쳐 올릴 때 다시 고르는 게 맞다
      file: null,
    });
    setFormData(openInSavedMode(approval, parseFormData(approval.formData)));
    setApprovalLine(toApproverCandidates(approval));
    setRevisedFrom(approval);
    setSelectedApproval(null);
    setShowNewApproval(true);
  };

  /**
   * 상신. 임시저장에서 이어온 문서면 새로 만들지 않고 그 문서를 상신한다 —
   * 새로 만들면 임시저장본이 그대로 남아 같은 문서가 두 건이 된다.
   */
  const saveOrSubmit = async (payload: ApprovalRequestPayload) => {
    if (editingDraftId) {
      const result = await submitApprovalDraft(editingDraftId, payload);
      await applyComposeLinks(editingDraftId);
      return result;
    }
    const result = await createApprovalRequest(payload);
    await applyComposeLinks((result?.approval ?? result)?.id);
    return result;
  };

  /**
   * 지금 작성 중인 내용으로 '올리면 이렇게 보인다'를 만든다.
   *
   * 제출된 기안과 같은 컴포넌트(OfficialDocument)에 먹여야 실제와 어긋나지 않는다.
   * 아직 서버에 없는 문서라 id·문서번호처럼 상신 후에 정해지는 값은 비워 둔다.
   */
  const previewApproval = (): ApprovalRequest | null => {
    if (!selectedTemplateInfo) return null;
    return {
      id: 'preview',
      templateId: String(selectedTemplateInfo.id),
      templateName: selectedTemplateInfo.name,
      title: approvalForm.title || '(제목을 입력하세요)',
      formData: outgoingFormData() || {},
      attachmentUrl: undefined,
      attachmentFileName: approvalForm.file?.name,
      attachmentFileSize: approvalForm.file?.size,
      requesterId: '',
      requesterName: (typeof window !== 'undefined' && localStorage.getItem('userName')) || '기안자',
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      hasApprovalLine: approvalLine.length > 0,
      // 아직 아무도 결재하지 않았으므로 전부 대기로 그린다
      approvalLine: approvalLine.map((approver, index) => ({
        id: index,
        stepOrder: index + 1,
        approverType: approver.approverType,
        approverId: String(approver.approverId),
        approverName: approver.name,
        roleLabel: index === approvalLine.length - 1 ? 'FINAL' : (approver.role === 'AGREE' ? 'AGREE' : 'REVIEWER'),
        ...(approver.parallelGroup != null ? { parallelGroup: approver.parallelGroup } : {}),
        status: 'PENDING',
      })),
    } as ApprovalRequest;
  };

  /** 양식 스키마 — 백엔드는 JSON 문자열로 준다. 항목 목록이 없으면 없는 것으로 본다 */
  const parseTemplateSchema = (raw: unknown): FormSchema | undefined => {
    if (!raw) return undefined;
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return parsed && Array.isArray((parsed as { fields?: unknown }).fields) ? (parsed as FormSchema) : undefined;
    } catch {
      return undefined;
    }
  };

  /** 저장된 폼 값 — 백엔드가 JSON 문자열로 돌려줄 때가 있어 양쪽을 모두 받는다 */
  const parseFormData = (value: unknown): Record<string, any> | null => {
    if (!value) return null;
    if (typeof value === 'object') return value as Record<string, any>;
    if (typeof value === 'string') {
      try {
        return JSON.parse(value);
      } catch {
        return null;
      }
    }
    return null;
  };

  /**
   * 저장된 결재선(단계)을 다시 고르기 위한 후보 형태로 되돌린다.
   * 단계의 approverId는 'admin_3' 같은 문자열이라 숫자만 떼어내야 한다.
   */
  const toApproverCandidates = (approval: ApprovalRequest): ApproverCandidate[] =>
    (approval.approvalLine ?? [])
      .slice()
      .sort((a, b) => a.stepOrder - b.stepOrder)
      .map((step) => ({
        approverType: step.approverType,
        approverId: Number(String(step.approverId).replace('admin_', '')),
        name: step.approverName,
        ...(step.roleLabel === 'AGREE' ? { role: 'AGREE' as const } : {}),
        ...(step.parallelGroup != null ? { parallelGroup: step.parallelGroup } : {}),
      }))
      .filter((candidate) => Number.isFinite(candidate.approverId));

  // 결재선을 생성 payload 형태로 변환
  const buildApprovalLinePayload = () =>
    toLinePayload(approvalLine).map((entry) => ({ ...entry, approverId: Number(entry.approverId) })) as ApprovalLineEntry[];

  const selectedTemplateInfo = templates.find(t => String(t.id) === approvalForm.templateId);

  // 백엔드는 formSchema를 JSON 문자열로 내려준다 — FormRenderer에는 파싱된 객체만 전달
  const selectedTemplateSchema = parseTemplateSchema(selectedTemplateInfo?.formSchema);

  const isDocTemplate = selectedTemplateInfo?.templateType === 'doc';
  /** 폼·혼합 양식을 '문서로 쓰기'로도 쓸 수 있나 / 지금 그렇게 쓰는 중인가 — 파일 칸만 있는 폼은 문서에 둘 자리가 없어 폼으로만 쓴다 */
  const canDocMode = docEnabled
    && (selectedTemplateInfo?.templateType === 'form' || selectedTemplateInfo?.templateType === 'hybrid')
    && !!selectedTemplateSchema && selectedTemplateSchema.fields.length > 0
    && (selectedTemplateInfo?.templateType === 'hybrid' || !hasFileField(selectedTemplateSchema));
  const inDocMode = canDocMode && composeMode === 'doc';
  /** 문서 편집기로 쓰는 중 — 문서형 양식이거나, 폼 양식을 문서로 쓰는 중 */
  const isDocFlow = isDocTemplate || inDocMode;
  const parsedDocSchema = isDocTemplate ? parseDocSchema(selectedTemplateInfo?.formSchema) : null;
  /** 폼 양식을 문서로 옮긴 빈 본문 — 문서로 쓰기의 '양식 그대로' 기준 */
  const virtualDocHtml = inDocMode && selectedTemplateSchema ? formToDocHtml(selectedTemplateSchema, null) : '';
  const selectedDocSchema: DocSchema | null = parsedDocSchema
    ?? (inDocMode ? { kind: 'doc', v: 1, docHtml: virtualDocHtml, orientation: 'portrait', protectHeaders: true } : null);
  /** 문서의 지금 본문 — 아직 안 만졌으면 양식 본문 그대로(문서로 쓰기는 폼에 쓴 값을 채운 본문) */
  const currentDocHtml = isDocFormData(formData)
    ? formData.__doc
    : inDocMode && selectedTemplateSchema ? formToDocHtml(selectedTemplateSchema, formData, docImages) : (selectedDocSchema?.docHtml ?? '');
  /** 저장하지 않은 글이 있는가 — 본문·제목 모두 본다 (이어쓰기 중 제목만 고쳐도 센다) */
  const docWorkspaceDirty = isDocFlow && !!selectedDocSchema && (
    (currentDocHtml !== selectedDocSchema.docHtml && currentDocHtml !== lastSavedDocHtml.current)
    || (editingDraftId ? approvalForm.title.trim() !== savedTitle.current.trim() : approvalForm.title.trim() !== '')
    || (inDocMode && !!approvalForm.file)
  );
  // 폼에 이미 올린 사진 칸은 문서 안 그림으로 옮긴다 — 올린 파일을 받아 줄여서 본문에 넣는다(문서를 고치기 시작하면 더는 옮기지 않는다)
  useEffect(() => {
    if (!showNewApproval || !inDocMode || !selectedTemplateSchema || isDocFormData(formData)) return;
    let cancelled = false;
    selectedTemplateSchema.fields.forEach((f) => {
      const url = f.type === 'image' ? (formData?.[f.id] as { fileUrl?: string } | undefined)?.fileUrl : undefined;
      if (!url || docImages[f.id] !== undefined) return;
      void (async () => {
        try {
          const token = localStorage.getItem('authToken');
          const res = await fetch(`/api/v1/files/download?path=${encodeURIComponent(url)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
          if (!res.ok) throw new Error('download');
          const blob = await res.blob();
          const done = await compressImage(new File([blob], 'photo', { type: blob.type || 'image/jpeg' }));
          if (!cancelled) setDocImages((prev) => ({ ...prev, [f.id]: done.ok ? done.dataUrl : '' }));
        } catch {
          // 못 옮겨도 문서는 열린다 — 사진 칸이 빈 채로
          if (!cancelled) setDocImages((prev) => ({ ...prev, [f.id]: '' }));
        }
      })();
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showNewApproval, inDocMode, approvalForm.templateId, editingDraftId, modeEpoch]);

  /** 아직 옮기는 중인 사진이 있으면 편집기를 잠깐 미룬다 — 열린 뒤에 끼우면 쓰던 본문을 덮어쓰게 된다 */
  const imagesPending = inDocMode && !!selectedTemplateSchema && !isDocFormData(formData)
    && selectedTemplateSchema.fields.some((f) => f.type === 'image' && !!(formData?.[f.id] as { fileUrl?: string } | undefined)?.fileUrl && docImages[f.id] === undefined);

  /** 문서로 쓴 기안이면 formData 를 항상 {__v, __doc} 모양으로 맞춰 보낸다 */
  const outgoingFormData = (): Record<string, any> | null =>
    isDocFlow ? buildDocFormData(currentDocHtml, selectedDocSchema?.orientation) : formData;
  /** 요청 본문에 더할 docMode — 문서로 쓰면 true, 문서로 저장돼 있던 임시저장을 폼으로 되돌렸으면 false 를 명시 */
  const docModePart = (): { docMode?: boolean } =>
    inDocMode ? { docMode: true } : (editingDraftId && serverDocDraft.current ? { docMode: false } : {});

  /** 쓰던 내용의 브라우저 백업 키 재료 — 폼 양식을 문서로 쓸 때는 문서형 양식과 키가 겹치지 않게 구분 */
  const docBackupTarget = (editingDraftId ? `req:${editingDraftId}` : `tpl:${approvalForm.templateId}`) + (isDocTemplate ? '' : ':asdoc');

  const isWideModal = selectedTemplateInfo?.templateType === 'form' || selectedTemplateInfo?.templateType === 'hybrid' || isDocTemplate;

  // 문서형은 길게 쓰는 일이 많아 30초마다 조용히 임시저장한다 (이미 임시저장본이 있고 내용이 바뀐 때만)
  // 타이머는 한 번만 걸고 최신 값은 ref 로 읽는다 — 글을 계속 쓰는 동안에도 30초마다 돈다
  const autoLatest = React.useRef({ html: '', title: '', templateId: '', orientation: undefined as 'portrait' | 'landscape' | undefined, busy: false, docMode: false });
  autoLatest.current = {
    html: currentDocHtml, title: approvalForm.title, templateId: approvalForm.templateId,
    orientation: selectedDocSchema?.orientation, busy: isSavingDraft || isSubmitting,
    docMode: inDocMode,
  };
  const buildLineRef = React.useRef(buildApprovalLinePayload);
  buildLineRef.current = buildApprovalLinePayload;
  useEffect(() => {
    if (!showNewApproval || !isDocFlow || !editingDraftId || docConflict) return;
    // 이어쓰기를 연 시점의 본문을 '저장된 상태'로 본다
    lastSavedDocHtml.current = autoLatest.current.html;
    let cancelled = false; // 모달을 닫고 다른 문서를 연 뒤 늦게 온 응답은 버린다
    const timer = window.setInterval(() => {
      const cur = autoLatest.current;
      if (cur.busy || autoSaveP.current) return;
      if (lastSavedDocHtml.current === cur.html) return;
      autoSaveP.current = (async () => {
        try {
          const saved = await updateApprovalDraft(editingDraftId, {
            templateId: Number(cur.templateId),
            title: cur.title,
            formData: buildDocFormData(cur.html, cur.orientation),
            approvalLine: buildLineRef.current(),
            ...(cur.docMode ? { docMode: true } : {}),
            ...(docRevRef.current != null ? { expectedDocRev: docRevRef.current } : {}),
          });
          if (cur.docMode) serverDocDraft.current = true; // 서버에는 이미 반영됐으니 창을 바꿨어도 기억해 둔다
          if (cancelled) return;
          syncDocRev(saved);
          lastSavedDocHtml.current = cur.html;
          if (autoLatest.current.html === cur.html) clearDocBackup(docBackupTarget);
        } catch (error) {
          if (!cancelled && (error as { code?: string }).code === 'DOC_CONFLICT') setDocConflict(true);
          // 그 밖의 실패는 브라우저 백업이 받쳐 주니 조용히 다음 주기에 다시 한다
        } finally {
          autoSaveP.current = null;
        }
      })();
    }, 30_000);
    return () => { cancelled = true; window.clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showNewApproval, isDocFlow, editingDraftId, docConflict]);


  // 파일 첨부 드롭존 (공용 렌더)
  /**
   * 파일 양식(HWP·워드 등)을 작성 화면에서 바로 여는 버튼들.
   *
   * 전에는 한글 양식에만 '웹에서 바로 작성'이 있었고, 그 외 형식은 양식이 어떻게 생겼는지
   * 보려면 내려받아야 했다. 양식 다운로드 탭이 이미 하는 일이라 같은 뷰어를 여기서도 쓴다.
   * 한글은 편집까지 되므로 '보기'와 '작성'을 나눠 둔다 — 그냥 확인만 하고 싶을 때
   * 편집기가 열리면 부담스럽다.
   */
  const renderTemplateFileActions = () => {
    const fileUrl = selectedTemplateInfo?.fileUrl;
    if (!fileUrl) return null;
    const fileName = selectedTemplateInfo?.fileName;
    const editable = isHwpFile(fileName);

    return (
      <HStack gap={2} wrap="wrap">
        <Button
          label="양식 바로 보기"
          variant="secondary"
          icon={<Icon icon={FiEye} />}
          onClick={() => setViewer({ fileUrl, fileName })}
        />
        {editable && (
          <Button
            label="양식을 웹에서 바로 작성 (다운로드 불필요)"
            variant="primary"
            icon={<Icon icon={FiEdit3} />}
            onClick={() => setViewer({ fileUrl, fileName, authoring: true })}
          />
        )}
        <Button
          label="다운로드"
          variant="ghost"
          icon={<Icon icon={FiDownload} />}
          onClick={() => selectedTemplateInfo && handleDownloadTemplate(selectedTemplateInfo)}
        />
      </HStack>
    );
  };

  const renderFileDropzone = (label: string = '작성한 양식 첨부') => (
    <FileInput
      label={label}
      isRequired
      mode="dropzone"
      value={approvalForm.file}
      onChange={(file) => setApprovalForm(prev => ({ ...prev, file: file as File | null }))}
      accept=".hwp,.hwpx,.doc,.docx,.pdf,.xls,.xlsx"
      placeholder="클릭하여 작성한 파일 첨부 (.hwp, .docx, .pdf 등)"
    />
  );

  return (
    <>
      <AlertContainer />
      <ConfirmContainer />
      {showLinksDialog && (
        <ComposeLinksDialog
          initial={composeLinks}
          onClose={() => setShowLinksDialog(false)}
          onConfirm={(links) => { setComposeLinks(links); setLinksTouched(true); linksTouchedRef.current = true; }}
        />
      )}
      {blankFormPrintElement}
      {/* 셸이 flex 컬럼으로 감싸므로 남은 높이를 모두 차지한다 */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0, flexDirection: 'column', gap: 'var(--spacing-5)' }}>
        {/* 헤더 */}
        <PageHeader
          title="전자결재"
          description="양식 다운로드 및 결재 신청"
          actions={
            <HStack gap={2}>
              <Button
                label="서명 관리"
                variant="secondary"
                icon={<Icon icon={FiEdit3} />}
                onClick={() => setShowSignatureManager(true)}
              />
              <Button
                label="새 기안 작성"
                variant="primary"
                icon={<Icon icon={FiPlus} />}
                onClick={() => setShowNewApproval(true)}
              />
            </HStack>
          }
        />

        {/* 화면 전환 탭 — 아래 상태 필터(SegmentedControl)와 모양이 같으면 위아래 관계가
            안 보인다. 화면을 바꾸는 이 탭은 TabList로, 목록을 거르는 아래 필터는
            SegmentedControl로 나눠 위계를 준다. */}
        <TabList value={activeTab} onChange={(value) => setActiveTab(value as TabType)}>
          <Tab value="my-approvals" label={`내 결재 내역 (${approvals.length})`} />
          <Tab value="templates" label="양식 다운로드" />
        </TabList>

        {/* 양식 다운로드 탭 */}
        {activeTab === 'templates' && (
          templates.length > 0 ? (
            <VStack gap={3}>
              {/* 기안 종류 필터 — 분류가 둘 이상일 때만 */}
              {templateCategories.length > 1 && (
                <div style={{ maxWidth: '100%', overflowX: 'auto' }}>
                  <SegmentedControl
                    value={templateFilter === '' ? '__all__' : templateFilter}
                    onChange={(v) => setTemplateFilter(v === '__all__' ? '' : v)}
                    label="기안 종류 필터"
                  >
                    <SegmentedControlItem value="__all__" label={`전체 (${templates.length})`} />
                    {templateCategories.map((category) => (
                      <SegmentedControlItem
                        key={category}
                        value={category}
                        label={`${category} (${templates.filter((t) => ((t.category || '').trim() || UNCATEGORIZED_LABEL) === category).length})`}
                      />
                    ))}
                  </SegmentedControl>
                </div>
              )}
              {/* 양식 이름 검색 — 양식이 아홉 개를 넘어가면 분류 버튼만으로는 못 찾는다 */}
              {templates.length > 5 && (
                <TextInput
                  label="양식 검색"
                  isLabelHidden width="100%"
                  startIcon={FiSearch}
                  hasClear
                  value={templateSearch}
                  onChange={(value) => setTemplateSearch(value)}
                  placeholder="양식 이름, 기안 종류 검색"
                />
              )}
              {filteredTemplates.length === 0 && (
                <EmptyState
                  isCompact
                  title="조건에 맞는 양식이 없습니다"
                  description="검색어나 기안 종류를 바꿔 보세요"
                  actions={
                    <Button
                      label="필터 초기화"
                      variant="secondary"
                      size="sm"
                      onClick={() => { setTemplateSearch(''); setTemplateFilter(''); }}
                    />
                  }
                />
              )}
              {filteredTemplates.map((template) => (
                <Card key={template.id}>
                  {/* 폰처럼 좁으면 단추 묶음이 이름 아래 줄로 내려간다 — 한 줄에 우기면
                      양식 이름이 한 글자씩 세로로 갈렸다 */}
                  <HStack hAlign="between" vAlign="center" gap={4} wrap="wrap">
                    <HStack gap={4} vAlign="start" style={{ flex: '1 1 260px', minWidth: 0 }}>
                      <Icon icon={FiFileText} color="secondary" size="lg" />
                      <VStack gap={1} style={{ minWidth: 0 }}>
                        <HStack gap={2} vAlign="center" wrap="wrap">
                          <Text weight="semibold" color="primary">{template.name}</Text>
                          {(template.category || '').trim() && (
                            <Badge variant="neutral" label={(template.category || '').trim()} />
                          )}
                          {(template.templateType === 'file' || !template.templateType) && (
                            <Badge variant="teal" label="파일 양식" />
                          )}
                          {template.templateType === 'form' && (
                            <Badge variant="green" label="온라인 양식" />
                          )}
                          {template.templateType === 'hybrid' && (
                            <Badge variant="yellow" label="혼합 양식" />
                          )}
                        </HStack>
                        <Text type="supporting" color="secondary">{template.description}</Text>
                        {(template.templateType === 'file' || template.templateType === 'hybrid' || !template.templateType) && template.fileName && (
                          <Text type="supporting" color="disabled">
                            {template.fileName} ({formatFileSize(template.fileSize)})
                          </Text>
                        )}
                      </VStack>
                    </HStack>
                    <HStack gap={2} vAlign="center" wrap="wrap" hAlign="end">
                      {/* 종이에 손으로 채워 쓰는 기관이 있다(2026-11-11 제보) — 칸마다 쓸 자리를 그린 서식을 찍는다 */}
                      {canPrintBlankForm(template) && (
                        <Button
                          label="빈 서식 인쇄"
                          variant="secondary"
                          size="sm"
                          icon={<Icon icon={FiPrinter} />}
                          onClick={() => handlePrintBlankForm(template)}
                        />
                      )}
                      {/* 온라인 양식은 내려받을 파일이 없다. 화면에서 채우는 것이 이 양식을 쓰는
                          유일한 방법이라 그리로 보낸다 — 전에는 버튼이 하나도 없어서
                          눌러도 아무 일이 없었다. */}
                      {template.templateType === 'form' && (
                        <Button
                          label="이 양식으로 작성"
                          variant="primary"
                          size="sm"
                          icon={<Icon icon={FiEdit3} />}
                          onClick={() => {
                            setApprovalForm(prev => ({ ...prev, templateId: String(template.id) }));
                            setShowNewApproval(true);
                          }}
                        />
                      )}

                      {(template.templateType === 'file' || template.templateType === 'hybrid' || !template.templateType) && (
                        template.fileUrl ? (
                          <>
                            <Button
                              label={isHwpFile(template.fileName) ? '바로 보기 · 작성' : '바로 보기'}
                              variant="primary"
                              size="sm"
                              icon={<Icon icon={FiEye} />}
                              onClick={() => setViewer({
                                fileUrl: template.fileUrl,
                                fileName: template.fileName,
                                authoring: isHwpFile(template.fileName),
                                templateId: String(template.id),
                              })}
                            />
                            <Button
                              label="다운로드"
                              variant="secondary"
                              size="sm"
                              icon={<Icon icon={FiDownload} />}
                              onClick={() => handleDownloadTemplate(template)}
                            />
                          </>
                        ) : (
                          // 파일 양식인데 파일이 없는 경우 — 조용히 비워두면 고장으로 보인다
                          <Text type="supporting" color="disabled">첨부된 파일이 없습니다</Text>
                        )
                      )}

                      {/* 혼합 양식은 파일도 있고 화면 입력도 있다 — 둘 다 갈 수 있게 한다 */}
                      {template.templateType === 'hybrid' && (
                        <Button
                          label="화면에서 작성"
                          variant="secondary"
                          size="sm"
                          icon={<Icon icon={FiEdit3} />}
                          onClick={() => {
                            setApprovalForm(prev => ({ ...prev, templateId: String(template.id) }));
                            setShowNewApproval(true);
                          }}
                        />
                      )}
                    </HStack>
                  </HStack>
                </Card>
              ))}
            </VStack>
          ) : (
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <Card padding={10} height="100%">
                <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <EmptyState
                    icon={<Icon icon={FiFileText} size="lg" />}
                    title="등록된 양식이 없습니다"
                    description="관리자에게 문의하세요"
                  />
                </div>
              </Card>
            </div>
          )
        )}

        {/* 내 결재 내역 탭 */}
        {activeTab === 'my-approvals' && (
          <>
            {/* 상태 필터 — 위 화면 전환 탭(TabList)과 크기를 다르게 둬 이건 '목록을
                거르는 도구'이지 화면 전환이 아님을 보이게 한다 */}
            <div style={{ alignSelf: 'flex-start', flexShrink: 0, maxWidth: '100%', overflowX: 'auto' }}>
            <SegmentedControl
              value={approvalFilter}
              onChange={(value) => setApprovalFilter(value as ApprovalFilterType)}
              label="결재 상태 필터"
            >
              <SegmentedControlItem value="all" label={`전체 (${getStatusCount()})`} />
              <SegmentedControlItem value="pending" label={`진행중 (${getStatusCount('PENDING')})`} />
              <SegmentedControlItem value="approved" label={`승인됨 (${getStatusCount('APPROVED')})`} />
              <SegmentedControlItem value="rejected" label={`반려됨 (${getStatusCount('REJECTED')})`} />
            </SegmentedControl>
            </div>

            {/* 기간·검색 — 결재 관리에는 있는데 여기만 없어서, 문서가 쌓이면 눈으로 훑는
                수밖에 없었다. 같은 자리에 같은 손잡이를 둔다. */}
            <Card padding={3}>
              <HStack gap={3} vAlign="end" hAlign="between" wrap="wrap">
                <HStack gap={2} vAlign="end" wrap="wrap">
                  <DateInput
                    label="시작일"
                    placeholder="시작일 선택"
                    value={dateFilter.startDate ? (dateFilter.startDate as ISODateString) : undefined}
                    onChange={(value) => setDateFilter((prev) => ({ ...prev, startDate: value || '' }))}
                  />
                  <DateInput
                    label="종료일"
                    placeholder="종료일 선택"
                    value={dateFilter.endDate ? (dateFilter.endDate as ISODateString) : undefined}
                    onChange={(value) => setDateFilter((prev) => ({ ...prev, endDate: value || '' }))}
                  />
                  {(dateFilter.startDate || dateFilter.endDate) && (
                    <Button
                      label="기간 해제"
                      variant="ghost"
                      size="sm"
                      onClick={() => setDateFilter({ startDate: '', endDate: '' })}
                    />
                  )}
                </HStack>
                {approvalCategories.length > 1 && (
                  <div style={{ minWidth: 160 }}>
                    <Selector
                      label="기안 종류"
                      isLabelHidden
                      value={categoryFilter}
                      onChange={(v) => setCategoryFilter(v ?? '')}
                      options={[
                        { value: '', label: `기안 종류 전체 (${approvals.length})` },
                        ...approvalCategories.map((category) => ({
                          value: category,
                          label: `${category} (${approvals.filter((a) => categoryOf(a) === category).length})`,
                        })),
                      ]}
                    />
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 200 }}>
                  <TextInput
                    label="검색"
                    isLabelHidden width="100%"
                    startIcon={FiSearch}
                    hasClear
                    value={searchQuery}
                    onChange={(value) => setSearchQuery(value)}
                    placeholder="제목, 양식, 기안 종류 검색"
                  />
                </div>
              </HStack>
            </Card>

            {/* 결재 목록 — 예전엔 문서마다 독립된 카드였다. 바로 옆 결재 관리 화면은
                하나의 표면 안에 구분선으로 나눈 목록이라 같은 전자결재 안에서도
                신청·관리 화면 모양이 달랐다. 결재 관리와 같은 패턴(Card padding=0 +
                Divider)을 쓰되, 행 전체 클릭은 ClickableCard 대신 ClickableRow로 한다 —
                ClickableCard는 자체 카드 테두리를 그려서 한 표면 안에 두면 다시 카드가
                여러 장인 것처럼 보인다. ClickableRow는 진짜 <button>이라 Tab으로 도달하고
                Enter/Space로 열리며(키보드 접근성 유지), 겉모습은 style로 완전히 지운다. */}
            {isLoading ? (
              <Loading variant="rows" label="결재 목록을 불러오는 중..." />
            ) : filteredApprovals.length > 0 ? (
              <Card padding={0}>
                <VStack gap={0}>
                  {filteredApprovals.map((approval, rowIndex) => (
                    <motion.div
                      key={approval.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: duration.fast }}
                    >
                      {rowIndex > 0 && <Divider />}
                      {/* 임시저장은 상세로 보내지 않고 작성 화면으로 되돌린다 — 이어서 쓰라고 있는 문서다 */}
                      <ClickableRow
                        className="carev-row"
                        label={approval.title}
                        onClick={() => (approval.status === 'DRAFT' ? openDraft(approval) : setSelectedApproval(approval))}
                        style={{ padding: 'var(--spacing-4)' }}
                      >
                        <HStack hAlign="between" vAlign="center" gap={4}>
                          <VStack gap={1}>
                            <HStack gap={2} vAlign="center">
                              <Text type="body" weight="semibold" color="primary">{approval.title}</Text>
                              <Badge {...approvalStatusBadge(approval.status)} />
                              {(approval.revision ?? 1) > 1 && (
                                <Badge variant="neutral" label={`${approval.revision}차`} />
                              )}
                              {/* 반려 뒤 고쳐 올린 건이 목록에 있으면, 원본 쪽에도 그 사실을 남긴다 —
                                  안 그러면 반려 건만 보고 "그래서 어떻게 됐나"를 알 수 없다 */}
                              {revisedAwayIds.has(String(approval.id)) && (
                                <Text type="supporting" color="secondary">다시 올림</Text>
                              )}
                            </HStack>
                            <Text type="supporting" color="secondary">
                              {[approval.templateName, formatListDateTime(approval.createdAt)].filter(Boolean).join(' · ')}
                            </Text>
                            {/* 진행중이면 지금 누구 차례인지 — 결재선이 없는 옛 문서는 그리지 않는다 */}
                            <ApprovalTurnLine status={approval.status} approvalLine={approval.approvalLine} />
                          </VStack>
                          <Icon icon={FiChevronRight} color="tertiary" />
                        </HStack>
                      </ClickableRow>
                    </motion.div>
                  ))}
                </VStack>
              </Card>
            ) : (
              <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                <Card padding={10} height="100%">
                  <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <EmptyState
                      icon={<Icon icon={FiFileText} size="lg" />}
                      title={hasActiveFilter ? '조건에 맞는 결재 요청이 없습니다' : '결재 요청이 없습니다'}
                      description={hasActiveFilter
                        ? '기간이나 검색어를 바꿔 보세요'
                        : '새 기안 작성 버튼을 눌러 결재를 요청하세요'}
                      actions={hasActiveFilter ? (
                        <Button
                          label="필터 초기화"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSearchQuery('');
                            setDateFilter({ startDate: '', endDate: '' });
                            setCategoryFilter('');
                          }}
                        />
                      ) : undefined}
                    />
                  </div>
                </Card>
              </div>
            )}
          </>
        )}
      </div>

      {/* 문서형 작성 — 전체 화면 작업 공간 (양식을 고르면 작은 창 대신 이 화면이 열린다) */}
      {showNewApproval && isDocFlow && selectedDocSchema && (
        <DocWorkspace
          label={revisedFrom ? '반려 기안 고쳐 올리기' : editingDraftId ? '임시저장 이어쓰기' : '새 기안 작성'}
          dirty={docWorkspaceDirty}
          busy={isSavingDraft || isSubmitting}
          onClose={closeNewApprovalModal}
          panelLabel="기안 정보"
          left={
            <>
              <input
                className="carev-ws-title" aria-label="제목" placeholder="제목을 입력하세요 (필수)"
                value={approvalForm.title} maxLength={100}
                onChange={(e) => setApprovalForm((prev) => ({ ...prev, title: e.target.value }))}
              />
              <span className="carev-ws-chip">{selectedTemplateInfo?.name}</span>
              {inDocMode
                ? <ComposeModeToggle mode={composeMode} onChange={setComposeMode} disabled={isSavingDraft || isSubmitting} />
                : <Badge variant="orange" label="시험용" />}
            </>
          }
          right={
            <>
              <button type="button" className="carev-ws-btn" disabled={!approvalForm.templateId} onClick={() => setShowPreview(true)}>미리보기</button>
              <button
                type="button" className="carev-ws-btn"
                disabled={isSavingDraft || isSubmitting || !approvalForm.templateId || !approvalForm.title.trim()}
                onClick={handleSaveDraft}
              >{isSavingDraft ? '저장 중…' : '임시저장'}</button>
              <button
                type="button" className="carev-ws-btn is-primary"
                disabled={isSavingDraft || isSubmitting || !approvalForm.templateId || !approvalForm.title.trim() || approvalLine.length === 0}
                title={approvalLine.length === 0 ? '양식에 결재선이 지정돼 있지 않아요' : undefined}
                onClick={handleSubmitApproval}
              >{isSubmitting ? '제출 중…' : '제출'}</button>
            </>
          }
          panel={
            <>
              <div>
                <Text type="label" weight="medium" color="primary">양식</Text>
                <Text type="supporting" color="secondary">{selectedTemplateInfo?.name}</Text>
                <button
                  type="button" className="carev-ws-btn" style={{ marginTop: 6 }}
                  disabled={isSavingDraft || isSubmitting}
                  onClick={changeDocTemplate}
                >다른 양식 고르기</button>
              </div>
              {inDocMode && selectedTemplateInfo?.templateType === 'hybrid' && (
                <div>
                  <Text type="label" weight="medium" color="primary">첨부 파일</Text>
                  <VStack gap={2}>
                    {renderTemplateFileActions()}
                    {renderFileDropzone('작성한 양식 첨부')}
                  </VStack>
                </div>
              )}
              <div>
                <Text type="label" weight="medium" color="primary">결재선 (양식에 지정됨)</Text>
                {approvalLine.length === 0 ? (
                  <Text type="supporting" color="secondary">지정된 결재선이 없어요. 관리자에게 양식의 결재선을 요청해 주세요.</Text>
                ) : (
                  <VStack gap={1}>
                    {approvalLine.map((a, i) => (
                      <HStack key={`${a.approverType}:${a.approverId}`} gap={1} vAlign="center">
                        <MemberAvatar name={a.name} id={a.approverId} type={a.approverType} imageUrl={a.profileImageUrl} size={20} />
                        <Text type="supporting" color="secondary">{`${i + 1}. ${a.name}${a.position ? ` (${a.position})` : ''}`}</Text>
                      </HStack>
                    ))}
                  </VStack>
                )}
              </div>
              {(selectedTemplateInfo?.defaultViewers?.length ?? 0) > 0 && (
                <div>
                  <Text type="label" weight="medium" color="primary">열람 대상 (양식에 지정됨)</Text>
                  <Text type="supporting" color="secondary">
                    {selectedTemplateInfo!.defaultViewers!.map((v) => (v.viewerType === 'POSITION' ? `${v.viewerName} 직책 전원` : v.viewerName)).join(', ')}
                  </Text>
                </div>
              )}
            </>
          }
        >
          {revisedFrom && (
            <div className="carev-doc-notice" role="status" style={{ margin: '8px auto', maxWidth: 794 }}>
              <strong>반려된 기안을 고쳐 새로 올려요.</strong>{' '}
              {revisedFrom.rejectReason
                || revisedFrom.approvalLine?.find((step) => step.status === 'REJECTED')?.rejectReason
                || '반려 사유가 기록되지 않았어요. 결재자에게 확인해 주세요.'}
            </div>
          )}
          {docConflict && (
            <div className="carev-doc-notice" role="alert" style={{ margin: '8px auto', maxWidth: 794 }}>
              <strong>다른 곳에서 먼저 고쳤어요.</strong> 앱이나 다른 창에서 이 문서를 먼저 저장했어요. 지금 쓴 내용은 그대로 두었으니 복사해 둔 뒤, 문서를 다시 열어 주세요.
            </div>
          )}
          {imagesPending ? (
            <div className="carev-doc-notice" role="status" style={{ margin: '24px auto', maxWidth: 794 }}>올려 둔 사진을 문서로 옮기고 있어요…</div>
          ) : (
          <DocComposer
            key={`doc:${approvalForm.templateId}:${editingDraftId ?? 'new'}:${modeEpoch}`}
            html={currentDocHtml}
            templateHtml={selectedDocSchema.docHtml}
            orientation={selectedDocSchema.orientation}
            protectHeaders={selectedDocSchema.protectHeaders}
            target={docBackupTarget}
            onChange={(html) => setFormData(buildDocFormData(html))}
            workspace
          />
          )}
        </DocWorkspace>
      )}

      {/* 새 기안 작성 모달 */}
      <Dialog
        isOpen={showNewApproval && !(isDocFlow && !!selectedDocSchema)}
        onOpenChange={(open) => { if (!open) closeNewApprovalModal(); }}
        purpose="form"
        width={isWideModal ? 'min(1180px, 92vw)' : 460}
        maxHeight={isWideModal ? '92vh' : undefined}
      >
        <Layout
          header={
            <DialogHeader
              title={revisedFrom ? '반려 기안 고쳐 올리기' : editingDraftId ? '임시저장 이어쓰기' : '새 기안 작성'}
              onOpenChange={(open) => { if (!open) closeNewApprovalModal(); }}
            />
          }
          content={
            <LayoutContent>
              <VStack gap={4}>
                {/* 반려 건을 고쳐 쓰는 중이면 사유를 맨 위에 둔다 — 무엇을 고쳐야 하는지가
                    다른 화면에 있으면 고쳐 쓰라는 기능이 반쪽이 된다 */}
                {revisedFrom && (
                  <Banner
                    status="warning"
                    title="반려된 기안을 고쳐 새로 올립니다"
                    description={
                      revisedFrom.rejectReason
                        || revisedFrom.approvalLine?.find((step) => step.status === 'REJECTED')?.rejectReason
                        || '반려 사유가 기록되지 않았습니다. 결재자에게 확인해주세요.'
                    }
                  />
                )}
                <Text type="supporting" color="secondary">
                  {selectedTemplateInfo?.templateType === 'doc'
                    ? '문서형 양식을 작성하세요 (시험용)'
                    : selectedTemplateInfo?.templateType === 'form'
                    ? '온라인 양식을 작성하세요'
                    : selectedTemplateInfo?.templateType === 'hybrid'
                    ? '온라인 양식 작성 후 파일도 첨부하세요'
                    : '양식을 선택하고 작성한 파일을 첨부하세요'}
                </Text>

                {/* 이전 기안에서 불러오기 — 새 기안을 처음 열었을 때만(양식을 고르면 사라진다) */}
                {!editingDraftId && !revisedFrom && !approvalForm.templateId && reusableApprovals.length > 0 && (
                  <Selector
                    label="이전 기안에서 불러오기"
                    hasClear
                    placeholder="지난번에 올린 기안으로 시작 (선택)"
                    description="양식·제목·내용을 복사해 새 기안으로 씁니다. 첨부파일은 다시 올려 주세요."
                    value={null}
                    hasSearch={reusableApprovals.length > 8}
                    searchPlaceholder="기안 제목 검색"
                    options={reusableApprovals.map((a) => ({
                      value: String(a.id),
                      label: `${a.title || '(제목 없음)'} · ${a.templateName ?? ''} · ${(a.createdAt || '').slice(0, 10)}`,
                    }))}
                    onChange={(value) => { if (value) copyFromPrevious(String(value)); }}
                  />
                )}

                {/* 양식 선택 */}
                <Selector
                  label="양식 선택"
                  isRequired
                  placeholder="양식을 선택하세요"
                  value={approvalForm.templateId}
                  options={templateSelectorOptions}
                  hasSearch={templates.length > 8}
                  searchPlaceholder="양식 이름 검색"
                  onChange={(value) => {
                    setApprovalForm(prev => ({ ...prev, templateId: value, file: null }));
                    setFormData(null);
                    // 결재선은 양식에 정의된 기본 결재선을 그대로 따른다 (기안자가 고르지 않음).
                    // 양식에 없으면 빈 결재선(레거시 단일 승인) — 이전 양식 선택이 남지 않게 리셋.
                    const pickedForLine = templates.find(t => String(t.id) === value);
                    try {
                      // 기안자 본인이 기본 결재선에 들어 있으면 뺀다 (서버도 같은 규칙으로 뺀다)
                      setApprovalLine(parseDefaultApprovalLine<ApproverCandidate>(pickedForLine?.defaultApprovalLine, getApprovalRequesterId()));
                    } catch {
                      setApprovalLine([]);
                    }
                    // HWP 파일 양식을 고르면 웹 에디터를 바로 띄운다 (다운로드 없이 즉시 작성)
                    const picked = templates.find(t => String(t.id) === value);
                    if (picked && (picked.templateType === 'file' || !picked.templateType)
                        && picked.fileUrl && isHwpFile(picked.fileName)) {
                      setViewer({
                        fileUrl: picked.fileUrl,
                        fileName: picked.fileName,
                        authoring: true,
                      });
                    }
                  }}
                  description={selectedTemplateInfo?.description || '찾는 양식이 없으면 관리자에게 양식 등록(양식 관리 → 새 양식 등록·대량 양식 업로드)을 요청해 주세요.'}
                />

                {/* 폼 양식을 문서 모양으로도 쓸 수 있는 기관 — 폼 바로 옆에 전환 단추(시험용) */}
                {canDocMode && <ComposeModeToggle mode={composeMode} onChange={setComposeMode} disabled={isSavingDraft || isSubmitting} />}

                {/* 제목 */}
                <TextInput
                  label="제목"
                  isRequired
                  type="text"
                  value={approvalForm.title}
                  onChange={(value) => setApprovalForm(prev => ({ ...prev, title: value }))}
                  placeholder="예: 2026년 1월 휴가 신청"
                />

                {/* 결재선 — 양식에 정의된 기본 결재선을 따른다 (기안자가 임의 지정하지 않음) */}
                {/* 결재선 안내 — 공문형 입력(form·hybrid)은 문서의 결재란이 직접 보여주므로 파일 양식에서만 */}
                {approvalLine.length > 0
                  && (!selectedTemplateInfo || selectedTemplateInfo.templateType === 'file') && (
                  <VStack gap={1}>
                    <Text type="label" weight="medium" color="primary">결재선 (양식에 지정됨)</Text>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      {groupLine(approvalLine).map((group, groupIndex) => (
                        <React.Fragment key={group.members.map((a) => `${a.approverType}:${a.approverId}`).join('|')}>
                          {groupIndex > 0 && <Text type="supporting" color="secondary">→</Text>}
                          {group.members.map((a, offset) => (
                            <HStack key={`${a.approverType}:${a.approverId}`} gap={1} vAlign="center">
                              {offset > 0 && <Text type="supporting" color="secondary">+</Text>}
                              <MemberAvatar name={a.name} id={a.approverId} type={a.approverType} imageUrl={a.profileImageUrl} size={20} />
                              <Text type="supporting" color="secondary">
                                {`${offset === 0 ? `${groupIndex + 1}. ` : ''}${a.name}${a.position ? ` (${a.position})` : ''}${a.role === 'AGREE' ? ` · ${roleText('AGREE')}` : ''}`}
                              </Text>
                            </HStack>
                          ))}
                        </React.Fragment>
                      ))}
                    </HStack>
                  </VStack>
                )}

                {/* 관련 문서 — 함께 봐야 하는 이전 문서(선택) */}
                <VStack gap={1}>
                  <HStack gap={2} vAlign="center" hAlign="between">
                    <Text type="label" weight="medium" color="primary">관련 문서 (선택)</Text>
                    <Button label={composeLinks.length > 0 ? '관련 문서 고치기' : '관련 문서 연결'} variant="ghost" size="sm" onClick={() => setShowLinksDialog(true)} />
                  </HStack>
                  {composeLinks.length > 0 && (
                    <Text type="supporting" color="secondary">{composeLinks.map((link) => linkTitle(link)).join(' · ')}</Text>
                  )}
                </VStack>

                {/* 열람 대상 안내 — 양식에 지정된 대로 따라간다 (결재선과 같은 정책) */}
                {(selectedTemplateInfo?.defaultViewers?.length ?? 0) > 0 && (
                  <VStack gap={1}>
                    <Text type="label" weight="medium" color="primary">열람 대상 (양식에 지정됨)</Text>
                    <Text type="supporting" color="secondary">
                      {selectedTemplateInfo!.defaultViewers!
                        .map((viewer) => viewer.viewerType === 'POSITION'
                          ? `${viewer.viewerName} 직책 전원`
                          : viewer.viewerName)
                        .join(', ')}
                    </Text>
                    <Text type="supporting" color="secondary">
                      기관 관리자와 결재선에 포함된 사람은 별도 지정 없이도 볼 수 있습니다.
                    </Text>
                  </VStack>
                )}

                {/* templateType에 따른 분기 */}
                {(!selectedTemplateInfo || selectedTemplateInfo.templateType === 'file') && (
                  /* 파일 양식: 양식을 먼저 보고, 작성한 파일을 첨부한다 */
                  <VStack gap={2}>
                    {renderTemplateFileActions()}
                    {renderFileDropzone('작성한 양식 첨부')}
                  </VStack>
                )}

                {selectedTemplateInfo?.templateType === 'form' && selectedTemplateSchema && (
                  /* 온라인 양식: 실제 공문 모양 위에서 빈칸을 바로 입력 (자체 제출 버튼 포함) */
                  <FormRenderer
                    // 임시저장을 이어 열면 저장해둔 값으로 시작해야 한다. 이게 없으면 폼이
                    // 빈칸으로 마운트되고, 마운트 직후 onValuesChange(빈 값)가 부모의 복원값까지
                    // 덮어써서 다시 저장하는 순간 내용이 진짜로 지워진다(실제 제보).
                    // key는 다른 임시저장/양식을 열 때 이전 입력이 남지 않게 다시 마운트시킨다.
                    key={`form:${approvalForm.templateId}:${editingDraftId ?? 'new'}:${modeEpoch}`}
                    initialValues={formData ?? undefined}
                    schema={selectedTemplateSchema}
                    onSubmit={handleFormRendererSubmit}
                    // 입력한 값이 미리보기·임시저장에 그대로 담기게 한다 (제출 전에도)
                    onValuesChange={setFormData}
                    submitLabel={isSubmitting ? '제출 중...' : '제출'}
                    documentFrame={{
                      companyName,
                      title: approvalForm.title,
                      requesterName:
                        (typeof window !== 'undefined' && localStorage.getItem('userName')) || '기안자',
                      approvalLine,
                    }}
                  />
                )}

                {selectedTemplateInfo?.templateType === 'hybrid' && selectedTemplateSchema && (
                  /* 혼합 양식: 공문형 입력 + 파일 첨부 */
                  <VStack gap={4}>
                    <VStack gap={3}>
                      <FormRenderer
                        key={`hybrid:${approvalForm.templateId}:${editingDraftId ?? 'new'}:${modeEpoch}`}
                        initialValues={formData ?? undefined}
                        schema={selectedTemplateSchema}
                        onSubmit={(data) => setFormData(data)}
                        onValuesChange={setFormData}
                        submitLabel="양식 확인"
                        documentFrame={{
                          companyName,
                          title: approvalForm.title,
                          requesterName:
                            (typeof window !== 'undefined' && localStorage.getItem('userName')) || '기안자',
                          approvalLine,
                        }}
                      />
                    </VStack>
                    {formData && (
                      <Banner status="success" title="온라인 양식이 확인되었습니다." />
                    )}
                    <VStack gap={2}>
                      {renderTemplateFileActions()}
                      {renderFileDropzone('추가 파일 첨부')}
                    </VStack>
                  </VStack>
                )}

              </VStack>
            </LayoutContent>
          }
          footer={
            /* 하단 버튼 — form 타입은 FormRenderer 내부 버튼이 처리, file/hybrid/미선택은 여기서 */
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end">
                <Button
                  label="취소"
                  variant="ghost"
                  onClick={closeNewApprovalModal}
                />
                {/* 올리기 전에 완성된 공문 모양을 확인한다 — 결재선·서명란까지 실제와 같은 화면 */}
                <Button
                  label="미리보기"
                  variant="ghost"
                  icon={<Icon icon={FiEye} />}
                  isDisabled={!approvalForm.templateId}
                  onClick={() => setShowPreview(true)}
                />
                {/* 결재선·첨부가 아직 없어도 저장된다 — 중간까지 써두는 게 목적이다 */}
                <Button
                  label={isSavingDraft ? '저장 중...' : '임시저장'}
                  variant="secondary"
                  isLoading={isSavingDraft}
                  isDisabled={isSavingDraft || isSubmitting || !approvalForm.templateId || !approvalForm.title.trim()}
                  onClick={handleSaveDraft}
                />
                {selectedTemplateInfo?.templateType !== 'form' && (
                  <Button
                    label="제출"
                    variant="primary"
                    isLoading={isSubmitting}
                    isDisabled={
                      isSubmitting ||
                      !approvalForm.templateId ||
                      !approvalForm.title.trim() ||
                      approvalLine.length === 0 ||
                      ((!selectedTemplateInfo || selectedTemplateInfo.templateType === 'file') && !approvalForm.file) ||
                      (selectedTemplateInfo?.templateType === 'hybrid' && (!formData || !approvalForm.file))
                    }
                    onClick={handleSubmitApproval}
                  />
                )}
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      {/* 올리기 전 미리보기 — 제출된 기안과 같은 공문 뷰를 쓴다 (여기서 다르면 미리보기가 아니다) */}
      <Dialog
        isOpen={showPreview}
        onOpenChange={(open) => { if (!open) setShowPreview(false); }}
        purpose="info"
        width={880}
      >
        <Layout
          header={<DialogHeader title="미리보기" onOpenChange={(open) => { if (!open) setShowPreview(false); }} />}
          content={
            <LayoutContent>
              {(() => {
                const draft = previewApproval();
                if (!draft) return <Text type="body" color="secondary">양식을 먼저 선택해주세요.</Text>;
                return (
                  <VStack gap={3}>
                    {approvalLine.length === 0 && (
                      <Banner status="info" title="결재선을 아직 지정하지 않았습니다." description="결재란은 결재선을 정하면 채워집니다." />
                    )}
                    <div style={{ background: 'var(--color-background-muted)', padding: 'var(--spacing-4)', borderRadius: 'var(--radius-inner)', overflowX: 'auto' }}>
                      <OfficialDocument
                        approval={draft}
                        schema={selectedTemplateSchema ?? undefined}
                        companyName={companyName}
                      />
                    </div>
                  </VStack>
                );
              })()}
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end">
                <Button label="닫고 계속 작성" variant="primary" onClick={() => setShowPreview(false)} />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      {/* 결재 상세 모달 — 공문(표준 기안문) 뷰 */}
      <Dialog
        isOpen={!!selectedApproval}
        onOpenChange={(open) => { if (!open) setSelectedApproval(null); }}
        purpose="info"
        width={880}
      >
        {selectedApproval && (
          <Layout
            header={
              <DialogHeader
                title={selectedApproval.title}
                onOpenChange={(open) => { if (!open) setSelectedApproval(null); }}
              />
            }
            content={
              <LayoutContent>
                <VStack gap={4}>
                  {/* 상태 + 양식명 */}
                  <HStack gap={2} vAlign="center">
                    <Badge {...approvalStatusBadge(selectedApproval.status)} />
                    {(selectedApproval.revision ?? 1) > 1 && (
                      <Badge variant="neutral" label={`${selectedApproval.revision}차`} />
                    )}
                    <Text type="supporting" color="secondary">{selectedApproval.templateName}</Text>
                  </HStack>
                  {selectedApproval.revisedFromRejectReason && (
                    <Banner
                      status="info"
                      title={`${(selectedApproval.revision ?? 2) - 1}차가 반려되어 고쳐 올린 기안입니다`}
                      description={selectedApproval.revisedFromRejectReason}
                    />
                  )}

                  {/* 공문 본문 */}
                  <div style={{ background: 'var(--color-background-muted)', padding: 'var(--spacing-4)', borderRadius: 'var(--radius-inner)', overflowX: 'auto' }}>
                    <OfficialDocument
                      approval={selectedApproval}
                      schema={selectedApprovalSchema}
                      companyName={companyName}
                      onOpenAttachment={
                        selectedApproval.attachmentUrl
                          ? () => {
                              // 내가 올린 기안의 한글 첨부는 편집 모드로 열어 Ctrl+S/저장이 서버에 반영되게 한다
                              const editable = isHwpFile(selectedApproval.attachmentFileName);
                              setViewer({
                                fileUrl: selectedApproval.attachmentUrl!,
                                fileName: selectedApproval.attachmentFileName || '첨부파일',
                                ...(editable ? { authoring: true, approvalId: String(selectedApproval.id) } : {}),
                              });
                            }
                          : undefined
                      }
                    />
                  </div>

                  {/* 문서형: 반려 후 고쳐 올린 차수가 있으면 본문 차이를 보여 준다 */}
                  {isDocFormData(selectedApproval.formData) && (selectedApproval.revision ?? 1) > 1 && (
                    <DocRevisionCompare approvalId={selectedApproval.id} />
                  )}

                  {/* 첨부 다운로드/수정 보조 액션 */}
                  {selectedApproval.attachmentUrl && (
                    <HStack gap={2} vAlign="center" hAlign="end">
                      <Text type="supporting" color="secondary">
                        {selectedApproval.attachmentFileName || '첨부파일'} ({formatFileSize(selectedApproval.attachmentFileSize || 0)})
                      </Text>
                      {isHwpFile(selectedApproval.attachmentFileName) && (
                        <IconButton
                          label="첨부파일 웹에서 수정"
                          tooltip="웹에서 수정"
                          variant="ghost"
                          icon={<Icon icon={FiEdit3} />}
                          onClick={() => setViewer({
                            fileUrl: selectedApproval.attachmentUrl!,
                            fileName: selectedApproval.attachmentFileName || '첨부파일',
                            authoring: true,
                            approvalId: String(selectedApproval.id),
                          })}
                        />
                      )}
                      <IconButton
                        label="첨부파일 다운로드"
                        tooltip="다운로드"
                        variant="ghost"
                        icon={<Icon icon={FiDownload} />}
                        onClick={() => handleDownloadAttachment(selectedApproval.attachmentUrl!, selectedApproval.attachmentFileName || '첨부파일')}
                      />
                    </HStack>
                  )}

                  {/* 공람·관련 문서 — 쓰지 않는 문서에서는 아무것도 그리지 않는다 */}
                  <ApprovalFlowExtras approval={selectedApproval} schema={selectedApprovalSchema} companyName={companyName} isAdmin={false} />
                </VStack>
              </LayoutContent>
            }
            footer={
              <LayoutFooter hasDivider>
                <HStack gap={2} hAlign="end">
                  {selectedApproval.status === 'PENDING' && (
                    <Button
                      label="기안 취소"
                      variant="destructive"
                      onClick={() => handleCancelApproval(selectedApproval.id)}
                    />
                  )}
                  {selectedApproval.status === 'REJECTED' && (
                    <Button
                      label="수정해서 다시 올리기"
                      variant="secondary"
                      icon={<Icon icon={FiEdit3} size="sm" />}
                      onClick={() => reviseRejected(selectedApproval)}
                    />
                  )}
                  <Button
                    label="닫기"
                    variant="primary"
                    onClick={() => setSelectedApproval(null)}
                  />
                </HStack>
              </LayoutFooter>
            }
          />
        )}
      </Dialog>

      {/* 내 서명 관리 모달 */}
      <Dialog
        isOpen={showSignatureManager}
        onOpenChange={(open) => { if (!open) setShowSignatureManager(false); }}
        purpose="form"
        width={440}
      >
        <Layout
          header={
            <DialogHeader
              title="내 결재 서명"
              onOpenChange={(open) => { if (!open) setShowSignatureManager(false); }}
            />
          }
          content={
            <LayoutContent>
              <MySignatureCard
                onNotification={(message, type) =>
                  showAlert({ type: type === 'info' ? 'success' : type, title: '서명', message })
                }
              />
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end">
                <Button label="닫기" variant="secondary" onClick={() => setShowSignatureManager(false)} />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      {/* 문서 뷰어 / 웹 작성 모달 */}
      <AnimatePresence>
        {viewer && (
          <DocumentViewerModal
            fileUrl={viewer.fileUrl}
            fileName={viewer.fileName}
            onClose={() => setViewer(null)}
            onSave={viewer.authoring ? handleEditorSave : undefined}
            onAutoSave={viewer.authoring ? handleEditorAutoSave : undefined}
            saveLabel={viewer.approvalId ? '수정 완료 · 반영하기' : '작성 완료 · 첨부하기'}
          />
        )}
      </AnimatePresence>
    </>
  );
}
