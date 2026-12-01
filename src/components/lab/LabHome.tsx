'use client';

/**
 * 실험실 — 기관 업무를 AI와 함께 새로 만들어 보는 곳. 접근 권한이 있는 기관의 관리자에게만 탭이 보인다.
 * 도구가 늘어 묶음 일곱 개(수급자, 기록, 운영, 소통·연계, 청구, 재무, 평가 대비)로 나눠 오간다. 마지막으로 쓴 도구는 이 브라우저에 기억해 다음에 바로 연다.
 * 맨 위 "오늘 확인할 것" 카드(LabToday)는 계약 알림·오늘 투약 대기·약품 사용기한·입소 상담 연락을 보여 주고, 줄을 누르면 그 도구를 연다.
 * 7차 도구(입소 상담·대기, 프로그램 계획, 사업계획, 급여 만족도, 퇴직금 추계)도 각 묶음에 들어 있고, '입소 상담 연락' 줄은 '입소 상담·대기'를 연다.
 * 8차 도구(수급자 서류함, 진료 동행, 인력배치, 운영위원회)는 각각 '수급자'·'기록'·'운영' 묶음에 들어 있고, 오늘 확인할 것의 '진료 후속 확인' 줄은 '진료 동행'을 연다.
 * 9차 도구(직원 인사, 통장 대사)는 '운영'·'재무' 묶음에 들어 있고, 오늘 확인할 것의 '건강검진 기한' 줄은 '직원 인사'를 연다.
 * 10차 도구(예방접종, 송영 일지, 규정·지침, 사례관리 회의)는 '기록'·'운영'·'소통·연계' 묶음에 들어 있고, 오늘 확인할 것의 '사례관리 기한' 줄은 '사례관리 회의'를, '차량 보험' 줄은 '송영 일지'를 연다.
 * 11차 도구(감염병 대응, 직원 복지)는 '운영' 묶음에 들어 있고, 오늘 확인할 것의 '감염병 대응' 줄은 '감염병 대응'을 연다.
 * 12차 도구(시설 관리 대장)는 '운영' 묶음에 들어 있고, 오늘 확인할 것의 '시설 관리' 줄은 '시설 관리 대장'을, '인지활동형' 줄은 '프로그램 일지'를 연다.
 * 상담일지와 욕구사정·급여계획은 같은 화면(ConsultationCarePlanLab)의 두 보기다. 메뉴 항목이 둘이고, 각자 그 보기로 바로 연다.
 */
import { useEffect, useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Text } from '@astryxdesign/core/Text';
import PageHeader from '@/components/PageHeader';
import CareEventLab from '@/components/labRecords/CareEventLab';
import BathLab from '@/components/labRecords/BathLab';
import ConsultationCarePlanLab from '@/components/labRecords/ConsultationCarePlanLab';
import DonationLab from '@/components/labRecords/DonationLab';
import GuardianNoticeLab from '@/components/labRecords/GuardianNoticeLab';
import LedgerLab from '@/components/labRecords/LedgerLab';
import MealPlanLab from '@/components/labRecords/MealPlanLab';
import MedicationLab from '@/components/labRecords/MedicationLab';
import NursingLogLab from '@/components/labRecords/NursingLogLab';
import PayrollLab from '@/components/labRecords/PayrollLab';
import ProgramLogLab from '@/components/labRecords/ProgramLogLab';
import ProgramPlanLab from '@/components/labRecords/ProgramPlanLab';
import RehabLab from '@/components/labRecords/RehabLab';
import SafetyCheckLab from '@/components/labRecords/SafetyCheckLab';
import SatisfactionLab from '@/components/labRecords/SatisfactionLab';
import StaffHrLab from '@/components/labRecords/StaffHrLab';
import StaffTrainingLab from '@/components/labRecords/StaffTrainingLab';
import ElderDocsLab from '@/components/labRecords/ElderDocsLab';
import MedicalVisitLab from '@/components/labRecords/MedicalVisitLab';
import TransportLab from '@/components/labRecords/TransportLab';
import TransportAttendLab from '@/components/transportAttend/TransportAttendLab';
import VaccinationLab from '@/components/labRecords/VaccinationLab';
import OutbreakLab from '@/components/labRecords/OutbreakLab';
import FacilityLedgerLab from '@/components/labPlans/FacilityLedgerLab';
import RecordLogLab from '@/components/labRecords/RecordLogLab';
import CaseMeetingLab from '@/components/labPlans/CaseMeetingLab';
import CommitteeLab from '@/components/labPlans/CommitteeLab';
import PolicyDocsLab from '@/components/labPlans/PolicyDocsLab';
import StaffingLab from '@/components/labPlans/StaffingLab';
import StaffWelfareLab from '@/components/labPlans/StaffWelfareLab';
import BankReconLab from '@/components/labPlans/BankReconLab';
import BudgetLab from '@/components/labPlans/BudgetLab';
import ClaimCheckLab from '@/components/labPlans/ClaimCheckLab';
import CommunityLab from '@/components/labPlans/CommunityLab';
import ContractLab from '@/components/labPlans/ContractLab';
import BusinessPlanLab from '@/components/labPlans/BusinessPlanLab';
import IntakeLab from '@/components/labPlans/IntakeLab';
import SeveranceLab from '@/components/labPlans/SeveranceLab';
import CareRecordLab from './CareRecordLab';
import CopayLab from './CopayLab';
import EvalReadinessLab from './EvalReadinessLab';
import LabToday from './LabToday';
import RiskAssessmentLab from './RiskAssessmentLab';
import { readStored, writeStored } from './labFormat';
import styles from './lab.module.css';

