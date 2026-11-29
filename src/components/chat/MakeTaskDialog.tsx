'use client';

import { useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { Text } from '@astryxdesign/core/Text';
import { useBottomSheetDialog } from '@/hooks/useBottomSheetDialog';
import { AS_TASK_PRIVACY } from '@/lib/chatTask';
import { ChatDueChips } from '@/components/chat/ChatDueChips';

interface Props {
  /** 미리보기로 보일 메시지 글 */
  preview: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: (dueDate: string | null) => void;
}

/** 메시지 메뉴 '업무로 만들기' — 미리보기·기한·공개 범위 안내를 보고 올린다 */
export function MakeTaskDialog({ preview, busy, onClose, onSubmit }: Props) {
  const sheetProps = useBottomSheetDialog();
  const [due, setDue] = useState<string | null>(null);
  return (
    <Dialog isOpen onOpenChange={(o) => { if (!o) onClose(); }} purpose="form" width={400} {...sheetProps}>
      <Layout
        header={<DialogHeader title="업무로 만들기" onOpenChange={(o) => { if (!o) onClose(); }} />}
        content={
          <LayoutContent>
            <div className="carev-maketask">
              <blockquote className="carev-maketask-preview">{preview}</blockquote>
              <ChatDueChips value={due} onChange={setDue} />
              <Text type="supporting" color="secondary">업무진행도에 올라가 {AS_TASK_PRIVACY}</Text>
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <Button label="업무로 만들기" variant="primary" isLoading={busy} onClick={() => onSubmit(due)} />
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
