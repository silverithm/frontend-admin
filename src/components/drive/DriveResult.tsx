'use client';

import { useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Icon } from '@astryxdesign/core/Icon';
import { Text } from '@astryxdesign/core/Text';
import { FiAlertCircle, FiCheckCircle } from 'react-icons/fi';
import styles from './drive.module.css';

export interface DriveNote {
  /** 어느 카드 안에 보일지 */
  card: string;
  ok: boolean;
  text: string;
  /** 퇴근처럼 되묻는 줄 — 있으면 결과 대신 '찍기·아니요' 단추를 보인다 */
  confirm?: { label: string; onConfirm: () => void; onCancel: () => void };
}

/** 방금 누른 결과 한 줄 — 성공은 초록, 실패는 빨강. 닫기를 누르거나 다음 동작을 할 때까지 그대로 남는다. 실패 문장은 쉬운 우리말(checkResultSentence)로 만든다. */
export default function DriveResult({ note, card }: { note: DriveNote | null; card: string }) {
  const [closed, setClosed] = useState<DriveNote | null>(null);
  if (!note || note.card !== card || closed === note) return null;
  if (note.confirm) {
    return (
      <div className={`${styles.result} ${styles.resultAsk}`} role="group" aria-label="퇴근 확인">
        <Text type="body" weight="semibold" color="inherit">{note.text}</Text>
        <div className={styles.askActions}>
          <Button label={note.confirm.label} variant="primary" size="lg" onClick={note.confirm.onConfirm} />
          <Button label="아니요" variant="secondary" size="lg" onClick={note.confirm.onCancel} />
        </div>
      </div>
    );
  }
  return (
    <div className={`${styles.result} ${note.ok ? '' : styles.resultFail}`} role={note.ok ? 'status' : 'alert'}>
      <Icon icon={note.ok ? FiCheckCircle : FiAlertCircle} size="sm" />
      <Text type="body" color="inherit">{note.text}</Text>
      <span className={styles.noteClose}>
        <Button label="닫기" size="sm" variant="ghost" onClick={() => setClosed(note)} />
      </span>
    </div>
  );
}
