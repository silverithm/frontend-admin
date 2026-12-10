/**
 * 2026 장기요양 기준값·본인부담금 계산 테스트 — `node --test src/lib/ltc2026.test.ts`
 *
 * 왜 이걸 테스트하나: /ltc 페이지는 검색엔진과 AI가 출처로 인용하라고 만든 공개 페이지다.
 * 표의 숫자가 원문과 한 칸만 어긋나도, 계산기의 한도 처리가 한 줄만 틀려도 보호자와 센터가
 * 틀린 금액을 믿게 된다. 원문(보건복지부고시 제2025-247호)에서 직접 옮긴 값을 여기서 다시 고정한다.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    DAYCARE_FEE_2026,
    DEMENTIA_UNIT_FEE_2025,
    DEMENTIA_UNIT_FEE_2026,
    MONTHLY_LIMIT_2025,
    MONTHLY_LIMIT_2026,
    calcDaycareCopay,
    dailyFee,
    dailyFee2025,
    dailyFeeRaise,
    dailyFeeRaisePercent,
    daysWithinLimit,
    limitAddOn,
} from './ltc2026.ts';

test('주·야간보호 수가가 고시 제31조 표와 같다 (대표값)', () => {
    assert.equal(DAYCARE_FEE_2026['1'].h3to6, 41820);
    assert.equal(DAYCARE_FEE_2026['4'].h8to10, 58010);
    assert.equal(DAYCARE_FEE_2026['5'].over13, 67240);
    // 인지지원등급은 10시간 이상 구간도 8~10시간과 같은 금액이다 (원문 그대로)
    assert.equal(DAYCARE_FEE_2026.cognitive.h10to13, 56360);
    assert.equal(DAYCARE_FEE_2026.cognitive.over13, 56360);
});

test('치매전담실 표에는 1등급이 없고, 계산기는 그 조합을 거절한다', () => {
    assert.equal(DEMENTIA_UNIT_FEE_2026['1'], undefined);
    assert.equal(DEMENTIA_UNIT_FEE_2026['2']?.h8to10, 81270);
    assert.equal(dailyFee('1', 'dementia', 'h8to10'), null);
    assert.equal(calcDaycareCopay({ grade: '1', unit: 'dementia', band: 'h8to10', days: 20, copayClass: 'standard' }), null);
});

test('2025→2026 월 한도액 인상폭이 복지부 발표 범위(18,920원~247,800원)와 맞는다', () => {
    const raises = (['1', '2', '3', '4', '5', 'cognitive'] as const).map((g) => MONTHLY_LIMIT_2026[g] - MONTHLY_LIMIT_2025[g]);
    assert.deepEqual(raises, [206500, 247800, 42500, 39100, 31900, 18920]);
    assert.equal(Math.min(...raises), 18920);
    assert.equal(Math.max(...raises), 247800);
});

// 2025년 표 — 공단 건강Law 연혁(SEQ_HISTORY=593772) 첨부 제2024-295호 일부개정고시 PDF 글자(개정문 185~222행·444~479행)에서
// 손으로 옮긴 값. 코드의 상수에서 베끼지 않았다. 행 순서는 3~6·6~8·8~10·10~13시간·13시간 초과.
const PDF_2025_GENERAL = {
    '1': [40650, 54490, 67770, 74660, 80060],
    '2': [37630, 50470, 62780, 69160, 74170],
    '3': [34740, 46590, 57960, 63900, 68520],
    '4': [33160, 45000, 56380, 62290, 66930],
    '5': [31580, 43400, 54780, 60710, 65350],
    cognitive: [31580, 43400, 54780, 54780, 54780],
} as const;
const PDF_2025_DEMENTIA = {
    '2': [47330, 63490, 78990, 87020, 93280],
    '3': [43700, 58600, 72900, 80380, 86210],
    '4': [41700, 56620, 70930, 78340, 84190],
    '5': [39700, 54590, 68900, 76340, 82190],
    cognitive: [39700, 54590, 68900, 68900, 68900],
} as const;
const BANDS = ['h3to6', 'h6to8', 'h8to10', 'h10to13', 'over13'] as const;

test('2025년 주·야간보호 표가 제2024-295호 PDF 글자와 같다 (30칸)', () => {
    for (const [grade, row] of Object.entries(PDF_2025_GENERAL)) {
        assert.deepEqual(BANDS.map((b) => dailyFee2025(grade as keyof typeof PDF_2025_GENERAL, 'general', b)), [...row], `${grade}등급`);
    }
});

test('2025년 치매전담실 표가 제2024-295호 PDF 글자와 같고 1등급은 없다 (25칸)', () => {
    assert.equal(DEMENTIA_UNIT_FEE_2025['1'], undefined);
    assert.equal(dailyFee2025('1', 'dementia', 'h8to10'), null);
    assert.equal(dailyFeeRaise('1', 'dementia', 'h8to10'), null);
    for (const [grade, row] of Object.entries(PDF_2025_DEMENTIA)) {
        assert.deepEqual(BANDS.map((b) => dailyFee2025(grade as keyof typeof PDF_2025_DEMENTIA, 'dementia', b)), [...row], `${grade}등급`);
    }
});

test('2025→2026 인상액 — 손으로 뺀 값 (8~10시간 열과 1등급·인지지원등급 행)', () => {
    // 8~10시간: 69,730−67,770 / 64,590−62,780 / 59,640−57,960 / 58,010−56,380 / 56,360−54,780 / 56,360−54,780
    assert.deepEqual(
        (['1', '2', '3', '4', '5', 'cognitive'] as const).map((g) => dailyFeeRaise(g, 'general', 'h8to10')),
        [1960, 1810, 1680, 1630, 1580, 1580],
    );
    // 1등급 행: 41,820−40,650 / 56,060−54,490 / 69,730−67,770 / 76,820−74,660 / 82,370−80,060
    assert.deepEqual(BANDS.map((b) => dailyFeeRaise('1', 'general', b)), [1170, 1570, 1960, 2160, 2310]);
    // 인지지원등급은 10시간 이상도 8~10시간과 같은 금액이라 인상액도 같다
    assert.deepEqual(BANDS.map((b) => dailyFeeRaise('cognitive', 'general', b)), [910, 1250, 1580, 1580, 1580]);
    // 치매전담실 8~10시간: 81,270−78,990 / 75,010−72,900 / 72,980−70,930 / 70,890−68,900 / 70,890−68,900
    assert.deepEqual(
        (['2', '3', '4', '5', 'cognitive'] as const).map((g) => dailyFeeRaise(g, 'dementia', 'h8to10')),
        [2280, 2110, 2050, 1990, 1990],
    );
    // 치매전담실 2등급 13시간 초과: 95,980−93,280
    assert.equal(dailyFeeRaise('2', 'dementia', 'over13'), 2700);
});

test('2025→2026 인상률은 모든 칸에서 2.88~2.90%다 (케어브이 계산)', () => {
    // 67,770원에서 1,960원 → 1,960 ÷ 67,770 = 2.892…% → 2.89
    assert.equal(dailyFeeRaisePercent('1', 'general', 'h8to10'), 2.89);
    // 33,160원에서 960원 → 2.895…% → 2.90 / 31,580원에서 910원 → 2.881…% → 2.88
    assert.equal(dailyFeeRaisePercent('4', 'general', 'h3to6'), 2.9);
    assert.equal(dailyFeeRaisePercent('5', 'general', 'h3to6'), 2.88);
    const all: number[] = [];
    for (const g of ['1', '2', '3', '4', '5', 'cognitive'] as const) {
        for (const b of BANDS) {
            for (const unit of ['general', 'dementia'] as const) {
                const p = dailyFeeRaisePercent(g, unit, b);
                if (p !== null) all.push(p);
            }
        }
    }
    assert.equal(all.length, 55);
    assert.equal(Math.min(...all), 2.88);
    assert.equal(Math.max(...all), 2.9);
});

test('추가 산정은 8시간 이상·월 15일 이상일 때만, 등급별 비율로 붙는다 (제13조⑦⑧)', () => {
    assert.equal(limitAddOn('4', 'general', 'h8to10', 15).percent, 20);
    assert.equal(limitAddOn('2', 'general', 'h8to10', 20).percent, 10);
    assert.equal(limitAddOn('4', 'general', 'h8to10', 14).percent, 0);
    assert.equal(limitAddOn('4', 'general', 'h6to8', 22).percent, 0);
    assert.equal(limitAddOn('cognitive', 'general', 'h8to10', 22).percent, 0);
    assert.equal(limitAddOn('3', 'dementia', 'h8to10', 15).percent, 50);
    assert.equal(limitAddOn('cognitive', 'dementia', 'h8to10', 9).percent, 30);
    assert.equal(limitAddOn('cognitive', 'dementia', 'h8to10', 8).percent, 0);
});

test('한도 안이면 급여비용의 15%만 낸다 — 4등급 8~10시간 20일', () => {
    const r = calcDaycareCopay({ grade: '4', unit: 'general', band: 'h8to10', days: 20, copayClass: 'standard' });
    assert.ok(r);
    assert.equal(r.totalFee, 1160200);
    assert.equal(r.overLimit, 0);
    assert.equal(r.copayWithinLimit, 174030);
    assert.equal(r.insurerShare, 986170);
    assert.equal(r.totalCopay, 174030);
});

test('한도를 넘으면 넘는 금액은 전부 본인이 낸다 — 인지지원등급 8~10시간 15일', () => {
    // 한도 676,320원 = 56,360원 × 12일. 추가 산정 없음.
    const r = calcDaycareCopay({ grade: 'cognitive', unit: 'general', band: 'h8to10', days: 15, copayClass: 'standard' });
    assert.ok(r);
    assert.equal(r.totalFee, 845400);
    assert.equal(r.appliedLimit, 676320);
    assert.equal(r.overLimit, 169080);
    assert.equal(r.copayWithinLimit, 101448);
    assert.equal(r.totalCopay, 270528);
});

test('감경률과 의료급여 수급자 0%가 한도 안 금액에만 적용된다', () => {
    const base = { grade: '4', unit: 'general', band: 'h8to10', days: 20 } as const;
    assert.equal(calcDaycareCopay({ ...base, copayClass: 'reduced40' })?.copayWithinLimit, 104418);
    assert.equal(calcDaycareCopay({ ...base, copayClass: 'reduced60' })?.copayWithinLimit, 69612);
    assert.equal(calcDaycareCopay({ ...base, copayClass: 'medicalAid' })?.totalCopay, 0);
});

test('이용일수는 0~31일로 자르고 소수는 버린다', () => {
    assert.equal(calcDaycareCopay({ grade: '3', unit: 'general', band: 'h8to10', days: 40, copayClass: 'standard' })?.days, 31);
    assert.equal(calcDaycareCopay({ grade: '3', unit: 'general', band: 'h8to10', days: -2, copayClass: 'standard' })?.days, 0);
    assert.equal(calcDaycareCopay({ grade: '3', unit: 'general', band: 'h8to10', days: 10.7, copayClass: 'standard' })?.days, 10);
});

test('한도 안 이용 가능 일수 — 4등급 8~10시간은 24일, 추가 산정 시 29일', () => {
    assert.deepEqual(daysWithinLimit('4', 'general', 'h8to10'), { base: 24, withAddOn: 29 });
    assert.deepEqual(daysWithinLimit('cognitive', 'general', 'h8to10'), { base: 12, withAddOn: 12 });
    assert.deepEqual(daysWithinLimit('1', 'general', 'h8to10'), { base: 31, withAddOn: 31 });
});

test('계산기 예시표 문구의 숫자 — 인지지원등급 20일은 한도 초과 450,880원, 1~5등급은 초과 없음', () => {
    const cognitive = calcDaycareCopay({ grade: 'cognitive', unit: 'general', band: 'h8to10', days: 20, copayClass: 'standard' });
    assert.equal(cognitive?.overLimit, 450880);
    assert.equal(cognitive?.totalCopay, 552328);
    for (const grade of ['1', '2', '3', '4', '5'] as const) {
        assert.equal(calcDaycareCopay({ grade, unit: 'general', band: 'h8to10', days: 20, copayClass: 'standard' })?.overLimit, 0);
    }
});
