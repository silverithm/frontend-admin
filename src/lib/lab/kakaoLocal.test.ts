import test from 'node:test';
import assert from 'node:assert/strict';
import { mapAddressDocs, mapKeywordDocs, cleanQuery, toHexColor } from './kakaoLocal.ts';

test('주소 검색 결과 — 도로명을 이름으로, 지번을 아래 줄로, 좌표는 숫자로', () => {
  const r = mapAddressDocs({ documents: [{ address_name: '경남 진주시 칠암동 1', x: '128.0820', y: '35.1800', address: { address_name: '경남 진주시 칠암동 1' }, road_address: { address_name: '경남 진주시 진주대로 1' } }] });
  assert.deepEqual(r, [{ label: '경남 진주시 진주대로 1', address: '경남 진주시 칠암동 1', latitude: 35.18, longitude: 128.082 }]);
});

test('도로명이 없으면 지번만, 같은 값이면 아래 줄을 비운다', () => {
  const r = mapAddressDocs({ documents: [{ address_name: '경남 진주시 상봉동 5', x: '128.1', y: '35.2', address: { address_name: '경남 진주시 상봉동 5' }, road_address: null }] });
  assert.equal(r[0].label, '경남 진주시 상봉동 5');
  assert.equal(r[0].address, '');
});

test('키워드 검색 결과 — 장소 이름과 도로명 주소', () => {
  const r = mapKeywordDocs({ documents: [{ place_name: '예시 경로당', road_address_name: '경남 진주시 대학길 10', address_name: '경남 진주시 가좌동 1', x: '128.09', y: '35.15' }] });
  assert.deepEqual(r, [{ label: '예시 경로당', address: '경남 진주시 대학길 10', latitude: 35.15, longitude: 128.09 }]);
});

test('나라 밖·깨진 좌표·이름 없는 항목은 버리고 다섯 개까지만', () => {
  const bad = [{ address_name: 'a', x: '10', y: '10' }, { address_name: 'b', x: 'x', y: '35' }, { x: '128', y: '35' }];
  assert.deepEqual(mapAddressDocs({ documents: bad }), []);
  const many = Array.from({ length: 9 }, (_, i) => ({ place_name: `p${i}`, address_name: 'z', x: '128', y: '35' }));
  assert.equal(mapKeywordDocs({ documents: many }).length, 5);
  assert.deepEqual(mapKeywordDocs(null), []);
  assert.deepEqual(mapAddressDocs({ documents: 'no' }), []);
});

test('찾을 글자는 2~100자', () => {
  assert.equal(cleanQuery('  진주   시청 '), '진주 시청');
  assert.equal(cleanQuery('a'), null);
  assert.equal(cleanQuery('가'.repeat(101)), null);
  assert.equal(cleanQuery(undefined), null);
});

test('색 문자열을 #rrggbb로', () => {
  assert.equal(toHexColor('rgb(15, 118, 110)'), '#0f766e');
  assert.equal(toHexColor('rgba(15,118,110,0.5)'), '#0f766e');
  assert.equal(toHexColor('#ABC'), '#aabbcc');
  assert.equal(toHexColor('#0F766E'), '#0f766e');
  assert.equal(toHexColor('light-dark(a,b)'), null);
});
