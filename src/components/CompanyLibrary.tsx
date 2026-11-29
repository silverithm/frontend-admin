'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Card } from '@astryxdesign/core/Card';
import { TextInput } from '@astryxdesign/core/TextInput';
import { TextArea } from '@astryxdesign/core/TextArea';
import { Selector } from '@astryxdesign/core/Selector';
import { VStack, HStack, StackItem } from '@astryxdesign/core/Stack';
import { Divider } from '@astryxdesign/core/Divider';
import { Text } from '@astryxdesign/core/Text';
import PageHeader from './PageHeader';
import { FileInput } from '@astryxdesign/core/FileInput';
import { Icon } from '@astryxdesign/core/Icon';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { Badge } from '@astryxdesign/core/Badge';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { Loading } from '@/components/Loading';
import DocumentViewerModal from '@/components/DocumentViewerModal';
import MemberAvatar from '@/components/MemberAvatar';
import '@/styles/staff.css';
import { useConfirm } from '@/components/ConfirmDialog';
import { useStaggerOnce } from '@/hooks/useStaggerOnce';
import { FiPlus, FiTrash2, FiDownload, FiEye, FiUploadCloud, FiFileText, FiSearch } from 'react-icons/fi';
import {
  fetchCompanyLibrary,
  createCompanyLibraryItem,
  deleteCompanyLibraryItem,
  uploadFileToServer,
  MAX_UPLOAD_SIZE,
  MAX_UPLOAD_SIZE_MESSAGE,
} from '@/lib/apiService';
import { formatListDate } from '@/lib/formatDate';

interface CompanyLibraryProps {
  /** 자료 업로드·삭제 권한. 열람은 canManage와 무관하게 누구나 가능하다. */
  canManage?: boolean;
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface LibraryItem {
  id: number;
  category?: string | null;
  title: string;
  description?: string | null;
  fileName: string;
  fileSize: number;
  filePath: string;
  uploaderName?: string | null;
  createdAt: string;
}

/** 기관이 흔히 쓰는 분류 — 직접 입력으로 새 분류를 만들 수도 있다 */
const DEFAULT_CATEGORIES = ['서식', '매뉴얼', '교육자료', '규정', '기타'];
const NEW_CATEGORY_VALUE = '__new__';
const UNCATEGORIZED = '미분류';

/** 화면 안에서 바로 열 수 있는 문서 (그 외는 내려받기) */
const VIEWABLE_EXTENSIONS = ['pdf', 'hwp', 'hwpx', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'png', 'jpg', 'jpeg', 'gif'];

const isViewable = (fileName: string) => {
  const ext = fileName.split('.').pop()?.toLowerCase();
  return !!ext && VIEWABLE_EXTENSIONS.includes(ext);
};

const formatFileSize = (bytes: number) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
};

/** 분류값 정규화 — `(category || '').trim()`이 여러 곳에 흩어져 있던 것을 한 곳으로 모음 */
const normalizeCategory = (category?: string | null): string => (category || '').trim();

/**
 * 기관 전용 자료실.
 *
 * 커뮤니티(광장) 자료실은 전체 기관이 함께 쓰지만 여기는 우리 기관 안에서만 보인다.
 * 근무 매뉴얼·서식처럼 밖으로 나가면 안 되는 자료를 두는 곳.
 */
