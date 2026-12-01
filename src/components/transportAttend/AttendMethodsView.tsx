'use client';

/** 방식 보기 — 다섯 방식 카드(켜기·설명·좋은 점·아쉬운 점·방식별 설정)와 기사 화면 주소·QR. */
import { useMemo, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Heading } from '@astryxdesign/core/Heading';
import { Icon } from '@astryxdesign/core/Icon';
import { Selector } from '@astryxdesign/core/Selector';
import { Switch } from '@astryxdesign/core/Switch';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { FiCopy, FiPrinter } from 'react-icons/fi';
import { useNotify } from '@/components/lab/LabUi';
import { errorText } from '@/components/lab/labFormat';
import { saveAttendSettings } from '@/lib/lab/labApi';
import { formatDistance } from '@/lib/attendanceDisplay';
import { AREA_CHOICES, ATTEND_METHOD_INFO, ATTEND_METHOD_LABEL, RADIUS_CHOICES } from '@/lib/lab/transportAttendText';
import type { AttendMethod, AttendSettings, AttendSettingsInput } from '@/lib/lab/transportAttendTypes';
import { sanitizeQrSvg } from '@/lib/qrSvg';
import QrPrint, { type QrPrintJob } from './QrPrint';
import styles from './TransportAttend.module.css';

// 기사 화면과 같은 순서 — 송영 출발·끝, 어르신 댁, 차량 QR, 사진, 송영 담당
const ORDER: AttendMethod[] = ['TRIP', 'HOME', 'VEHICLE_QR', 'PHOTO', 'FREE'];
const ON_KEY: Record<AttendMethod, keyof AttendSettingsInput> = { HOME: 'homeOn', PHOTO: 'photoOn', FREE: 'freeOn', VEHICLE_QR: 'vehicleQrOn', TRIP: 'tripOn' };

function toInput(s: AttendSettings): AttendSettingsInput {
  return {
    homeOn: s.homeOn, photoOn: s.photoOn, freeOn: s.freeOn, vehicleQrOn: s.vehicleQrOn, tripOn: s.tripOn,
    homeRadiusM: s.homeRadiusM, areaKm: s.areaKm, tripAttendance: s.tripAttendance, freeMemberIds: [...s.freeMemberIds].sort((a, b) => a - b),
  };
}

