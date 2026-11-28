'use client';

import { useState, useEffect, useMemo, Fragment } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { FiEye, FiMessageSquare, FiUsers, FiBell, FiStar, FiSearch, FiPlus, FiTrash2, FiAlertTriangle, FiExternalLink } from 'react-icons/fi';
import { IconPinned } from '@tabler/icons-react';
import { Card } from '@astryxdesign/core/Card';
import { RefreshButton } from '@/components/ui/RefreshButton';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { TextArea } from '@astryxdesign/core/TextArea';
import { Selector } from '@astryxdesign/core/Selector';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import PageHeader from './PageHeader';
import { Badge } from '@astryxdesign/core/Badge';
import { Icon } from '@astryxdesign/core/Icon';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Loading } from '@/components/Loading';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Divider } from '@astryxdesign/core/Divider';
import { VStack, HStack, StackItem } from '@astryxdesign/core/Stack';
import { Center } from '@astryxdesign/core/Center';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import {
  getNotices,
  getNoticeDetail,
  updateNotice,
  deleteNotice,
  getNoticeComments,
  createNoticeComment,
  deleteNoticeComment,
  getNoticeReaders,
} from '@/lib/apiService';
import { fetchOfficialNotices, type ApiOfficialNotice } from '@/components/plaza/plazaApi';
import { Notice, NoticeComment, NoticeReader, NoticePriority, NoticeStatus } from '@/types/notice';
import { useAlert } from './Alert';
import { useConfirm } from './ConfirmDialog';
import { sanitizeRichText, normalizeEditorHtml, isRichText, richTextToPlain } from '@/lib/richText';
import { toEditorHtml } from '@/lib/noticeContent';
import RichTextEditor from '@/components/plaza/RichTextEditor';
import { NoticeAttachmentTray } from '@/components/notice/NoticeAttachmentTray';
import { NoticeAttachmentView } from '@/components/notice/NoticeAttachmentView';
import { useNoticeAttachments } from '@/components/notice/useNoticeAttachments';
import { formatListDateTime } from '@/lib/formatDate';
import MemberAvatar from '@/components/MemberAvatar';
import { useBottomSheetDialog } from '@/hooks/useBottomSheetDialog';

type ViewMode = 'list' | 'detail';
type TabType = 'all' | 'published';

interface NoticeData {
  id: string;
  title: string;
  content: string;
  priority: NoticePriority;
  status: NoticeStatus;
  isPinned: boolean;
  authorId: string;
  authorName: string;
  companyId: string;
  viewCount: number;
  commentCount?: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

interface NoticeStats {
  total: number;
  published: number;
}

interface NoticeManagementProps {
  /** 공지 작성·수정·삭제 및 미게시(DRAFT) 공지 열람 권한. 관리자는 로그인 타입, 직원은 NOTICE_MANAGE 권한 보유 여부로 넘겨받는다. */
  canManage?: boolean;
  /**
   * 커뮤니티 [운영] 공지를 열 때 호출. 셸 안에 커뮤니티 탭이 있으면 그쪽으로 넘긴다.
   * 넘겨주지 않으면 새 탭으로 커뮤니티를 연다(직원 화면 등 커뮤니티 탭이 없는 곳).
   */
  onOpenPlazaPost?: (postId: number) => void;
}

export default function NoticeManagement({ canManage = true, onOpenPlazaPost }: NoticeManagementProps) {
  // 좁은 화면(640px 미만)에서 삭제·나가기 확인 창을 화면 아래에 붙여 올린다(DESIGN.md "Motion")
  const sheetProps = useBottomSheetDialog();
  const router = useRouter();
  const { showAlert, AlertContainer } = useAlert();
  const { confirm, ConfirmContainer } = useConfirm();

  // 뷰 모드
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);

