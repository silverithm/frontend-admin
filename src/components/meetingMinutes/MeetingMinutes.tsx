'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FiFileText, FiPlus, FiSearch, FiSettings } from 'react-icons/fi';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Divider } from '@astryxdesign/core/Divider';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Icon } from '@astryxdesign/core/Icon';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import PageHeader from '@/components/PageHeader';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Loading } from '@/components/Loading';
import MeetingMinutesDetail from '@/components/meetingMinutes/MeetingMinutesDetail';
import MeetingMinutesForm from '@/components/meetingMinutes/MeetingMinutesForm';
import MeetingMinutesTemplateSettings from '@/components/meetingMinutes/MeetingMinutesTemplateSettings';
import MemberAvatar from '@/components/MemberAvatar';
import {
  getMeetingMinutesById,
  getMeetingMinutesList,
  listMeetingMinutesTemplates,
} from '@/lib/apiService';
import { filterMinutesByTitle, groupMinutesByMonth } from '@/lib/meetingMinutesList';
import {
  MEETING_MINUTES_STATUS_LABEL,
  MeetingMinutes as MeetingMinutesModel,
  MinutesTemplate,
} from '@/types/meetingMinutes';

interface MeetingMinutesProps {
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

type DialogMode =
  | { kind: 'closed' }
  | { kind: 'form'; initial: MeetingMinutesModel | null }
  | { kind: 'detail'; minutes: MeetingMinutesModel }
  | { kind: 'template' };

function formatWhen(minutes: MeetingMinutesModel): string {
  const date = minutes.meetingStartAt.slice(0, 10);
  const time = minutes.meetingStartAt.slice(11, 16);
  return `${date} ${time}`;
}

/**
 * 편의기능 > 회의록.
 * 회의를 녹음·기록하고 AI로 정리한 뒤, 참석자들에게 알림을 보내 서명을 모은다.
 * 완료된 회의록은 전자결재 문서함에 완결 문서로 들어간다.
 */
export default function MeetingMinutes({ onNotification }: MeetingMinutesProps) {
  const [items, setItems] = useState<MeetingMinutesModel[]>([]);
  const [templates, setTemplates] = useState<MinutesTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dialog, setDialog] = useState<DialogMode>({ kind: 'closed' });
  const [search, setSearch] = useState('');

  const sections = useMemo(
    () => groupMinutesByMonth(filterMinutesByTitle(items, search)),
    [items, search],
  );

