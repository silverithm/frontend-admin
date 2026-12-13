'use client';

import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Text } from '@astryxdesign/core/Text';
import { Loading } from '@/components/Loading';
import { checkApprovalBulkDownload, getApprovalRequestById, getApprovalTemplateById } from '@/lib/apiService';
import { generateOfficialDocumentPdf } from '@/lib/approvalDocumentFile';
import { buildZip, uniqueName, type ZipEntry } from '@/lib/zipStore';
import type { ApprovalRequest } from '@/types/approval';
import type { FormSchema } from '@/types/formSchema';
import OfficialDocument from '../OfficialDocument';

/** 한 번에 모아 받을 수 있는 문서 수 (서버와 같다) */
export const BULK_PDF_LIMIT = 50;

interface BulkPdfDialogProps {
  approvals: ApprovalRequest[];
  onClose: () => void;
}

interface Stage {
  approval: ApprovalRequest;
  schema?: FormSchema;
}

type Phase = 'checking' | 'making' | 'done' | 'cancelled' | 'failed';

const nextPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

function saveBlob(blob: Blob, fileName: string) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

/**
 * 결재 문서 PDF 모아 받기 — 서버에는 PDF를 만드는 곳이 없어 웹이 한 건씩 화면 밖에 그려 PDF로 만들고 ZIP으로 묶는다.
 * 먼저 서버에 열람 권한을 확인받고(이때 문서마다 '내려받기' 기록이 남는다), 허용된 문서만 만든다.
 * 하나가 실패해도 나머지는 계속 만들고, 끝나면 실패한 문서를 알려 준다.
 */
