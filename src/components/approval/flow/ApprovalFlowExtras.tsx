'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Loading } from '@/components/Loading';
import { useConfirm } from '@/components/ConfirmDialog';
import { approvalStatusBadge } from '@/lib/approvalStatus';
import { getApprovalCirculation, getApprovalRequestById, getApprovalRequesterId, unenforceApproval } from '@/lib/apiService';
import { canEditLinks, linkStatusText, linkTitle } from '@/lib/approvalLinks';
import { formatAuditTime } from '@/lib/approvalAuditText';
import type { ApprovalCirculation, ApprovalRequest } from '@/types/approval';
import type { FormSchema } from '@/types/formSchema';
import OfficialDocument from '../OfficialDocument';
import { CirculateDialog, EnforceDialog, RelatedDocsDialog } from './FlowDialogs';

interface ApprovalFlowExtrasProps {
  approval: ApprovalRequest;
  schema?: FormSchema;
  companyName: string;
  isAdmin: boolean;
}

/**
 * 결재 상세 아래 덧붙는 흐름 기능 — 공람 받음 안내, 관련 문서, 공람 보내기·확인 현황, 시행문.
 *
 * 상세를 열 때 서버 상세(GET)를 한 번 부른다 — 목록에는 관련 문서·시행문·공람 정보가 없고,
 * 열람·공람 읽음 기록이 상세 조회 때 남기 때문이다. 못 불러와도 지금 화면은 그대로다.
 * 쓰지 않는 문서에서는 아무것도 그리지 않는다.
 */
