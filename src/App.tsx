import { useMemo, useState } from 'react';
import './App.css';

type TxType = 'expense' | 'income';
type Category =
  | '식비'
  | '카페'
  | '교통'
  | '쇼핑'
  | '주거/통신'
  | '의료/건강'
  | '구독'
  | '여가'
  | '기타';

type Tx = {
  id: string;
  date: string;
  merchant: string;
  amount: number;
  type: TxType;
  memo?: string;
  category: Category;
};

type Budget = Record<Category, number>;

type AppData = {
  transactions: Tx[];
  budgets: Budget;
};

interface TransactionRepository {
  load(): Promise<AppData>;
  save(data: AppData): Promise<void>;
}

class LocalRepository implements TransactionRepository {
  private key = 'expense-dashboard-v1';
  async load(): Promise<AppData> {
    const raw = localStorage.getItem(this.key);
    if (!raw) return { transactions: [], budgets: defaultBudget };
    try {
      return JSON.parse(raw) as AppData;
    } catch {
      return { transactions: [], budgets: defaultBudget };
    }
  }
  async save(data: AppData) {
    localStorage.setItem(this.key, JSON.stringify(data));
  }
}

// 추후 서버 연동 확장용 스켈레톤
export const createApiRepository = (baseUrl: string): TransactionRepository => ({
  async load() {
    const res = await fetch(`${baseUrl}/transactions`);
    if (!res.ok) throw new Error('서버 데이터 조회 실패');
    return res.json();
  },
  async save(data: AppData) {
    const res = await fetch(`${baseUrl}/transactions`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('서버 데이터 저장 실패');
  },
});

const defaultBudget: Budget = {
  식비: 300000,
  카페: 100000,
  교통: 120000,
  쇼핑: 200000,
  '주거/통신': 400000,
  '의료/건강': 80000,
  구독: 60000,
  여가: 120000,
  기타: 100000,
};

const rules: Array<{ category: Category; keywords: string[] }> = [
  { category: '카페', keywords: ['스타벅스', '투썸', '커피', '메가커피', '빽다방'] },
  { category: '식비', keywords: ['배달', '치킨', '버거', '식당', '분식', '김밥', '도시락'] },
  { category: '교통', keywords: ['택시', '지하철', '버스', '주유', '주차', '티머니'] },
  { category: '쇼핑', keywords: ['쿠팡', '마켓', '스토어', '올리브영', '무신사'] },
  { category: '주거/통신', keywords: ['관리비', '전기', '가스', '수도', '통신', '인터넷'] },
  { category: '의료/건강', keywords: ['약국', '병원', '의원', '헬스', '필라테스'] },
  { category: '구독', keywords: ['넷플릭스', '유튜브', 'spotify', 'apple', '정기결제'] },
  { category: '여가', keywords: ['영화', '게임', '공연', '전시', '여행'] },
];

const classify = (merchant: string, memo = ''): Category => {
  const target = `${merchant} ${memo}`.toLowerCase();
  for (const r of rules) {
    if (r.keywords.some((k) => target.includes(k.toLowerCase()))) return r.category;
  }
  return '기타';
};

const parseCsv = (text: string): Omit<Tx, 'id' | 'category'>[] => {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const idx = {
    date: header.indexOf('date'),
    merchant: header.indexOf('merchant'),
    amount: header.indexOf('amount'),
    type: header.indexOf('type'),
    memo: header.indexOf('memo'),
  };

  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim());
    const amountRaw = Number(cols[idx.amount]);
    return {
      date: cols[idx.date],
      merchant: cols[idx.merchant],
      amount: Number.isFinite(amountRaw) ? Math.abs(amountRaw) : 0,
      type: cols[idx.type] === 'income' ? 'income' : 'expense',
      memo: idx.memo >= 0 ? cols[idx.memo] : '',
    };
  });
};

const fmt = (n: number) => `${n.toLocaleString('ko-KR')}원`;

const repo: TransactionRepository = new LocalRepository();
// 서버 연동 시 아래로 교체
// const repo: TransactionRepository = new ApiRepository('https://api.example.com');

