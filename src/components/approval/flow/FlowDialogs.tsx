'use client';

import { useState, type ReactNode } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { circulateApproval, enforceApproval, updateApprovalLinks } from '@/lib/apiService';
import { MAX_RELATED_DOCS, sameLinkSet } from '@/lib/approvalLinks';
import { RECIPIENT_MAX, validateRecipient } from '@/lib/approvalEnforce';
import type { ApprovalLink, ApprovalViewerEntry } from '@/types/approval';
import ViewerSelector from '../ViewerSelector';
import RelatedDocsPicker from './RelatedDocsPicker';

interface ShellProps {
  title: string;
  width?: number;
  isBusy: boolean;
  error: string;
  confirmLabel: string;
  isConfirmDisabled?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** 세 대화상자가 같은 틀(제목·오류·취소/확인)을 쓴다 */
function DialogShell({ title, width = 560, isBusy, error, confirmLabel, isConfirmDisabled, onConfirm, onClose, children }: ShellProps) {
  return (
    <Dialog isOpen onOpenChange={(open) => { if (!open && !isBusy) onClose(); }} purpose="form" width={width} maxHeight="90vh">
      <Layout
        header={<DialogHeader title={title} onOpenChange={(open) => { if (!open && !isBusy) onClose(); }} />}
        content={
          <LayoutContent>
            <VStack gap={4}>
              {error && <Banner status="error" container="section" title={error} />}
              {children}
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack gap={2} hAlign="end">
              <Button label="취소" variant="ghost" isDisabled={isBusy} onClick={onClose} />
              <Button label={confirmLabel} variant="primary" isDisabled={isBusy || isConfirmDisabled} onClick={onConfirm} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

/** 공람 보내기 — 완료된 문서를 읽어 달라고 직원·직책에게 보낸다 */
export function CirculateDialog({ approvalId, onClose, onDone }: { approvalId: string | number; onClose: () => void; onDone: () => void }) {
  const [viewers, setViewers] = useState<ApprovalViewerEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await circulateApproval(approvalId, viewers);
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '공람을 보내지 못했어요');
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogShell title="공람 보내기" isBusy={busy} error={error} confirmLabel="보내기" isConfirmDisabled={viewers.length === 0} onConfirm={send} onClose={onClose}>
      <Text type="supporting" color="secondary">
        직책을 고르면 그 직책의 직원 한 사람 한 사람에게 보내져요. 받은 사람이 문서를 열면 읽음으로 표시돼요.
      </Text>
      <ViewerSelector value={viewers} onChange={setViewers} description="공람을 받을 사람" />
    </DialogShell>
  );
}

/** 관련 문서 연결 — 진행 중 문서의 관련 문서를 통째로 고른다 */
export function RelatedDocsDialog({ approvalId, initial, onClose, onDone }: { approvalId: string | number; initial: ApprovalLink[]; onClose: () => void; onDone: () => void }) {
  // 열람 권한이 없어 가려진 문서는 목록에서 건드릴 수 없으니 그대로 두고, 고를 수 있는 것만 편집한다
  const hidden = initial.filter((link) => !link.accessible);
  const [links, setLinks] = useState<ApprovalLink[]>(initial.filter((link) => link.accessible));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await updateApprovalLinks(approvalId, [...hidden, ...links].map((l) => l.id));
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '관련 문서를 저장하지 못했어요');
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogShell title="관련 문서" isBusy={busy} error={error} confirmLabel="저장" isConfirmDisabled={sameLinkSet(initial.filter((l) => l.accessible), links)} onConfirm={save} onClose={onClose}>
      <Text type="supporting" color="secondary">
        함께 봐야 하는 이전 문서를 붙여 두면 결재하는 사람이 바로 찾아볼 수 있어요.
      </Text>
      <RelatedDocsPicker value={links} onChange={setLinks} excludeId={approvalId} maxCount={Math.max(0, MAX_RELATED_DOCS - hidden.length)} />
    </DialogShell>
  );
}

/** 시행문 만들기 — 수신처를 적으면 결재칸 없는 대외 발송용 모양으로 출력할 수 있게 된다 */
export function EnforceDialog({ approvalId, initialRecipient, onClose, onDone }: { approvalId: string | number; initialRecipient?: string; onClose: () => void; onDone: () => void | Promise<void> }) {
  const [recipient, setRecipient] = useState(initialRecipient ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const problem = validateRecipient(recipient);

  const save = async () => {
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError('');
    try {
      await enforceApproval(approvalId, recipient.trim());
      // 부모가 새로 읽은 뒤 이 창을 닫거나 출력 화면으로 넘어간다(여기서 따로 닫지 않는다)
      await onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : '시행문을 만들지 못했어요');
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogShell title={initialRecipient ? '시행문 수신처 바꾸기' : '시행문 만들기'} isBusy={busy} error={error} confirmLabel={initialRecipient ? '바꾸기' : '만들기'} isConfirmDisabled={!!problem} onConfirm={save} onClose={onClose}>
      <Text type="supporting" color="secondary">
        결재가 끝난 문서를 밖으로 보낼 때 쓰는 시행문이에요. 결재칸은 빠지고, 수신처와 발신명의, 기관 직인이 들어가요.
      </Text>
      <TextArea
        label="수신처"
        value={recipient}
        rows={3}
        placeholder="예: 서울특별시 ○○구청장"
        onChange={(value) => setRecipient(value.slice(0, RECIPIENT_MAX))}
      />
      <Text type="supporting" color="secondary">{recipient.length} / {RECIPIENT_MAX}자</Text>
    </DialogShell>
  );
}

/** 기안 작성 중 관련 문서 고르기 — 아직 서버에 저장하지 않고 고른 목록만 돌려준다(상신·임시저장 때 함께 저장) */
export function ComposeLinksDialog({ initial, onClose, onConfirm }: { initial: ApprovalLink[]; onClose: () => void; onConfirm: (links: ApprovalLink[]) => void }) {
  const [links, setLinks] = useState<ApprovalLink[]>(initial);
  return (
    <DialogShell title="관련 문서" isBusy={false} error="" confirmLabel="확인" onConfirm={() => { onConfirm(links); onClose(); }} onClose={onClose}>
      <Text type="supporting" color="secondary">
        함께 봐야 하는 이전 문서를 붙여 두면 결재하는 사람이 바로 찾아볼 수 있어요.
      </Text>
      <RelatedDocsPicker value={links} onChange={setLinks} />
    </DialogShell>
  );
}
