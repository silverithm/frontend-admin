'use client';

import { Fragment, memo, useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack, StackItem } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import PageHeader from './PageHeader';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { TextArea } from '@astryxdesign/core/TextArea';
import { Selector } from '@astryxdesign/core/Selector';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Divider } from '@astryxdesign/core/Divider';
import { Loading } from './Loading';
import { useStaggerOnce } from '@/hooks/useStaggerOnce';
import { Icon } from '@astryxdesign/core/Icon';
import { FiInbox, FiSearch } from 'react-icons/fi';
import { useAlert } from './Alert';
import {
  getVoiceMessages,
  updateVoiceMessage,
  VoiceMessageItem,
} from '@/lib/apiService';
import { formatListDateTime } from '@/lib/formatDate';

const STATUS_VARIANT: Record<string, 'neutral' | 'blue' | 'green' | 'yellow'> = {
  RECEIVED: 'neutral',
  IN_REVIEW: 'blue',
  RESOLVED: 'green',
  ON_HOLD: 'yellow',
};

function statusOptions(type: VoiceMessageItem['type']) {
  return [
    { value: 'RECEIVED', label: '접수' },
    { value: 'IN_REVIEW', label: '확인중' },
    { value: 'RESOLVED', label: type === 'SUGGESTION' ? '반영됨' : '조치완료' },
    { value: 'ON_HOLD', label: '보류' },
  ];
}

function statusLabel(item: VoiceMessageItem): string {
  const found = statusOptions(item.type).find((o) => o.value === item.status);
  return found ? found.label : item.status;
}

interface VoiceBoxItemProps {
  item: VoiceMessageItem;
  isExpanded: boolean;
  draftStatus: string;
  draftReply: string;
  isSaving: boolean;
  onToggleExpand: (id: number) => void;
  onDraftChange: (id: number, next: { status: string; reply: string }) => void;
  onSave: (id: number, status: string, reply: string) => void;
}

// 항목 하나. 다른 항목 편집(drafts 갱신)으로 전체 리스트가 리렌더되지 않도록 memo로 격리한다.
// draftStatus/draftReply를 객체가 아닌 원시값 prop으로 받아야 얕은 비교가 실제로 걸러진다.
function VoiceBoxItemComponent({
  item,
  isExpanded,
  draftStatus,
  draftReply,
  isSaving,
  onToggleExpand,
  onDraftChange,
  onSave,
}: VoiceBoxItemProps) {
  // 카드 여러 장 대신 한 표면 안의 한 행 — 바깥(VoiceBoxAdmin)에서 Card padding=0 + Divider로 감싼다
  return (
    <div className="carev-row" style={{ padding: 'var(--spacing-4)' }}>
      <VStack gap={2}>
        <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
          {/* 좁은 폭(320px)에서는 상태·단추 묶음이 아랫줄로 내려가고 제목이 한 줄을 다 쓴다.
              390px처럼 다 들어가는 폭에서는 예전처럼 한 줄 — 제목은 낱말 단위로만 꺾인다 */}
          <HStack gap={2} vAlign="center" style={{ flex: '1 1 160px', minWidth: 0 }}>
            <Badge
              variant="neutral"
              label={item.type === 'GRIEVANCE' ? '고충·신고' : '건의'}
            />
            <Text weight="semibold" className="carev-keep-all" style={{ minWidth: 0 }}>{item.title}</Text>
          </HStack>
          <HStack gap={2} vAlign="center">
            <Badge variant={STATUS_VARIANT[item.status] ?? 'neutral'} label={statusLabel(item)} />
            {/* 이미 조치완료(반영됨)인 글까지 '처리하기'로 두드러지면 아직 할 일이 남은 것처럼
                보인다. 완료된 글은 답변을 확인·수정하는 덜 두드러진 동작으로 낮춘다.
                펼치고 접는 동작(처리 다이얼로그)은 상태와 무관하게 그대로다 */}
            <Button
              label={isExpanded ? '접기' : item.status === 'RESOLVED' ? '답변 보기' : '처리하기'}
              variant="secondary"
              size="sm"
              aria-expanded={isExpanded}
              onClick={() => onToggleExpand(item.id)}
            />
          </HStack>
        </HStack>
        {/* 익명 글은 authorName이 비어 있어 그대로 이어붙이면 "· 2026년…"처럼 점으로
            시작했다. 익명일 땐 '익명'으로 표기하고, 항목이 있는 것끼리만 가운뎃점으로 잇는다 */}
        <Text type="supporting" color="secondary">
          {[
            item.isAnonymous || !item.authorName ? '익명' : item.authorName,
            item.createdAt ? formatListDateTime(item.createdAt) : null,
          ].filter(Boolean).join(' · ')}
        </Text>
        {/* 띄어쓰기 없는 긴 토큰(URL 등)도 카드 밖으로 넘치지 않게 줄바꿈 보호 */}
        <Text type="body" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {item.content}
        </Text>

        {isExpanded && (
          <>
            {/* Card 중첩 금지 — 처리 패널은 안쪽 Card 대신 Divider로만 구분 */}
            <Divider />
            <VStack gap={3}>
              <Selector
                label="처리 상태"
                value={draftStatus}
                onChange={(value) => onDraftChange(item.id, { status: value || draftStatus, reply: draftReply })}
                options={statusOptions(item.type)}
              />
              <TextArea
                label="답변 (작성자에게 표시됩니다)"
                value={draftReply}
                onChange={(value) => onDraftChange(item.id, { status: draftStatus, reply: value })}
                placeholder="처리 결과나 답변을 남겨주세요."
                rows={3}
              />
              <HStack gap={2} hAlign="end">
                <Button
                  label={isSaving ? '저장 중...' : '저장'}
                  variant="primary"
                  size="sm"
                  isLoading={isSaving}
                  onClick={() => onSave(item.id, draftStatus, draftReply)}
                />
              </HStack>
            </VStack>
          </>
        )}
      </VStack>
    </div>
  );
}

