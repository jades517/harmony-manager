import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const PAGE = 1000; // Supabase 한 번 조회 최대 행 수. 출석 기록은 금방 넘으므로 나눠서 모두 불러옴

// Supabase 테이블 하나를 불러오고, 바꾼 내용은 화면에 바로 반영 (출석 체크를 빠르게 연속으로 누를 수 있게)
export default function useTable(table, { order = 'created_at', ascending = true, select = '*' } = {}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    if (!supabase) return;
    const all = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from(table)
        .select(select)
        .order(order, { ascending })
        .order('id')
        .range(from, from + PAGE - 1);
      if (error) {
        setError(`${table}: ${error.message}`);
        setLoading(false);
        return;
      }
      all.push(...data);
      if (data.length < PAGE) break;
    }
    setRows(all);
    setError(null);
    setLoading(false);
  }, [table, order, ascending, select]);

  useEffect(() => {
    reload();
  }, [reload]);

  // 실패하면 서버 상태로 되돌림
  const run = async (buildQuery, applyLocal) => {
    if (!supabase) {
      setError('Supabase가 설정되지 않아 저장할 수 없어요.');
      return false;
    }
    const { data, error } = await buildQuery(supabase.from(table));
    if (error) {
      await reload();
      // 23503·23001: 다른 기록(출석·회비·회식 등)이 이 행을 쓰고 있음
      setError(['23503', '23001'].includes(error.code) ? '연결된 기록이 있어 삭제할 수 없어요.' : `${table}: ${error.message}`);
      return false;
    }
    setError(null);
    setRows((prev) => applyLocal(prev, data));
    return data ?? true;
  };

  const many = (values) => (Array.isArray(values) ? values : [values]);

  return {
    rows,
    loading,
    error,
    reload,
    // 성공 시 추가된 행 배열, 실패 시 false
    insert: (values) => run((q) => q.insert(many(values)).select(select), (prev, data) => [...prev, ...data]),
    update: (id, values) =>
      run(
        (q) => q.update(values).eq('id', id).select(select),
        (prev, data) => prev.map((r) => (r.id === id ? data[0] ?? { ...r, ...values } : r)),
      ),
    remove: (id) => run((q) => q.delete().eq('id', id), (prev) => prev.filter((r) => r.id !== id)),
  };
}