  // 목록 상태
  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [notices, setNotices] = useState<NoticeData[]>([]);
  const [stats, setStats] = useState<NoticeStats>({ total: 0, published: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  // 검색 디바운스 — PlazaBoard.tsx와 동일 패턴(300ms), 타이핑마다 목록 API가 호출되던 문제 수정
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

  // 케어브이 시스템 공지 — 커뮤니티에 [운영]으로 올린 글을 기관 공지 위에 함께 보여준다
  const [officialNotices, setOfficialNotices] = useState<ApiOfficialNotice[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchOfficialNotices(5).then((items) => {
      if (!cancelled) setOfficialNotices(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /* 검색어를 넣으면 기관 공지만 걸러지고 케어브이 운영 공지는 그대로 남아 있어서
     "검색이 안 먹는다"처럼 보였다. 사용자에게는 둘 다 같은 목록이므로 함께 거른다. */
  const visibleOfficialNotices = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    if (!q) return officialNotices;
    return officialNotices.filter((n) => (n.title || '').toLowerCase().includes(q));
  }, [officialNotices, debouncedSearchQuery]);

  // 상세 상태
  const [notice, setNotice] = useState<Notice | null>(null);
  const [comments, setComments] = useState<NoticeComment[]>([]);
  const [readers, setReaders] = useState<NoticeReader[]>([]);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // 수정 폼 상태
  // 첨부함 — 수정 중 붙여넣기·끌어놓기·단추로 사진·파일을 넣는다 (본문에는 끼우지 않는다)
  const attach = useNoticeAttachments([], (message) => showAlert({ type: 'warning', title: '첨부', message }));
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<NoticePriority>('NORMAL');
  const [isPinned, setIsPinned] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 댓글 상태
  const [newComment, setNewComment] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);

  // 삭제 확인 모달
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const formatDate = (dateStr: string | null | undefined, formatStr: string) => {
    if (!dateStr) return '-';
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return '-';
      return format(date, formatStr, { locale: ko });
    } catch {
      return '-';
    }
  };

  // 목록 로드
  const loadNotices = async () => {
    setIsLoading(true);
    try {
      const filter: { status?: string; searchQuery?: string } = {};
      // 비관리자는 미게시(DRAFT)·보관 공지를 볼 권한이 없다 — 탭 상태와 무관하게 항상 게시된 공지만 조회한다
      if (!canManage || activeTab === 'published') filter.status = 'PUBLISHED';
      if (debouncedSearchQuery) filter.searchQuery = debouncedSearchQuery;

      const response = await getNotices(filter);
      if (response.notices) {
        const filteredNotices = response.notices.filter(
          (n: NoticeData) => n.status === 'PUBLISHED' || (canManage && activeTab === 'all')
        );
        setNotices(filteredNotices);
      }
      if (response.stats) {
        setStats({ total: response.stats.total || 0, published: response.stats.published || 0 });
      }
      return true;
    } catch (error) {
      console.error('공지사항 목록 로드 실패:', error);
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // 상세 로드
  const loadNoticeDetail = async (id: string) => {
    setIsLoadingDetail(true);
    try {
      const response = await getNoticeDetail(id);
      const data = response.notice || response; // API가 { notice: {...} } 형태로 반환
      setNotice(data);
      setTitle(data.title || '');
      // 옛 평문 공지를 서식 에디터에 그대로 넣으면 줄바꿈이 사라진다 — toEditorHtml이 이스케이프 후 <br>로 바꾼다.
      // 편집기에 들어가는 값부터 정규화 — 더러운 채로 들어가면 저장 때 그대로 다시 쌓인다.
      setContent(normalizeEditorHtml(toEditorHtml(data.content || '')));
      setPriority(data.priority || 'NORMAL');
      setIsPinned(data.isPinned || false);
      attach.reset(data.attachments || []);

      // 댓글과 읽은 사람 로드
      loadComments(id);
      loadReaders(id);
    } catch (error) {
      console.error('공지사항 로드 실패:', error);
      showAlert({ type: 'error', title: '오류', message: '공지사항을 불러오는데 실패했습니다.' });
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const loadComments = async (id: string) => {
    try {
      const data = await getNoticeComments(id);
      setComments(data.comments || []);
    } catch (error) {
      console.error('댓글 로드 실패:', error);
    }
  };

  const loadReaders = async (id: string) => {
    try {
      const data = await getNoticeReaders(id);
      setReaders(data.readers || []);
    } catch (error) {
      console.error('읽은 사람 목록 로드 실패:', error);
    }
  };

  // 입력값을 300ms 지연 후 반영 — 타이핑마다 API를 호출하지 않도록
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    loadNotices();
  }, [activeTab, debouncedSearchQuery]);

  // 공지사항 선택
  const handleSelectNotice = (id: string) => {
    setSelectedNoticeId(id);
    setViewMode('detail');
    setIsEditing(false);
    loadNoticeDetail(id);
  };

  // 목록으로 돌아가기
  const handleBackToList = () => {
    setViewMode('list');
    setSelectedNoticeId(null);
    setNotice(null);
    setIsEditing(false);
    loadNotices();
  };

  // 삭제
  const handleDelete = async () => {
    if (!selectedNoticeId) return;
    setIsSubmitting(true);
    try {
      await deleteNotice(selectedNoticeId);
      showAlert({ type: 'success', title: '삭제 완료', message: '공지사항이 삭제되었습니다.' });
      setShowDeleteConfirm(false);
      handleBackToList();
    } catch (error) {
      console.error('삭제 실패:', error);
      showAlert({ type: 'error', title: '삭제 실패', message: '공지사항 삭제에 실패했습니다.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // 수정 저장
  const handleUpdate = async () => {
    if (!selectedNoticeId || !title.trim() || !richTextToPlain(content).trim()) {
      showAlert({ type: 'warning', title: '입력 필요', message: '제목과 내용을 입력해주세요.' });
      return;
    }

    if (attach.isUploading) {
      showAlert({ type: 'warning', title: '잠시만요', message: '첨부를 올리는 중이에요. 끝난 뒤에 저장해 주세요.' });
      return;
    }

    setIsSubmitting(true);
    try {
      await updateNotice(selectedNoticeId, {
        title: title.trim(),
        // 소독 뒤 정규화 — 편집기가 남긴 보이지 않는 빈 줄을 저장 전에 걷어낸다
        content: normalizeEditorHtml(sanitizeRichText(content)).trim(),
        priority,
        isPinned,
        // 첨부를 건드렸을 때만 보낸다 — 보내면 첨부 전체가 이 목록으로 바뀐다
        ...(attach.touched ? { attachments: attach.toPayload() } : {}),
      });

      showAlert({ type: 'success', title: '수정 완료', message: '공지사항이 수정되었습니다.' });
      setIsEditing(false);
      loadNoticeDetail(selectedNoticeId);
    } catch (error) {
      console.error('수정 실패:', error);
      showAlert({ type: 'error', title: '수정 실패', message: '공지사항 수정에 실패했습니다.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // 댓글 작성
  const handleSubmitComment = async () => {
    if (!selectedNoticeId || !newComment.trim()) return;
    setIsSubmittingComment(true);
    try {
      await createNoticeComment(selectedNoticeId, newComment.trim());
      setNewComment('');
      loadComments(selectedNoticeId);
      showAlert({ type: 'success', title: '완료', message: '댓글이 등록되었습니다.' });
    } catch (error) {
      console.error('댓글 등록 실패:', error);
      showAlert({ type: 'error', title: '실패', message: '댓글 등록에 실패했습니다.' });
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // 댓글 삭제
  const handleDeleteComment = async (commentId: string) => {
    if (!selectedNoticeId) return;
    const confirmed = await confirm({
      title: '댓글 삭제',
      message: '이 댓글을 삭제하시겠습니까?',
      confirmText: '삭제',
      cancelText: '취소',
      type: 'danger',
    });
    if (!confirmed) return;
    try {
      await deleteNoticeComment(selectedNoticeId, commentId);
      loadComments(selectedNoticeId);
      showAlert({ type: 'success', title: '완료', message: '댓글이 삭제되었습니다.' });
    } catch (error) {
      console.error('댓글 삭제 실패:', error);
      showAlert({ type: 'error', title: '실패', message: '댓글 삭제에 실패했습니다.' });
    }
  };

  const getPriorityVariant = (p: NoticePriority): 'red' | 'neutral' => {
    switch (p) {
      case 'HIGH': return 'red';
      case 'NORMAL': return 'neutral';
      case 'LOW': return 'neutral';
    }
  };

  const getPriorityText = (p: NoticePriority) => {
    switch (p) {
      case 'HIGH': return '긴급';
      case 'NORMAL': return '일반';
      case 'LOW': return '낮음';
    }
  };

  // 로딩 중
  if (isLoading && notices.length === 0 && viewMode === 'list') {
    return (
      <Card padding={0}>
        <Loading variant="rows" label="공지사항을 불러오는 중..." />
      </Card>
    );
  }

  return (
    <>
      <AlertContainer />
      <ConfirmContainer />

      {viewMode === 'list' ? (
        /* === 목록 뷰 === */
        <div style={{ display: 'flex', flex: 1, minHeight: 0, flexDirection: 'column', gap: 'var(--spacing-4)', width: '100%' }}>
          {/* 헤더 */}
          <PageHeader
            title="공지사항"
            description="직원들에게 중요한 소식을 전달합니다"
            actions={
              <HStack gap={2} vAlign="center">
                <RefreshButton size="sm" onRefresh={loadNotices} isDisabled={isLoading} />
                {canManage && (
                  <Button
                    label="새 공지 작성"
                    variant="primary"
                    size="sm"
                    icon={<Icon icon={FiPlus} size="sm" />}
                    onClick={() => router.push('/admin/notice/new')}
                  />
                )}
              </HStack>
            }
          />

          {/* 카드: 탭 + 검색 + 목록 */}
          <div className="carev-notice-listwrap" style={{ width: '100%' }}>
            <Card padding={0} height="100%">
              {/* 탭 — 비관리자는 항상 게시된 공지만 보이므로 전체/게시 구분이 무의미해 탭 자체를 숨긴다 */}
              {canManage && (
                <>
                  <div style={{ padding: 'var(--spacing-4)' }}>
                    <SegmentedControl
                      value={activeTab}
                      onChange={(v) => setActiveTab(v as TabType)}
                      label="공지 필터"
                    >
                      <SegmentedControlItem value="all" label={`전체 (${stats.total})`} />
                      <SegmentedControlItem value="published" label={`게시중 (${stats.published})`} />
                    </SegmentedControl>
                  </div>

                  <Divider />
                </>
              )}

              {/* 검색 */}
              <div style={{ padding: 'var(--spacing-4)' }}>
                <div style={{ width: '100%' }}>
                  <TextInput
                    label="검색"
                    isLabelHidden
                    width="100%"
                    value={searchQuery}
                    onChange={(value) => setSearchQuery(value)}
                    placeholder="제목, 내용 검색"
                    startIcon={FiSearch}
                  />
                </div>
              </div>

              <Divider />

              {/* 목록 — 남은 높이를 채우고 목록만 스크롤. 카드 여러 장 대신 하나의 표면 안에서
                  구분선으로 나눈다(ApprovalManagement 결재 목록과 같은 규칙) */}
              <div className="carev-notice-list">
                {notices.length > 0 || visibleOfficialNotices.length > 0 ? (
                  <VStack gap={0} width="100%">
                    {/* 케어브이 시스템 공지 — 커뮤니티 [운영] 글. 클릭하면 커뮤니티에서 전문을 본다 */}
                    {visibleOfficialNotices.map((n, idx) => (
                      <Fragment key={`official-${n.id}`}>
                        {idx > 0 && <Divider />}
                        <button
                          type="button"
                          className="carev-row"
                          aria-label={`케어브이 공지 열기: ${n.title}`}
                          onClick={() => (onOpenPlazaPost
                            ? onOpenPlazaPost(n.id)
                            : window.open(`/plaza?post=${n.id}`, '_blank', 'noopener'))}
                          style={{
                            appearance: 'none',
                            font: 'inherit',
                            color: 'inherit',
                            textAlign: 'left',
                            width: '100%',
                            padding: 'var(--spacing-4)',
                            border: 'none',
                            cursor: 'pointer',
                            background: 'transparent',
                          }}
                        >
                          {/* 큰 민트 면 대신 배지 하나로 출처를 알린다 — 기관 공지와 구분은 '운영' 배지 +
                              아래 '커뮤니티에서 보기' 문구, 그리고 클릭 시 다른 화면(커뮤니티)으로
                              넘어간다는 걸 알리는 외부 링크 아이콘이 진다 */}
                          <HStack gap={3} vAlign="start">
                            <Icon icon={FiExternalLink} size="md" color="tertiary" />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <VStack gap={2} align="start">
                                <HStack gap={2} vAlign="center" wrap="wrap">
                                  <Badge variant="neutral" label="운영" />
                                  <Text type="body" weight="semibold" color="primary" maxLines={1}>{n.title}</Text>
                                </HStack>
                                <HStack gap={3} vAlign="center" wrap="wrap">
                                  <Text type="supporting">{n.displayAuthor}</Text>
                                  <Text type="supporting">{formatListDateTime(n.createdAt) || '-'}</Text>
                                  <Text type="supporting">커뮤니티에서 보기</Text>
                                </HStack>
                              </VStack>
                            </div>
                            <Icon icon="chevronRight" size="md" color="tertiary" />
                          </HStack>
                        </button>
                      </Fragment>
                    ))}
                    {visibleOfficialNotices.length > 0 && notices.length > 0 && <Divider />}
                    {notices.map((n, idx) => (
                      <Fragment key={n.id}>
                        {idx > 0 && <Divider />}
                        <motion.button
                          type="button"
                          className="carev-row"
                          aria-label={`공지 열기: ${n.title}`}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          onClick={() => handleSelectNotice(n.id)}
                          style={{
                            appearance: 'none',
                            font: 'inherit',
                            color: 'inherit',
                            textAlign: 'left',
                            width: '100%',
                            padding: 'var(--spacing-4)',
                            border: 'none',
                            cursor: 'pointer',
                            background: 'transparent',
                          }}
                        >
                          <HStack gap={3} vAlign="start">
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <VStack gap={2} align="start">
                                <HStack gap={2} vAlign="center" wrap="wrap">
                                  <Text type="body" weight="semibold" color="primary" maxLines={1}>{n.title}</Text>
                                  {/* 큰 민트 면 대신 핀 배지로 고정 여부를 알린다 — 커뮤니티(PlazaBoard)의
                                      고정글 배지와 같은 아이콘·문구를 써서 화면 전체에서 규칙을 맞춘다 */}
                                  {n.isPinned && (
                                    <Badge variant="neutral" icon={<Icon icon={IconPinned} size="xsm" />} label="고정" />
                                  )}
                                  {/* '일반'은 공지 대부분의 기본값이라 배지로 찍으면 거의 모든 줄에 같은 라벨이 붙어 정보가 아니게 된다. 눈에 띄어야 할 우선순위만 배지로 남긴다 */}
                                  {n.priority !== 'NORMAL' && (
                                    <Badge variant={getPriorityVariant(n.priority)} label={getPriorityText(n.priority)} />
                                  )}
                                </HStack>
                                <Text type="supporting" maxLines={2}>{richTextToPlain(n.content)}</Text>
                                <HStack gap={3} vAlign="center" wrap="wrap">
                                  <HStack gap={1.5} vAlign="center">
                                  {/* 서버가 작성자 이름을 '관리자'로 고정하는 경우가 있어 그때는 사진을 붙이지 않는다 */}
                                  {n.authorName && n.authorName !== '관리자' && (
                                    <MemberAvatar
                                      name={n.authorName}
                                      id={n.authorId?.includes('@') ? undefined : n.authorId}
                                      email={n.authorId?.includes('@') ? n.authorId : undefined}
                                      size={20}
                                    />
                                  )}
                                    <Text type="supporting">작성자: {n.authorName}</Text>
                                  </HStack>
                                  <Text type="supporting">{formatListDateTime(n.createdAt) || '-'}</Text>
                                  <HStack gap={1} vAlign="center">
                                    <Icon icon={FiEye} size="sm" color="secondary" />
                                    <Text type="supporting">{n.viewCount}</Text>
                                  </HStack>
                                </HStack>
                              </VStack>
                            </div>
                            <Icon icon="chevronRight" size="md" color="tertiary" />
                          </HStack>
                        </motion.button>
                      </Fragment>
                    ))}
                  </VStack>
                ) : (
                  <div style={{ padding: 'var(--spacing-5)', height: '100%' }}>
                    <VStack align="center" width="100%" height="100%" justify="center">
                      <div style={{ width: '100%' }}>
                        <EmptyState
                          icon={<Icon icon={FiBell} size="lg" />}
                          title="공지사항이 없습니다"
                          description={canManage ? '새 공지를 쓰면 직원 모두에게 보입니다' : '새 공지가 올라오면 여기에 보입니다'}
                          actions={canManage ? (
                            <Button
                              label="새 공지 작성"
                              variant="primary"
                              size="sm"
                              icon={<Icon icon={FiPlus} size="sm" />}
                              onClick={() => router.push('/admin/notice/new')}
                            />
                          ) : undefined}
                        />
                      </div>
                    </VStack>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </div>
      ) : (
        /* === 상세 뷰 === */
        <Card padding={0}>
          {/* 상세 헤더 */}
          <div style={{ padding: 'var(--spacing-4)' }}>
            <HStack gap={3} hAlign="between" vAlign="center" width="100%">
              <Button
                label="목록으로"
                variant="ghost"
                size="sm"
                icon={<Icon icon="chevronLeft" size="sm" />}
                onClick={handleBackToList}
              />
              {isEditing ? (
                <HStack gap={2} vAlign="center">
                  <Button label="취소" variant="secondary" onClick={() => { setIsEditing(false); attach.reset(notice?.attachments || []); }} isDisabled={isSubmitting} />
                  <Button label="저장" variant="primary" onClick={handleUpdate} isLoading={isSubmitting} isDisabled={isSubmitting} />
                </HStack>
              ) : (
                <HStack gap={2} vAlign="center">
                  {canManage && (
                    <Button label="삭제" variant="destructive" onClick={() => setShowDeleteConfirm(true)} />
                  )}
                  {canManage && (
                    <Button label="수정" variant="primary" onClick={() => setIsEditing(true)} />
                  )}
                </HStack>
              )}
            </HStack>
          </div>

          <Divider />

          {/* 상세 본문 */}
          <div style={{ padding: 'var(--spacing-5)' }}>
            {isLoadingDetail ? (
              <Loading size="inline" height={160} label="공지 내용을 불러오는 중..." />
            ) : notice ? (
              isEditing ? (
                /* 수정 모드 — 폼 어디서든 사진을 붙여넣거나 끌어다 놓을 수 있다 */
                <VStack gap={4} align="start" width="100%" {...attach.bind}>
                  <div style={{ width: '100%' }}>
                    <TextInput label="제목" value={title} onChange={(value) => setTitle(value)} />
                  </div>
                  <div style={{ width: '100%' }}>
                    {/* 작성 화면과 같은 서식 에디터 — 평문 TextArea로 열면 서식 공지의 HTML 소스가 그대로 보인다 */}
                    <RichTextEditor value={content} onChange={(html) => setContent(html)} minHeight={220} />
                  </div>
                  <NoticeAttachmentTray items={attach.items} isDragging={attach.isDragging} onPickFiles={attach.addFiles} onRemove={attach.remove} />
                  <HStack gap={4} vAlign="end" wrap="wrap" width="100%">
                    <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                      <Selector
                        label="우선순위"
                        value={priority}
                        onChange={(value) => setPriority(value as NoticePriority)}
                        options={[
                          { value: 'HIGH', label: '긴급' },
                          { value: 'NORMAL', label: '일반' },
                          { value: 'LOW', label: '낮음' },
                        ]}
                      />
                    </div>
                    <div style={{ flex: '1 1 200px', minWidth: 0, paddingBottom: 'var(--spacing-2)' }}>
                      <CheckboxInput label="상단 고정" value={isPinned} onChange={(checked) => setIsPinned(checked)} />
                    </div>
                  </HStack>
                </VStack>
              ) : (
                /* 보기 모드 */
                <VStack gap={4} align="start" width="100%">
                  <HStack gap={2} vAlign="center">
                    {notice.isPinned && <Icon icon={FiStar} size="sm" color="accent" />}
                    <Badge variant={getPriorityVariant(notice.priority)} label={getPriorityText(notice.priority)} />
                  </HStack>
                  <Heading level={2}>{notice.title}</Heading>
                  <HStack gap={4} vAlign="center" wrap="wrap">
                    <HStack gap={1.5} vAlign="center">
                      {/* 서버가 작성자 이름을 '관리자'로 고정하는 경우가 있어 그때는 사진을 붙이지 않는다 */}
                      {notice.authorName && notice.authorName !== '관리자' && (
                        <MemberAvatar
                          name={notice.authorName}
                          id={notice.authorId?.includes('@') ? undefined : notice.authorId}
                          email={notice.authorId?.includes('@') ? notice.authorId : undefined}
                          size={20}
                        />
                      )}
                      <Text type="supporting">작성자: {notice.authorName}</Text>
                    </HStack>
                    <Text type="supporting">{(formatListDateTime(notice.createdAt) || '-')}</Text>
                    <HStack gap={1} vAlign="center">
                      <Icon icon={FiEye} size="sm" color="secondary" />
                      <Text type="supporting">{notice.viewCount}</Text>
                    </HStack>
                  </HStack>

                  <div style={{ width: '100%' }}>
                    <Divider />
                  </div>

                  {isRichText(notice.content) ? (
                    <div
                      className="carev-richtext-view"
                      style={{ width: '100%', fontSize: 'var(--font-size-base)', color: 'var(--color-text-primary)' }}
                      /* 이미 저장된 글도 그릴 때 정규화 — 수정 전까지 세로로 늘어난 채로 두지 않는다 */
                      dangerouslySetInnerHTML={{ __html: normalizeEditorHtml(sanitizeRichText(notice.content)) }}
                    />
                  ) : (
                    <div style={{ width: '100%', whiteSpace: 'pre-wrap' }}>
                      <Text type="body">{notice.content}</Text>
                    </div>
                  )}

                  {/* 첨부 — 사진 격자 + 파일 목록 */}
                  <NoticeAttachmentView attachments={notice.attachments} />

                  {/* 읽은 사람 섹션 */}
                  <div style={{ width: '100%' }}>
                    <Divider />
                  </div>
                  <VStack gap={3} align="start" width="100%">
                    <HStack gap={2} vAlign="center">
                      <Icon icon={FiUsers} size="md" color="secondary" />
                      <Heading level={4}>읽은 사람 {readers.length > 0 && `(${readers.length}명)`}</Heading>
                    </HStack>
                    {readers.length > 0 ? (
                      <HStack gap={3} wrap="wrap">
                        {readers.map((reader) => (
                          <HStack key={reader.id} gap={1.5} vAlign="center">
                            <Avatar name={reader.userName || '?'} src={reader.profileImageUrl || undefined} size="xsmall" />
                            <Text type="body">{reader.userName}</Text>
                            <Text type="supporting">{(formatListDateTime(reader.readAt) || '-')}</Text>
                          </HStack>
                        ))}
                      </HStack>
                    ) : (
                      <Text type="supporting">아직 읽은 사람이 없습니다</Text>
                    )}
                  </VStack>

                  {/* 댓글 섹션 */}
                  <div style={{ width: '100%' }}>
                    <Divider />
                  </div>
                  <VStack gap={4} align="start" width="100%">
                    <HStack gap={2} vAlign="center">
                      <Icon icon={FiMessageSquare} size="md" color="secondary" />
                      <Heading level={4}>댓글 {comments.length > 0 && `(${comments.length})`}</Heading>
                    </HStack>

                    {/* 댓글 작성 */}
                    <HStack gap={3} vAlign="end" width="100%">
                      <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                        <TextArea
                          label="댓글"
                          isLabelHidden
                          value={newComment}
                          onChange={(value) => setNewComment(value)}
                          placeholder="댓글을 입력하세요..."
                          rows={2}
                        />
                      </div>
                      <Button
                        label="등록"
                        variant="primary"
                        onClick={handleSubmitComment}
                        isDisabled={isSubmittingComment || !newComment.trim()}
                        isLoading={isSubmittingComment}
                      />
                    </HStack>

                    {/* 댓글 목록 */}
                    {comments.length > 0 ? (
                      <VStack gap={4} align="start" width="100%">
                        {comments.map((comment) => (
                          <HStack key={comment.id} gap={3} vAlign="start" width="100%">
                            <Avatar name={comment.authorName || '?'} src={comment.profileImageUrl || undefined} size="small" />
                            <StackItem size="fill">
                              <HStack gap={2} vAlign="center" width="100%">
                                <Text type="body" weight="medium">{comment.authorName}</Text>
                                <StackItem size="fill">
                                  <Text type="supporting">{(formatListDateTime(comment.createdAt) || '-')}</Text>
                                </StackItem>
                                <Button
                                  label="삭제"
                                  variant="ghost"
                                  size="sm"
                                  isIconOnly
                                  icon={<Icon icon={FiTrash2} size="sm" />}
                                  onClick={() => handleDeleteComment(comment.id)}
                                />
                              </HStack>
                              <Text type="body">{comment.content}</Text>
                            </StackItem>
                          </HStack>
                        ))}
                      </VStack>
                    ) : (
                      <Center width="100%" height="64px">
                        <Text type="supporting">아직 댓글이 없습니다</Text>
                      </Center>
                    )}
                  </VStack>
                </VStack>
              )
            ) : (
              <Center width="100%" height="160px">
                <Text type="supporting">공지사항을 찾을 수 없습니다</Text>
              </Center>
            )}
          </div>
        </Card>
      )}

      {/* 삭제 확인 모달 */}
      <Dialog
        isOpen={showDeleteConfirm}
        onOpenChange={(o) => { if (!o) setShowDeleteConfirm(false); }}
        purpose="required"
        width={440}
        {...sheetProps}
      >
        <Layout
          header={<DialogHeader title="공지사항 삭제" onOpenChange={(o) => { if (!o) setShowDeleteConfirm(false); }} />}
          content={
            <LayoutContent>
              <HStack gap={3} vAlign="start">
                <Icon icon={FiAlertTriangle} size="md" color="error" />
                <Text type="body">이 공지사항을 삭제하시겠습니까? 삭제된 공지사항은 복구할 수 없습니다.</Text>
              </HStack>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end">
                <Button label="취소" variant="secondary" onClick={() => setShowDeleteConfirm(false)} isDisabled={isSubmitting} />
                <Button label="삭제" variant="destructive" onClick={handleDelete} isLoading={isSubmitting} isDisabled={isSubmitting} />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>
    </>
  );
}
