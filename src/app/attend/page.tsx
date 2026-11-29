'use client';

import Image from 'next/image';
import { Card } from '@astryxdesign/core/Card';
import { VStack } from '@astryxdesign/core/Stack';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';

import { ATTEND_STEPS } from '@/lib/attendanceDisplay';

const APP_STORE = 'https://apps.apple.com/kr/app/id6747028185';
const PLAY_STORE = 'https://play.google.com/store/apps/details?id=com.silverithm.carev.app';

/**
 * 출퇴근 QR을 기본 카메라 앱으로 찍은 사람이 도착하는 안내 페이지.
 * 로그인 없이 열리며, 출퇴근은 여기서 기록하지 않는다 — 앱 안에서 QR을 찍어야 위치와 함께 기록된다.
 */
export default function AttendPage() {
  return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--spacing-4)', background: 'var(--color-background-muted)' }}>
      {/* keep-all: 폰 폭에서 '주세요'가 '주세/요'로 갈라지지 않게 어절 단위로 꺾는다 */}
      <div style={{ width: '100%', maxWidth: 420, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>
        <Card padding={6}>
          <VStack gap={5} hAlign="center">
            <Image src="/images/carev-favicon.png" alt="케어브이" width={56} height={56} style={{ borderRadius: 'var(--radius-container)' }} />
            <VStack gap={1} hAlign="center">
              <Heading level={1}>출퇴근은 케어브이 앱에서 해요</Heading>
              <Text type="body" color="secondary" style={{ textAlign: 'center' }}>
                휴대폰 카메라가 아니라 앱 안에서 이 QR을 찍어야 출퇴근이 기록돼요.
              </Text>
            </VStack>

            <ol style={{ listStyle: 'none', margin: 0, padding: 0, width: '100%', display: 'flex', flexDirection: 'column', gap: 'var(--spacing-3)' }}>
              {ATTEND_STEPS.map((step, i) => (
                <li key={step} style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-3)' }}>
                  <span
                    aria-hidden="true"
                    style={{ flex: 'none', width: 28, height: 28, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-accent)', color: 'var(--color-on-accent)', fontWeight: 'var(--font-weight-bold)' }}
                  >
                    {i + 1}
                  </span>
                  <Text type="body" weight="semibold">{step}</Text>
                </li>
              ))}
            </ol>

            <VStack gap={2} style={{ width: '100%' }}>
              <Button label="App Store에서 받기" variant="primary" href={APP_STORE} target="_blank" rel="noopener noreferrer" />
              <Button label="Google Play에서 받기" variant="secondary" href={PLAY_STORE} target="_blank" rel="noopener noreferrer" />
            </VStack>
            <Text type="supporting" color="secondary" style={{ textAlign: 'center' }}>
              이미 앱을 쓰고 있다면 앱을 열고 출퇴근 → QR 찍기를 눌러 주세요.
            </Text>
          </VStack>
        </Card>
      </div>
    </main>
  );
}
