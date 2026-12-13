'use client';

import { useEffect, useState } from 'react';
import { FiSearch, FiX } from 'react-icons/fi';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Loading } from '@/components/Loading';
import { approvalStatusBadge } from '@/lib/approvalStatus';
import { getApprovalRequests } from '@/lib/apiService';
import '@/styles/staff.css';
import { MAX_RELATED_DOCS, linkTitle, toggleLink } from '@/lib/approvalLinks';
import type { ApprovalLink, ApprovalRequest } from '@/types/approval';

interface RelatedDocsPickerProps {
  /** 고를 수 있는 최대 건수 — 가려진 관련 문서가 이미 자리를 차지할 때 줄여 쓴다 */
  maxCount?: number;
  value: ApprovalLink[];
  onChange: (links: ApprovalLink[]) => void;
  /** 자기 자신은 고를 수 없다 */
  excludeId?: string | number;
}

/**
 * 관련 문서 고르기 — 내가 열람할 수 있는 문서 중에서 제목·문서번호로 찾아 더한다(서버가 열람 권한으로 거른다).
 * 최대 10건. 고른 문서는 위에 칩으로 보이고, 누르면 뺀다.
 */
export default function RelatedDocsPicker({ value, onChange, excludeId, maxCount = MAX_RELATED_DOCS }: RelatedDocsPickerProps) {
  const [term, setTerm] = useState('');
  const [applied, setApplied] = useState('');
  const [results, setResults] = useState<ApprovalRequest[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setApplied(term.trim()), 300);
    return () => clearTimeout(timer);
  }, [term]);

  useEffect(() => {
    if (!applied) { setResults([]); setIsLoading(false); setError(''); return; }
    let cancelled = false;
    setIsLoading(true);
    setError('');
    getApprovalRequests({ searchQuery: applied })
      .then((response) => {
        if (cancelled) return;
        const list: ApprovalRequest[] = Array.isArray(response?.approvals) ? response.approvals : [];
        setResults(list.filter((a) => a.status !== 'DRAFT' && String(a.id) !== String(excludeId)).slice(0, 20));
      })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : '문서를 찾지 못했어요'); })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [applied, excludeId]);

  const toLink = (a: ApprovalRequest): ApprovalLink => ({
    id: a.id,
    title: a.title,
    status: a.status,
    docNumberDisplay: a.docNumberDisplay || a.docNumber,
    accessible: true,
  });

  const isFull = value.length >= maxCount;

  return (
    <VStack gap={2}>
      {value.length > 0 && (
        <VStack gap={1}>
          {value.map((link) => (
            <HStack key={String(link.id)} gap={2} vAlign="center">
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <Text weight="medium">{linkTitle(link)}</Text>
                {link.docNumberDisplay && <Text as="span" type="supporting" color="secondary"> · {link.docNumberDisplay}</Text>}
              </span>
              <IconButton label={`${linkTitle(link)} 연결 해제`} variant="ghost" size="sm" icon={<FiX />} onClick={() => onChange(toggleLink(value, link))} />
            </HStack>
          ))}
        </VStack>
      )}
      <TextInput
        label="관련 문서 검색"
        isLabelHidden
        value={term}
        onChange={(next) => setTerm(next)}
        placeholder="제목이나 문서번호로 찾아요"
        startIcon={FiSearch}
        isDisabled={isFull}
      />
      {isFull && <Text type="supporting" color="secondary">관련 문서는 최대 {MAX_RELATED_DOCS}건까지 연결할 수 있어요.</Text>}
      {error && <Text type="supporting" color="secondary">{error}</Text>}
      {isLoading ? <Loading size="inline" label="찾는 중..." /> : applied && results.length === 0 && !error ? (
        <Text type="supporting" color="secondary">찾은 문서가 없어요.</Text>
      ) : results.length > 0 && (
        <div style={{ maxHeight: 200, overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-inner)' }}>
          {results.map((a) => {
            const chosen = value.some((l) => String(l.id) === String(a.id));
            return (
              <div key={String(a.id)} className="carev-line-row" style={{ padding: 'var(--spacing-2) var(--spacing-3)', borderBottom: '1px solid var(--color-border)' }}>
                <div className="carev-line-who">
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <Text weight="medium">{a.title}</Text>
                    <Text as="span" type="supporting" color="secondary"> · {a.docNumberDisplay || a.templateName}</Text>
                  </span>
                  <Badge {...approvalStatusBadge(a.status)} />
                </div>
                <Button
                  label={chosen ? '빼기' : '연결'}
                  variant={chosen ? 'ghost' : 'secondary'}
                  size="sm"
                  isDisabled={!chosen && isFull}
                  onClick={() => onChange(toggleLink(value, toLink(a)))}
                />
              </div>
            );
          })}
        </div>
      )}
    </VStack>
  );
}