export default function CompanyLibrary({ canManage = true, onNotification }: CompanyLibraryProps) {
  const { confirm, ConfirmContainer } = useConfirm();
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // 처음 불러온 뒤 한 번만 위 8줄이 차례로 떠오른다(globals.css 반응 C) — 거르기·올리기 뒤에는 다시 흔들리지 않는다
  const staggerClass = useStaggerOnce(!isLoading);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');

  const [showUpload, setShowUpload] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', category: '' });
  const [customCategory, setCustomCategory] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [viewerFile, setViewerFile] = useState<{ fileUrl: string; fileName: string } | null>(null);

  useEffect(() => {
    loadItems();
  }, []);

  const loadItems = async () => {
    setIsLoading(true);
    try {
      const response = await fetchCompanyLibrary();
      setItems(response.items || []);
    } catch (error) {
      console.error('자료실 로드 실패:', error);
      onNotification('자료를 불러오지 못했습니다', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const categories = useMemo(() => {
    const used = items.map((i) => normalizeCategory(i.category)).filter(Boolean);
    return Array.from(new Set([...DEFAULT_CATEGORIES, ...used]));
  }, [items]);

  const usedCategories = useMemo(
    () => Array.from(new Set(items.map((i) => normalizeCategory(i.category)).filter(Boolean))),
    [items],
  );

  const hasUncategorized = useMemo(() => items.some((i) => !normalizeCategory(i.category)), [items]);

  // 분류 필터 버튼의 카운트 — items에만 의존하므로 업로드 다이얼로그 타이핑(form 변경)으로는
  // 재계산되지 않는다. 렌더마다 카테고리별 items.filter()를 새로 돌리던 것을 여기로 모음.
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const key = normalizeCategory(item.category) || UNCATEGORIZED;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [items]);

  // 분류 탭과 검색어(제목·설명, 공백 구분 단어가 모두 들어 있어야 함)를 함께 건다
  const visibleItems = useMemo(() => {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((i) => {
      if (categoryFilter) {
        const cat = normalizeCategory(i.category);
        if (categoryFilter === UNCATEGORIZED ? cat : cat !== categoryFilter) return false;
      }
      if (words.length === 0) return true;
      const haystack = `${i.title} ${i.description || ''}`.toLowerCase();
      return words.every((w) => haystack.includes(w));
    });
  }, [items, categoryFilter, search]);

  const isSearching = search.trim() !== '';

  const closeUpload = () => {
    setShowUpload(false);
    setForm({ title: '', description: '', category: '' });
    setCustomCategory('');
    setFile(null);
  };

  const handleUpload = async () => {
    if (!form.title.trim() || !file) {
      onNotification('제목과 파일을 모두 입력해주세요', 'error');
      return;
    }
    if (file.size > MAX_UPLOAD_SIZE) {
      onNotification(MAX_UPLOAD_SIZE_MESSAGE, 'error');
      return;
    }
    setIsSaving(true);
    try {
      const uploaded = await uploadFileToServer(file, { category: 'attachments' });
      const category = (form.category === NEW_CATEGORY_VALUE ? customCategory : form.category).trim();

      await createCompanyLibraryItem({
        title: form.title.trim(),
        description: form.description.trim(),
        category,
        fileName: uploaded.fileName,
        fileSize: uploaded.fileSize,
        filePath: uploaded.filePath,
        uploaderId: typeof window !== 'undefined' ? localStorage.getItem('userId') || '' : '',
        uploaderName: typeof window !== 'undefined' ? localStorage.getItem('userName') || '' : '',
      });

      onNotification('자료를 올렸습니다', 'success');
      closeUpload();
      loadItems();
    } catch (error) {
      console.error('자료 등록 실패:', error);
      onNotification(error instanceof Error ? error.message : '자료 등록에 실패했습니다', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (item: LibraryItem) => {
    const confirmed = await confirm({
      title: '자료 삭제',
      message: `"${item.title}"을(를) 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.`,
      confirmText: '삭제',
      type: 'danger',
    });
    if (!confirmed) return;

    try {
      await deleteCompanyLibraryItem(item.id);
      onNotification('자료를 삭제했습니다', 'success');
      loadItems();
    } catch (error) {
      console.error('자료 삭제 실패:', error);
      onNotification('삭제에 실패했습니다', 'error');
    }
  };

  const handleDownload = async (item: LibraryItem) => {
    try {
      const token = localStorage.getItem('authToken');
      const url = `/api/v1/files/download?path=${encodeURIComponent(item.filePath)}&fileName=${encodeURIComponent(item.fileName)}`;
      const response = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!response.ok) throw new Error('다운로드 실패');

      const blob = await response.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = item.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(objectUrl);
    } catch (error) {
      console.error('다운로드 실패:', error);
      onNotification('다운로드에 실패했습니다', 'error');
    }
  };

  return (
    <>
      <ConfirmContainer />
      <VStack gap={5} height="100%">
        <PageHeader
          title="기관 자료실"
          description="우리 기관 직원만 보는 문서함입니다. 근무 매뉴얼·서식·교육자료를 올려두고 함께 쓰세요."
          actions={
            canManage ? (
              <Button
                label="자료 올리기"
                variant="primary"
                icon={<Icon icon={FiPlus} size="sm" />}
                onClick={() => setShowUpload(true)}
              />
            ) : undefined
          }
        />

        {/* 분류 필터 */}
        {!isLoading && (usedCategories.length > 0 || hasUncategorized) && (
          <div style={{ alignSelf: 'flex-start', flexShrink: 0, maxWidth: '100%', overflowX: 'auto' }}>
            <div style={{ minWidth: 'max-content' }}>
            <SegmentedControl
              value={categoryFilter === '' ? '__all__' : categoryFilter}
              onChange={(v) => setCategoryFilter(v === '__all__' ? '' : v)}
              label="자료 분류 필터"
            >
              <SegmentedControlItem value="__all__" label={`전체 (${items.length})`} />
              {usedCategories.map((category) => (
                <SegmentedControlItem key={category} value={category} label={`${category} (${categoryCounts.get(category) || 0})`} />
              ))}
              {hasUncategorized && (
                <SegmentedControlItem value={UNCATEGORIZED} label={`${UNCATEGORIZED} (${categoryCounts.get(UNCATEGORIZED) || 0})`} />
              )}
            </SegmentedControl>
            </div>
          </div>
        )}

        {/* 자료 검색 — 분류 탭과 함께 걸린다 */}
        {!isLoading && items.length > 0 && (
          <div style={{ width: '100%', flexShrink: 0 }}>
            <TextInput label="자료 검색" isLabelHidden width="100%" placeholder="제목·설명 검색" startIcon={FiSearch} hasClear value={search} onChange={(v) => setSearch(v)} />
          </div>
        )}

        {isLoading ? (
          <Loading variant="rows" label="자료를 불러오는 중..." />
        ) : visibleItems.length === 0 ? (
          <StackItem size="fill">
            <Card padding={10} height="100%">
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <EmptyState
                  icon={<Icon icon={FiFileText} size="lg" />}
                  title={items.length === 0 ? '올려둔 자료가 없습니다' : isSearching ? '검색 결과가 없습니다' : '이 분류에 자료가 없습니다'}
                  description={items.length === 0 ? '자주 쓰는 서식이나 매뉴얼을 올려두면 직원들이 바로 받아볼 수 있어요' : isSearching ? '다른 검색어로 시도해보세요.' : undefined}
                  actions={
                    items.length === 0 && canManage
                      ? <Button label="자료 올리기" variant="primary" size="sm" icon={<Icon icon={FiPlus} size="sm" />} onClick={() => setShowUpload(true)} />
                      : items.length > 0
                        ? <Button label="전체 보기" variant="secondary" size="sm" onClick={() => { setCategoryFilter(''); setSearch(''); }} />
                        : undefined
                  }
                />
              </div>
            </Card>
          </StackItem>
        ) : (
          /* 카드 여러 장 대신 하나의 표면 안에서 구분선으로 나눈다(ApprovalManagement 결재 목록과 같은 규칙) */
          <Card padding={0}>
            <VStack gap={0} className={staggerClass}>
              {visibleItems.map((item, idx) => (
                <Fragment key={item.id}>
                  {idx > 0 && <Divider />}
                  <div className="carev-row" style={{ padding: 'var(--spacing-4)' }}>
                    <HStack hAlign="between" vAlign="center" gap={4} wrap="wrap">
                      <HStack gap={3} vAlign="start" style={{ flex: '1 1 240px', minWidth: 0 }}>
                        <Icon icon={FiFileText} size="lg" color="secondary" />
                        <VStack gap={1} style={{ minWidth: 0 }}>
                          <HStack gap={2} vAlign="center" wrap="wrap">
                            <Text weight="semibold" color="primary">{item.title}</Text>
                            {/* 미분류 자료만 배지가 없어서 그 줄만 높이·모양이 달라 보였다.
                                값이 없어도 중립 톤 '미분류' 배지를 찍어 줄 모양을 맞춘다 */}
                            <Badge
                              variant="neutral"
                              label={normalizeCategory(item.category) || UNCATEGORIZED}
                            />
                          </HStack>
                          {item.description && (
                            <Text type="supporting" color="secondary">{item.description}</Text>
                          )}
                          {/* 올린 사람은 사진과 함께 — 응답에 이름만 와서 회사에 한 명뿐인 이름일 때만 사진이 붙는다 */}
                          <span className="carev-meta-line">
                            <Text type="supporting" color="disabled">
                              {item.fileName}
                              {formatFileSize(item.fileSize) ? ` (${formatFileSize(item.fileSize)})` : ''}
                            </Text>
                            {item.uploaderName && (
                              <span className="carev-meta-who">
                                <MemberAvatar name={item.uploaderName} size={16} />
                                <Text type="supporting" color="secondary">{item.uploaderName}</Text>
                              </span>
                            )}
                            {item.createdAt && (
                              <Text type="supporting" color="disabled">{formatListDate(item.createdAt)}</Text>
                            )}
                          </span>
                        </VStack>
                      </HStack>
                      <HStack gap={2} vAlign="center">
                        {isViewable(item.fileName) && (
                          <Button
                            label="바로 보기"
                            variant="secondary"
                            size="sm"
                            icon={<Icon icon={FiEye} size="sm" />}
                            onClick={() => setViewerFile({ fileUrl: item.filePath, fileName: item.fileName })}
                          />
                        )}
                        <Button
                          label="받기"
                          variant="secondary"
                          size="sm"
                          icon={<Icon icon={FiDownload} size="sm" />}
                          onClick={() => handleDownload(item)}
                        />
                        {/* 줄마다 휴지통 아이콘이 항상 보이면 화면이 산만해진다. hover·포커스일 때만
                            드러나도록 낮춘다(globals.css carev-lib-delete). 삭제 기능은 그대로이고
                            키보드 탭으로 포커스하면 hover 없이도 보이고 누를 수 있다 */}
                        {canManage && (
                          <IconButton
                            label="삭제"
                            tooltip="삭제"
                            variant="ghost"
                            size="sm"
                            className="carev-lib-delete"
                            icon={<Icon icon={FiTrash2} size="sm" />}
                            onClick={() => handleDelete(item)}
                          />
                        )}
                      </HStack>
                    </HStack>
                  </div>
                </Fragment>
              ))}
            </VStack>
          </Card>
        )}
      </VStack>

      {/* 자료 올리기 */}
      <Dialog isOpen={showUpload} onOpenChange={(open) => { if (!open) closeUpload(); }} purpose="form" width={520}>
        <Layout
          header={<DialogHeader title="자료 올리기" onOpenChange={(open) => { if (!open) closeUpload(); }} />}
          content={
            <LayoutContent>
              <VStack gap={4}>
                <TextInput
                  label="제목"
                  isRequired
                  value={form.title}
                  onChange={(value) => setForm((prev) => ({ ...prev, title: value }))}
                  placeholder="예: 2026년 근무 매뉴얼"
                />
                <TextArea
                  label="설명"
                  isOptional
                  rows={2}
                  value={form.description}
                  onChange={(value) => setForm((prev) => ({ ...prev, description: value }))}
                  placeholder="어떤 자료인지 간단히 적어주세요"
                />
                <VStack gap={2}>
                  <Selector
                    label="분류"
                    placeholder="분류를 선택하세요 (선택 안 하면 미분류)"
                    value={form.category}
                    options={[
                      ...categories.map((c) => ({ value: c, label: c })),
                      { value: NEW_CATEGORY_VALUE, label: '+ 새 분류 직접 입력' },
                    ]}
                    hasClear
                    onChange={(value) => {
                      setForm((prev) => ({ ...prev, category: value || '' }));
                      if (value !== NEW_CATEGORY_VALUE) setCustomCategory('');
                    }}
                  />
                  {form.category === NEW_CATEGORY_VALUE && (
                    <TextInput
                      label="새 분류 이름"
                      value={customCategory}
                      onChange={setCustomCategory}
                      placeholder="예: 안전점검"
                    />
                  )}
                </VStack>

                {/* 직접 만든 드롭존은 숨긴 input을 div로 대신 눌러서 키보드로는 파일을 고를 수
                    없었다. Astryx FileInput이 라벨 연결·드래그앤드롭·용량 검증·지우기까지
                    이미 갖고 있어 그대로 쓴다. */}
                <FileInput
                  label="파일"
                  isRequired
                  mode="dropzone"
                  value={file}
                  onChange={(files) => setFile(Array.isArray(files) ? files[0] ?? null : files)}
                  accept=".hwp,.hwpx,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.pdf,image/*"
                  maxSize={MAX_UPLOAD_SIZE}
                  description="한글·워드·엑셀·PDF·이미지 · 파일은 최대 50MB까지 올릴 수 있습니다"
                />
              </VStack>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end">
                <Button label="취소" variant="ghost" onClick={closeUpload} isDisabled={isSaving} />
                <Button
                  label="올리기"
                  variant="primary"
                  isLoading={isSaving}
                  isDisabled={isSaving || !form.title.trim() || !file}
                  onClick={handleUpload}
                />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>

      {viewerFile && (
        <DocumentViewerModal
          fileUrl={viewerFile.fileUrl}
          fileName={viewerFile.fileName}
          onClose={() => setViewerFile(null)}
        />
      )}
    </>
  );
}
