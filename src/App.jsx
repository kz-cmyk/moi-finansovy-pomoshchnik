
import { useEffect, useState } from 'react';
import { db, ready } from './supabase';
import {
  Wallet, Plus, Download, RefreshCw, TrendingUp, TrendingDown
} from 'lucide-react';

const expenseCategories = [
  'Продукты и товары',
  'Транспорт',
  'Жильё',
  'Связь',
  'Здоровье',
  'Одежда',
  'Развлечения, искусство',
  'Образование',
  'Быт',
  'Кафе и рестораны',
  'Перевод',
  'Подписки',
  'Прочее'
];

const incomeCategories = [
  'Зарплата',
  'Подарки',
  'Возвраты и кэшбэк',
  'Перевод',
  'Прочее'
];

const money = n =>
  new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0
  }).format(Number(n || 0));

export default function App() {
  const [user, setUser] = useState(null);
  const [items, setItems] = useState([]);
  const [msg, setMsg] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [form, setForm] = useState({
    type: 'expense',
    amount: '',
    category: expenseCategories[0],
    description: '',
    transaction_date: new Date().toISOString().slice(0, 10)
  });

  async function load() {
    if (!db) return;

    const { data, error } = await db
      .from('transactions')
      .select('*')
      .order('transaction_date', { ascending: false });

    if (error) {
      setMsg('Ошибка загрузки операций: ' + error.message);
    } else {
      setItems(data || []);
    }
  }

  useEffect(() => {
    if (!db) return;

    let active = true;

    db.auth.getSession().then(({ data, error }) => {
      if (!active) return;

      if (error) {
        setMsg('Ошибка проверки входа: ' + error.message);
        return;
      }

      const currentUser = data.session?.user || null;
      setUser(currentUser);

      if (currentUser) {
        load();
      }
    });

    const { data: authListener } = db.auth.onAuthStateChange(
      (event, session) => {
        if (!active) return;

        const currentUser = session?.user || null;
        setUser(currentUser);

        queueMicrotask(() => {
          if (!active) return;

          if (currentUser) {
            load();
          } else {
            setItems([]);
          }
        });

        if (event === 'SIGNED_IN') {
          setMsg('Вход выполнен успешно!');
        }
      }
    );

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  async function login(e) {
    e.preventDefault();
    if (!db) return;

    const cleanEmail = email.trim();
    if (!cleanEmail) return;

    setMsg('Отправляем код для входа...');

    const { error } = await db.auth.signInWithOtp({
      email: cleanEmail
    });

    if (error) {
      setMsg('Не удалось отправить код: ' + error.message);
    } else {
      setOtpSent(true);
      setMsg('Код отправлен на почту. Введи его здесь, не переходя по ссылке.');
    }
  }

  async function verifyCode(e) {
    e.preventDefault();
    if (!db) return;

    const cleanEmail = email.trim();
    const cleanOtp = otp.trim();

    if (!cleanEmail || !cleanOtp) {
      setMsg('Введи электронную почту и код из письма.');
      return;
    }

    setMsg('Проверяем код...');

    const { data, error } = await db.auth.verifyOtp({
      email: cleanEmail,
      token: cleanOtp,
      type: 'email'
    });

    if (error) {
      setMsg('Не удалось подтвердить код: ' + error.message);
    } else {
      setUser(data.user || data.session?.user || null);
      setOtp('');
      setOtpSent(false);
      setMsg('Вход выполнен успешно!');
      await load();
    }
  }

  async function logout() {
    if (!db) return;

    const { error } = await db.auth.signOut();

    if (error) {
      setMsg('Ошибка выхода: ' + error.message);
    } else {
      setUser(null);
      setItems([]);
      setMsg('Ты вышел из аккаунта.');
    }
  }

  async function add(e) {
    e.preventDefault();

    if (!user) {
      setMsg('Сначала войди по электронной почте.');
      return;
    }

    const { error } = await db.from('transactions').insert({
      ...form,
      amount: Number(form.amount),
      user_id: user.id,
      source: 'manual'
    });

    if (error) {
      setMsg('Не удалось сохранить операцию: ' + error.message);
    } else {
      setMsg('Операция сохранена!');
      setForm({
        ...form,
        amount: '',
        description: ''
      });
      await load();
    }
  }

  function backup() {
    const head = ['Дата', 'Тип', 'Сумма', 'Категория', 'Описание'];
    const rows = items.map(x => [
      x.transaction_date,
      x.type,
      x.amount,
      x.category,
      x.description || ''
    ]);

    const csv = [head, ...rows]
      .map(r =>
        r.map(v =>
          '"' + String(v ?? '').replaceAll('"', '""') + '"'
        ).join(';')
      )
      .join('\n');

    const blob = new Blob(['\ufeff' + csv], {
      type: 'text/csv;charset=utf-8'
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'finansy.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  const now = new Date();
  const monthItems = items.filter(x => {
    const [year, month] = String(x.transaction_date).slice(0, 10).split('-').map(Number);
    return year === now.getFullYear() && month === now.getMonth() + 1;
  });

  const inc = monthItems
    .filter(x => x.type === 'income')
    .reduce((a, x) => a + Number(x.amount), 0);

  const out = monthItems
    .filter(x => x.type === 'expense')
    .reduce((a, x) => a + Number(x.amount), 0);

  const currentCategories =
    form.type === 'income' ? incomeCategories : expenseCategories;

  return (
    <main>
      <header>
        <div className="brand">
          <span className="logo"><Wallet /></span>
          <div>
            <b>Мой Финансовый Помощник</b>
            <small>Твои деньги — под контролем</small>
          </div>
        </div>

        <span className="status">
          {ready
            ? user ? 'Облако подключено' : 'Ожидает входа'
            : 'Демо-режим'}
        </span>
      </header>

      {!ready && (
        <aside>Добавь ключи Supabase в файл .env — инструкция в README.md.</aside>
      )}

      {msg && (
        <button className="message" onClick={() => setMsg('')}>
          {msg} ×
        </button>
      )}

      <section className="hero">
        <small>ФИНАНСОВАЯ СВОДКА</small>
        <h1>Держи финансы<br />в равновесии.</h1>
        <p>Добавляй операции и следи за движением денег.</p>
      </section>

      <section className="stats">
        <article>
          <small>Баланс операций</small>
          <strong>{money(inc - out)}</strong>
        </article>
        <article>
          <small>Доходы</small>
          <strong className="green">{money(inc)}</strong>
        </article>
        <article>
          <small>Расходы</small>
          <strong>{money(out)}</strong>
        </article>
      </section>

      <section className="card">
        <h2>Добавить операцию</h2>

        <form onSubmit={add}>
          <div className="toggle">
            <button
              type="button"
              className={form.type === 'expense' ? 'sel' : ''}
              onClick={() => setForm({
                ...form,
                type: 'expense',
                category: expenseCategories[0]
              })}
            >
              Расход
            </button>
            <button
              type="button"
              className={form.type === 'income' ? 'sel' : ''}
              onClick={() => setForm({
                ...form,
                type: 'income',
                category: incomeCategories[0]
              })}
            >
              Доход
            </button>
          </div>

          <label>
            Сумма, ₽
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={form.amount}
              onChange={e => setForm({ ...form, amount: e.target.value })}
              placeholder="1500"
            />
          </label>

          <div className="cols">
            <label>
              Категория
              <select
                value={form.category}
                onChange={e => setForm({ ...form, category: e.target.value })}
              >
                {currentCategories.map(x => (
                  <option key={x} value={x}>{x}</option>
                ))}
              </select>
            </label>

            <label>
              Дата
              <input
                type="date"
                value={form.transaction_date}
                onChange={e => setForm({
                  ...form,
                  transaction_date: e.target.value
                })}
              />
            </label>
          </div>

          <label>
            Комментарий
            <input
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
              placeholder="Например, продукты"
            />
          </label>

          <button className="primary">
            <Plus size={17} /> Сохранить операцию
          </button>
        </form>

        {ready && !user && (
          <div className="auth-box">
            {!otpSent ? (
              <form onSubmit={login}>
                <label>
                  Электронная почта
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="name@example.com"
                  />
                </label>
                <button className="secondary" type="submit">
                  Получить код для входа
                </button>
              </form>
            ) : (
              <form onSubmit={verifyCode}>
                <label>
                  Код из письма
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength="6"
                    required
                    value={otp}
                    onChange={e => setOtp(e.target.value.replace(/\s/g, ''))}
                    placeholder="Введи код"
                  />
                </label>
                <button className="secondary" type="submit">
                  Подтвердить код и войти
                </button>
                <button
                  className="secondary"
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtp('');
                    setMsg('');
                  }}
                >
                  Изменить почту
                </button>
              </form>
            )}
          </div>
        )}

        {user && (
          <button className="secondary" onClick={logout}>
            Выйти из аккаунта
          </button>
        )}
      </section>

      <section className="card">
        <div className="row">
          <h2>Последние операции</h2>
          <button className="smallbtn" onClick={load}>
            <RefreshCw size={16} />
          </button>
        </div>

        {items.length ? (
          items.slice(0, 30).map(x => (
            <div className="item" key={x.id}>
              <span>
                {x.type === 'income' ? <TrendingUp /> : <TrendingDown />}
              </span>
              <div>
                <b>{x.category}</b>
                <small>{x.description || x.transaction_date}</small>
              </div>
              <strong className={x.type === 'income' ? 'green' : ''}>
                {x.type === 'income' ? '+' : '−'}{money(x.amount)}
              </strong>
            </div>
          ))
        ) : (
          <p className="muted">Операций пока нет. Добавь первую запись.</p>
        )}

        <button className="secondary" onClick={backup}>
          <Download size={17} /> Скачать резервную копию CSV
        </button>
      </section>

      <footer>Начальная версия · Русский язык · RUB</footer>
    </main>
  );
}