type LabTool = 'care' | 'nursing' | 'program' | 'consult' | 'copay' | 'risk' | 'carePlan' | 'training' | 'eval' | 'meal' | 'safety' | 'payroll' | 'ledger' | 'donation' | 'careEvent' | 'rehab' | 'guardian' | 'community' | 'budget' | 'medication' | 'bath' | 'contract' | 'claimCheck' | 'intake' | 'programPlan' | 'businessPlan' | 'satisfaction' | 'severance' | 'elderDocs' | 'medicalVisit' | 'staffing' | 'committee' | 'staffHr' | 'bankRecon' | 'vaccination' | 'transport' | 'transportAttend' | 'policyDocs' | 'caseMeeting' | 'outbreak' | 'staffWelfare' | 'facilityLedger' | 'dutyLog' | 'facilityDiary' | 'safetyBriefing' | 'cashReceipt';

interface ToolGroup {
  id: string;
  label: string;
  tools: ReadonlyArray<{ id: LabTool; label: string }>;
}

const GROUPS: readonly ToolGroup[] = [
  { id: 'recipient', label: '수급자', tools: [
      { id: 'intake', label: '입소 상담·대기' },
      { id: 'contract', label: '계약·인정' },
      { id: 'safetyBriefing', label: '안전관리 설명' },
      { id: 'elderDocs', label: '서류함' },
    ],
  },
  {
    id: 'records',
    label: '기록',
    tools: [
      { id: 'care', label: '급여제공기록' },
      { id: 'nursing', label: '간호일지' },
      { id: 'program', label: '프로그램 일지' },
      { id: 'consult', label: '상담일지' },
      { id: 'careEvent', label: '상태변화·사고' },
      { id: 'rehab', label: '기능회복훈련' },
      { id: 'medication', label: '투약 관리' },
      { id: 'bath', label: '목욕 일지' },
      { id: 'medicalVisit', label: '진료 동행' },
      { id: 'vaccination', label: '예방접종' },
    ],
  },
  {
    id: 'operations',
    label: '운영',
    tools: [
      { id: 'meal', label: '주간 식단표' },
      { id: 'programPlan', label: '프로그램 계획' },
      { id: 'safety', label: '위생·안전 점검' },
      { id: 'staffing', label: '인력배치' },
      { id: 'committee', label: '운영위원회' },
      { id: 'staffHr', label: '직원 인사' },
      { id: 'transport', label: '송영 일지' },
      { id: 'transportAttend', label: '송영 출퇴근' },
      { id: 'policyDocs', label: '규정·지침' },
      { id: 'outbreak', label: '감염병 대응' },
      { id: 'staffWelfare', label: '직원 복지' },
      { id: 'facilityLedger', label: '시설 관리 대장' },
      { id: 'dutyLog', label: '업무수행일지' },
      { id: 'facilityDiary', label: '시설운영일지' },
    ],
  },
  {
    id: 'outreach',
    label: '소통·연계',
    tools: [
      { id: 'guardian', label: '보호자 안내' },
      { id: 'community', label: '봉사·자원연계' },
      { id: 'caseMeeting', label: '사례관리 회의' },
    ],
  },
  {
    id: 'billing',
    label: '청구',
    tools: [
      { id: 'copay', label: '본인부담금' },
      { id: 'claimCheck', label: '공단 청구 대조' },
      { id: 'cashReceipt', label: '현금영수증 대장' },
    ],
  },
  {
    id: 'finance',
    label: '재무',
    tools: [
      { id: 'payroll', label: '급여대장' },
      { id: 'ledger', label: '회계 장부' },
      { id: 'donation', label: '후원금' },
      { id: 'budget', label: '예산·결산' },
      { id: 'severance', label: '퇴직금 추계' },
      { id: 'bankRecon', label: '통장 대사' },
    ],
  },
  {
    id: 'evaluation',
    label: '평가 대비',
    tools: [
      { id: 'risk', label: '위험도 평가' },
      { id: 'carePlan', label: '욕구사정·급여계획' },
      { id: 'training', label: '직원 교육·회의' },
      { id: 'businessPlan', label: '사업계획' },
      { id: 'satisfaction', label: '급여 만족도' },
      { id: 'eval', label: '평가 준비' },
    ],
  },
];

