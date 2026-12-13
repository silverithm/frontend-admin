'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { getApprovalTemplates, createApprovalTemplate, updateApprovalTemplate, toggleApprovalTemplateActive, deleteApprovalTemplate, getApproverCandidates, uploadFileToServer, reorderApprovalTemplates, getUserInfo, getApprovalSettings } from '@/lib/apiService';
import { ApprovalTemplate } from '@/types/approvalTemplate';
import { FormSchema } from '@/types/formSchema';
import { withRetiredFields, withoutRetiredFields } from '@/lib/retiredFields';
import DocumentViewerModal from '@/components/DocumentViewerModal';
import OfficialDocument from '@/components/approval/OfficialDocument';
import { buildSampleApproval } from '@/components/approval/templatePreview';
import { useBlankFormPrint } from '@/components/approval/useBlankFormPrint';
import BlankFormPrintButton from '@/components/approval/BlankFormPrintButton';
import { canPrintBlankForm } from '@/lib/blankForm';
import ViewerSelector from '@/components/approval/ViewerSelector';
import TemplateBulkUploadDialog from '@/components/approval/TemplateBulkUploadDialog';
import TemplateVersionHistory from '@/components/approval/TemplateVersionHistory';
import TemplatePreviewDialog from '@/components/approval/TemplatePreviewDialog';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { MoreMenu } from '@astryxdesign/core/MoreMenu';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import PageHeader from './PageHeader';
import { Icon } from '@astryxdesign/core/Icon';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Badge } from '@astryxdesign/core/Badge';
import { Loading } from '@/components/Loading';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Selector } from '@astryxdesign/core/Selector';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { Table, TableRow, TableCell, TableHeaderCell } from '@astryxdesign/core/Table';
import { useAlert } from './Alert';
import { useConfirm } from './ConfirmDialog';
import ApprovalRetentionSettings from './approval/ApprovalRetentionSettings';
import DocTemplateBuilder, { DocTemplateOptions, type DocTemplateDraft } from './approval/doc/DocTemplateBuilder';
import DocWorkspace from './approval/doc/DocWorkspace';
import DocViewer from './approval/doc/DocViewer';
import { parseDocSchema, serializeDocSchema } from '@/lib/approvalDoc/docModel';
import FormSchemaBuilder, { ExistingFormTemplateOption } from './approval/FormSchemaBuilder';
import ApprovalLineSelector from './approval/ApprovalLineSelector';
import type { ApprovalViewerEntry, ApproverCandidate } from '@/types/approval';
import { FiPlus, FiDownload, FiEdit2, FiEye, FiTrash2, FiUploadCloud, FiFileText, FiFolder, FiSearch, FiToggleLeft, FiToggleRight, FiPrinter, FiClock } from 'react-icons/fi';
import { IconChevronUp, IconChevronDown } from '@tabler/icons-react';
import {
  DEFAULT_APPROVAL_TEMPLATES,
  DEFAULT_TEMPLATE_CATEGORIES,
  UNCATEGORIZED_LABEL,
} from '@/lib/defaultApprovalTemplates';
import { formatListDateTime } from '@/lib/formatDate';

/** '+ 새 대분류 직접 입력' 셀렉터 항목의 내부 값 */
const NEW_CATEGORY_VALUE = '__new__';

/** 기본 결재선은 문자열(JSON)로 오기도 한다 — 미리보기 결재란에 그대로 보여주려고 푼다 */
function parseDefaultLine(value: unknown): ApproverCandidate[] | undefined {
  if (!value) return undefined;
  if (Array.isArray(value)) return value as ApproverCandidate[];
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as ApproverCandidate[]) : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/** 서버에 저장돼 있던 양식(고치기 전) — 문자열(JSON)로 온다. 못 읽으면 지운 항목을 남기지 않을 뿐이다 */
function parseSavedSchema(value: unknown): FormSchema | null {
  if (!value) return null;
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return parsed && Array.isArray((parsed as FormSchema).fields) ? (parsed as FormSchema) : null;
  } catch {
    return null;
  }
}

/**
 * canManage: 양식 생성·수정·삭제·순서변경 권한. 관리자는 로그인 타입, 직원은 APPROVAL_TEMPLATE 권한 보유 여부로 넘겨받는다.
 * canStampSeal: 빈 서식을 기관 직인까지 찍어 뽑을 수 있는지 — 관리자 로그인만. 직인이 미리 찍힌 빈 종이는
 *   무엇을 써넣어도 기관 문서처럼 보이므로 양식 관리 권한만으로는 주지 않는다.
 */
