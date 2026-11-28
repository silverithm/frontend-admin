'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { IconBell } from '@tabler/icons-react';
import { Card } from '@astryxdesign/core/Card';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { TextArea } from '@astryxdesign/core/TextArea';
import { Selector } from '@astryxdesign/core/Selector';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Icon } from '@astryxdesign/core/Icon';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { FieldLabel } from '@astryxdesign/core/Field';
import { StandaloneTopBar } from '@/components/StandaloneTopBar';
import { createNotice } from '@/lib/apiService';
import RichTextEditor from '@/components/plaza/RichTextEditor';
import { NoticeAttachmentTray } from '@/components/notice/NoticeAttachmentTray';
import { useNoticeAttachments } from '@/components/notice/useNoticeAttachments';
import { sanitizeRichText, normalizeEditorHtml, richTextToPlain } from '@/lib/richText';
import { NoticePriority } from '@/types/notice';
import { useAlert } from '@/components/Alert';

export default function NewNoticePage() {
  const router = useRouter();
  const { showAlert, AlertContainer } = useAlert();
  // 첨부함 — 폼 어디서든 붙여넣기(Ctrl+V)·끌어놓기, 단추로 사진·파일을 넣는다 (본문에는 끼우지 않는다)
  const attach = useNoticeAttachments([], (message) => showAlert({ type: 'warning', title: '첨부', message }));

  // 관리자만 접근 가능
  useEffect(() => {
    const loginType = localStorage.getItem('loginType');
    if (loginType !== 'admin') {
      router.replace('/employee');
    }
  }, [router]);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<NoticePriority>('NORMAL');
  const [isPinned, setIsPinned] = useState(false);
  const [sendPushNotification, setSendPushNotification] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 등록 핸들러
  const handleSubmit = async () => {
    if (!title.trim()) {
      showAlert({ type: 'warning', title: '입력 필요', message: '제목을 입력해주세요.' });
      return;
    }
    if (!richTextToPlain(content).trim()) {
      showAlert({ type: 'warning', title: '입력 필요', message: '내용을 입력해주세요.' });
      return;
    }

    if (attach.isUploading) {
      showAlert({ type: 'warning', title: '잠시만요', message: '첨부를 올리는 중이에요. 끝난 뒤에 등록해 주세요.' });
      return;
    }

    setIsSubmitting(true);
    try {
      await createNotice({
        title: title.trim(),
        // 소독 뒤 정규화 — 편집기가 남긴 보이지 않는 빈 줄을 저장 전에 걷어낸다
        content: normalizeEditorHtml(sanitizeRichText(content)).trim(),
        priority,
        isPinned,
        sendPushNotification,
        ...(attach.items.length > 0 ? { attachments: attach.toPayload() } : {}),
      });

      showAlert({
        type: 'success',
        title: '등록 완료',
        message: sendPushNotification
          ? '공지사항이 등록되었습니다. 직원들에게 알림이 발송됩니다.'
          : '공지사항이 등록되었습니다.'
      });

      // 목록으로 돌아가기 — 성공하면 이동할 때까지 등록 단추를 잠가 둔다(중복 등록 방지)
      setTimeout(() => {
        router.push('/admin?tab=notice');
      }, 1000);
    } catch (error) {
      console.error('공지사항 등록 실패:', error);
      showAlert({ type: 'error', title: '등록 실패', message: '공지사항 등록에 실패했습니다.' });
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <AlertContainer />
      <div style={{ minHeight: '100vh', background: 'var(--color-background-muted)' }}>
        {/* 헤더 — 기관 프로필·공지 상세와 같은 64 띠 */}
        <StandaloneTopBar
          title="새 공지사항 작성"
          backLabel="뒤로 가기"
          onBack={() => router.back()}
          maxWidth={896}
          actions={
            <Button
              label={sendPushNotification ? '등록하고 알림 보내기' : '등록만 하기'}
              variant="primary"
              size="sm"
              icon={<Icon icon="check" size="sm" />}
              isLoading={isSubmitting}
              isDisabled={isSubmitting}
              onClick={handleSubmit}
            />
          }
        />

        {/* 본문 */}
        <div
          {...attach.bind}
          style={{
            maxWidth: 896,
            margin: '0 auto',
            padding: 'var(--spacing-8) var(--spacing-6)',
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <VStack gap={6}>
              {/* 기본 정보 */}
              <Card padding={6}>
                <VStack gap={4}>
                  <Text type="large" weight="semibold">기본 정보</Text>

                  {/* 제목 */}
                  <TextInput
                    label="제목"
                    type="text"
                    value={title}
                    onChange={(value) => setTitle(value)}
                    placeholder="공지사항 제목을 입력하세요"
                    isRequired
                  />

                  {/* 내용 — 광장 글쓰기와 같은 서식 편집기를 쓴다 (글자 크기·색·정렬·목록) */}
                  <VStack gap={1} align="stretch" width="100%">
                    {/* 제목처럼 '· 필수'를 단다 — 비우면 등록이 막히는데 표시가 없었다 */}
                    <FieldLabel label="내용" inputID="notice-content" isRequired />
                    <RichTextEditor
                      id="notice-content"
                      value={content}
                      onChange={(html) => setContent(html)}
                      placeholder="공지사항 내용을 입력하세요"
                      minHeight={320}
                    />
                  </VStack>

                  {/* 첨부 — 사진은 본문이 아니라 여기에 쌓인다 (붙여넣기·끌어놓기·단추) */}
                  <NoticeAttachmentTray items={attach.items} isDragging={attach.isDragging} onPickFiles={attach.addFiles} onRemove={attach.remove} />

                  {/* 우선순위 & 상단고정 */}
                  <HStack gap={4} vAlign="end">
                    <div style={{ flex: 1 }}>
                      <Selector
                        label="우선순위"
                        options={[
                          { value: 'HIGH', label: '긴급' },
                          { value: 'NORMAL', label: '일반' },
                          { value: 'LOW', label: '낮음' },
                        ]}
                        value={priority}
                        onChange={(value) => setPriority(value as NoticePriority)}
                      />
                    </div>
                    <div style={{ flex: 1, paddingBottom: 'var(--spacing-2)' }}>
                      <CheckboxInput
                        label="상단 고정"
                        value={isPinned}
                        onChange={(checked) => setIsPinned(checked)}
                      />
                    </div>
                  </HStack>
                </VStack>
              </Card>

              {/* 알림 설정 */}
              <Card padding={6}>
                <VStack gap={2}>
                  <CheckboxInput
                    label="직원들에게 푸시 알림 발송"
                    labelIcon={IconBell}
                    value={sendPushNotification}
                    onChange={(checked) => setSendPushNotification(checked)}
                  />
                  <Text type="supporting" color="secondary">
                    등록 시 모든 직원에게 알림이 발송됩니다.
                  </Text>
                </VStack>
              </Card>
            </VStack>
          </motion.div>
        </div>
      </div>
    </>
  );
}
