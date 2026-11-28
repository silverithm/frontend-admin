'use client';

import { useRef } from 'react';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Icon } from '@astryxdesign/core/Icon';
import { FiPaperclip, FiX, FiFile, FiAlertCircle } from 'react-icons/fi';

import { ChatImage } from '@/components/chat/ChatImage';
import { formatFileSize, MAX_NOTICE_ATTACHMENTS } from '@/lib/noticeAttachments';
import type { TrayItem } from '@/components/notice/useNoticeAttachments';

interface Props {
  items: TrayItem[];
  isDragging: boolean;
  onPickFiles: (files: File[]) => void;
  onRemove: (key: string) => void;
}

/**
 * 첨부함 — 사진은 썸네일, 파일은 이름 칩. 본문에는 끼우지 않고 공지 아래에 따로 보인다.
 * 붙여넣기·끌어놓기는 폼 전체에서 받는다(useNoticeAttachments.bind).
 */
export function NoticeAttachmentTray({ items, isDragging, onPickFiles, onRemove }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const full = items.length >= MAX_NOTICE_ATTACHMENTS;

  return (
    <VStack gap={2} align="stretch" width="100%">
      <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
        <Text type="body" weight="semibold">첨부 {items.length > 0 && `(${items.length}/${MAX_NOTICE_ATTACHMENTS})`}</Text>
        <Button
          label="파일 첨부"
          variant="secondary"
          size="sm"
          icon={<Icon icon={FiPaperclip} size="sm" />}
          isDisabled={full}
          onClick={() => inputRef.current?.click()}
        />
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          aria-label="공지에 첨부할 파일 고르기"
          onChange={(e) => {
            onPickFiles(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
      </HStack>

      <div className="carev-notice-tray" data-dragging={isDragging} aria-live="polite">
        {items.length === 0 ? (
          <Text type="supporting" color="secondary">
            {isDragging ? '여기에 놓으면 첨부돼요' : '사진은 붙여넣기(Ctrl+V)나 끌어다 놓기로, 파일은 위 단추로 넣을 수 있어요 · 20MB까지, 최대 10개'}
          </Text>
        ) : (
          <ul className="carev-notice-tray-list">
            {items.map((item) => (
              <li key={item.key} className="carev-notice-tray-item" data-status={item.status} data-kind={item.kind}>
                {item.kind === 'IMAGE' && item.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.previewUrl} alt={item.name} className="carev-notice-tray-thumb" />
                ) : item.kind === 'IMAGE' && item.fileUrl ? (
                  // 서버에 있는 사진 — 막히면 스스로 프록시로 다시 받는다
                  <ChatImage src={item.fileUrl} alt={item.name} className="carev-notice-tray-thumb" />
                ) : (
                  <span className="carev-notice-tray-file"><Icon icon={FiFile} size="sm" color="secondary" /></span>
                )}
                <span className="carev-notice-tray-meta">
                  <span className="carev-notice-tray-name" title={item.name}>{item.name}</span>
                  <span className="carev-notice-tray-sub">
                    {item.status === 'uploading' ? '올리는 중…'
                      : item.status === 'error' ? (<><FiAlertCircle aria-hidden="true" /> {item.error || '올리지 못했어요'}</>)
                        : formatFileSize(item.size)}
                  </span>
                </span>
                <button
                  type="button"
                  className="carev-notice-tray-remove"
                  aria-label={`${item.name} 첨부 빼기`}
                  title="빼기"
                  onClick={() => onRemove(item.key)}
                >
                  <FiX aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </VStack>
  );
}