export default function ApprovalTemplateManager({
  canManage = true,
  canStampSeal = false,
}: {
  canManage?: boolean;
  canStampSeal?: boolean;
}) {
  const { showAlert, AlertContainer } = useAlert();
  const { confirm, ConfirmContainer } = useConfirm();
  const [templates, setTemplates] = useState<ApprovalTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  /** 대량 양식 업로드 (파일 하나 = 양식 하나) */
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ApprovalTemplate | null>(null);

  // 업로드 폼 상태
  const [uploadForm, setUploadForm] = useState({
    name: '',
    description: '',
    file: null as File | null,
  });
  // 대분류: 셀렉터 값('' = 미분류, NEW_CATEGORY_VALUE = 직접 입력) + 직접 입력 텍스트
  const [categoryValue, setCategoryValue] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  // 목록 상단 대분류 필터 ('' = 전체)
  const [categoryFilter, setCategoryFilter] = useState('');
  /**
   * 양식 이름 검색어. 양식은 회사가 직접 만드는 것이라 수십 개까지 늘어나는데
   * 대분류 버튼만으로는 그 안에서 하나를 집어낼 수 없었다. 목록을 통째로 들고
   * 있으므로(서버 재조회 없음) 화면에서 바로 거른다.
   */
  const [searchQuery, setSearchQuery] = useState('');
  // 대분류 관리(이름 변경) 다이얼로그
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [categoryRenames, setCategoryRenames] = useState<Record<string, string>>({});
  const [isRenamingCategories, setIsRenamingCategories] = useState(false);
  // 기본 양식 시딩 (자동 1회 + 수동 버튼)
  const [isSeeding, setIsSeeding] = useState(false);
  const didAutoSeedRef = useRef(false);
  /** 마지막 목록 조회가 성공했는지 — 실패로 빈 목록이 된 상태에서 시딩하면 중복이 생긴다 */
  const loadSucceededRef = useRef(false);
  const [templateType, setTemplateType] = useState<'file' | 'form' | 'hybrid' | 'doc'>('file');
  /** 문서형(시험용) — 회사 설정에서 운영자가 켠 곳에서만 만들기 버튼이 보인다 */
  const [docEnabled, setDocEnabled] = useState(false);
  const EMPTY_DOC: DocTemplateDraft = { docHtml: '', orientation: 'portrait', protectHeaders: true };
  const [docDraft, setDocDraft] = useState<DocTemplateDraft>(EMPTY_DOC);
  useEffect(() => {
    let alive = true;
    getApprovalSettings().then((st) => { if (alive) setDocEnabled(st.docEnabled); });
    return () => { alive = false; };
  }, []);
  const [formSchema, setFormSchema] = useState<FormSchema | undefined>(undefined);
  // 기본 결재선 — 이 양식으로 기안하면 자동으로 채워진다 (기안자가 수정 가능)
  const [defaultLine, setDefaultLine] = useState<ApproverCandidate[]>([]);
  /** 이 양식으로 기안한 문서를 볼 수 있는 직책·개인 (기안 시 문서로 복사된다) */
  const [defaultViewers, setDefaultViewers] = useState<ApprovalViewerEntry[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  /** 목록에서 바로 여는 미리보기 — 편집 화면에 들어가지 않고 모습만 확인한다 */
  const [previewTemplate, setPreviewTemplate] = useState<ApprovalTemplate | null>(null);
  /** 편집 창에서 여는 미리보기 — 저장 전 고치는 중인 모습 그대로(서식) 또는 올려 둔 파일 */
  const [editPreview, setEditPreview] = useState<'form' | 'file' | null>(null);
  // 버전 기록(2026-11-16) — 저장할 때마다 남은 양식 모습을 골라 보고 되돌린다
  const [historyTemplate, setHistoryTemplate] = useState<ApprovalTemplate | null>(null);
  /** 공문 머리의 기관명 — 미리보기에도 실제와 같게 넣는다 */
  const [companyName, setCompanyName] = useState('');
  // 양식 순서 조정(위/아래 이동)
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  /** 기관 직인 — 등록돼 있고 찍을 수 있는 사람(관리자)일 때만 '직인 찍어 인쇄'를 고를 수 있다 */
  const [sealUrl, setSealUrl] = useState<string | null>(null);

  const { printBlankForm, printElement: blankFormPrintElement } = useBlankFormPrint(companyName);
  /** 손으로 채울 빈 서식 — 결재란은 이 양식의 기본 결재선 칸 수 */
  const handlePrintBlankForm = (template: ApprovalTemplate, withSeal = false) => {
    printBlankForm(template, parseDefaultLine(template.defaultApprovalLine)?.length ?? 0, {
      sealUrl: withSeal ? sealUrl : null,
    });
  };

  // 직인은 기관 프로필에 등록한 것 — 못 받아 오면 지금처럼 직인 없이만 찍는다
  useEffect(() => {
    if (!canStampSeal) return;
    let cancelled = false;
    getUserInfo()
      .then((info) => {
        if (!cancelled) setSealUrl(info?.companySealUrl || null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canStampSeal]);

  // 템플릿 로드
  useEffect(() => {
    setCompanyName(localStorage.getItem('companyName') || localStorage.getItem('organizationName') || '');
  }, []);

  useEffect(() => {
    loadTemplates();
  }, []);

  /** 목록 조회. 실패하면 null — '양식 0개'와 구분해야 자동 시딩이 오작동하지 않는다 */
  const loadTemplates = async (): Promise<ApprovalTemplate[] | null> => {
    setIsLoading(true);
    try {
      const response = await getApprovalTemplates();
      const list: ApprovalTemplate[] = response.templates || [];
      setTemplates(list);
      loadSucceededRef.current = true;
      return list;
    } catch (error) {
      console.error('템플릿 로드 실패:', error);
      loadSucceededRef.current = false;
      showAlert({
        type: 'error',
        title: '로드 실패',
        message: '양식 템플릿을 불러오는데 실패했습니다.',
      });
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * 기본 제공 양식을 등록한다. 이름이 같은 양식은 건너뛰므로 여러 번 눌러도 중복되지 않는다.
   * @returns 새로 추가된 양식 수
   */
  const seedDefaultTemplates = async (existing: ApprovalTemplate[]): Promise<number> => {
    const existingNames = new Set(existing.map((t) => t.name.trim()));
    const missing = DEFAULT_APPROVAL_TEMPLATES.filter((def) => !existingNames.has(def.name));
    if (missing.length === 0) return 0;

    // 결재선이 비면 기안 제출 자체가 막힌다 — 기관 관리자를 기본 결재자로 넣어
    // 시딩 직후 바로 기안할 수 있게 한다 (관리자가 나중에 양식별로 바꿀 수 있음)
    let seedLine: ApproverCandidate[] = [];
    try {
      const response = await getApproverCandidates();
      const candidates: ApproverCandidate[] = Array.isArray(response?.candidates) ? response.candidates : [];
      const admin = candidates.find((c) => c.approverType === 'ADMIN') || candidates[0];
      if (admin) seedLine = [admin];
    } catch (error) {
      console.error('기본 결재선 지정용 결재자 조회 실패:', error);
    }

    // 순차 등록 — 동시에 쏘면 백엔드 쪽 정렬(createdAt)이 뒤섞이고 실패 원인 파악이 어렵다
    let added = 0;
    for (const def of missing) {
      try {
        await createApprovalTemplate({
          name: def.name,
          description: def.description,
          category: def.category,
          templateType: 'form',
          formSchema: JSON.stringify(def.schema),
          defaultApprovalLine: seedLine.length > 0 ? JSON.stringify(seedLine) : undefined,
        });
        added += 1;
      } catch (error) {
        console.error(`기본 양식 등록 실패: ${def.name}`, error);
      }
    }
    return added;
  };

  // 양식이 하나도 없는 신규 기관이면 기본 양식을 자동으로 넣어준다 (세션당 1회만 시도)
  useEffect(() => {
    if (!canManage || isLoading || didAutoSeedRef.current) return;
    // 조회 자체가 실패했으면 '양식 없음'이라고 단정할 수 없다 — 시딩하지 않는다
    if (!loadSucceededRef.current) return;
    if (templates.length > 0) {
      didAutoSeedRef.current = true;
      return;
    }
    didAutoSeedRef.current = true;
    (async () => {
      setIsSeeding(true);
      try {
        const added = await seedDefaultTemplates([]);
        if (added > 0) {
          await loadTemplates();
          showAlert({
            type: 'success',
            title: '기본 양식 준비 완료',
            message: `바로 사용할 수 있는 기본 결재 양식 ${added}종을 등록했습니다. 필요에 맞게 수정하거나 삭제할 수 있어요.`,
          });
        }
      } finally {
        setIsSeeding(false);
      }
    })();
    // templates/isLoading이 바뀔 때만 판단하면 충분하다 (ref로 1회 보장)
  }, [canManage, isLoading, templates.length]);

  // 수동 "기본 양식 불러오기"
  const handleSeedDefaults = async () => {
    setIsSeeding(true);
    try {
      const added = await seedDefaultTemplates(templates);
      if (added > 0) {
        await loadTemplates();
        showAlert({ type: 'success', title: '불러오기 완료', message: `기본 양식 ${added}종을 추가했습니다.` });
      } else {
        showAlert({ type: 'info', title: '추가할 양식 없음', message: '기본 양식이 이미 모두 등록되어 있습니다.' });
      }
    } finally {
      setIsSeeding(false);
    }
  };

  /** 현재 등록된 양식에서 실제로 쓰이는 대분류 + 기본 대분류를 합친 목록 */
  const knownCategories = useMemo(() => {
    const used = templates.map((t) => (t.category || '').trim()).filter(Boolean);
    return Array.from(new Set([...DEFAULT_TEMPLATE_CATEGORIES, ...used]));
  }, [templates]);

  /** 목록에 실제로 존재하는 대분류만 (필터·이름변경 대상) */
  const usedCategories = useMemo(
    () => Array.from(new Set(templates.map((t) => (t.category || '').trim()).filter(Boolean))),
    [templates],
  );

  const hasUncategorized = useMemo(
    () => templates.some((t) => !(t.category || '').trim()),
    [templates],
  );

  const filteredTemplates = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    const byCategory = !categoryFilter
      ? templates
      : categoryFilter === UNCATEGORIZED_LABEL
        ? templates.filter((t) => !(t.category || '').trim())
        : templates.filter((t) => (t.category || '').trim() === categoryFilter);
    if (!keyword) return byCategory;
    return byCategory.filter((t) =>
      [t.name, t.category, t.fileName].some((field) => (field || '').toLowerCase().includes(keyword)),
    );
  }, [templates, categoryFilter, searchQuery]);

  /** 폼 빌더의 "기존 양식에서 불러오기"에 넘길 목록 — 온라인 폼(formSchema 보유)만 대상 */
  // 서버는 formSchema를 JSON 문자열로 준다 — 형만 FormSchema로 속이면 고른 순간 fields가 없어
  // 화면 전체가 죽었다(캡처로 확인). 양식 수정 화면과 같이 문자열이면 풀고, 풀 수 없거나 필드
  // 배열이 없는 양식은 목록에서 뺀다.
  const existingFormTemplateOptions: ExistingFormTemplateOption[] = useMemo(
    () =>
      templates
        .filter((t) => (t.templateType === 'form' || t.templateType === 'hybrid') && !!t.formSchema)
        .flatMap((t) => {
          let schema: FormSchema | null = null;
          try {
            const raw = typeof t.formSchema === 'string' ? JSON.parse(t.formSchema) : t.formSchema;
            if (raw && Array.isArray((raw as FormSchema).fields)) schema = raw as FormSchema;
          } catch {
            schema = null;
          }
          if (!schema) return [];
          return [{
            id: t.id,
            name: t.name,
            description: t.description,
            category: t.category,
            formSchema: schema,
            isActive: t.isActive,
          }];
        }),
    [templates],
  );

  /**
   * 순서 조정은 전체 목록 기준으로만 허용한다 — 대분류로 걸러진 상태에서 바꾸면
   * 화면에 안 보이는 나머지 양식들과 순서가 뒤섞인다(sortOrder는 회사 전체 공유값).
   */
  const canReorder = canManage && categoryFilter === '' && !searchQuery.trim();

  /** 대분류 이름 일괄 변경 — 그 분류의 모든 양식 category를 새 이름으로 바꾼다 */
  const handleRenameCategories = async () => {
    const changes = Object.entries(categoryRenames)
      .map(([from, to]) => [from, to.trim()] as const)
      .filter(([from, to]) => to && to !== from);
    if (changes.length === 0) {
      setShowCategoryManager(false);
      return;
    }

    setIsRenamingCategories(true);
    try {
      for (const [from, to] of changes) {
        const targets = templates.filter((t) => (t.category || '').trim() === from);
        for (const target of targets) {
          await updateApprovalTemplate(String(target.id), {
            name: target.name,
            description: target.description,
            category: to,
            templateType: target.templateType,
            fileUrl: target.fileUrl || undefined,
            fileName: target.fileName || undefined,
            fileSize: target.fileSize || undefined,
            formSchema: typeof target.formSchema === 'string'
              ? target.formSchema
              : target.formSchema ? JSON.stringify(target.formSchema) : undefined,
            defaultApprovalLine: target.defaultApprovalLine || undefined,
          });
        }
        // 필터가 옛 이름을 가리키고 있으면 새 이름으로 따라가게 한다
        setCategoryFilter((current) => (current === from ? to : current));
      }
      await loadTemplates();
      setShowCategoryManager(false);
      setCategoryRenames({});
      showAlert({ type: 'success', title: '변경 완료', message: '대분류 이름을 변경했습니다.' });
    } catch (error) {
      console.error('대분류 이름 변경 실패:', error);
      showAlert({ type: 'error', title: '변경 실패', message: '대분류 이름 변경에 실패했습니다.' });
    } finally {
      setIsRenamingCategories(false);
    }
  };

  // 파일 선택 핸들러
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadForm(prev => ({ ...prev, file }));
    }
  };

  // 파일 크기 포맷 — 온라인 폼 양식은 크기가 없으므로 빈 문자열로 둔다
  const formatFileSize = (bytes?: number | null) => {
    if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '';
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  // 표 안 파일명 줄임 — 확장자를 지우지 않고 가운데만 줄인다("휴가신청서.h"처럼
  // 확장자 중간에서 잘리던 문제). 전체 이름은 버튼 tooltip으로 여전히 볼 수 있다.
  const truncateFileName = (name: string, max = 12) => {
    if (name.length <= max) return name;
    const dotIndex = name.lastIndexOf('.');
    const ext = dotIndex > 0 ? name.slice(dotIndex) : '';
    const base = dotIndex > 0 ? name.slice(0, dotIndex) : name;
    const keep = Math.max(max - ext.length - 1, 4);
    return `${base.slice(0, keep)}…${ext}`;
  };

  // 양식 업로드
  const handleUpload = async () => {
    if (!uploadForm.name.trim()) {
      showAlert({ type: 'error', title: '입력 오류', message: '양식명을 입력해주세요.' });
      return;
    }
    if (templateType === 'doc' && !(/<(table|img)\b/i.test(docDraft.docHtml) || docDraft.docHtml.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim())) {
      showAlert({ type: 'error', title: '입력 오류', message: '문서 본문이 비어 있어요. 예시를 고르거나 내용을 써 주세요.' });
      return;
    }
    // 파일 필수 체크: file/hybrid 타입이고 신규 등록이면서 파일 없을 때
    if (templateType !== 'form' && templateType !== 'doc' && !uploadForm.file && !editingTemplate) {
      showAlert({ type: 'error', title: '입력 오류', message: '파일을 선택해주세요.' });
      return;
    }

    setIsUploading(true);
    try {
      let fileUrl = editingTemplate?.fileUrl || '';
      let fileName = editingTemplate?.fileName || '';
      let fileSize = editingTemplate?.fileSize || 0;

      // 새 파일이 있으면 서버에 업로드
      if (uploadForm.file) {
        const uploadResult = await uploadFileToServer(uploadForm.file, { category: 'templates' });
        if (uploadResult) {
          fileUrl = uploadResult.filePath;
          fileName = uploadResult.fileName;
          fileSize = uploadResult.fileSize;
        }
      }

      // 직접 입력을 골랐으면 입력값을, 아니면 선택값을 그대로 쓴다 (빈 값이면 미분류)
      const category = (categoryValue === NEW_CATEGORY_VALUE ? customCategory : categoryValue).trim();

      if (editingTemplate) {
        // 수정
        await updateApprovalTemplate(String(editingTemplate.id), {
          name: uploadForm.name,
          description: uploadForm.description,
          category,
          fileUrl: templateType !== 'form' && templateType !== 'doc' ? fileUrl : undefined,
          fileName: templateType !== 'form' && templateType !== 'doc' ? fileName : undefined,
          fileSize: templateType !== 'form' && templateType !== 'doc' ? fileSize : undefined,
          templateType,
          // 지운 항목의 이름을 남긴다 — 지난 문서에 그 항목으로 쓴 내용을 이 이름으로 보여 준다
          formSchema: templateType === 'doc'
            ? serializeDocSchema(docDraft)
            : formSchema ? JSON.stringify(withRetiredFields(formSchema, parseSavedSchema(editingTemplate.formSchema))) : undefined,
          defaultApprovalLine: defaultLine.length > 0 ? JSON.stringify(defaultLine) : undefined,
          defaultViewers,
        });
        showAlert({ type: 'success', title: '수정 완료', message: '양식이 수정되었습니다.' });
      } else {
        // 생성
        await createApprovalTemplate({
          name: uploadForm.name,
          description: uploadForm.description,
          category,
          fileUrl: templateType !== 'form' && templateType !== 'doc' ? fileUrl : undefined,
          fileName: templateType !== 'form' && templateType !== 'doc' ? fileName : undefined,
          fileSize: templateType !== 'form' && templateType !== 'doc' ? fileSize : undefined,
          templateType,
          formSchema: templateType === 'doc'
            ? serializeDocSchema(docDraft)
            : formSchema ? JSON.stringify(withoutRetiredFields(formSchema)) : undefined,
          defaultApprovalLine: defaultLine.length > 0 ? JSON.stringify(defaultLine) : undefined,
          defaultViewers,
        });
        showAlert({ type: 'success', title: '등록 완료', message: '양식이 등록되었습니다.' });
      }

      setShowUploadModal(false);
      setEditingTemplate(null);
      setUploadForm({ name: '', description: '', file: null });
      setCategoryValue('');
      setCustomCategory('');
      setTemplateType('file');
      setFormSchema(undefined);
      setDocDraft(EMPTY_DOC);
      setDefaultLine([]);
      loadTemplates();
    } catch (error) {
      console.error('양식 저장 실패:', error);
      // 파일 업로드 단계에서 걸리면 원인(용량/확장자/권한)이 메시지에 들어 있어 그대로 보여준다
      const detail = error instanceof Error ? error.message : '';
      showAlert({
        type: 'error',
        title: '저장 실패',
        message: detail || '양식 저장에 실패했습니다.',
      });
    } finally {
      setIsUploading(false);
    }
  };

  // 활성화/비활성화 토글
  const handleToggleActive = async (id: string | number) => {
    const target = templates.find((t) => String(t.id) === String(id));

    // 비활성화하면 직원 신청 화면(웹·앱)의 양식 목록에서 조용히 사라지므로 먼저 알려준다
    if (target?.isActive) {
      const confirmed = await confirm({
        title: '양식 비활성화',
        message: `'${target.name}' 양식을 비활성화하면 직원들의 결재 신청 화면(웹·앱)에서 이 양식이 보이지 않게 됩니다.\n이미 제출된 문서는 그대로 유지되며, 언제든 다시 활성화할 수 있습니다.`,
        confirmText: '비활성화',
        type: 'warning',
      });
      if (!confirmed) return;
    }

    try {
      await toggleApprovalTemplateActive(String(id));
      loadTemplates();
      showAlert({ type: 'success', title: '상태 변경', message: '양식 상태가 변경되었습니다.' });
    } catch (error) {
      console.error('상태 변경 실패:', error);
      showAlert({ type: 'error', title: '변경 실패', message: '양식 상태 변경에 실패했습니다.' });
    }
  };

  // 템플릿 삭제
  const handleDelete = async (id: string | number, name: string) => {
    const confirmed = await confirm({
      title: '양식 삭제',
      message: `"${name}" 양식을 삭제하시겠습니까?\n관련된 결재 요청도 모두 함께 삭제됩니다.\n이 작업은 되돌릴 수 없습니다.`,
      confirmText: '삭제',
      cancelText: '취소',
      type: 'danger',
    });
    if (!confirmed) return;

    try {
      await deleteApprovalTemplate(String(id));
      loadTemplates();
      showAlert({ type: 'success', title: '삭제 완료', message: '양식이 삭제되었습니다.' });
    } catch (error: unknown) {
      console.error('삭제 실패:', error);
      let errorMessage = '양식 삭제에 실패했습니다.';
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      showAlert({ type: 'error', title: '삭제 실패', message: errorMessage });
    }
  };

  /**
   * 새 순서를 저장한다. 화면은 먼저 바꾸고(낙관적 업데이트), 저장이 실패하면 원래 순서로 되돌린다.
   * 순서는 전체 양식 기준으로만 관리하므로(백엔드 sortOrder가 회사 전체를 공유),
   * 대분류 필터가 걸려 일부만 보이는 상태에서는 순서를 바꾸지 않는다(canReorder로 막음).
   */
  const persistOrder = async (newOrder: ApprovalTemplate[]) => {
    const previous = templates;
    setTemplates(newOrder);
    setIsSavingOrder(true);
    try {
      await reorderApprovalTemplates(newOrder.map((t) => t.id));
    } catch (error) {
      console.error('양식 순서 저장 실패:', error);
      setTemplates(previous);
      showAlert({ type: 'error', title: '순서 변경 실패', message: '양식 순서를 저장하지 못했습니다. 다시 시도해주세요.' });
    } finally {
      setIsSavingOrder(false);
    }
  };

  // 위/아래 이동 버튼 — 드래그가 어려운 터치·모바일 환경을 위한 접근성 대안
  const moveTemplate = (id: string | number, direction: 'up' | 'down') => {
    const index = templates.findIndex((t) => String(t.id) === String(id));
    if (index < 0) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= templates.length) return;
    const next = [...templates];
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    persistOrder(next);
  };

  // 편집 모달 열기
  const openEditModal = (template: ApprovalTemplate) => {
    setEditingTemplate(template);
    setUploadForm({
      name: template.name,
      description: template.description,
      file: null,
    });
    // 기존 대분류가 기본 목록에 없는 이름이면 '직접 입력'으로 열어 그대로 보이게 한다
    const existingCategory = (template.category || '').trim();
    if (!existingCategory) {
      setCategoryValue('');
      setCustomCategory('');
    } else if (knownCategories.includes(existingCategory)) {
      setCategoryValue(existingCategory);
      setCustomCategory('');
    } else {
      setCategoryValue(NEW_CATEGORY_VALUE);
      setCustomCategory(existingCategory);
    }
    setTemplateType(template.templateType || 'file');
    const docSchema = template.templateType === 'doc' ? parseDocSchema(template.formSchema) : null;
    if (docSchema) setDocDraft({ docHtml: docSchema.docHtml, orientation: docSchema.orientation, protectHeaders: docSchema.protectHeaders });
    const schema = template.templateType === 'doc' ? undefined : template.formSchema
      ? (typeof template.formSchema === 'string' ? JSON.parse(template.formSchema) : template.formSchema)
      : undefined;
    setFormSchema(schema);
    try {
      const line = template.defaultApprovalLine ? JSON.parse(template.defaultApprovalLine) : [];
      setDefaultLine(Array.isArray(line) ? line : []);
    } catch {
      setDefaultLine([]);
    }
    setDefaultViewers(
      (template.defaultViewers ?? []).map((viewer) => ({
        viewerType: viewer.viewerType,
        refId: viewer.refId,
      })),
    );
    setShowUploadModal(true);
  };

  // 모달 닫기
  const closeModal = () => {
    setShowUploadModal(false);
    setEditPreview(null);
    setEditingTemplate(null);
    setUploadForm({ name: '', description: '', file: null });
    setCategoryValue('');
    setCustomCategory('');
    setTemplateType('file');
    setFormSchema(undefined);
    setDocDraft(EMPTY_DOC);
    setDefaultLine([]);
    setDefaultViewers([]);
  };

  // 파일 다운로드
  const handleDownload = async (template: ApprovalTemplate) => {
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
    } catch (error) {
      console.error('파일 다운로드 실패:', error);
      showAlert({ type: 'error', title: '다운로드 실패', message: '파일 다운로드에 실패했습니다.' });
    }
  };

  const isUploadDisabled = isUploading || !uploadForm.name.trim() || (templateType !== 'form' && templateType !== 'doc' && !uploadForm.file && !editingTemplate);

  const uploadContent = (
            <LayoutContent>
              <VStack gap={4}>
                {/* 양식 유형 선택 */}
                {templateType !== 'doc' && <VStack gap={2}>
                  <Text type="label">양식 유형</Text>
                  <SegmentedControl
                    value={templateType}
                    onChange={(value) => setTemplateType(value as 'file' | 'form' | 'hybrid')}
                    label="양식 유형"
                    layout="fill"
                  >
                    <SegmentedControlItem value="file" label="파일" />
                    <SegmentedControlItem value="form" label="온라인 폼" />
                    <SegmentedControlItem value="hybrid" label="혼합" />
                  </SegmentedControl>
                </VStack>}

                {/* 양식명 (문서형은 위쪽 바에서 쓴다) */}
                {templateType !== 'doc' && <TextInput
                  label="양식명"
                  isRequired
                  value={uploadForm.name}
                  onChange={(value) => setUploadForm(prev => ({ ...prev, name: value }))}
                  placeholder="양식명을 입력하세요"
                />}

                {/* 설명 */}
                <TextInput
                  label="설명"
                  value={uploadForm.description}
                  onChange={(value) => setUploadForm(prev => ({ ...prev, description: value }))}
                  placeholder="양식 설명을 입력하세요"
                />

                {/* 기안 대분류 — 결재 내역·양식 목록에서 이 분류로 묶어 볼 수 있다 */}
                <VStack gap={2}>
                  <Selector
                    label="기안 대분류"
                    placeholder="대분류를 선택하세요 (선택 안 하면 미분류)"
                    value={categoryValue}
                    options={[
                      ...knownCategories.map((category) => ({ value: category, label: category })),
                      { value: NEW_CATEGORY_VALUE, label: '+ 새 대분류 직접 입력' },
                    ]}
                    hasClear
                    onChange={(value) => {
                      setCategoryValue(value || '');
                      if (value !== NEW_CATEGORY_VALUE) setCustomCategory('');
                    }}
                  />
                  {categoryValue === NEW_CATEGORY_VALUE && (
                    <TextInput
                      label="새 대분류 이름"
                      value={customCategory}
                      onChange={setCustomCategory}
                      placeholder="예: 회계, 시설, 안전"
                    />
                  )}
                  <Text type="supporting" color="secondary">
                    공문 · 교육 · 인사처럼 기안의 종류를 묶는 이름입니다. 결재 신청과 결재 내역에서 이 분류로 골라 볼 수 있어요.
                  </Text>
                </VStack>

                {/* 기본 결재선 — 이 양식으로 기안하면 자동으로 채워진다 */}
                <VStack gap={1}>
                  <ApprovalLineSelector value={defaultLine} onChange={setDefaultLine} />
                  <Text type="supporting" color="secondary">
                    기본 결재선을 정해두면 이 양식으로 기안할 때 자동으로 채워집니다. 기안자가 문서마다 수정할 수 있어요.
                  </Text>
                </VStack>

                {/* 열람 대상 — 이 양식으로 기안한 문서를 볼 수 있는 사람 */}
                <ViewerSelector
                  value={defaultViewers}
                  onChange={setDefaultViewers}
                  description="이 양식으로 기안한 문서를 볼 수 있는 직책·직원입니다. 기안자가 문서마다 조정할 수 있어요."
                />

                {/* 온라인 폼 빌더 */}
                {(templateType === 'form' || templateType === 'hybrid') && (
                  <VStack gap={2}>
                    <Text type="label">온라인 폼 구성</Text>
                    <FormSchemaBuilder
                      initialSchema={formSchema}
                      onSchemaChange={(schema) => setFormSchema(schema)}
                      templateName={uploadForm.name}
                      defaultApprovalLine={defaultLine}
                      existingTemplates={existingFormTemplateOptions}
                      excludeTemplateId={editingTemplate?.id}
                    />
                  </VStack>
                )}

                {/* 파일 업로드 */}
                {templateType !== 'form' && templateType !== 'doc' && (
                  <VStack gap={2}>
                    <Text type="label">
                      {templateType === 'file' ? '양식 파일 *' : '양식 파일 (선택)'}
                    </Text>
                    <input
                      ref={fileInputRef}
                      type="file"
                      onChange={handleFileSelect}
                      accept=".hwp,.hwpx,.doc,.docx,.pdf,.xls,.xlsx"
                      style={{ display: 'none' }}
                    />
                    <div
                      className="carev-upload-dropzone"
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        width: '100%',
                        padding: 'var(--spacing-6)',
                        border: '2px dashed var(--color-border, var(--color-border))',
                        borderRadius: 'var(--radius-inner)',
                        textAlign: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      {uploadForm.file ? (
                        <HStack gap={3} hAlign="center" vAlign="center">
                          <Icon icon={FiFileText} size="lg" color="accent" />
                          <VStack gap={0.5}>
                            <Text weight="semibold">{uploadForm.file.name}</Text>
                            <Text type="supporting">{formatFileSize(uploadForm.file.size)}</Text>
                          </VStack>
                        </HStack>
                      ) : (
                        <VStack gap={1} hAlign="center">
                          <FiUploadCloud size={32} style={{ color: 'var(--color-icon-disabled)' }} />
                          <Text color="secondary">클릭하여 파일 선택</Text>
                          <Text type="supporting">지원 형식: .hwp, .docx, .pdf, .xlsx</Text>
                        </VStack>
                      )}
                    </div>
                    {editingTemplate && !uploadForm.file && editingTemplate.fileName && (
                      <Text type="supporting">현재 파일: {editingTemplate.fileName}</Text>
                    )}
                  </VStack>
                )}
              </VStack>
            </LayoutContent>
  );

  return (
    <>
      <AlertContainer />
      {blankFormPrintElement}
      <TemplateBulkUploadDialog
        isOpen={showBulkUpload}
        onClose={() => setShowBulkUpload(false)}
        onUploaded={loadTemplates}
        knownCategories={knownCategories}
      />
      <ConfirmContainer />
      <VStack gap={6}>
        {/* 헤더 */}
        <PageHeader
          title="양식 관리"
          description="전자결재 양식 파일을 관리합니다"
          actions={
            canManage ? (
              <HStack gap={2}>
                <Button
                  label="기본 양식 불러오기"
                  variant="secondary"
                  icon={<Icon icon={FiDownload} size="sm" />}
                  isLoading={isSeeding}
                  onClick={handleSeedDefaults}
                />
                <Button
                  label="대량 양식 업로드"
                  variant="secondary"
                  icon={<Icon icon={FiUploadCloud} size="sm" />}
                  onClick={() => setShowBulkUpload(true)}
                />
                {/* 문서형 양식(시험용) — 운영자가 회사에 켠 곳에서만 보인다. 기존 '새 양식 등록'은 그대로 */}
                {docEnabled && (
                  <HStack gap={1} vAlign="center">
                    <Button
                      label="문서형 양식 만들기"
                      variant="secondary"
                      icon={<Icon icon={FiFileText} size="sm" />}
                      onClick={() => { setTemplateType('doc'); setShowUploadModal(true); }}
                    />
                    <Badge variant="orange" label="시험용" />
                  </HStack>
                )}
                <Button
                  label="새 양식 등록"
                  variant="primary"
                  icon={<Icon icon={FiPlus} size="sm" />}
                  onClick={() => setShowUploadModal(true)}
                />
              </HStack>
            ) : undefined
          }
        />

        {canStampSeal && <ApprovalRetentionSettings />}

        {/* 양식 검색 — 결재 관리에는 검색이 있는데 여기만 없어서, 양식이 늘어나면
            대분류로 좁힌 뒤 눈으로 훑는 수밖에 없었다 */}
        {!isLoading && templates.length > 5 && (
          <TextInput
            label="양식 검색"
            isLabelHidden width="100%"
            startIcon={FiSearch}
            hasClear
            value={searchQuery}
            onChange={(value) => setSearchQuery(value)}
            placeholder="양식 이름, 대분류, 파일명 검색"
          />
        )}

        {/* 대분류 필터 — 등록된 대분류가 있을 때만 노출 */}
        {!isLoading && (usedCategories.length > 0 || hasUncategorized) && (
          <HStack gap={2} vAlign="center" wrap="wrap">
            <div style={{ maxWidth: '100%', overflowX: 'auto' }}>
              <SegmentedControl
                value={categoryFilter === '' ? '__all__' : categoryFilter}
                onChange={(v) => setCategoryFilter(v === '__all__' ? '' : v)}
                label="양식 대분류 필터"
              >
                <SegmentedControlItem value="__all__" label={`전체 (${templates.length})`} />
                {usedCategories.map((category) => (
                  <SegmentedControlItem
                    key={category}
                    value={category}
                    label={`${category} (${templates.filter((t) => (t.category || '').trim() === category).length})`}
                  />
                ))}
                {hasUncategorized && (
                  <SegmentedControlItem
                    value={UNCATEGORIZED_LABEL}
                    label={`${UNCATEGORIZED_LABEL} (${templates.filter((t) => !(t.category || '').trim()).length})`}
                  />
                )}
              </SegmentedControl>
            </div>
            {canManage && usedCategories.length > 0 && (
              <Button
                label="대분류 이름 변경"
                variant="ghost"
                size="sm"
                icon={<Icon icon={FiEdit2} size="sm" />}
                onClick={() => {
                  setCategoryRenames(Object.fromEntries(usedCategories.map((c) => [c, c])));
                  setShowCategoryManager(true);
                }}
              />
            )}
          </HStack>
        )}

        {canManage && !isLoading && templates.length > 1 && !canReorder && (
          <Text type="supporting" color="secondary">
            순서 조정은 ‘전체’ 보기에서만 할 수 있습니다. 대분류 필터를 해제해주세요.
          </Text>
        )}

        {/* 템플릿 목록 */}
        <Card padding={0}>
          {isLoading ? (
            <Loading variant="rows" label="양식을 불러오는 중..." />
          ) : isSeeding && templates.length === 0 ? (
            <Loading label="기본 양식을 준비하는 중..." />
          ) : templates.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <div style={{ minWidth: 880 }}>
              <Table hasHover dividers="rows">
                <thead>
                  {/* 열 너비를 정하지 않으면 모든 열이 같은 폭으로 나뉘어, 아이콘 네 개가 든
                      액션 칸이 좁아 오른쪽 끝(더보기 메뉴)이 카드 밖으로 잘렸다 — [#31].
                      짧은 값 칸은 고정하고 남는 폭을 양식명·설명·파일이 나눠 갖는다.
                      Astryx 머리 칸은 max-width:0이라 width만으로는 0으로 눌리므로 minWidth를 함께 준다. */}
                  <TableRow isHeaderRow>
                    {canManage && <TableHeaderCell style={{ width: 64, minWidth: 64 }}>순서</TableHeaderCell>}
                    <TableHeaderCell>양식명</TableHeaderCell>
                    <TableHeaderCell style={{ width: 80, minWidth: 80 }}>대분류</TableHeaderCell>
                    <TableHeaderCell>설명</TableHeaderCell>
                    <TableHeaderCell style={{ width: 88, minWidth: 88 }}>유형</TableHeaderCell>
                    <TableHeaderCell>파일</TableHeaderCell>
                    <TableHeaderCell style={{ width: 80, minWidth: 80 }}>상태</TableHeaderCell>
                    <TableHeaderCell style={{ width: 96, minWidth: 96 }}>수정일</TableHeaderCell>
                    {canManage && <TableHeaderCell style={{ width: 168, minWidth: 168 }}>액션</TableHeaderCell>}
                  </TableRow>
                </thead>
                <tbody>
                  {filteredTemplates.map((template, rowIndex) => (
                    <TableRow key={template.id}>
                      {canManage && (
                        <TableCell>
                          {/* 끌기 손잡이 + 위/아래 화살표 셋이 함께 있으면 조작이 세 가지로
                              보였다. 끌기(HTML5 드래그)는 마우스에서만 되고 키보드로는 아예
                              닿지 않는다 — 화살표 버튼 하나만 남긴다: 마우스·터치·키보드
                              모두에서 실제로 동작하는 쪽이다. 기능(순서 저장)은 그대로. */}
                          <VStack gap={0}>
                            <IconButton
                              label="위로 이동"
                              variant="ghost"
                              size="sm"
                              icon={<Icon icon={IconChevronUp} size="sm" />}
                              isDisabled={!canReorder || rowIndex === 0 || isSavingOrder}
                              onClick={() => moveTemplate(template.id, 'up')}
                            />
                            <IconButton
                              label="아래로 이동"
                              variant="ghost"
                              size="sm"
                              icon={<Icon icon={IconChevronDown} size="sm" />}
                              isDisabled={!canReorder || rowIndex === filteredTemplates.length - 1 || isSavingOrder}
                              onClick={() => moveTemplate(template.id, 'down')}
                            />
                          </VStack>
                        </TableCell>
                      )}
                      <TableCell>
                        <Text weight="semibold">{template.name}</Text>
                      </TableCell>
                      <TableCell>
                        <HStack>
                          {(template.category || '').trim() ? (
                            <Badge variant="neutral" label={(template.category || '').trim()} />
                          ) : (
                            <Text type="supporting" color="secondary">{UNCATEGORIZED_LABEL}</Text>
                          )}
                        </HStack>
                      </TableCell>
                      <TableCell>
                        {/* 채팅 레일이 켜진 화면에서 표가 카드보다 넓어지던 주된 원인 —
                            설명 칸이 줄바꿈만 허용해 글자 하나가 다음 줄로 넘어가며
                            칸이 한없이 좁아졌다. 한 줄로 줄이고 title로 전체를 보여준다. */}
                        <div
                          title={template.description}
                          style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        >
                          <Text type="supporting">{template.description}</Text>
                        </div>
                      </TableCell>
                      <TableCell>
                        <HStack>
                          {/* 유형 색은 '혼합'을 한눈에 가르려고 일부러 나눴다(2026-09-14 #34) — 분류 회색 통일(10/27)의 예외 */}
                          {template.templateType === 'doc' ? (
                            <VStack gap={0.5} hAlign="start">
                              <Badge variant="blue" label="문서형" />
                              <Badge variant="orange" label="시험용" />
                            </VStack>
                          ) : template.templateType === 'form' ? (
                            <Badge variant="teal" label="온라인 폼" />
                          ) : template.templateType === 'hybrid' ? (
                            // teal과 cyan은 둘 다 초록에 가까워 나란히 두면 구분이 안 됐다.
                            // 이 표에서 purple은 다른 곳에 쓰이지 않아 확실히 갈린다.
                            <Badge variant="purple" label="혼합" />
                          ) : (
                            <Badge variant="neutral" label="파일" />
                          )}
                        </HStack>
                      </TableCell>
                      <TableCell>
                        {/* 온라인 폼 양식은 첨부 파일이 없다 — 다운로드 버튼 대신 상태를 알린다 */}
                        {template.fileName ? (
                          // 파일명을 그대로 라벨로 쓰면 "휴가신청서.h"처럼 확장자 중간에서
                          // 잘려 표가 카드 밖으로 밀려났다. 보이는 글자는 줄이고,
                          // 전체 이름은 tooltip과 접근성 이름(label)에 남긴다.
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<Icon icon={FiDownload} size="sm" />}
                            label={`다운로드: ${template.fileName}${formatFileSize(template.fileSize) ? ` (${formatFileSize(template.fileSize)})` : ''}`}
                            tooltip={`${template.fileName}${formatFileSize(template.fileSize) ? ` (${formatFileSize(template.fileSize)})` : ''}`}
                            onClick={() => handleDownload(template)}
                          >
                            {truncateFileName(template.fileName)}
                          </Button>
                        ) : (
                          <Text type="supporting" color="secondary">
                            {template.templateType === 'form' ? '파일 없음 (온라인 폼)' : template.templateType === 'doc' ? '파일 없음 (문서형)' : '파일 없음'}
                          </Text>
                        )}
                      </TableCell>
                      <TableCell>
                        {/* '활성화'가 버튼처럼 생겨 상태 표시인지 누르는 동작인지
                            헷갈렸다. 이 칸은 늘 지금 상태만 보여주는 Badge로 고정하고,
                            켜고 끄는 동작은 액션 칸의 토글 아이콘 버튼으로 분리한다. */}
                        <Badge
                          variant={template.isActive ? 'green' : 'neutral'}
                          label={template.isActive ? '활성화' : '비활성화'}
                        />
                      </TableCell>
                      <TableCell>
                        <HStack>
                          <Text type="supporting">
                            {formatListDateTime(template.updatedAt)}
                          </Text>
                        </HStack>
                      </TableCell>
                      {canManage && (
                        <TableCell>
                          <HStack gap={1}>
                            <IconButton
                              variant="ghost"
                              size="sm"
                              label="미리보기"
                              tooltip="미리보기"
                              icon={<Icon icon={FiEye} size="sm" />}
                              onClick={() => setPreviewTemplate(template)}
                            />
                            <IconButton
                              variant="ghost"
                              size="sm"
                              label="편집"
                              tooltip="편집"
                              icon={<Icon icon={FiEdit2} size="sm" />}
                              onClick={() => openEditModal(template)}
                            />
                            {/* 상태 칸의 Badge와 짝을 이루는 동작 — 라벨이 '지금 상태'가
                                아니라 '눌렀을 때 결과'라 상태 표시와 헷갈리지 않는다 */}
                            <IconButton
                              variant="ghost"
                              size="sm"
                              label={template.isActive ? '비활성화하기' : '활성화하기'}
                              tooltip={template.isActive ? '비활성화하기' : '활성화하기'}
                              icon={<Icon icon={template.isActive ? FiToggleRight : FiToggleLeft} size="sm" />}
                              onClick={() => handleToggleActive(template.id)}
                            />
                            {/* 종이에 손으로 채워 쓰는 서식 (2026-11-11 제보) — 더보기(⋯) 안에 있으면 찾기 어려워
                                줄에 바로 보이는 아이콘으로 꺼냈다. 찍을 수 없는 양식(파일 양식)은 자리만
                                비워 두어 줄마다 아이콘 자리가 어긋나지 않게 한다. */}
                            {canPrintBlankForm(template) ? (
                              <BlankFormPrintButton
                                display="icon"
                                sealUrl={sealUrl}
                                onPrint={(withSeal) => handlePrintBlankForm(template, withSeal)}
                              />
                            ) : (
                              <span aria-hidden style={{ visibility: 'hidden' }}>
                                <IconButton
                                  variant="ghost"
                                  size="sm"
                                  label="빈 서식 인쇄"
                                  icon={<Icon icon={FiPrinter} size="sm" />}
                                  isDisabled
                                />
                              </span>
                            )}
                            {/* 되돌릴 수 없는 삭제는 매 줄에 늘 보이는 1차 아이콘 대신
                                더보기(⋯) 메뉴 안으로 옮긴다 — [#8] */}
                            {/* 버전 기록(2026-11-16)은 줄 아이콘을 더 늘리면 표 끝이 잘려 ⋯ 메뉴가 안 보인다 —
                                메뉴 안과 편집 창 아래에 둔다 */}
                            <MoreMenu
                              label="더 보기"
                              items={[
                                {
                                  label: '버전 기록',
                                  icon: FiClock,
                                  onClick: () => setHistoryTemplate(template),
                                },
                                {
                                  label: '삭제',
                                  icon: FiTrash2,
                                  onClick: () => handleDelete(template.id, template.name),
                                },
                              ]}
                            />
                          </HStack>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </tbody>
              </Table>
              </div>
              {/* 필터 결과가 비었을 때 — 표 머리글만 남으면 왜 비었는지 알 수 없다 */}
              {filteredTemplates.length === 0 && (
                <div style={{ padding: 'var(--spacing-10) var(--spacing-6)' }}>
                  <VStack gap={2} hAlign="center">
                    <Text color="secondary">
                      {searchQuery.trim() ? '조건에 맞는 양식이 없습니다' : '이 대분류에 속한 양식이 없습니다'}
                    </Text>
                    <Button
                      label="전체 보기"
                      variant="ghost"
                      size="sm"
                      onClick={() => { setCategoryFilter(''); setSearchQuery(''); }}
                    />
                  </VStack>
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: 'var(--spacing-10) var(--spacing-6)' }}>
              <EmptyState
                icon={<Icon icon={FiFileText} size="lg" />}
                title="등록된 양식이 없습니다"
                description="새 양식 등록 버튼을 눌러 양식 파일을 업로드하세요"
                actions={canManage ? (
                  <Button
                    label="기본 양식 불러오기"
                    variant="primary"
                    size="sm"
                    isLoading={isSeeding}
                    onClick={handleSeedDefaults}
                  />
                ) : undefined}
              />
            </div>
          )}
        </Card>
      </VStack>

      {/* 문서형 양식 만들기 — 전체 화면 작업 공간 */}
      {showUploadModal && templateType === 'doc' && (
        <DocWorkspace
          label="문서형 양식 만들기"
          dirty={!!(uploadForm.name.trim() || docDraft.docHtml.replace(/<(?!img\b|table\b|span[^>]*data-carev-field)[^>]*>/g, '').trim())}
          busy={isUploading}
          onClose={closeModal}
          panelLabel="양식 정보"
          panel={<Layout content={uploadContent} />}
          left={
            <>
              <input
                className="carev-ws-title" aria-label="양식명" placeholder="양식명을 입력하세요"
                value={uploadForm.name} maxLength={60}
                onChange={(e) => setUploadForm((prev) => ({ ...prev, name: e.target.value }))}
              />
              <DocTemplateOptions value={docDraft} onChange={setDocDraft} />
              <Badge variant="orange" label="시험용" />
            </>
          }
          right={
            <Button
              label={editingTemplate ? '저장' : '등록'} variant="primary"
              onClick={handleUpload} isLoading={isUploading} isDisabled={isUploadDisabled}
            />
          }
        >
          <DocTemplateBuilder value={docDraft} onChange={setDocDraft} workspace />
        </DocWorkspace>
      )}

      {/* 업로드 모달 */}
      <Dialog
        isOpen={showUploadModal && templateType !== 'doc'}
        onOpenChange={(open) => { if (!open) closeModal(); }}
        purpose="form"
        width={templateType === 'file' ? 440 : 900}
      >
        <Layout
          header={
            <DialogHeader
              title={editingTemplate ? '양식 편집' : templateType === 'doc' ? '문서형 양식 만들기' : '새 양식 등록'}
              onOpenChange={(open) => { if (!open) closeModal(); }}
            />
          }
          content={uploadContent}
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="between" vAlign="center">
                <HStack gap={1} vAlign="center">
                  {/* 미리보기(2026-11-17) — 폼 구성 도구 줄은 항목 목록 밑이라 한참 내려가야 보였다.
                      저장하지 않은 지금 모습 그대로 공문·입력 양식으로 본다 */}
                  {templateType === 'doc' ? null : templateType !== 'file' ? (
                    <Button
                      label="미리보기"
                      variant="ghost"
                      icon={<Icon icon={FiEye} size="sm" />}
                      isDisabled={!formSchema?.fields?.length}
                      tooltip={formSchema?.fields?.length ? undefined : '항목을 추가하면 볼 수 있어요'}
                      onClick={() => setEditPreview('form')}
                    />
                  ) : editingTemplate?.fileUrl && !uploadForm.file ? (
                    <Button
                      label="미리보기"
                      variant="ghost"
                      icon={<Icon icon={FiEye} size="sm" />}
                      onClick={() => setEditPreview('file')}
                    />
                  ) : null}
                  {/* 고치다 잘못되면 예전 모습으로 — 되돌리면 이 편집 창은 닫고 목록을 새로 불러온다 */}
                  {editingTemplate ? (
                    <Button
                      label="버전 기록"
                      variant="ghost"
                      icon={<Icon icon={FiClock} size="sm" />}
                      onClick={() => setHistoryTemplate(editingTemplate)}
                    />
                  ) : null}
                </HStack>
                <HStack gap={2} hAlign="end">
                  <Button label="취소" variant="ghost" onClick={closeModal} />
                  <Button
                    label={editingTemplate ? '저장' : '등록'}
                    variant="primary"
                    onClick={handleUpload}
                    isLoading={isUploading}
                    isDisabled={isUploadDisabled}
                  />
                </HStack>
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      {/* 대분류 이름 변경 — 해당 분류의 모든 양식이 함께 바뀐다 */}
      <Dialog
        isOpen={showCategoryManager}
        onOpenChange={(open) => { if (!open) { setShowCategoryManager(false); setCategoryRenames({}); } }}
        purpose="form"
        width={440}
      >
        <Layout
          header={
            <DialogHeader
              title="대분류 이름 변경"
              onOpenChange={(open) => { if (!open) { setShowCategoryManager(false); setCategoryRenames({}); } }}
            />
          }
          content={
            <LayoutContent>
              <VStack gap={4}>
                <Text type="supporting" color="secondary">
                  이름을 바꾸면 그 대분류에 속한 양식이 모두 새 이름으로 바뀝니다.
                  양식별 대분류를 따로 옮기려면 각 양식의 편집에서 바꿔주세요.
                </Text>
                {usedCategories.map((category) => (
                  <TextInput
                    key={category}
                    label={`${category} (양식 ${templates.filter((t) => (t.category || '').trim() === category).length}개)`}
                    value={categoryRenames[category] ?? category}
                    onChange={(value) => setCategoryRenames((prev) => ({ ...prev, [category]: value }))}
                  />
                ))}
              </VStack>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end">
                <Button
                  label="취소"
                  variant="ghost"
                  onClick={() => { setShowCategoryManager(false); setCategoryRenames({}); }}
                />
                <Button
                  label="저장"
                  variant="primary"
                  onClick={handleRenameCategories}
                  isLoading={isRenamingCategories}
                />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>
      {historyTemplate && (
        <TemplateVersionHistory
          template={historyTemplate}
          companyName={companyName}
          onClose={() => setHistoryTemplate(null)}
          onRestored={(message) => {
            // 편집 창에서 열었다면 그 창의 내용은 되돌리기 전 모습이다 — 그대로 저장하면 되돌린 것이 덮인다
            if (showUploadModal) closeModal();
            void loadTemplates();
            showAlert({ type: 'success', title: '되돌렸습니다', message });
          }}
          onError={(message) => showAlert({ type: 'error', title: '되돌리지 못했습니다', message })}
        />
      )}
      {/* 편집 창에서 여는 미리보기 — 편집 창 위에 뜬다 */}
      {editPreview === 'form' && formSchema && (
        <TemplatePreviewDialog
          isOpen
          onClose={() => setEditPreview(null)}
          schema={formSchema}
          templateName={uploadForm.name}
          defaultApprovalLine={defaultLine}
          companyName={companyName}
        />
      )}
      {editPreview === 'file' && editingTemplate?.fileUrl && (
        <DocumentViewerModal
          fileUrl={editingTemplate.fileUrl}
          fileName={editingTemplate.fileName || editingTemplate.name}
          onClose={() => setEditPreview(null)}
        />
      )}
      {/* 목록에서 바로 보는 미리보기 — 서식은 공문 모습으로, 파일 양식은 문서 뷰어로 */}
      {previewTemplate && previewTemplate.templateType === 'doc' && (
        <Dialog isOpen onOpenChange={(open) => { if (!open) setPreviewTemplate(null); }} purpose="info" width={960} maxHeight="95vh">
          <Layout
            header={<DialogHeader title={`${previewTemplate.name} 미리보기`} onOpenChange={(open) => { if (!open) setPreviewTemplate(null); }} />}
            content={
              <LayoutContent>
                <DocViewer html={parseDocSchema(previewTemplate.formSchema)?.docHtml ?? ''} orientation={parseDocSchema(previewTemplate.formSchema)?.orientation} />
              </LayoutContent>
            }
          />
        </Dialog>
      )}
      {previewTemplate && previewTemplate.templateType !== 'doc' && (() => {
        const raw = previewTemplate.formSchema;
        const schema: FormSchema | undefined = typeof raw === 'string'
          ? (() => { try { return JSON.parse(raw) as FormSchema; } catch { return undefined; } })()
          : (raw as FormSchema | undefined);

        if (!schema?.fields?.length && previewTemplate.fileUrl) {
          return (
            <DocumentViewerModal
              fileUrl={previewTemplate.fileUrl}
              fileName={previewTemplate.fileName || previewTemplate.name}
              onClose={() => setPreviewTemplate(null)}
            />
          );
        }

        return (
          <Dialog isOpen onOpenChange={(open) => { if (!open) setPreviewTemplate(null); }} purpose="info" width={960} maxHeight="95vh">
            <Layout
              header={<DialogHeader title={`${previewTemplate.name} 미리보기`} onOpenChange={(open) => { if (!open) setPreviewTemplate(null); }} />}
              content={
                <LayoutContent>
                  {schema?.fields?.length ? (
                    <OfficialDocument
                      approval={buildSampleApproval(schema, previewTemplate.name, parseDefaultLine(previewTemplate.defaultApprovalLine))}
                      schema={schema}
                      companyName={companyName}
                      showPrintButton={false}
                    />
                  ) : (
                    <Text type="body" color="secondary">미리볼 서식이 없습니다. 편집에서 항목을 추가해주세요.</Text>
                  )}
                </LayoutContent>
              }
              footer={
                canPrintBlankForm(previewTemplate) ? (
                  <LayoutFooter hasDivider>
                    <HStack gap={2} hAlign="end">
                      {/* 미리보기의 예시 값이 아니라 칸이 빈 종이 서식을 찍는다 */}
                      <BlankFormPrintButton
                        display="button"
                        sealUrl={sealUrl}
                        onPrint={(withSeal) => handlePrintBlankForm(previewTemplate, withSeal)}
                      />
                    </HStack>
                  </LayoutFooter>
                ) : undefined
              }
            />
          </Dialog>
        );
      })()}
    </>
  );
}