function App() {
  const [data, setData] = useState<AppData>({ transactions: [], budgets: defaultBudget });
  const [ready, setReady] = useState(false);

  useState(() => {
    repo.load().then((loaded) => {
      setData({
        transactions: loaded.transactions ?? [],
        budgets: loaded.budgets ?? defaultBudget,
      });
      setReady(true);
    });
  });

  const expenses = useMemo(
    () => data.transactions.filter((t) => t.type === 'expense'),
    [data.transactions],
  );

  const totalExpense = useMemo(() => expenses.reduce((sum, t) => sum + t.amount, 0), [expenses]);

  const byCategory = useMemo(() => {
    const map = new Map<Category, number>();
    expenses.forEach((t) => map.set(t.category, (map.get(t.category) ?? 0) + t.amount));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const save = async (next: AppData) => {
    setData(next);
    await repo.save(next);
  };

  const onCsvUpload = async (file?: File | null) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsv(text);
    const nextTx: Tx[] = parsed.map((p) => ({
      ...p,
      id: crypto.randomUUID(),
      category: classify(p.merchant, p.memo),
    }));
    await save({ ...data, transactions: [...nextTx, ...data.transactions] });
  };

  const updateCategory = async (id: string, category: Category) => {
    const transactions = data.transactions.map((t) => (t.id === id ? { ...t, category } : t));
    await save({ ...data, transactions });
  };

  const updateBudget = async (category: Category, amount: number) => {
    await save({ ...data, budgets: { ...data.budgets, [category]: amount } });
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expense-dashboard-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!ready) return <main className="wrap">불러오는 중...</main>;

  return (
    <main className="wrap">
      <header>
        <h1>가계부 자동분류 대시보드</h1>
        <p>서버 없이 브라우저에 저장되는 MVP (추후 서버 연동 확장 가능)</p>
      </header>

      <section className="card">
        <h2>CSV 업로드</h2>
        <p className="hint">형식: date,merchant,amount,type,memo (type: expense|income)</p>
        <input type="file" accept=".csv" onChange={(e) => onCsvUpload(e.target.files?.[0])} />
      </section>

      <section className="grid2">
        <article className="card">
          <h3>월 지출 합계</h3>
          <strong className="big">{fmt(totalExpense)}</strong>
        </article>
        <article className="card">
          <h3>거래 건수</h3>
          <strong className="big">{expenses.length}건</strong>
        </article>
      </section>

      <section className="card">
        <h2>카테고리별 지출</h2>
        {byCategory.length === 0 && <p>아직 데이터가 없습니다.</p>}
        <ul className="list">
          {byCategory.map(([cat, amount]) => {
            const budget = data.budgets[cat] ?? 0;
            const over = amount > budget;
            return (
              <li key={cat}>
                <div>
                  <strong>{cat}</strong>
                  <p>
                    {fmt(amount)} / 예산 {fmt(budget)} {over ? '⚠️' : ''}
                  </p>
                </div>
                <input
                  type="number"
                  value={budget}
                  onChange={(e) => updateBudget(cat, Number(e.target.value) || 0)}
                />
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card">
        <h2>거래 내역 (최근 30건)</h2>
        <table>
          <thead>
            <tr>
              <th>날짜</th>
              <th>가맹점</th>
              <th>금액</th>
              <th>분류</th>
            </tr>
          </thead>
          <tbody>
            {expenses.slice(0, 30).map((t) => (
              <tr key={t.id}>
                <td>{t.date}</td>
                <td>{t.merchant}</td>
                <td>{fmt(t.amount)}</td>
                <td>
                  <select value={t.category} onChange={(e) => updateCategory(t.id, e.target.value as Category)}>
                    {Object.keys(defaultBudget).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card row">
        <button onClick={exportJson}>백업(JSON 내보내기)</button>
        <button
          className="danger"
          onClick={() => {
            if (!confirm('모든 데이터를 삭제할까요?')) return;
            save({ transactions: [], budgets: defaultBudget });
          }}
        >
          초기화
        </button>
      </section>
    </main>
  );
}

export default App;
