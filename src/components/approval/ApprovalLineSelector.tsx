'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { FiChevronDown, FiChevronUp, FiSearch, FiX } from 'react-icons/fi';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Loading } from '@/components/Loading';
import MemberItem from '@/components/MemberItem';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/Stack';
import MemberAvatar from '@/components/MemberAvatar';
import { getApproverCandidates } from '@/lib/apiService';
import { Button } from '@astryxdesign/core/Button';
import { ApproverCandidate } from '@/types/approval';
import '@/styles/staff.css';
import {
  MAX_FLOW_STEPS,
  groupLine,
  isJoinedWithPrevious,
  moveInLine,
  removeFromLine,
  roleText,
  toggleAgree,
  toggleJoinPrevious,
} from '@/lib/approvalFlow';

const MAX_STEPS = MAX_FLOW_STEPS;

interface ApprovalLineSelectorProps {
  value: ApproverCandidate[];
  onChange: (line: ApproverCandidate[]) => void;
  /** 결재선이 꼭 있어야 하는 곳에서만 켠다 — 양식의 기본 결재선처럼 비워도 되는 칸에서
   *  창을 열자마자 노란 경고가 뜨면, 아무것도 안 했는데 잘못한 것처럼 보인다. */
  isRequired?: boolean;
}

function candidateKey(candidate: ApproverCandidate) {
  return `${candidate.approverType}:${candidate.approverId}`;
}

/**
 * 결재선 지정 UI. 후보(회사 관리자 + 결재 권한 보유 직원)에서 순서대로 선택한다.
 * 마지막 단계가 최종 결재자(결재), 그 앞은 검토자(검토)로 자동 배정된다.
 * 검토 단계는 '합의'로 바꾸거나 앞 단계와 '함께 결재'(병렬)로 묶을 수 있다 — 안 쓰면 지금과 같다.
 */
