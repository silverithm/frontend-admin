'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { spring } from '@/theme/springs';
import { ApprovalRequest } from '@/types/approval';
import { approvalStatusBadge } from '@/lib/approvalStatus';
import { FormSchema } from '@/types/formSchema';
import { FiCheck, FiXCircle, FiDownload, FiVolume2 } from 'react-icons/fi';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { Card } from '@astryxdesign/core/Card';
import { Banner } from '@astryxdesign/core/Banner';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Icon } from '@astryxdesign/core/Icon';
import { TextArea } from '@astryxdesign/core/TextArea';
import { getApprovalRequesterId, logApprovalAudit } from '@/lib/apiService';
import { isAdminSession } from '@/lib/chatIdentity';
import DocRevisionCompare from './approval/doc/DocRevisionCompare';
import { isDocFormData } from '@/lib/approvalDoc/docModel';
import OfficialDocument from './approval/OfficialDocument';
import SignatureConfirmDialog from './approval/SignatureConfirmDialog';
import ApprovalAnnounceDialog from './approval/ApprovalAnnounceDialog';
import DocumentViewerModal from './DocumentViewerModal';
import { useConfirm } from './ConfirmDialog';
import { useAlert } from './Alert';
import MemberAvatar from './MemberAvatar';
import { delegationForStep, joinNames, openSteps, roleText } from '@/lib/approvalFlow';
import { useReceivedDelegations } from '@/lib/useReceivedDelegations';
import ApprovalAuditDialog from './approval/settings/ApprovalAuditDialog';
import ApprovalFlowExtras from './approval/flow/ApprovalFlowExtras';

interface ApprovalDetailProps {
  approval: ApprovalRequest;
  onApprove: (id: string, options?: { signatureBase64?: string; comment?: string; force?: boolean }) => void;
  onReject: (id: string, reason: string, options?: { force?: boolean }) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
  templateSchema?: FormSchema;
  templateType?: string;
  isProcessing?: boolean;
  /**
   * 결재를 처리할 수 있는 사람인지 (관리자 또는 APPROVAL_MANAGE 보유 직원).
   * 결재선 없는 legacy 문서·직권 처리 가드에 쓰인다 — 열람만 가능한 사람에게
   * 승인/반려 버튼이 노출되지 않도록 기본값은 false(안전 측)로 둔다.
   */
  canManage?: boolean;
}

