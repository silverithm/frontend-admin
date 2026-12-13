'use client';

/**
 * 엑셀로 어르신 댁 주소 넣기 (2026-12-08) — 파일 올리기 → 줄마다 결과 미리보기 → 저장.
 * 이름으로 어르신을 찾고 주소로 댁 위치를 찾는 일은 서버가 한다(POST /attendance/homes/import).
 */
import { useRef, useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Icon } from '@astryxdesign/core/Icon';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { FiDownload, FiUpload, FiFileText } from 'react-icons/fi';

import { useBottomSheetDialog } from '@/hooks/useBottomSheetDialog';
import { importMissedNames } from '@/lib/attendanceHome';
import { importHomeAddresses, type HomeImportResultRow } from '@/lib/apiService';
import {
  readImportFile, readImportRows, downloadImportTemplate, chunkRows, mergeImportResults, applySaved,
  importResultView, importSummaryText, importSavedText, MAX_IMPORT_ROWS,
  type ImportRow, type ImportTotals,
} from '@/lib/elderAddressImport';
import styles from './AttendanceHome.module.css';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** 양식에 미리 넣을 이름 — 위치가 없는 어르신 */
  missingNames: string[];
  /** 저장한 뒤 목록·지도를 다시 불러온다 */
  onSaved: () => Promise<void> | void;
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

type Step = 'select' | 'checking' | 'preview' | 'saving' | 'done';