export default function ApprovalLineSelector({ value, onChange, isRequired = false }: ApprovalLineSelectorProps) {
  const [candidates, setCandidates] = useState<ApproverCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await getApproverCandidates();
        if (!cancelled) {
          setCandidates(Array.isArray(response?.candidates) ? response.candidates : []);
        }
      } catch (error) {
        console.error('결재자 후보 로드 실패:', error);
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const selectedKeys = useMemo(() => new Set(value.map(candidateKey)), [value]);

  const filteredCandidates = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return candidates.filter((candidate) => {
      if (selectedKeys.has(candidateKey(candidate))) return false;
      if (!term) return true;
      return (
        candidate.name.toLowerCase().includes(term) ||
        (candidate.position ?? '').toLowerCase().includes(term)
      );
    });
  }, [candidates, selectedKeys, searchTerm]);

  const addApprover = (candidate: ApproverCandidate) => {
    if (value.length >= MAX_STEPS) return;
    onChange([...value, candidate]);
  };

  const removeApprover = (index: number) => {
    onChange(removeFromLine(value, index));
  };

  const moveApprover = (index: number, direction: -1 | 1) => {
    onChange(moveInLine(value, index, direction));
  };

  return (
    <VStack gap={3}>
      <VStack gap={1}>
        <Text type="label" weight="medium" color="primary">결재선 지정</Text>
        <Text type="supporting" color="secondary">
          순서대로 승인이 진행됩니다. 마지막 사람이 최종 결재자가 됩니다. (최대 {MAX_STEPS}명)
        </Text>
      </VStack>

      {/* 선택된 결재선 — 함께 결재하는 사람들은 한 상자로 묶어 보인다 */}
      {value.length > 0 && (
        <VStack gap={1}>
          {groupLine(value).map((group, groupIndex) => {
            const rows = group.members.map((approver, offset) => {
              const index = group.startIndex + offset;
              const isLast = index === value.length - 1;
              const role = isLast ? 'FINAL' : approver.role;
              const canAgree = !isLast;
              const canJoin = index > 0 && !isLast;
              const joined = isJoinedWithPrevious(value, index);
              return (
                <div key={candidateKey(approver)} className="carev-line-row">
                  <div className="carev-line-who">
                    <Badge
                      variant={isLast ? 'teal' : role === 'AGREE' ? 'purple' : 'neutral'}
                      label={group.parallel ? roleText(role) : `${groupIndex + 1}. ${roleText(role)}`}
                    />
                    <MemberAvatar
                      name={approver.name}
                      id={approver.approverId}
                      type={approver.approverType}
                      imageUrl={approver.profileImageUrl}
                      size={24}
                    />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <Text weight="medium">{approver.name}</Text>
                      {approver.position && (
                        <Text as="span" type="supporting" color="secondary"> · {approver.position}</Text>
                      )}
                    </span>
                  </div>
                  <div className="carev-line-actions">
                    {canAgree && (
                      <Button
                        label={role === 'AGREE' ? '검토로 바꾸기' : '합의로 바꾸기'}
                        variant="secondary"
                        size="sm"
                        onClick={() => onChange(toggleAgree(value, index))}
                      />
                    )}
                    {canJoin && (
                      <Button
                        label={joined ? '따로 결재' : '앞 단계와 함께 결재'}
                        variant="secondary"
                        size="sm"
                        onClick={() => onChange(toggleJoinPrevious(value, index))}
                      />
                    )}
                    <IconButton
                      label="위로"
                      variant="ghost"
                      size="sm"
                      icon={<FiChevronUp />}
                      isDisabled={index === 0}
                      onClick={() => moveApprover(index, -1)}
                    />
                    <IconButton
                      label="아래로"
                      variant="ghost"
                      size="sm"
                      icon={<FiChevronDown />}
                      isDisabled={isLast}
                      onClick={() => moveApprover(index, 1)}
                    />
                    <IconButton
                      label="제거"
                      variant="ghost"
                      size="sm"
                      icon={<FiX />}
                      onClick={() => removeApprover(index)}
                    />
                  </div>
                </div>
              );
            });
            if (!group.parallel) return <div key={groupIndex} className="carev-line-card">{rows}</div>;
            return (
              <div key={groupIndex} className="carev-line-card carev-line-card--group" role="group" aria-label={`${groupIndex + 1}단계 함께 결재`}>
                <Text type="supporting" color="secondary">{groupIndex + 1}단계 · 함께 결재해요 (모두 승인해야 다음으로 넘어가요)</Text>
                {rows}
              </div>
            );
          })}
        </VStack>
      )}

      {isRequired && value.length === 0 && (
        <Banner status="warning" title="결재선을 지정해주세요" description="최소 1명의 결재자가 필요합니다" />
      )}

      {/* 후보 목록 */}
      {isLoading ? (
        <Loading size="inline" label="결재자 후보를 불러오는 중..." />
      ) : loadError ? (
        <Banner status="error" title="결재자 목록을 불러오지 못했습니다." />
      ) : (
        <VStack gap={2}>
          <TextInput
            label="결재자 검색"
            isLabelHidden
            value={searchTerm}
            onChange={(nextValue) => setSearchTerm(nextValue)}
            placeholder="이름 또는 직책 검색..."
            startIcon={FiSearch}
          />
          <div
            style={{
              maxHeight: 180,
              overflowY: 'auto',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-inner)',
            }}
          >
            {filteredCandidates.length === 0 ? (
              <div style={{ padding: 'var(--spacing-3)', textAlign: 'center' }}>
                <Text type="supporting" color="secondary">
                  {candidates.length === 0 ? '지정 가능한 결재자가 없습니다.' : '검색 결과가 없습니다.'}
                </Text>
              </div>
            ) : (
              filteredCandidates.map((candidate) => {
                const disabled = value.length >= MAX_STEPS;
                return (
                  <div key={candidateKey(candidate)} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <MemberItem
                      name={candidate.name}
                      imageUrl={candidate.profileImageUrl}
                      isDisabled={disabled}
                      density="compact"
                      onClick={() => { if (!disabled) addApprover(candidate); }}
                      endContent={
                        <Badge
                          variant={candidate.approverType === 'ADMIN' ? 'purple' : 'neutral'}
                          label={candidate.position || (candidate.approverType === 'ADMIN' ? '관리자' : '직원')}
                        />
                      }
                    />
                  </div>
                );
              })
            )}
          </div>
          {value.length >= MAX_STEPS && (
            <Text type="supporting" color="secondary">최대 {MAX_STEPS}명까지 지정할 수 있습니다.</Text>
          )}
        </VStack>
      )}
    </VStack>
  );
}
