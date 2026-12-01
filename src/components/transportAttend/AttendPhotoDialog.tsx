'use client';

import { useEffect, useState } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { Text } from '@astryxdesign/core/Text';
import { Loading } from '@/components/Loading';
import { getAttendCheckPhoto } from '@/lib/lab/labApi';
import { errorText } from '@/components/lab/labFormat';
import type { CheckRow } from '@/lib/lab/transportAttendTypes';
import styles from './TransportAttend.module.css';

/** 사진 출근에 붙은 사진을 열어 본다. 사진은 따로 불러온다(목록 응답에 담지 않는다). */
export default function AttendPhotoDialog({ check, onClose }: { check: CheckRow; onClose: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getAttendCheckPhoto(check.id)
      .then((r) => alive && setSrc(r.dataUrl))
      .catch((e) => alive && setError(errorText(e, '사진을 불러오지 못했어요')));
    return () => {
      alive = false;
    };
  }, [check.id]);

  return (
    <Dialog isOpen onOpenChange={(open) => !open && onClose()} purpose="info" width="min(640px, calc(100vw - 24px))" maxHeight="90vh">
      <Layout
        header={<DialogHeader title={`${check.memberName} · ${check.at} 사진`} onOpenChange={(open) => !open && onClose()} />}
        content={
          <LayoutContent>
            {error ? (
              <Text type="body" color="secondary">{error}</Text>
            ) : src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={styles.photo} src={src} alt={`${check.memberName} 출퇴근 사진`} />
            ) : (
              <Loading size="inline" label="사진을 불러오는 중..." />
            )}
          </LayoutContent>
        }
      />
    </Dialog>
  );
}