export default function BulkPdfDialog({ approvals, onClose }: BulkPdfDialogProps) {
  const [phase, setPhase] = useState<Phase>('checking');
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [currentTitle, setCurrentTitle] = useState('');
  const [problems, setProblems] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [stage, setStage] = useState<Stage | null>(null);
  const [result, setResult] = useState<{ blob: Blob; fileName: string; count: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cancelled = useRef(false);
  const started = useRef(false);
  const companyName = typeof window !== 'undefined'
    ? localStorage.getItem('companyName') || localStorage.getItem('organizationName') || ''
    : '';

  useEffect(() => {
    cancelled.current = false;
    // 창이 사라지면(화면 이동 등) 남은 문서를 계속 만들지 않는다
    const stop = () => { cancelled.current = true; };
    if (started.current) return stop;
    started.current = true;
    void run();
    return stop;
    // 한 번만 실행한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderAndCapture = async (approval: ApprovalRequest, schemaCache: Map<string, FormSchema | undefined>): Promise<File> => {
    // 목록에는 본문이 없는 문서(문서형 등)가 있어 그때만 서버 상세를 다시 읽는다
    let full = approval;
    if (!approval.formData || Object.keys(approval.formData).length === 0) {
      try {
        const response = await getApprovalRequestById(String(approval.id));
        full = (response?.approval ?? response) as ApprovalRequest;
      } catch { /* 목록에서 받은 내용으로 계속 만든다 */ }
    }
    const key = String(approval.templateId ?? '');
    if (key && !schemaCache.has(key)) {
      try {
        const response = await getApprovalTemplateById(key);
        const template = response?.template ?? response;
        schemaCache.set(key, template?.formSchema
          ? (typeof template.formSchema === 'string' ? JSON.parse(template.formSchema) : template.formSchema)
          : undefined);
      } catch {
        schemaCache.set(key, undefined);
      }
    }
    setStage({ approval: full, schema: schemaCache.get(key) });
    await nextPaint();
    if (typeof document !== 'undefined' && document.fonts?.ready) await document.fonts.ready;
    const page = stageRef.current?.querySelector<HTMLElement>('.carev-doc-page');
    if (!page) throw new Error('문서를 그리지 못했어요');
    return generateOfficialDocumentPdf(full, page);
  };

  const run = async () => {
    try {
      const ids = approvals.map((a) => a.id);
      const check = await checkApprovalBulkDownload(ids);
      if (cancelled.current) return;
      const byId = new Map(approvals.map((a) => [String(a.id), a]));
      const targets = check.allowed.map((id) => byId.get(id)).filter((a): a is ApprovalRequest => !!a);
      const issues = check.denied.map((d) => `${byId.get(d.id)?.title ?? `#${d.id}`} — ${d.reason || '내려받을 수 없는 문서예요'}`);
      setProblems(issues);
      setTotal(targets.length);
      if (targets.length === 0) {
        setPhase('failed');
        setError('내려받을 수 있는 문서가 없어요.');
        return;
      }

      setPhase('making');
      const used = new Set<string>();
      const entries: ZipEntry[] = [];
      const schemaCache = new Map<string, FormSchema | undefined>();
      for (const approval of targets) {
        if (cancelled.current) break;
        setCurrentTitle(approval.title);
        try {
          const file = await renderAndCapture(approval, schemaCache);
          entries.push({ name: uniqueName(file.name, used), data: new Uint8Array(await file.arrayBuffer()) });
        } catch (e) {
          console.error('일괄 PDF 실패:', approval.id, e);
          issues.push(`${approval.title} — PDF를 만들지 못했어요`);
          setProblems([...issues]);
        }
        setDone((n) => n + 1);
      }
      setStage(null);

      if (cancelled.current) { setPhase('cancelled'); return; }
      if (entries.length === 0) {
        setPhase('failed');
        setError('PDF를 만들지 못했어요. 잠시 후 다시 시도해 주세요.');
        return;
      }

      const today = format(new Date(), 'yyyy-MM-dd');
      const out = entries.length === 1
        ? { blob: new Blob([entries[0].data.buffer as ArrayBuffer], { type: 'application/pdf' }), fileName: entries[0].name, count: 1 }
        : { blob: new Blob([buildZip(entries).buffer as ArrayBuffer], { type: 'application/zip' }), fileName: `결재문서_${today}_${entries.length}건.zip`, count: entries.length };
      setResult(out);
      saveBlob(out.blob, out.fileName);
      setPhase('done');
    } catch (e) {
      console.error('일괄 PDF 확인 실패:', e);
      setPhase('failed');
      setError(e instanceof Error ? e.message : '문서를 확인하지 못했어요');
    }
  };

  const busy = phase === 'checking' || phase === 'making';
  const close = () => { cancelled.current = true; onClose(); };

  return (
    <>
      <Dialog isOpen onOpenChange={(open) => { if (!open && !busy) close(); }} purpose="form" width={560}>
        <Layout
          header={<DialogHeader title="결재 문서 PDF 모아 받기" onOpenChange={(open) => { if (!open && !busy) close(); }} />}
          content={
            <LayoutContent>
              <VStack gap={4}>
                {phase === 'checking' && <Loading size="inline" label="내려받을 수 있는 문서를 확인하는 중..." />}
                {phase === 'making' && (
                  <VStack gap={2}>
                    <Loading size="inline" label={`${done + 1 > total ? total : done + 1} / ${total} 만드는 중`} />
                    <Text type="supporting" color="secondary" style={{ overflowWrap: 'anywhere' }}>{currentTitle}</Text>
                    <progress value={done} max={Math.max(total, 1)} style={{ width: '100%' }} aria-label="PDF 만드는 진행" />
                  </VStack>
                )}
                {phase === 'done' && result && (
                  <Banner status="success" container="section" title={result.count === 1 ? 'PDF 1건을 내려받았어요.' : `PDF ${result.count}건을 ZIP 한 파일로 내려받았어요.`} />
                )}
                {phase === 'cancelled' && <Banner status="warning" container="section" title="중간에 멈췄어요. 만든 파일은 저장하지 않았어요." />}
                {error && <Banner status="error" container="section" title={error} />}
                {problems.length > 0 && (
                  <VStack gap={1}>
                    <Text type="label" weight="semibold">받지 못한 문서 {problems.length}건</Text>
                    {problems.map((problem, index) => (
                      <Text key={index} type="supporting" color="secondary" style={{ overflowWrap: 'anywhere' }}>{problem}</Text>
                    ))}
                  </VStack>
                )}
                <Text type="supporting" color="secondary">
                  PDF는 이 화면에서 한 건씩 만들어서 시간이 조금 걸려요. 다 만들 때까지 이 창을 닫지 말아 주세요.
                </Text>
              </VStack>
            </LayoutContent>
          }
          footer={
            <LayoutFooter hasDivider>
              <HStack gap={2} hAlign="end">
                {phase === 'making' && <Button label="그만두기" variant="ghost" onClick={() => { cancelled.current = true; }} />}
                {phase === 'done' && result && <Button label="다시 내려받기" variant="secondary" onClick={() => saveBlob(result.blob, result.fileName)} />}
                <Button label="닫기" variant="primary" isDisabled={busy} onClick={close} />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>
      {/* 화면 밖 작업대 — 사용자에게는 보이지 않는다 */}
      {stage && (
        <div ref={stageRef} aria-hidden style={{ position: 'fixed', left: -10000, top: 0, width: 794, pointerEvents: 'none' }}>
          <OfficialDocument key={String(stage.approval.id)} approval={stage.approval} schema={stage.schema} companyName={companyName} showPrintButton={false} />
        </div>
      )}
    </>
  );
}
