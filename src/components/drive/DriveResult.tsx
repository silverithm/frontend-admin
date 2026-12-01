'use client';

import { Icon } from '@astryxdesign/core/Icon';
import { Text } from '@astryxdesign/core/Text';
import { FiAlertCircle, FiCheckCircle } from 'react-icons/fi';
import styles from './drive.module.css';

export interface DriveNote {
  /** 어느 카드 안에 보일지 */
  card: string;
  ok: boolean;
  text: string;
}

/** 방금 누른 결과 한 줄 — 성공은 초록, 실패는 빨강. 실패 문장은 쉬운 우리말(checkResultSentence)로 만든다. */
export default function DriveResult({ note, card }: { note: DriveNote | null; card: string }) {
  if (!note || note.card !== card) return null;
  return (
    <div className={`${styles.result} ${note.ok ? '' : styles.resultFail}`} role={note.ok ? 'status' : 'alert'}>
      <Icon icon={note.ok ? FiCheckCircle : FiAlertCircle} size="sm" />
      <Text type="body" color="inherit">{note.text}</Text>
    </div>
  );
}