const VoiceBoxItem = memo(VoiceBoxItemComponent);

/** 관리자용 고충·건의함 — 접수 목록 열람(기관 관리자 전용)과 상태 변경·답변 */
export default function VoiceBoxAdmin() {
  const { showAlert, AlertContainer } = useAlert();

  const [filter, setFilter] = useState<'all' | 'GRIEVANCE' | 'SUGGESTION'>('all');
  // 화면에서 거르는 검색·상태 필터 — ApprovalManagement 결재 신청 화면과 같은 방식(서버 재조회 없이 클라이언트에서 거른다)
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | VoiceMessageItem['status']>('all');
  const [messages, setMessages] = useState<VoiceMessageItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // 처음 불러온 뒤 한 번만 위 8줄이 차례로 떠오른다(globals.css 반응 C) — 거르기·저장 뒤에는 다시 흔들리지 않는다
  const staggerClass = useStaggerOnce(!isLoading);
  // 항목별 편집 상태 (상태·답변 초안)
  const [drafts, setDrafts] = useState<Record<number, { status: string; reply: string }>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getVoiceMessages('admin', filter === 'all' ? undefined : filter);
      setMessages(Array.isArray(data) ? data : (data.messages || []));
      // 서버 최신값으로 갱신됐으므로 로컬 편집 초안은 폐기한다 (stale 값 노출 방지)
      setDrafts({});
      setExpandedId(null);
    } catch (error) {
      console.error('[VoiceBox] 목록 조회 실패:', error);
      const message = error instanceof Error && error.message ? error.message : '목록 조회에 실패했습니다.';
      showAlert({ type: 'error', title: '조회 실패', message });
    } finally {
      setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const draftFor = (item: VoiceMessageItem) =>
    drafts[item.id] ?? { status: item.status, reply: item.adminReply ?? '' };

  // 항목 컴포넌트에 넘기는 콜백은 참조가 고정돼야 memo가 실제로 리렌더를 막는다.
  // 자식이 이미 현재 draft 값(status/reply)을 함께 넘기므로 여기선 messages를 조회할 필요가 없다.
  const handleToggleExpand = useCallback((id: number) => {
    setExpandedId((prev) => (prev === id ? null : id));
  }, []);

  const handleDraftChange = useCallback((id: number, next: { status: string; reply: string }) => {
    setDrafts((prev) => ({ ...prev, [id]: next }));
  }, []);

  const handleSaveDraft = useCallback(async (id: number, status: string, reply: string) => {
    setSavingId(id);
    try {
      await updateVoiceMessage(id, { status, adminReply: reply });
      showAlert({ type: 'success', title: '저장 완료', message: '처리 내용이 저장되었습니다. 작성자가 상태와 답변을 확인할 수 있습니다.' });
      load();
    } catch (error) {
      console.error('[VoiceBox] 저장 실패:', error);
      showAlert({ type: 'error', title: '저장 실패', message: '처리 내용 저장에 실패했습니다.' });
    } finally {
      setSavingId(null);
    }
  }, [load, showAlert]);

  const counts = {
    grievance: messages.filter((m) => m.type === 'GRIEVANCE').length,
    suggestion: messages.filter((m) => m.type === 'SUGGESTION').length,
  };

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!q) return true;
      const author = m.isAnonymous || !m.authorName ? '익명' : m.authorName;
      return (
        (m.title || '').toLowerCase().includes(q) ||
        (m.content || '').toLowerCase().includes(q) ||
        author.toLowerCase().includes(q)
      );
    });
  }, [messages, statusFilter, searchQuery]);

  return (
    <VStack gap={4} height="100%">
      <PageHeader
        title="고충·건의함"
        description="직원들이 남긴 고충·신고와 건의를 확인하고 처리합니다."
      />

      <div style={{ alignSelf: 'flex-start', flexShrink: 0, maxWidth: '100%', overflowX: 'auto' }}>
      <SegmentedControl value={filter} onChange={(v) => setFilter(v as typeof filter)} label="유형 필터">
        <SegmentedControlItem value="all" label={`전체 (${messages.length})`} />
        <SegmentedControlItem value="GRIEVANCE" label={`고충·신고 (${counts.grievance})`} />
        <SegmentedControlItem value="SUGGESTION" label={`건의 (${counts.suggestion})`} />
      </SegmentedControl>
      </div>

      {/* 검색·상태 필터 — ApprovalManagement 결재 신청 화면과 같은 배치(회색 바닥 위 흰 카드) */}
      <Card padding={3}>
        <HStack gap={3} vAlign="end" hAlign="between" wrap="wrap">
          <div style={{ width: 200 }}>
            <Selector
              label="처리 상태"
              value={statusFilter}
              onChange={(value) => setStatusFilter((value || 'all') as typeof statusFilter)}
              options={[
                { value: 'all', label: '전체 상태' },
                { value: 'RECEIVED', label: '접수' },
                { value: 'IN_REVIEW', label: '확인중' },
                { value: 'RESOLVED', label: '처리완료' },
                { value: 'ON_HOLD', label: '보류' },
              ]}
            />
          </div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <TextInput
              label="검색"
              isLabelHidden width="100%"
              startIcon={FiSearch}
              value={searchQuery}
              onChange={(value) => setSearchQuery(value)}
              placeholder="제목, 내용, 작성자 검색"
            />
          </div>
        </HStack>
      </Card>

      {isLoading ? (
        <StackItem size="fill">
          {/* 처음 불러오는 동안 목록 뼈대 — 들어올 목록(Card padding 0 + 구분선 줄)과 같은 표면에 그린다 */}
          <Card padding={0} height="100%">
            <Loading variant="rows" height="100%" label="불러오는 중..." />
          </Card>
        </StackItem>
      ) : messages.length === 0 ? (
        <StackItem size="fill">
          <Card padding={10} height="100%">
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <EmptyState
                icon={<Icon icon={FiInbox} size="lg" />}
                title="접수된 항목이 없습니다"
                description="직원들이 고충·건의를 남기면 이곳에 표시됩니다"
              />
            </div>
          </Card>
        </StackItem>
      ) : visibleMessages.length === 0 ? (
        <StackItem size="fill">
          <Card padding={10} height="100%">
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <EmptyState
                icon={<Icon icon={FiSearch} size="lg" />}
                title="검색 결과가 없습니다"
                description="검색어나 상태 필터를 바꿔 보세요"
              />
            </div>
          </Card>
        </StackItem>
      ) : (
        /* 카드 여러 장 대신 하나의 표면 안에서 구분선으로 나눈다(ApprovalManagement 결재 목록과 같은 규칙) */
        <Card padding={0}>
          <VStack gap={0} className={staggerClass}>
            {visibleMessages.map((item, idx) => {
              const draft = draftFor(item);
              return (
                <Fragment key={item.id}>
                  {idx > 0 && <Divider />}
                  <VoiceBoxItem
                    item={item}
                    isExpanded={expandedId === item.id}
                    draftStatus={draft.status}
                    draftReply={draft.reply}
                    isSaving={savingId === item.id}
                    onToggleExpand={handleToggleExpand}
                    onDraftChange={handleDraftChange}
                    onSave={handleSaveDraft}
                  />
                </Fragment>
              );
            })}
          </VStack>
        </Card>
      )}

      <AlertContainer />
    </VStack>
  );
}