  const reload = useCallback(async () => {
    try {
      const [list, templateList] = await Promise.all([
        getMeetingMinutesList(),
        listMeetingMinutesTemplates(),
      ]);
      setItems(list);
      setTemplates(templateList);
    } catch (error) {
      console.error('회의록 목록 로드 실패:', error);
      onNotification('회의록을 불러오지 못했어요. 잠시 후 새로고침해 주세요.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [onNotification]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const openDetail = async (id: number) => {
    try {
      const minutes = await getMeetingMinutesById(id);
      setDialog({ kind: 'detail', minutes });
    } catch (error) {
      onNotification(error instanceof Error ? error.message : '회의록을 열지 못했어요.', 'error');
    }
  };

  const closeAndReload = () => {
    setDialog({ kind: 'closed' });
    void reload();
  };

  if (isLoading) {
    return <Loading size="inline" label="회의록을 불러오는 중..." />;
  }

  return (
    <VStack gap={4}>
      {/* 머리글 */}
      <PageHeader
        title="회의록"
        description="녹음하며 기록하고, AI로 정리하고, 참석자 서명까지 한 번에."
        actions={
          <HStack gap={2}>
            <Button
              label="양식 관리"
              variant="ghost"
              icon={<FiSettings />}
              onClick={() => setDialog({ kind: 'template' })}
            />
            <Button
              label="회의록 작성"
              variant="primary"
              icon={<FiPlus />}
              onClick={() => setDialog({ kind: 'form', initial: null })}
            />
          </HStack>
        }
      />

      {/* 목록 */}
      {items.length === 0 ? (
        <EmptyState
          icon={<Icon icon={FiFileText} size="lg" color="tertiary" />}
          title="아직 회의록이 없습니다"
          description="회의록 작성을 눌러 첫 회의를 기록해 보세요. 녹음하면 실시간 자막이 쌓이고, AI가 섹션별로 정리해 줍니다."
        />
      ) : (
        <>
          <div style={{ width: '100%' }}>
            <TextInput label="회의록 검색" isLabelHidden width="100%" placeholder="회의록 제목 검색" startIcon={FiSearch} hasClear value={search} onChange={(v) => setSearch(v)} />
          </div>
          {sections.length === 0 && (
            <EmptyState
              icon={<Icon icon={FiFileText} size="lg" color="tertiary" />}
              title="검색 결과가 없습니다"
              description="다른 검색어로 시도해보세요."
              actions={<Button label="전체 보기" variant="secondary" size="sm" onClick={() => setSearch('')} />}
            />
          )}
          {sections.map((section) => (
            <VStack key={section.key} gap={2}>
              <Text type="label" weight="semibold" color="secondary">{section.label} · {section.items.length}</Text>
              {/* 예전엔 회의록마다 독립된 카드라 흰 덩어리가 여러 장 떠 있었다. 결재 관리와
                  같은 방식으로 한 표면 안에 구분선으로 나눈다 — 월별로 표면을 나눈다. */}
              <Card padding={0}>
                <VStack gap={0}>
                  {section.items.map((minutes, rowIndex) => (
                    <div key={minutes.id}>
                      {rowIndex > 0 && <Divider />}
                      <ClickableCard
                        label={`${minutes.title} 회의록 열기`}
                        onClick={() => void openDetail(minutes.id)}
                        padding={4}
                        variant="transparent"
                      >
                      <HStack gap={3} vAlign="center" hAlign="between">
                        <VStack gap={0.5}>
                          <HStack gap={2} vAlign="center">
                            <Badge
                              variant={minutes.status === 'COMPLETED' ? 'green'
                                : minutes.status === 'REGISTERED' ? 'blue' : 'neutral'}
                              label={MEETING_MINUTES_STATUS_LABEL[minutes.status]}
                            />
                            <Text type="body" weight="medium">{minutes.title}</Text>
                          </HStack>
                          <HStack gap={1.5} vAlign="center" wrap="wrap">
                            <Text type="supporting" color="secondary">
                              {formatWhen(minutes)}{minutes.location ? ` · ${minutes.location}` : ''} ·
                            </Text>
                            <MemberAvatar name={minutes.authorName} id={minutes.authorRefId} type={minutes.authorType} size={20} />
                            <Text type="supporting" color="secondary">{minutes.authorName}</Text>
                          </HStack>
                        </VStack>
                        <Badge
                          variant={minutes.attendeeCount > 0 && minutes.signedCount === minutes.attendeeCount
                            ? 'green' : 'neutral'}
                          label={`서명 ${minutes.signedCount}/${minutes.attendeeCount}`}
                        />
                      </HStack>
                      </ClickableCard>
                    </div>
                  ))}
                </VStack>
              </Card>
            </VStack>
          ))}
        </>
      )}

      {/* 작성/수정 */}
      <Dialog
        isOpen={dialog.kind === 'form'}
        onOpenChange={(open) => { if (!open) closeAndReload(); }}
        purpose="form"
        width={720}
      >
        {/* 머리글까지 폼에 넘긴다 — 저장 버튼을 다른 팝업처럼 하단 고정 푸터에 두려면
            Layout을 폼이 통째로 가져야 한다(본문만 끼우면 버튼이 스크롤 끝에 묻힌다) */}
        {dialog.kind === 'form' ? (
          <MeetingMinutesForm
            header={
              <DialogHeader
                title={dialog.initial ? '회의록 수정' : '회의록 작성'}
                onOpenChange={(open) => { if (!open) closeAndReload(); }}
              />
            }
            templates={templates}
            initial={dialog.initial}
            onDone={() => closeAndReload()}
            onNotification={onNotification}
          />
        ) : <Layout content={<LayoutContent />} />}
      </Dialog>

      {/* 상세 */}
      <Dialog
        isOpen={dialog.kind === 'detail'}
        onOpenChange={(open) => { if (!open) closeAndReload(); }}
        purpose="info"
        width={720}
      >
        {dialog.kind === 'detail' ? (
          <MeetingMinutesDetail
            header={
              <DialogHeader
                title="회의록"
                onOpenChange={(open) => { if (!open) closeAndReload(); }}
              />
            }
            minutes={dialog.minutes}
            onChanged={(minutes) => setDialog({ kind: 'detail', minutes })}
            onEdit={() => setDialog({ kind: 'form', initial: dialog.minutes })}
            onDeleted={closeAndReload}
            onNotification={onNotification}
          />
        ) : <Layout content={<LayoutContent />} />}
      </Dialog>

      {/* 양식 관리 — 회의 성격별로 여러 양식을 만들어 골라 쓴다 */}
      <Dialog
        isOpen={dialog.kind === 'template'}
        onOpenChange={(open) => { if (!open) closeAndReload(); }}
        purpose="form"
        width={800}
      >
        {dialog.kind === 'template' ? (
          <MeetingMinutesTemplateSettings
            header={
              <DialogHeader
                title="회의록 양식 관리"
                onOpenChange={(open) => { if (!open) closeAndReload(); }}
              />
            }
            onClose={closeAndReload}
            onNotification={onNotification}
          />
        ) : <Layout content={<LayoutContent />} />}
      </Dialog>
    </VStack>
  );
}