export default function ApprovalFlowExtras({ approval, schema, companyName, isAdmin }: ApprovalFlowExtrasProps) {
  const [detail, setDetail] = useState<ApprovalRequest | null>(null);
  const [dialog, setDialog] = useState<'circulate' | 'links' | 'enforce' | 'preview' | null>(null);
  const [circulation, setCirculation] = useState<ApprovalCirculation | null>(null);
  const [circulationOpen, setCirculationOpen] = useState(false);
  const [circulationError, setCirculationError] = useState('');
  const [isLoadingCirculation, setIsLoadingCirculation] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const { confirm, ConfirmContainer } = useConfirm();

  // 문서가 바뀌면 늦게 온 이전 문서 응답을 버리기 위한 번호
  const seq = useRef(0);
  // 같은 문서를 연달아 읽을 때 늦게 도착한 앞 응답이 뒤 응답을 덮지 않게 하는 번호
  const detailSeq = useRef(0);
  const reload = useCallback(async (): Promise<ApprovalRequest | null> => {
    const mine = seq.current;
    const myRead = ++detailSeq.current;
    try {
      const response = await getApprovalRequestById(String(approval.id));
      const next = (response?.approval ?? response) as ApprovalRequest;
      // 문서가 바뀌었으면 이 응답은 버린다
      if (seq.current !== mine) return null;
      if (detailSeq.current === myRead) setDetail(next);
      return next;
    } catch (e) {
      // 못 불러와도 목록에서 받은 내용으로 계속 쓴다
      console.warn('결재 상세 다시 읽기 실패:', e);
      return null;
    }
  }, [approval.id]);

  useEffect(() => {
    seq.current += 1;
    setDetail(null);
    setCirculation(null);
    setCirculationOpen(false);
    setCirculationError('');
    setIsLoadingCirculation(false);
    setDialog(null);
    setNotice('');
    setError('');
    void reload();
    return () => { seq.current += 1; };
  }, [reload]);

  // 서버 상세에만 있는 흐름 정보만 덮어쓴다 — 나머지는 지금 화면이 쓰던 값 그대로
  const view: ApprovalRequest = detail && String(detail.id) === String(approval.id)
    ? { ...approval, links: detail.links, enforcement: detail.enforcement, circulatedFromName: detail.circulatedFromName }
    : approval;

  const isRequester = String(approval.requesterId) === getApprovalRequesterId();
  const canSend = approval.status === 'APPROVED' && (isRequester || isAdmin);
  const canEnforce = isAdmin && approval.status === 'APPROVED' && !!approval.approvalLine?.length && !approval.isImported;
  const canLink = canEditLinks(approval.status) && (isRequester || isAdmin);
  const links = view.links ?? [];

  const loadCirculation = async () => {
    const mine = seq.current;
    setIsLoadingCirculation(true);
    setCirculationError('');
    try {
      const result = await getApprovalCirculation(approval.id);
      if (seq.current === mine) setCirculation(result);
    } catch (e) {
      if (seq.current === mine) setCirculationError(e instanceof Error ? e.message : '공람 현황을 불러오지 못했어요');
    } finally {
      if (seq.current === mine) setIsLoadingCirculation(false);
    }
  };

  const toggleCirculation = () => {
    const next = !circulationOpen;
    setCirculationOpen(next);
    if (next) void loadCirculation();
  };

  const removeEnforcement = async () => {
    const ok = await confirm({
      title: '시행문 해제',
      message: '시행문을 해제할까요? 해제해도 결재 문서와 결재 기록은 그대로 남아요.',
      confirmText: '해제',
      type: 'warning',
    });
    if (!ok) return;
    try {
      await unenforceApproval(approval.id);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : '시행문을 해제하지 못했어요');
    }
  };

  const nothing = !view.circulatedFromName && links.length === 0 && !canLink && !canSend && !canEnforce && !view.enforcement;
  if (nothing) return <ConfirmContainer />;

  return (
    <>
      {view.circulatedFromName && (
        <Banner status="info" container="section" title={`${view.circulatedFromName}님이 공람으로 보낸 문서예요.`} />
      )}
      {notice && <Banner status="success" container="section" title={notice} />}
      {error && <Banner status="error" container="section" title={error} />}

      {(links.length > 0 || canLink) && (
        <Card variant="muted" padding={3}>
          <VStack gap={2}>
            <HStack gap={2} vAlign="center" hAlign="between">
              <Text type="label" weight="semibold">관련 문서</Text>
              {canLink && <Button label={links.length > 0 ? '관련 문서 고치기' : '관련 문서 연결'} variant="ghost" size="sm" onClick={() => setDialog('links')} />}
            </HStack>
            {links.length === 0 ? (
              <Text type="supporting" color="secondary">함께 봐야 하는 이전 문서를 붙여 둘 수 있어요.</Text>
            ) : links.map((link) => (
              <HStack key={String(link.id)} gap={2} vAlign="center">
                <span style={{ flex: 1, minWidth: 0 }}>
                  <Text weight="medium" color={link.accessible ? undefined : 'secondary'}>{linkTitle(link)}</Text>
                  {link.accessible && link.docNumberDisplay && <Text as="span" type="supporting" color="secondary"> · {link.docNumberDisplay}</Text>}
                </span>
                {link.accessible && link.status && <Badge {...approvalStatusBadge(link.status)} label={linkStatusText(link.status)} />}
              </HStack>
            ))}
          </VStack>
        </Card>
      )}

      {(canSend || canEnforce) && (
        <HStack gap={2} hAlign="end" wrap="wrap">
          {canSend && <Button label="공람 보내기" variant="secondary" size="sm" onClick={() => setDialog('circulate')} />}
          {canSend && <Button label={circulationOpen ? '공람 현황 닫기' : '공람 현황'} variant="ghost" size="sm" onClick={toggleCirculation} />}
          {canEnforce && !view.enforcement && <Button label="시행문 만들기" variant="secondary" size="sm" onClick={() => setDialog('enforce')} />}
        </HStack>
      )}

      {canSend && circulationOpen && (
        <Card variant="muted" padding={3}>
          <VStack gap={2}>
            {isLoadingCirculation ? <Loading size="inline" label="불러오는 중..." /> : circulationError ? (
              <Text type="supporting" color="secondary">{circulationError}</Text>
            ) : !circulation || circulation.items.length === 0 ? (
              <Text type="supporting" color="secondary">아직 공람으로 보낸 적이 없어요.</Text>
            ) : (
              <>
                <Text type="label" weight="semibold">공람 {circulation.total}명 중 {circulation.read}명이 읽었어요</Text>
                {circulation.items.map((item, index) => (
                  <HStack key={`${item.name}:${index}`} gap={2} vAlign="center" hAlign="between">
                    <Text weight="medium">{item.name}</Text>
                    <HStack gap={2} vAlign="center">
                      <Text type="supporting" color="secondary">{formatAuditTime(item.circulatedAt).slice(0, -3)} 보냄</Text>
                      <Badge variant={item.readAt ? 'teal' : 'neutral'} label={item.readAt ? `${formatAuditTime(item.readAt).slice(0, -3)} 읽음` : '아직 안 읽음'} />
                    </HStack>
                  </HStack>
                ))}
              </>
            )}
          </VStack>
        </Card>
      )}

      {isAdmin && view.enforcement && (
        <Card variant="muted" padding={3}>
          <VStack gap={2}>
            <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
              <Text type="label" weight="semibold">시행문</Text>
              <HStack gap={2} wrap="wrap">
                <Button label="시행문 출력" variant="secondary" size="sm" onClick={() => setDialog('preview')} />
                <Button label="수신처 바꾸기" variant="ghost" size="sm" onClick={() => setDialog('enforce')} />
                <Button label="해제" variant="ghost" size="sm" onClick={removeEnforcement} />
              </HStack>
            </HStack>
            <Text type="supporting" color="secondary" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              수신 : {view.enforcement.recipientText}
            </Text>
            <Text type="supporting" color="secondary">
              {view.enforcement.enforcedByName}님이 만들었어요 · {formatAuditTime(view.enforcement.enforcedAt).slice(0, -3)}
            </Text>
            {!view.enforcement.sealUrl && (
              <Banner status="warning" container="section" title="등록된 기관 직인이 없어 직인 자리가 비어 있어요. 직인은 기관 정보에서 등록할 수 있어요." />
            )}
          </VStack>
        </Card>
      )}

      {dialog === 'circulate' && (
        <CirculateDialog
          approvalId={approval.id}
          onClose={() => setDialog(null)}
          onDone={() => {
            setNotice('공람을 보냈어요.');
            setTimeout(() => setNotice(''), 4000);
            if (circulationOpen) void loadCirculation();
          }}
        />
      )}
      {dialog === 'links' && (
        <RelatedDocsDialog approvalId={approval.id} initial={links} onClose={() => setDialog(null)} onDone={() => void reload()} />
      )}
      {dialog === 'enforce' && (
        <EnforceDialog
          approvalId={approval.id}
          initialRecipient={view.enforcement?.recipientText}
          onClose={() => setDialog(null)}
          onDone={async () => {
            const wasNew = !view.enforcement;
            const doc = seq.current;
            const updated = await reload();
            if (seq.current !== doc) return; // 그 사이 다른 문서로 넘어갔으면 지금 화면을 건드리지 않는다
            setDialog(wasNew && updated?.enforcement ? 'preview' : null);
          }}
        />
      )}
      {dialog === 'preview' && view.enforcement && (
        <Dialog isOpen onOpenChange={(open) => { if (!open) setDialog(null); }} purpose="info" width={880} maxHeight="92vh">
          <Layout
            header={<DialogHeader title="시행문 출력" subtitle={approval.title} onOpenChange={(open) => { if (!open) setDialog(null); }} />}
            content={
              <LayoutContent>
                <div style={{ background: 'var(--color-background-muted)', padding: 'var(--spacing-4)', borderRadius: 'var(--radius-inner)', overflowX: 'auto' }}>
                  <OfficialDocument approval={view} schema={schema} companyName={companyName} mode="enforcement" />
                </div>
              </LayoutContent>
            }
            footer={<LayoutFooter hasDivider><HStack hAlign="end"><Button label="닫기" variant="primary" onClick={() => setDialog(null)} /></HStack></LayoutFooter>}
          />
        </Dialog>
      )}
      <ConfirmContainer />
    </>
  );
}