export default function ApprovalDetail({
  approval,
  onApprove,
  onReject,
  onDelete,
  onClose,
  templateSchema,
  templateType,
  isProcessing = false,
  canManage = false,
}: ApprovalDetailProps) {
  // 상세를 연 때의 상태 — 보는 동안 바뀔 때만 꼬리표를 움직인다
  const openedStatus = useRef(approval.status);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showAttachmentViewer, setShowAttachmentViewer] = useState(false);
  const [showSignatureConfirm, setShowSignatureConfirm] = useState(false);
  /** 승인된 공문을 채팅방 공지로 올리는 창 */
  const [showAnnounceDialog, setShowAnnounceDialog] = useState(false);
  const [announceResult, setAnnounceResult] = useState('');
  /** 관리자용 열람·처리 기록 창 */
  const [showAudit, setShowAudit] = useState(false);
  /** 관리자 여부는 localStorage를 보므로 마운트 후에 정한다 (SSR 불일치 방지) */
  const [isAdmin, setIsAdmin] = useState(false);
  const [myApproverId, setMyApproverId] = useState('');
  const [companyName, setCompanyName] = useState('');
  const receivedDelegations = useReceivedDelegations(myApproverId);
  const { confirm, ConfirmContainer } = useConfirm();
  const { showAlert, AlertContainer } = useAlert();

  useEffect(() => {
    setIsAdmin(isAdminSession());
    setMyApproverId(getApprovalRequesterId());
    setCompanyName(
      localStorage.getItem('companyName') || localStorage.getItem('organizationName') || ''
    );
  }, []);

  // HWP 파일 양식으로 작성된 문서는 공문 프레임이 아니라 작성된 문서 파일 자체가 본문이다.
  // 템플릿이 삭제돼 타입을 알 수 없으면 "폼 데이터 없음 + 첨부 존재"를 같은 신호로 본다.
  const isFileDocument =
    templateType === 'file' ||
    (!templateSchema
      && (!approval.formData || Object.keys(approval.formData).length === 0)
      && !!approval.attachmentUrl);

  // HWP 양식 문서는 작성된 문서가 본문이므로 상세를 열자마자 뷰어를 바로 띄운다.
  // templateType은 상세 오픈 후 비동기로 도착하므로 값이 확정되는 시점에 1회만 연다.
  const autoOpenedViewerRef = useRef(false);
  useEffect(() => {
    if (isFileDocument && approval.attachmentUrl && !autoOpenedViewerRef.current) {
      autoOpenedViewerRef.current = true;
      setShowAttachmentViewer(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFileDocument, approval.attachmentUrl]);

  // 결재선 차례 판단: 결재선 없는 legacy 문서는 canManage(관리자 또는 APPROVAL_MANAGE 보유)일 때만 액션 가능
  // — 열람만 가능한 직원에게 승인/반려 버튼이 노출되던 문제 수정
  const hasLine = !!approval.approvalLine && approval.approvalLine.length > 0;
  // 지금 열린 단계들 — 순차는 하나, 함께 결재(병렬) 묶음이면 대기 중인 묶음 전원
  const openStepList = hasLine ? openSteps(approval.approvalLine) : [];
  const currentStep = openStepList[0];
  const stepsWithComment = (approval.approvalLine ?? []).filter((step) => !!step.comment?.trim());
  const myOpenStep = openStepList.find((step) => step.approverId === myApproverId);
  // 대결 — 내가 받은 유효한 위임이 열린 단계의 결재자를 가리키면 대신 결재할 수 있다(서버가 다시 확인한다)
  const delegatedStep = !myOpenStep
    ? openStepList.find((step) => !!delegationForStep(step, approval.templateId, receivedDelegations, Date.now()))
    : undefined;
  const isMyTurn = hasLine
    ? !!myOpenStep || !!delegatedStep
    : canManage;
  const canAct = approval.status === 'PENDING' && isMyTurn;
  // 관리자 직권 처리: 결재선이 있고 내 차례가 아닐 때, canManage 보유자만 강제 처리 가능 (백엔드가 재검증)
  const isForceMode = approval.status === 'PENDING' && hasLine && !isMyTurn && canManage;

  // 직권 승인 전 경고 — 건너뛰게 될 남은 결재 단계를 알려주고 확인받는다
  const confirmForceApprove = () => {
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

  const handleReject = () => {
    if (!rejectReason.trim()) return;
    onReject(approval.id, rejectReason, isForceMode ? { force: true } : undefined);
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
      void logApprovalAudit(approval.id, 'DOWNLOAD', fileName);
    } catch (error) {
      console.error('파일 다운로드 실패:', error);
      // 네이티브 alert 대신 앱 공용 알림(Banner 기반)을 사용해 다른 알림과 모양을 맞춘다
      showAlert({ type: 'error', title: '다운로드 실패', message: '파일 다운로드에 실패했습니다.' });
    }
  };

  return (
    <>
      <Dialog
        isOpen
        onOpenChange={(open) => { if (!open) onClose(); }}
        purpose="form"
        width={880}
        maxHeight="92vh"
      >
        <Layout
          header={
            <DialogHeader
              title={approval.title}
              subtitle={approval.templateName}
              onOpenChange={(open) => { if (!open) onClose(); }}
              endContent={
                // 보는 동안 상태가 바뀌면(승인) 꼬리표가 살짝 튀며 바뀐다 — 처음 열 때는 가만히(2026-11-16)
                <motion.span
                  key={approval.status}
                  style={{ display: 'inline-flex' }}
                  initial={approval.status === openedStatus.current ? false : { scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={spring.pop}
                >
                  <Badge {...approvalStatusBadge(approval.status)} />
                </motion.span>
              }
            />
          }
          content={
            <LayoutContent>
              <VStack gap={4}>
                {announceResult && (
                  <Banner status="success" container="section" title={announceResult} />
                )}
                {/* 결재 차례 안내 */}
                {approval.status === 'PENDING' && hasLine && !isMyTurn && currentStep && (
                  <Banner
                    status="info"
                    icon={<MemberAvatar name={currentStep.approverName} id={currentStep.approverId} type={currentStep.approverType} size={32} />}
                    title={`현재 ${joinNames(openStepList.map((step) => step.approverName))}님의 결재 차례입니다.`}
                    description="관리자는 직권 승인으로 남은 검토 단계를 건너뛰고 즉시 처리할 수 있습니다."
                  />
                )}

                {/* 대결 안내 — 원래 결재자 대신 처리하는 것임을 먼저 알린다 */}
                {approval.status === 'PENDING' && delegatedStep && (
                  <Banner
                    status="info"
                    title={`${delegatedStep.approverName}님 대신 결재할 수 있어요 (대결)`}
                    description="결재선에는 원래 결재자 이름이 남고, 처리한 사람은 대결로 함께 기록돼요."
                  />
                )}

                {/* 이관 문서 안내 — 여기서 결재를 진행하는 문서가 아니라는 것을 먼저 알린다 */}
                {approval.isImported && (
                  <Banner
                    status="info"
                    container="section"
                    title="다른 시스템에서 옮겨온 보관 문서입니다."
                    description={[
                      approval.importedSource ? `가져온 곳: ${approval.importedSource}` : null,
                      approval.externalDocNumber ? `원본 문서번호: ${approval.externalDocNumber}` : null,
                      '결재는 이미 끝난 상태로, 여기서 다시 진행되지 않습니다.',
                    ].filter(Boolean).join(' · ')}
                  />
                )}

                {/* 본문 — HWP 양식 문서는 작성된 파일이 본문이므로 공문 프레임 대신 문서 뷰어로 안내 */}
                {isFileDocument ? (
                  <Card variant="muted" padding={5}>
                    <VStack gap={3} hAlign="center">
                      <Text weight="semibold">HWP 양식으로 작성된 문서입니다</Text>
                      <HStack gap={2} vAlign="center" hAlign="center" wrap="wrap">
                        <Text type="supporting" color="secondary">{approval.templateName} ·</Text>
                        <MemberAvatar name={approval.requesterName} id={approval.requesterId} size={20} />
                        <Text type="supporting" color="secondary">{approval.requesterName} 작성</Text>
                      </HStack>
                      {approval.attachmentUrl ? (
                        <Button
                          label="문서 열어보기"
                          variant="primary"
                          onClick={() => setShowAttachmentViewer(true)}
                        />
                      ) : (
                        <Text type="supporting" color="secondary">
                          작성된 문서 파일을 찾을 수 없습니다.
                        </Text>
                      )}
                    </VStack>
                  </Card>
                ) : (
                  <div
                    style={{
                      background: 'var(--color-background-muted)',
                      padding: 'var(--spacing-4)',
                      borderRadius: 'var(--radius-inner)',
                      overflowX: 'auto',
                    }}
                  >
                    <OfficialDocument
                      approval={approval}
                      schema={templateSchema}
                      companyName={companyName}
                      onOpenAttachment={
                        approval.attachmentUrl ? () => setShowAttachmentViewer(true) : undefined
                      }
                    />
                  </div>
                )}

                {/* 문서형: 반려 후 고쳐 올린 차수가 있으면 본문 차이를 보여 준다 */}
                {isDocFormData(approval.formData) && (approval.revision ?? 1) > 1 && (
                  <DocRevisionCompare approvalId={approval.id} />
                )}

                {/* 첨부 다운로드 보조 액션 */}
                {approval.attachmentUrl && (
                  <HStack gap={2} vAlign="center" hAlign="end">
                    <Text type="supporting" color="secondary">
                      {approval.attachmentFileName || '첨부파일'} ({((approval.attachmentFileSize || 0) / 1024).toFixed(1)}KB)
                    </Text>
                    <Button
                      label="첨부파일 다운로드"
                      isIconOnly
                      variant="ghost"
                      size="sm"
                      icon={<Icon icon={FiDownload} size="sm" />}
                      onClick={() => handleDownloadAttachment(approval.attachmentUrl!, approval.attachmentFileName || '첨부파일')}
                    />
                  </HStack>
                )}

                {/* 이관 문서의 딸린 첨부 — 대표 파일 외에 함께 옮겨온 파일들 */}
                {(approval.extraAttachments?.length ?? 0) > 0 && (
                  <VStack gap={1}>
                    <Text type="supporting" color="secondary">함께 옮겨온 파일</Text>
                    {approval.extraAttachments!.map((attachment) => (
                      <HStack key={attachment.fileUrl} gap={2} vAlign="center" hAlign="end">
                        <Text type="supporting" color="secondary">
                          {attachment.fileName}
                          {attachment.fileSize ? ` (${(attachment.fileSize / 1024).toFixed(1)}KB)` : ''}
                        </Text>
                        <Button
                          label={`${attachment.fileName} 다운로드`}
                          isIconOnly
                          variant="ghost"
                          size="sm"
                          icon={<Icon icon={FiDownload} size="sm" />}
                          onClick={() => handleDownloadAttachment(attachment.fileUrl, attachment.fileName)}
                        />
                      </HStack>
                    ))}
                  </VStack>
                )}

                {/* 결재선 단계별 승인 의견 — 반려 사유와 달리 상태색 없이 중립 톤 */}
                {stepsWithComment.length > 0 && (
                  <Card variant="muted" padding={3}>
                    <VStack gap={2}>
                      <Text type="label" weight="semibold">결재 의견</Text>
                      {stepsWithComment.map((step) => (
                        <VStack key={step.id} gap={1}>
                          <HStack gap={2} vAlign="center">
                            <MemberAvatar name={step.approverName} id={step.approverId} type={step.approverType} size={20} />
                            <Text type="supporting" color="secondary">
                              {roleText(step.roleLabel)} · {step.approverName}
                            </Text>
                          </HStack>
                          <Text style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{step.comment}</Text>
                        </VStack>
                      ))}
                    </VStack>
                  </Card>
                )}

                {/* 공람·관련 문서·시행문 — 쓰지 않는 문서에서는 아무것도 그리지 않는다 */}
                <ApprovalFlowExtras approval={approval} schema={templateSchema} companyName={companyName} isAdmin={isAdmin} />

                {/* 열람 대상 — 누가 이 문서를 볼 수 있는지 */}
                {(approval.viewers?.length ?? 0) > 0 && (
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <Text type="supporting" color="secondary">열람 대상</Text>
                    {approval.viewers!.map((viewer) => (
                      <Badge
                        key={`${viewer.viewerType}:${viewer.refId}`}
                        variant={viewer.viewerType === 'POSITION' ? 'teal' : 'neutral'}
                        label={viewer.viewerType === 'POSITION'
                          ? `${viewer.viewerName} 전원`
                          : viewer.viewerName}
                        icon={viewer.viewerType === 'POSITION' ? undefined : (
                          <MemberAvatar name={viewer.viewerName} id={viewer.refId} type={viewer.viewerType} size={16} />
                        )}
                      />
                    ))}
                  </HStack>
                )}

                {/* 반려 사유 입력 폼 */}
                {showRejectForm && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <Card variant="muted" padding={3}>
                      <VStack gap={3}>
                        <Text type="label" weight="semibold" color="accent">반려 사유 입력</Text>
                        <TextArea
                          label="반려 사유"
                          isLabelHidden
                          value={rejectReason}
                          onChange={(value) => setRejectReason(value)}
                          placeholder="반려 사유를 입력해주세요"
                          rows={3}
                        />
                        <HStack gap={2} hAlign="end">
                          <Button
                            label="취소"
                            variant="ghost"
                            onClick={() => { setShowRejectForm(false); setRejectReason(''); }}
                          />
                          <Button
                            label="반려 확정"
                            variant="destructive"
                            isDisabled={!rejectReason.trim() || isProcessing}
                            onClick={handleReject}
                          />
                        </HStack>
                      </VStack>
                    </Card>
                  </motion.div>
                )}
              </VStack>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              {approval.status === 'PENDING' && !showRejectForm ? (
                <HStack gap={2} hAlign={isAdmin ? 'between' : 'end'}>
                  {isAdmin && (
                    <Button label="기록 보기" variant="ghost" onClick={() => setShowAudit(true)} />
                  )}
                  <HStack gap={2}>
                  <Button
                    label={isForceMode ? '직권 반려' : '반려'}
                    variant="secondary"
                    icon={<Icon icon={FiXCircle} size="sm" />}
                    isDisabled={(!canAct && !isForceMode) || isProcessing}
                    onClick={() => setShowRejectForm(true)}
                  />
                  <Button
                    label={isForceMode ? '직권 승인' : '승인'}
                    variant="primary"
                    icon={<Icon icon={FiCheck} size="sm" />}
                    isDisabled={(!canAct && !isForceMode) || isProcessing}
                    onClick={async () => {
                      if (isForceMode && !(await confirmForceApprove())) return;
                      setShowSignatureConfirm(true);
                    }}
                  />
                  </HStack>
                </HStack>
              ) : (
                !showRejectForm && (
                  <HStack gap={2} hAlign="between" vAlign="center">
                    {onDelete ? (
                      <Button
                        label="삭제"
                        variant="destructive"
                        onClick={() => onDelete(approval.id)}
                      />
                    ) : (
                      <span />
                    )}
                    <HStack gap={2}>
                      {/*
                        최종 승인된 공문만, 관리자에게만 보인다.
                        - 반려·진행중 문서가 방 공지로 붙으면 곤란하고
                        - 이 화면은 직원 탭에서도 쓰이는데 방 공지를 바꾸는 건 관리자 몫이다
                      */}
                      {isAdmin && (
                        <Button
                          label="기록 보기"
                          variant="ghost"
                          onClick={() => setShowAudit(true)}
                        />
                      )}
                      {approval.status === 'APPROVED' && isAdmin && (
                        <Button
                          label="채팅방에 공지 등록"
                          variant="secondary"
                          icon={<Icon icon={FiVolume2} size="sm" />}
                          onClick={() => setShowAnnounceDialog(true)}
                        />
                      )}
                      <Button
                        label="닫기"
                        variant="primary"
                        onClick={onClose}
                      />
                    </HStack>
                  </HStack>
                )
              )}
            </LayoutFooter>
          }
        />
      </Dialog>

      {showAudit && (
        <ApprovalAuditDialog requestId={approval.id} title={approval.title} onClose={() => setShowAudit(false)} />
      )}

      {/* 승인된 공문 → 채팅방 공지 */}
      {showAnnounceDialog && (
        <ApprovalAnnounceDialog
          approval={approval}
          onClose={() => setShowAnnounceDialog(false)}
          onDone={(roomNames) => {
            setAnnounceResult(`${roomNames.join(', ')}에 공지로 등록했습니다`);
            setTimeout(() => setAnnounceResult(''), 4000);
          }}
        />
      )}

      {/* 승인 서명 확인 */}
      <SignatureConfirmDialog
        isOpen={showSignatureConfirm}
        isProcessing={isProcessing}
        showComment={hasLine}
        onClose={() => setShowSignatureConfirm(false)}
        onConfirm={(signatureBase64, comment) => {
          setShowSignatureConfirm(false);
          onApprove(approval.id, {
            ...(signatureBase64 ? { signatureBase64 } : {}),
            ...(comment ? { comment } : {}),
            ...(isForceMode ? { force: true } : {}),
          });
        }}
      />

      {/* 첨부파일 문서 뷰어 */}
      {showAttachmentViewer && approval.attachmentUrl && (
        <DocumentViewerModal
          fileUrl={approval.attachmentUrl}
          fileName={approval.attachmentFileName || '첨부파일'}
          onClose={() => setShowAttachmentViewer(false)}
        />
      )}

      {/* 직권 승인 경고 */}
      <ConfirmContainer />
      <AlertContainer />
    </>
  );
}
