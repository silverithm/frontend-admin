'use client';

/** 주소 찾기 — 줄을 꽉 채운 찾기 칸 + 후보 최대 5개(이름·주소). 고르면 onPick으로 좌표를 넘긴다. */
import { useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { searchHomeAddress, type AddressCandidate } from '@/lib/apiService';
import styles from './AttendanceHome.module.css';

export function AddressSearchBox({ isDisabled, onPick }: { isDisabled?: boolean; onPick: (r: AddressCandidate) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AddressCandidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = async () => {
    const t = query.trim();
    if (t.length < 2 || busy) return;
    setBusy(true);
    setError(null);
    try {
      setResults(await searchHomeAddress(t));
    } catch (e) {
      setResults(null);
      setError(e instanceof Error ? e.message : '주소를 찾지 못했어요');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={styles.stack} style={{ gap: 'var(--spacing-2)' }} onSubmit={(e) => { e.preventDefault(); void search(); }}>
      <div className={styles.row}>
        <div className={styles.fill}>
          <TextInput label="주소 찾기" isLabelHidden placeholder="주소나 장소 이름으로 찾기" value={query} onChange={(v) => setQuery(v.slice(0, 100))} isDisabled={isDisabled} />
        </div>
        <Button label="찾기" type="submit" variant="secondary" isLoading={busy} isDisabled={isDisabled || query.trim().length < 2} />
      </div>
      {error && <Text type="supporting" color="secondary">{error}</Text>}
      {results && results.length === 0 && <Text type="supporting" color="secondary">찾은 곳이 없어요. 다른 말로 찾아 보세요.</Text>}
      {results && results.length > 0 && (
        <ul className={styles.results} aria-label="찾은 주소">
          {results.map((r, i) => (
            <li key={`${r.latitude},${r.longitude},${i}`}>
              <button type="button" className={styles.homeRow} disabled={isDisabled} onClick={() => onPick(r)}>
                <span className={styles.homeMain}>
                  <Text type="label">{r.label}</Text>
                  {r.address && <Text type="supporting" color="secondary">{r.address}</Text>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

export default AddressSearchBox;
