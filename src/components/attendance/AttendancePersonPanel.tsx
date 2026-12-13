'use client';

import { useSyncExternalStore } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { Icon } from '@astryxdesign/core/Icon';
import { FiEdit2 } from 'react-icons/fi';

import styles from './AttendanceView.module.css';
import { formatWorked } from '@/lib/attendanceDisplay';
import { memberSummary, personDayLines, teamText, type MonthMemberLike, type PersonDayLine } from '@/lib/attendanceView';

interface Props {
  member: MonthMemberLike | null;
  month: string;
  today: string;
  onClose: () => void;
  /** 날마다 한 줄의 고치기 */
  onEditDay: (line: PersonDayLine) => void;
  onPrint: () => void;
  onExcel: () => void;
}

const NARROW = '(max-width: 639.98px)';
const subscribe = (cb: () => void) => {
  const mql = window.matchMedia(NARROW);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
};

/** 사람 한 달 기록 — 오른쪽에서 나오는 창(좁은 화면은 가득). 줄마다 고치기, 인쇄·이 사람 엑셀 */
export function AttendancePersonPanel({ member, month, today, onClose, onEditDay, onPrint, onExcel }: Props) {
  const narrow = useSyncExternalStore(subscribe, () => window.matchMedia(NARROW).matches, () => false);
  if (!member) return null;
  const s = memberSummary(member, today);
  const lines = personDayLines(member, month, today);
  const monthText = `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`;
  const sub = [member.admin ? '관리자' : member.position, teamText(member), monthText].filter(Boolean).join(' · ');

  return (
    <Dialog
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      purpose="info"
      width={narrow ? '100%' : 520}
      maxHeight="100vh"
      position={{ top: 0, right: 0, bottom: 0 }}
      style={{
        height: '100dvh',
        maxWidth: '100%',
        borderRadius: narrow ? 0 : 'var(--radius-page) 0 0 var(--radius-page)',
      }}
    >
      <Layout
        header={<DialogHeader title={member.name} subtitle={sub} onOpenChange={(o) => { if (!o) onClose(); }} />}
        content={
          <LayoutContent>
            <VStack gap={3}>
              <div className={styles.sumGrid}>
                <div className={styles.sumItem}>
                  <div className={styles.sumNum}>{s.workedDays}일</div>
                  <Text type="supporting" color="secondary">일한 날</Text>
                </div>
                <div className={styles.sumItem}>
                  <div className={styles.sumNum}>{formatWorked(s.workedMinutes) || '0분'}</div>
                  <Text type="supporting" color="secondary">근무 시간</Text>
                </div>
                <div className={styles.sumItem}>
                  <div className={`${styles.sumNum} ${s.missingDays > 0 ? styles.toneOrange : ''}`}>{s.missingDays}일</div>
                  <Text type="supporting" color="secondary">퇴근 안 찍음</Text>
                </div>
              </div>

              {lines.length === 0 ? (
                <Text type="body" color="secondary">이 달에는 기록이 없어요</Text>
              ) : (
                <div className={styles.lines}>
                  <div className={styles.linesHead}><span>날짜</span><span>근무 구간</span><span>합계</span><span /></div>
                  {lines.map((l) => (
                    <div key={l.date} className={`${styles.line} ${l.cell.kind === 'missing' ? styles.lineMissing : l.isToday ? styles.lineToday : ''}`}>
                      <span className={styles.lineDay}>{l.dayLabel}</span>
                      <div className={styles.lineRanges}>
                        {l.cell.kind === 'vacation' ? (
                          <Badge variant="blue" label={l.vacation} />
                        ) : (
                          <>
                            <span>{l.rangesText}</span>
                            {l.cell.kind === 'working' && <Badge variant="green" label="근무 중" />}
                            {l.cell.kind === 'missing' && <span className={styles.missingText}>퇴근 안 찍음</span>}
                            {l.manual && <Badge variant="yellow" label="직접 입력" />}
                            {l.vacation && <Badge variant="blue" label={l.vacation} />}
                          </>
                        )}
                        {l.total && <span className={styles.lineTotalInline}>{l.total}</span>}
                        {l.note && <span className={styles.lineNote}>메모: {l.note}</span>}
                      </div>
                      <span className={styles.lineTotal}>{l.total || <span className={styles.dash}>-</span>}</span>
                      <span className={styles.lineAct}>
                        {l.cell.kind === 'missing' ? (
                          <Button label="고치기" aria-label={`${l.dayLabel} 퇴근 시간 고치기`} variant="secondary" size="sm" onClick={() => onEditDay(l)} />
                        ) : (
                          <Button label={`${l.dayLabel} 시간 고치기`} isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiEdit2} size="sm" />} onClick={() => onEditDay(l)} />
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <div className={styles.panelFoot}>
              <Button label="인쇄" variant="secondary" onClick={onPrint} />
              <Button label="이 사람 엑셀" variant="secondary" onClick={onExcel} />
            </div>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