const TOOL_IDS: readonly string[] = GROUPS.flatMap((g) => g.tools.map((t) => t.id));

const TOOL_KEY = 'carev.lab.tool';

function isTool(value: string | null): value is LabTool {
  return value !== null && TOOL_IDS.includes(value);
}

export default function LabHome() {
  const [tool, setTool] = useState<LabTool>('care');

  // 저장된 값은 브라우저에서만 읽을 수 있으므로 첫 그림 뒤에 반영한다
  useEffect(() => {
    const stored = readStored(TOOL_KEY);
    if (isTool(stored)) setTool(stored);
  }, []);

  // "오늘 확인할 것" 줄에서 들어올 때만 도구 안의 보기(예: 투약 관리의 약품 관리)를 정한다. 도구 단추로 들어오면 비운다.
  const [toolView, setToolView] = useState<{ view: string; nonce: number } | null>(null);

  const choose = (value: LabTool, view?: string) => {
    setTool(value);
    setToolView(view ? { view, nonce: Date.now() } : null);
    writeStored(TOOL_KEY, value);
  };

  return (
    <div className={styles.stack}>
      <PageHeader
        title="실험실"
        titleBadge={<Badge variant="blue" label="실험 중" />}
        description="기관 업무를 AI와 함께 새로 만들어 보는 곳입니다. 지금은 이 기관에만 열려 있어요."
      />

      <LabToday onOpenTool={(target, view) => choose(target, view)} refreshKey={tool} />

      {/* 휴대폰 폭에서는 묶음 일곱 줄이 첫 화면을 다 차지해 도구 내용이 안 보인다 — 묶음별 선택 상자 하나로 바꾼다 */}
      <label className={styles.toolPicker}>
        <Text type="label" color="secondary">
          도구
        </Text>
        <select aria-label="실험실 도구" className={styles.toolPickerSelect} value={tool} onChange={(e) => {
            if (isTool(e.target.value)) choose(e.target.value);
          }}>
          {GROUPS.map((group) => (
            <optgroup key={group.id} label={group.label}>
              {group.tools.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <nav aria-label="실험실 도구 묶음" className={styles.toolGroups}>
        {GROUPS.map((group) => (
          <div key={group.id} role="group" aria-label={group.label} className={styles.toolGroup}>
            <span className={styles.toolGroupTitle}>
              <Text type="label" color="secondary">
                {group.label}
              </Text>
            </span>
            <div className={styles.toolChips}>
              {group.tools.map((t) => (
                <button key={t.id} type="button" className={styles.toolChip} aria-pressed={tool === t.id} onClick={() => choose(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {tool === 'care' && <CareRecordLab />}
      {tool === 'careEvent' && <CareEventLab />}
      {tool === 'rehab' && <RehabLab />}
      {tool === 'guardian' && <GuardianNoticeLab />}
      {tool === 'community' && <CommunityLab />}
      {tool === 'budget' && <BudgetLab />}
      {tool === 'intake' && <IntakeLab />}
      {tool === 'programPlan' && <ProgramPlanLab />}
      {tool === 'businessPlan' && <BusinessPlanLab />}
      {tool === 'satisfaction' && <SatisfactionLab />}
      {tool === 'severance' && <SeveranceLab />}
      {tool === 'contract' && <ContractLab />}
      {tool === 'elderDocs' && <ElderDocsLab />}
      {tool === 'medicalVisit' && <MedicalVisitLab />}
      {tool === 'staffing' && <StaffingLab />}
      {tool === 'committee' && <CommitteeLab />}
      {tool === 'staffHr' && <StaffHrLab />}
      {tool === 'bankRecon' && <BankReconLab />}
      {tool === 'vaccination' && <VaccinationLab onOpenContracts={() => choose('contract')} />}
      {tool === 'transport' && <TransportLab />}
      {tool === 'transportAttend' && <TransportAttendLab />}
      {tool === 'policyDocs' && <PolicyDocsLab />}
      {tool === 'caseMeeting' && <CaseMeetingLab />}
      {tool === 'outbreak' && <OutbreakLab />}
      {tool === 'staffWelfare' && <StaffWelfareLab />}
      {tool === 'facilityLedger' && <FacilityLedgerLab />}
      {tool === 'dutyLog' && (
        <RecordLogLab
          kinds={['PROGRAM_MANAGER_LOG', 'SENIOR_CAREGIVER_LOG']}
          guide={[
            '케어포 주야간보호 메뉴에는 프로그램 관리자 업무수행일지와 선임 요양보호사 업무수행일지가 있습니다. 이 화면은 그 구성을 참고한 기관 자체 서식입니다.',
            '프로그램 관리자는 5등급·인지지원등급과 1~4등급 치매 수급자의 인지활동형 프로그램 제공을 관리하는 업무를 적습니다(고시 제32조 대조 필요). 선임 요양보호사 일지의 법적 요건은 확인하지 못했습니다.',
          ]}
        />
      )}
      {tool === 'facilityDiary' && (
        <RecordLogLab
          kinds={['FACILITY_DIARY']}
          guide={[
            '시설운영일지는 시·군·구 점검 때 보는 운영 기록입니다(케어포 사용안내의 "시설운영일지(시군구 점검시)"). 하루 한 건씩 개소·소독·소방·급식·방문·송영 확인 여부와 특이사항을 적습니다.',
            '서식과 필수 항목은 지자체마다 다를 수 있어 규정에 정해진 것은 확인하지 못했습니다(대조 필요).',
          ]}
        />
      )}
      {tool === 'cashReceipt' && (
        <RecordLogLab
          kinds={['CASH_RECEIPT']}
          guide={[
            '본인부담금을 낸 수급자(보호자)에게 현금영수증을 발행한 내역을 남기는 대장입니다. 케어포 본인부담금 메뉴의 "현금영수증 발행" 기능을 참고했습니다.',
            '이 화면은 발행 사실(발행일·금액·소득공제용/지출증빙용·승인번호)을 적어 두는 곳이며 국세청에 발행하지는 않습니다. 발행은 홈택스·단말기 등에서 하고 승인번호를 옮겨 적으세요. 승인번호는 암호화해 저장합니다.',
          ]}
        />
      )}
      {tool === 'safetyBriefing' && (
        <RecordLogLab
          kinds={['SAFETY_BRIEFING']}
          guide={[
            '케어포 사용안내에는 "수급자 안전관리 설명(연 1회)"이 업무 주기로 나옵니다. 낙상·욕창·감염·응급상황·이동서비스 수칙·투약 안전 가운데 설명한 항목과 설명한 대상(수급자·보호자)을 기록합니다.',
            '연 1회라는 주기와 필수 항목은 공개 안내 기준이며 고시·평가 매뉴얼과 대조가 필요합니다. 위 현황에서 올해 설명 전인 수급자를 바로 기록할 수 있습니다.',
          ]}
        />
      )}
      {tool === 'medication' && <MedicationLab key={toolView?.nonce ?? 'plain'} initialView={toolView?.view} />}
      {tool === 'bath' && <BathLab />}
      {tool === 'claimCheck' && <ClaimCheckLab />}
      {tool === 'nursing' && <NursingLogLab />}
      {tool === 'program' && <ProgramLogLab />}
      {/* 메뉴가 둘이라 key로 다시 그려 각자 맞는 보기로 연다 */}
      {(tool === 'consult' || tool === 'carePlan') && (
        <ConsultationCarePlanLab key={tool} initialView={tool === 'carePlan' ? 'plan' : 'consult'} />
      )}
      {tool === 'meal' && <MealPlanLab />}
      {tool === 'safety' && <SafetyCheckLab />}
      {tool === 'copay' && <CopayLab />}
      {tool === 'payroll' && <PayrollLab />}
      {tool === 'ledger' && <LedgerLab />}
      {tool === 'donation' && <DonationLab />}
      {tool === 'risk' && <RiskAssessmentLab />}
      {tool === 'training' && <StaffTrainingLab />}
      {tool === 'eval' && <EvalReadinessLab />}
    </div>
  );
}
