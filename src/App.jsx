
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
