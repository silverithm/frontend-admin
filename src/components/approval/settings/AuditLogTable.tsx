'use client';

import { Table, TableRow, TableCell, TableHeaderCell } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { Badge } from '@astryxdesign/core/Badge';
import { auditActionLabel, auditActionVariant, formatAuditTime } from '@/lib/approvalAuditText';
import type { ApprovalAuditLog } from '@/types/approval';

interface AuditLogTableProps {
  logs: ApprovalAuditLog[];
  /** 문서 한 건의 기록을 볼 때는 문서 열이 필요 없다 */
  showDocument?: boolean;
}

/** 열람·처리 기록 표 — 읽기 전용(고치거나 지우는 길은 서버에도 없다) */
export default function AuditLogTable({ logs, showDocument = true }: AuditLogTableProps) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ minWidth: showDocument ? 760 : 520 }}>
        <Table hasHover dividers="rows">
          <thead>
            <TableRow isHeaderRow>
              <TableHeaderCell style={{ width: 150, minWidth: 150 }}>시각</TableHeaderCell>
              <TableHeaderCell style={{ width: 110, minWidth: 110 }}>사람</TableHeaderCell>
              <TableHeaderCell style={{ width: 96, minWidth: 96 }}>행동</TableHeaderCell>
              {showDocument && <TableHeaderCell>문서</TableHeaderCell>}
              <TableHeaderCell style={{ width: 130, minWidth: 130 }}>접속 주소</TableHeaderCell>
            </TableRow>
          </thead>
          <tbody>
            {logs.map((log) => (
              <TableRow key={log.id}>
                <TableCell><Text type="supporting">{formatAuditTime(log.createdAt)}</Text></TableCell>
                <TableCell><Text weight="medium">{log.actorName}</Text></TableCell>
                <TableCell>
                  <Badge variant={auditActionVariant(log.action)} label={auditActionLabel(log.action)} />
                </TableCell>
                {showDocument && (
                  <TableCell>
                    <div style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={log.requestTitle ?? ''}>
                      <Text type="supporting">{log.requestTitle || (log.requestId ? `문서 #${log.requestId}` : '-')}</Text>
                    </div>
                  </TableCell>
                )}
                <TableCell><Text type="supporting" color="secondary">{log.ip || '-'}</Text></TableCell>
              </TableRow>
            ))}
          </tbody>
        </Table>
      </div>
    </div>
  );
}