export default function AttendMethodsView({ settings, onSaved }: { settings: AttendSettings; onSaved: () => void }) {
  const notify = useNotify();
  const saved = useMemo(() => toInput(settings), [settings]);
  const [draft, setDraft] = useState<AttendSettingsInput>(saved);
  const [saving, setSaving] = useState(false);
  const [print, setPrint] = useState<QrPrintJob | null>(null);
  const dirty = JSON.stringify({ ...draft, freeMemberIds: [...draft.freeMemberIds].sort((a, b) => a - b) }) !== JSON.stringify(saved);
  const set = <K extends keyof AttendSettingsInput>(key: K, value: AttendSettingsInput[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveAttendSettings({ ...draft, freeMemberIds: [...draft.freeMemberIds].sort((a, b) => a - b) });
      notify('저장했어요', 'success');
      onSaved();
    } catch (e) {
      notify(errorText(e, '저장하지 못했어요'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(settings.driveUrl);
      notify('주소를 복사했어요', 'success');
    } catch {
      notify('복사하지 못했어요. 주소를 직접 선택해 복사해 주세요', 'error');
    }
  };
  const svg = sanitizeQrSvg(settings.driveQrSvg);

  return (
    <div className={styles.stack}>
      <Text type="supporting" color="secondary">
        다섯 방식을 하나씩 켜고 꺼 보며 어느 쪽이 기관에 맞는지 비교해 보세요. 켜 둔 방식만 기사 화면에 나와요. 바꾼 값은 저장을 눌러야 적용돼요.
      </Text>

      <div className={styles.methodGrid}>
        {ORDER.map((m) => (
          <div key={m} className={styles.methodItem}>
            <MethodCard method={m} settings={settings} draft={draft} set={set} />
          </div>
        ))}
        {/* 기사 화면 주소도 같은 단에 넣어 오른쪽 아래가 비지 않게 */}
        <div className={styles.methodItem}>
          <Card padding={4}>
            <div className={styles.stack}>
              <div>
                <Heading level={3}>기사 화면 주소</Heading>
                <Text type="supporting" color="secondary">송영 기사가 휴대폰으로 이 주소를 열어요. 직원 계정으로 로그인하면 써요.</Text>
              </div>
              <div className={styles.urlBox}>
                <div className={styles.qrBox} role="img" aria-label="기사 화면 QR">
                  {svg ? <div dangerouslySetInnerHTML={{ __html: svg }} style={{ width: '100%', height: '100%' }} /> : null}
                </div>
                <div className={styles.fill}>
                  <Text type="label">{settings.driveUrl}</Text>
                  <div className={styles.row} style={{ marginTop: 'var(--spacing-2)' }}>
                    <Button label="주소 복사" size="sm" variant="secondary" icon={<Icon icon={FiCopy} size="sm" />} onClick={() => void copyUrl()} />
                    <Button
                      label="QR 인쇄"
                      size="sm"
                      variant="secondary"
                      icon={<Icon icon={FiPrinter} size="sm" />}
                      isDisabled={!svg}
                      onClick={() => setPrint({ key: Date.now(), eyebrow: '송영 기사님', title: '송영 출퇴근', qrSvg: settings.driveQrSvg, note: '휴대폰 카메라로 찍고 로그인하세요', small: settings.driveUrl })}
                    />
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <div className={styles.saveBar}>
        <Button label="저장" variant="primary" onClick={() => void save()} isLoading={saving} isDisabled={!dirty} />
        {dirty && <Button label="되돌리기" variant="ghost" onClick={() => setDraft(saved)} isDisabled={saving} />}
        <Text type="supporting" color="secondary">
          {settings.updatedAt ? `마지막 저장 ${settings.updatedAt.replace('T', ' ').slice(0, 16)}${settings.updatedByName ? ` · ${settings.updatedByName}` : ''}` : '아직 저장한 적이 없어요'}
        </Text>
      </div>
      <QrPrint job={print} onDone={() => setPrint(null)} />
    </div>
  );
}

interface CardProps {
  method: AttendMethod;
  settings: AttendSettings;
  draft: AttendSettingsInput;
  set: <K extends keyof AttendSettingsInput>(key: K, value: AttendSettingsInput[K]) => void;
}

function MethodCard({ method, settings, draft, set }: CardProps) {
  const info = ATTEND_METHOD_INFO[method];
  const on = draft[ON_KEY[method]] as boolean;
  const needsCenter = (method === 'PHOTO' || method === 'VEHICLE_QR') && !settings.center;
  return (
    <Card padding={4}>
      <div className={styles.stack}>
        <div className={styles.methodHead}>
          <Heading level={3}>{ATTEND_METHOD_LABEL[method]}</Heading>
          <Switch label={`${ATTEND_METHOD_LABEL[method]} 켜기`} isLabelHidden value={on} onChange={(v) => set(ON_KEY[method], v as never)} />
        </div>
        <Text type="body">{info.summary}</Text>
        <ul className={styles.proCon}>
          <li>
            <Text type="label" color="secondary">좋은 점</Text>
            <Text type="body">{info.pro}</Text>
          </li>
          <li>
            <Text type="label" color="secondary">아쉬운 점</Text>
            <Text type="body">{info.con}</Text>
          </li>
        </ul>

        {method === 'HOME' && (
          <>
            <Selector
              label="어르신 댁 반경"
              value={String(draft.homeRadiusM)}
              onChange={(v) => set('homeRadiusM', Number(v) || draft.homeRadiusM)}
              options={RADIUS_CHOICES.map((r) => ({ value: String(r), label: `${formatDistance(r)} 안` }))}
            />
            <Text type="supporting" color="secondary">
              어르신 댁 {settings.homeCount}곳 등록 · 전체 {settings.elderCount}명. 위치는 &lsquo;어르신 댁&rsquo; 보기에서 모아요.
            </Text>
          </>
        )}

        {(method === 'PHOTO' || method === 'VEHICLE_QR') && (
          <>
            <Selector
              label="송영 구역 (센터에서)"
              value={String(draft.areaKm)}
              onChange={(v) => set('areaKm', Number(v) || draft.areaKm)}
              options={AREA_CHOICES.map((k) => ({ value: String(k), label: `${k}km 안` }))}
            />
            <Text type="supporting" color="secondary">사진 출근과 차량 QR이 같은 값을 써요.</Text>
            {needsCenter && <Text type="supporting" color="secondary">센터 위치가 아직 없어요. 출퇴근 관리의 장소 설정에서 먼저 정해 주세요.</Text>}
          </>
        )}

        {method === 'FREE' && <FreeMemberPicker settings={settings} value={draft.freeMemberIds} onChange={(ids) => set('freeMemberIds', ids)} />}

        {method === 'TRIP' && (
          <Switch
            label="출발이 출근, 하원 끝이 퇴근"
            labelPosition="start"
            labelSpacing="spread"
            value={draft.tripAttendance}
            onChange={(v) => set('tripAttendance', v)}
          />
        )}
      </div>
    </Card>
  );
}

function FreeMemberPicker({ settings, value, onChange }: { settings: AttendSettings; value: number[]; onChange: (ids: number[]) => void }) {
  const [query, setQuery] = useState('');
  const shown = settings.members.filter((m) => m.name.includes(query.trim()));
  const toggle = (id: number, on: boolean) => onChange(on ? [...new Set([...value, id])] : value.filter((x) => x !== id));
  return (
    <div className={styles.stack}>
      <TextInput label="송영 담당 찾기" isLabelHidden placeholder="이름으로 찾기" value={query} onChange={setQuery} />
      <div className={styles.pickList} role="group" aria-label="송영 담당 직원">
        {shown.length === 0 ? (
          <Text type="supporting" color="secondary">찾는 직원이 없어요</Text>
        ) : (
          shown.map((m) => (
            <CheckboxInput key={m.id} label={m.position ? `${m.name} · ${m.position}` : m.name} value={value.includes(m.id)} onChange={(c) => toggle(m.id, c)} />
          ))
        )}
      </div>
      <Text type="supporting" color="secondary">{value.length}명 지정 · 지정한 사람만 위치 확인 없이 출근해요</Text>
    </div>
  );
}
