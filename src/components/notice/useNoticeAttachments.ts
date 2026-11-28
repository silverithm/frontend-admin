'use client';

import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';

import { uploadNoticeAttachment } from '@/lib/apiService';
import type { NoticeAttachment, NoticeAttachmentInput } from '@/types/notice';
import {
  admitAttachments, classifyAttachment, pastedImageName, pickDroppedFiles, pickPastedImages,
  rejectionMessage, shouldCaptureImagePaste, type AttachmentKind,
} from '@/lib/noticeAttachments';

export interface TrayItem {
  key: string;
  name: string;
  size: number;
  mimeType: string;
  kind: AttachmentKind;
  status: 'uploading' | 'done' | 'error';
  fileUrl?: string;
  /** 올리는 동안·올린 뒤에도 보여 줄 로컬 미리보기(사진) */
  previewUrl?: string;
  error?: string;
}

/** 서버가 준 첨부를 첨부함 항목으로 */
function fromServer(a: NoticeAttachment): TrayItem {
  return {
    key: `server-${a.id}`,
    name: a.fileName,
    size: a.fileSize,
    mimeType: a.mimeType,
    kind: a.kind ?? a.fileType ?? classifyAttachment({ name: a.fileName, type: a.mimeType }),
    status: 'done',
    fileUrl: a.fileUrl,
  };
}

let seq = 0;

/**
 * 공지 폼의 첨부함 — 붙여넣기(Ctrl+V)·끌어놓기·단추로 들어온 파일을 올리고 목록을 들고 있다.
 * 폼 전체를 감싼 요소에 bind를 펼쳐 쓰면 편집기 안에서 붙여 넣은 사진도 잡힌다(사진은 본문에 끼우지 않는다).
 */
export function useNoticeAttachments(initial: readonly NoticeAttachment[] = [], onMessage?: (message: string) => void) {
  const [items, setItems] = useState<TrayItem[]>(() => initial.map(fromServer));
  const [touched, setTouched] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const messageRef = useRef(onMessage);
  messageRef.current = onMessage;

  // 화면을 떠날 때 미리보기 주소를 돌려준다
  useEffect(() => () => {
    itemsRef.current.forEach((i) => { if (i.previewUrl) URL.revokeObjectURL(i.previewUrl); });
  }, []);

  const reset = useCallback((next: readonly NoticeAttachment[]) => {
    itemsRef.current.forEach((i) => { if (i.previewUrl) URL.revokeObjectURL(i.previewUrl); });
    setItems(next.map(fromServer));
    setTouched(false);
  }, []);

  const addFiles = useCallback((files: File[]) => {
    if (files.length === 0) return;
    const { accepted, rejected } = admitAttachments(itemsRef.current.length, files);
    rejected.forEach((r) => messageRef.current?.(rejectionMessage(r)));
    if (accepted.length === 0) return;
    setTouched(true);

    const now = new Date();
    const fresh = accepted.map((file, i) => {
      const name = pastedImageName(file, now, i);
      const kind = classifyAttachment({ name, type: file.type });
      const item: TrayItem = {
        key: `new-${++seq}`,
        name,
        size: file.size,
        mimeType: file.type || 'application/octet-stream',
        kind,
        status: 'uploading',
        previewUrl: kind === 'IMAGE' ? URL.createObjectURL(file) : undefined,
      };
      return { file, item };
    });
    setItems((prev) => [...prev, ...fresh.map((f) => f.item)]);

    fresh.forEach(({ file, item }) => {
      uploadNoticeAttachment(file, item.name)
        .then((res) => {
          setItems((prev) => prev.map((p) => p.key === item.key
            ? { ...p, status: 'done', fileUrl: res.fileUrl, name: res.fileName || p.name, size: res.fileSize || p.size, mimeType: res.mimeType || p.mimeType, kind: res.kind || p.kind }
            : p));
        })
        .catch((e) => {
          const msg = e instanceof Error ? e.message : '올리지 못했어요';
          setItems((prev) => prev.map((p) => p.key === item.key ? { ...p, status: 'error', error: msg } : p));
          messageRef.current?.(`${item.name}: ${msg}`);
        });
    });
  }, []);

  const remove = useCallback((key: string) => {
    setTouched(true);
    setItems((prev) => {
      const gone = prev.find((p) => p.key === key);
      if (gone?.previewUrl) URL.revokeObjectURL(gone.previewUrl);
      return prev.filter((p) => p.key !== key);
    });
  }, []);

  const toPayload = useCallback((): NoticeAttachmentInput[] =>
    itemsRef.current
      .filter((i) => i.status === 'done' && i.fileUrl)
      .map((i) => ({ fileUrl: i.fileUrl!, fileName: i.name, fileSize: i.size, mimeType: i.mimeType, kind: i.kind })), []);

  const isUploading = items.some((i) => i.status === 'uploading');

  const bind = {
    onPasteCapture: (e: ClipboardEvent<HTMLElement>) => {
      const images = pickPastedImages(e.clipboardData?.items);
      if (!shouldCaptureImagePaste(Array.from(e.clipboardData?.types ?? []), images.length)) return;
      e.preventDefault();
      addFiles(images);
    },
    onDragOverCapture: (e: DragEvent<HTMLElement>) => {
      if (!Array.from(e.dataTransfer?.types ?? []).includes('Files')) return;
      e.preventDefault();
      setIsDragging(true);
    },
    onDragLeaveCapture: (e: DragEvent<HTMLElement>) => {
      // 안쪽 요소로 옮겨 갈 때는 계속 켜 둔다
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      setIsDragging(false);
    },
    onDropCapture: (e: DragEvent<HTMLElement>) => {
      if (!Array.from(e.dataTransfer?.types ?? []).includes('Files')) return;
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      addFiles(pickDroppedFiles(e.dataTransfer.files));
    },
  };

  return { items, touched, isUploading, isDragging, addFiles, remove, reset, toPayload, bind };
}