export function ElderAddressImportDialog({ isOpen, onClose, missingNames, onSaved, onNotification }: Props) {
  const sheetProps = useBottomSheetDialog();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<Step>('select');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [input, setInput] = useState<ImportRow[]>([]);
  const [overwrite, setOverwrite] = useState(false);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [result, setResult] = useState<ImportTotals<HomeImportResultRow> | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });

  const reset = () => {
    setStep('select');
    setFileName('');
    setError(null);
    setInput([]);
    setOverwrite(false);
    setOnlyProblems(false);
    setResult(null);
    setProgress({ done: 0, total: 0 });
  };

  const close = () => {
    if (step === 'checking' || step === 'saving') return;
    // 저장했으면 닫을 때 목록·지도를 한 번 더 새로 받는다(주소·지도 위치가 바로 보이게)
    if (step === 'done') void onSaved();
    reset();
    onClose();
  };

  /** 50줄씩 나눠 보내고 합친다 */
  const send = async (rows: ImportRow[], save: boolean, withOverwrite: boolean) => {
    const parts: { rows: HomeImportResultRow[] }[] = [];
    setProgress({ done: 0, total: rows.length });
    let done = 0;
    for (const part of chunkRows(rows)) {
      parts.push(await importHomeAddresses(part, { save, overwrite: withOverwrite }));
      done += part.length;
      setProgress({ done, total: rows.length });
    }
    return mergeImportResults(parts);
  };

  const check = async (rows: ImportRow[], withOverwrite: boolean) => {
    setStep('checking');
    setError(null);
    try {
      setResult(await send(rows, false, withOverwrite));
      setStep('preview');
    } catch (e) {
      setError(e instanceof Error ? e.message : '주소를 확인하지 못했어요');
      setStep(result ? 'preview' : 'select');
    }
  };

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const grid = await readImportFile(file);
      const read = readImportRows(grid);
      if (!read.ok) {
        setError(read.error);
        return;
      }
      setFileName(file.name);
      setInput(read.rows);
      await check(read.rows, overwrite);
    } catch (e) {
      setError(e instanceof Error ? e.message : '파일을 읽지 못했어요');
    }
  };

  const toggleOverwrite = (next: boolean) => {
    setOverwrite(next);
    if (input.length > 0) void check(input, next);
  };

  const save = async () => {
    if (!result) return;
    const targets = result.rows.filter((r) => r.result === 'OK')
      .map((r) => ({ row: r.row, name: r.name, address: r.address }));
    if (targets.length === 0) return;
    setStep('saving');
    try {
      const saved = await send(targets, true, overwrite);
      const merged = applySaved(result.rows, saved.rows);
      setResult(merged);
      setOnlyProblems(false);
      setStep('done');
      onNotification(importSavedText(merged), merged.saved > 0 ? 'success' : 'info');
      await onSaved();
    } catch (e) {
      setStep('preview');
      onNotification(e instanceof Error ? e.message : '저장하지 못했어요', 'error');
    }
  };

  const busy = step === 'checking' || step === 'saving';
  // 확인 필요 = 저장도 건너뜀도 아닌 줄(이름 없음·동명이인·주소 없음·못 찾음·센터 주소)
  const needsLook = (r: HomeImportResultRow) => r.result !== 'OK' && r.result !== 'ALREADY' && r.result !== 'DUPLICATE_ROW';
  const shown = result ? (onlyProblems ? result.rows.filter(needsLook) : result.rows) : [];
  const missed = result ? importMissedNames(result.rows) : [];
  const problems = result ? result.rows.filter(needsLook).length : 0;

  const dropZone = (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-label="엑셀 파일 고르기"
        className={styles.dropZone}
        data-over={isDragOver || undefined}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
      >
        <span className={styles.dropIcon}>
          <Icon icon={step === 'checking' ? FiFileText : FiUpload} size="lg" color="inherit" />
        </span>
        <Text type="body" weight="medium" color="primary">엑셀 파일을 끌어다 놓거나 눌러서 고르기</Text>
        <Text type="supporting" color="secondary">.xlsx · .csv · 한 번에 {MAX_IMPORT_ROWS}줄까지</Text>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.csv"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
          e.target.value = '';
        }}
      />
    </>
  );

  return (
    <Dialog isOpen={isOpen} onOpenChange={(o) => { if (!o) close(); }} purpose="form" width={640} {...sheetProps}>
      <Layout
        header={
          <DialogHeader
            title="엑셀로 주소 넣기"
            subtitle={fileName || '어르신 이름과 주소로 댁 위치를 한 번에 찾아요'}
            onOpenChange={(o) => { if (!o) close(); }}
          />
        }
        content={
          <LayoutContent>
            {(step === 'select' || (step === 'checking' && !result)) && (
              <VStack gap={4}>
                <Text type="body" color="secondary">
                  이름과 주소가 적힌 엑셀을 올리면, 저장하기 전에 줄마다 결과를 먼저 보여 드려요.
                </Text>
                <HStack gap={3} vAlign="center" wrap="wrap">
                  <Button
                    label="양식 받기"
                    variant="secondary"
                    icon={<Icon icon={FiDownload} size="sm" />}
                    onClick={() => {
                      downloadImportTemplate(missingNames).catch(() => onNotification('양식을 만들지 못했어요', 'error'));
                    }}
                  />
                  <Text type="supporting" color="secondary">
                    {missingNames.length > 0
                      ? `위치가 없는 어르신 ${missingNames.length}분의 이름을 미리 넣어 두었어요`
                      : '어르신 이름과 주소 두 칸만 있으면 돼요'}
                  </Text>
                </HStack>
                {step === 'checking' ? (
                  <div className={styles.dropZone} aria-live="polite">
                    <Text type="body" weight="medium" color="primary">주소를 확인하는 중… {progress.done}/{progress.total}</Text>
                    <Text type="supporting" color="secondary">줄마다 주소로 위치를 찾고 있어요. 창을 닫지 마세요.</Text>
                  </div>
                ) : dropZone}
                <Text type="supporting" color="secondary">
                  케어포 등에서 내려받은 수급자 목록도 첫 줄에 이름·주소 열이 있으면 그대로 올릴 수 있어요.
                </Text>
                {error && <Banner status="error" title="파일을 올리지 못했어요" description={error} container="section" />}
              </VStack>
            )}

            {result && step !== 'select' && (
              <VStack gap={3}>
                <Banner
                  status={step === 'done' ? (result.saved > 0 ? 'success' : 'info') : result.ok > 0 ? 'info' : 'warning'}
                  title={step === 'done' ? importSavedText(result) : importSummaryText(result)}
                  description={
                    step === 'done'
                      ? '목록과 지도에 바로 나와요. 확인이 필요한 줄은 고쳐서 다시 올리거나 목록에서 한 분씩 정해 주세요.'
                      : result.ok > 0
                        ? '‘저장 가능’ 줄만 저장해요. 확인이 필요한 줄은 저장하지 않아요.'
                        : '저장할 수 있는 줄이 없어요. 아래 이유를 보고 파일을 고쳐 다시 올려 주세요.'
                  }
                  container="section"
                />
                {step === 'done' && missed.length > 0 && (
                  <Banner
                    status="warning"
                    title={`찾음 ${result.saved} · 못 찾음 ${missed.length}`}
                    description={`못 찾은 분: ${missed.join(', ')}`}
                    container="section"
                  />
                )}
                <div className={styles.importOptions}>
                  {step !== 'done' && (
                    <CheckboxInput
                      label="있던 위치도 주소로 바꾸기"
                      value={overwrite}
                      onChange={toggleOverwrite}
                      isDisabled={busy}
                    />
                  )}
                  {problems > 0 && (
                    <CheckboxInput
                      label={`확인이 필요한 줄만 보기 (${problems})`}
                      value={onlyProblems}
                      onChange={setOnlyProblems}
                      isDisabled={busy}
                    />
                  )}
                </div>
                {busy && (
                  <Text type="supporting" color="secondary" aria-live="polite">
                    {step === 'saving' ? '저장하는 중' : '다시 확인하는 중'}… {progress.done}/{progress.total}
                  </Text>
                )}
                {error && <Banner status="error" title="확인하지 못했어요" description={error} container="section" />}
                <div className={styles.importList} role="list" aria-label="줄마다 결과">
                  {shown.map((r) => {
                    const view = importResultView(r);
                    return (
                      <div key={r.row} role="listitem" className={styles.importRow}>
                        <Text type="supporting" color="secondary" hasTabularNumbers>{r.row}</Text>
                        <span className={styles.importMain}>
                          <Text type="label">{r.name || '이름 없음'}</Text>
                          <Text type="supporting" color="secondary" maxLines={2}>
                            {[r.address || '주소 없음', view.message && view.message !== r.address ? view.message : '']
                              .filter(Boolean).join(' → ')}
                          </Text>
                        </span>
                        <Badge variant={view.variant} label={view.badge} />
                      </div>
                    );
                  })}
                  {shown.length === 0 && (
                    <div className={styles.importRow}>
                      <Text type="supporting" color="secondary">확인이 필요한 줄이 없어요</Text>
                    </div>
                  )}
                </div>
              </VStack>
            )}
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack gap={2} hAlign="end">
              {(step === 'select' || (step === 'checking' && !result)) && (
                <Button label="닫기" variant="secondary" isDisabled={busy} onClick={close} />
              )}
              {result && (step === 'preview' || busy) && (
                <>
                  <Button label="다른 파일" variant="secondary" isDisabled={busy} onClick={reset} />
                  <Button
                    label={result && result.ok > 0 ? `${result.ok}분 저장` : '저장'}
                    variant="primary"
                    isLoading={step === 'saving'}
                    isDisabled={busy || !result || result.ok === 0}
                    onClick={save}
                  />
                </>
              )}
              {step === 'done' && (
                <>
                  <Button label="다른 파일 올리기" variant="secondary" onClick={reset} />
                  <Button label="닫기" variant="primary" onClick={close} />
                </>
              )}
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

export default ElderAddressImportDialog;
