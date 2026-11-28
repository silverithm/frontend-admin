'use client';

import { useMemo, useState } from 'react';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Icon } from '@astryxdesign/core/Icon';
import { FiDownload, FiFile, FiPaperclip } from 'react-icons/fi';

import { ChatImage } from '@/components/chat/ChatImage';
import { ChatImageLightbox } from '@/components/chat/ChatImageLightbox';
import { classifyAttachment, formatFileSize } from '@/lib/noticeAttachments';
import type { NoticeAttachment } from '@/types/notice';

/** 서버 계약의 종류 이름은 kind, 옛 이름은 fileType — 둘 다 없으면 이름·타입으로 알아본다 */
function kindOf(a: NoticeAttachment): 'IMAGE' | 'FILE' {
  return a.kind ?? a.fileType ?? classifyAttachment({ name: a.fileName, type: a.mimeType });
}

/**
 * 공지 상세의 첨부 — 사진은 격자(눌러서 크게 보기), 그 아래 파일 목록(내려받기).
 * 관리자 화면과 직원 화면이 같이 쓴다. 첨부가 없으면 아무것도 그리지 않는다.
 */
export function NoticeAttachmentView({ attachments }: { attachments?: readonly NoticeAttachment[] | null }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const { images, files } = useMemo(() => {
    const list = attachments ?? [];
    return {
      images: list.filter((a) => kindOf(a) === 'IMAGE'),
      files: list.filter((a) => kindOf(a) === 'FILE'),
    };
  }, [attachments]);

  if (images.length === 0 && files.length === 0) return null;

  return (
    <VStack gap={3} align="start" width="100%">
      <HStack gap={2} vAlign="center">
        <Icon icon={FiPaperclip} size="md" color="secondary" />
        <Heading level={4}>첨부 ({images.length + files.length})</Heading>
      </HStack>

      {images.length > 0 && (
        <div className="carev-notice-photos">
          {images.map((img, i) => (
            <button
              key={img.id ?? img.fileUrl}
              type="button"
              className="carev-notice-photo"
              aria-label={`${img.fileName} 크게 보기`}
              onClick={() => setOpenIndex(i)}
            >
              <ChatImage src={img.fileUrl} alt={img.fileName} />
            </button>
          ))}
        </div>
      )}

      {files.length > 0 && (
        <ul className="carev-notice-files">
          {files.map((f) => (
            <li key={f.id ?? f.fileUrl}>
              <a className="carev-notice-filerow" href={f.fileUrl} target="_blank" rel="noopener noreferrer" download={f.fileName} aria-label={`${f.fileName} 내려받기`}>
                <Icon icon={FiFile} size="md" color="secondary" />
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 'var(--font-weight-semibold)' }}>{f.fileName}</span>
                <Text type="supporting" color="secondary">{formatFileSize(f.fileSize)}</Text>
                <Icon icon={FiDownload} size="sm" color="secondary" />
              </a>
            </li>
          ))}
        </ul>
      )}

      {openIndex !== null && (
        <ChatImageLightbox
          items={images.map((a) => ({ fileUrl: a.fileUrl, fileName: a.fileName }))}
          index={openIndex}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
          width={900}
          showOpenInNewTab
        />
      )}
    </VStack>
  );
}
