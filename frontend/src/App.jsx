import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  LayoutDashboard, Wallet, TrendingUp, TrendingDown,
  Target, CreditCard, LogOut, Menu, X, Sun, Moon,
  Plus, Trash2, RefreshCw, PiggyBank, Loader2, AlertCircle, Bell
} from "lucide-react";
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend
} from "recharts";

const API = "https://budgetbuddy-backend-jlsd.onrender.com/api";

const COLORS = ["#4f46e5", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "income", label: "Income", icon: TrendingUp },
  { id: "expenses", label: "Expenses", icon: Wallet },
  { id: "budgets", label: "Budgets", icon: CreditCard },
  { id: "goals", label: "Savings Goals", icon: Target },
  { id: "debts", label: "Debt Tracker", icon: PiggyBank },
];

const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const getError = (error) =>
  error.response?.data?.detail ||
  error.response?.data?.message ||
  error.response?.data?.error ||
  (typeof error.response?.data === "object" ? JSON.stringify(error.response.data) : null) ||
  "Something went wrong. Please try again.";

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("access_token") || "");
  const [isDark, setIsDark] = useState(false); 
  const [activeTab, setActiveTab] = useState("dashboard");
  const [mobileMenu, setMobileMenu] = useState(false);
  
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [expenseLoading, setExpenseLoading] = useState(false);
  
  const [error, setError] = useState("");
  const [authError, setAuthError] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState("login");

  const [expenses, setExpenses] = useState([]);
  const [incomes, setIncomes] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [goals, setGoals] = useState([]);
  const [debts, setDebts] = useState([]);
  const [notifications, setNotifications] = useState([]); // Added Notifications

  const [expForm, setExpForm] = useState({
    category: "food", amount: "", description: "", is_recurring: false, recurring_day: "",
  });
  const [incomeForm, setIncomeForm] = useState({ source: "Salary", amount: "", description: "" });
  const [budgetForm, setBudgetForm] = useState({ category: "food", amount: "" });
  const [goalForm, setGoalForm] = useState({ name: "", target_amount: "", saved_amount: "" });
  const [debtForm, setDebtForm] = useState({ person_name: "", amount: "", description: "" });

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [isDark]);

  const authHeaders = useMemo(() => ({
    headers: { Authorization: `Bearer ${token}` },
    timeout: 60000, 
  }), [token]);

  const logout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    setToken("");
    setExpenses([]); setIncomes([]); setBudgets([]); setGoals([]); setDebts([]); setNotifications([]);
  };

  const refreshData = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const requests = await Promise.allSettled([
        axios.get(`${API}/expenses/`, authHeaders),
        axios.get(`${API}/incomes/`, authHeaders),
        axios.get(`${API}/budgets/`, authHeaders),
        axios.get(`${API}/goals/`, authHeaders),
        axios.get(`${API}/debts/`, authHeaders),
        axios.get(`${API}/notifications/`, authHeaders), // Added notifications fetch
      ]);

      const setters = [setExpenses, setIncomes, setBudgets, setGoals, setDebts, setNotifications];
      requests.forEach((result, index) => {
        if (result.status === "fulfilled") {
          const data = result.value.data;
          setters[index](Array.isArray(data) ? data : data.results || data.data || []);
        }
      });
    } catch (err) {
      setError(getError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) refreshData();
  }, [token]);

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);

    try {
      const endpoint = authMode === "login" ? "token/" : "register/";
      const response = await axios.post(`${API}/${endpoint}`, {
        email: email, username: email, password: password,
      }, { timeout: 60000 });

      const access = response.data.access || response.data.token;
      if (!access) throw new Error("Authentication token was not returned.");

      localStorage.setItem("access_token", access);
      if (response.data.refresh) localStorage.setItem("refresh_token", response.data.refresh);
      setToken(access);
    } catch (err) {
      if (err.code === 'ECONNABORTED') {
        setAuthError("Server is waking up. Please try again in a minute.");
      } else {
        setAuthError(getError(err));
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!expForm.amount || Number(expForm.amount) <= 0) return setError("Please enter a valid amount.");
    if (expenseLoading) return; 

    setExpenseLoading(true);
    setError("");

    try {
      const expenseData = {
        ...expForm,
        amount: Number(expForm.amount),
        date: new Date().toISOString().split("T")[0],
      };
      if (!expenseData.is_recurring) delete expenseData.recurring_day;

      await axios.post(`${API}/expenses/`, expenseData, {
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        timeout: 90000,
      });

      setExpForm({ category: "food", amount: "", description: "", is_recurring: false, recurring_day: "" });
      await refreshData();
    } catch (error) {
      setError("Expense could not be added: " + getError(error));
    } finally {
      setExpenseLoading(false);
    }
  };

  const handleAddIncome = async (e) => { 
    e.preventDefault(); if (actionLoading) return; setActionLoading(true); 
    try { await axios.post(`${API}/incomes/`, { ...incomeForm, amount: Number(incomeForm.amount) }, authHeaders); setIncomeForm({ source: "Salary", amount: "", description: "" }); await refreshData(); } 
    catch (err) { setError(getError(err)); } finally { setActionLoading(false); } 
  };
  const handleAddBudget = async (e) => { 
    e.preventDefault(); if (actionLoading) return; setActionLoading(true); 
    try { await axios.post(`${API}/budgets/`, { category: budgetForm.category, amount: Number(budgetForm.amount) }, authHeaders); setBudgetForm({ category: "food", amount: "" }); await refreshData(); } 
    catch (err) { setError(getError(err)); } finally { setActionLoading(false); } 
  };
  const handleAddGoal = async (e) => { 
    e.preventDefault(); if (actionLoading) return; setActionLoading(true); 
    try { await axios.post(`${API}/goals/`, { name: goalForm.name, target_amount: Number(goalForm.target_amount), saved_amount: Number(goalForm.saved_amount) || 0 }, authHeaders); setGoalForm({ name: "", target_amount: "", saved_amount: "" }); await refreshData(); } 
    catch (err) { setError(getError(err)); } finally { setActionLoading(false); } 
  };
  const handleAddDebt = async (e) => { 
    e.preventDefault(); if (actionLoading) return; setActionLoading(true); 
    try { await axios.post(`${API}/debts/`, { person_name: debtForm.person_name, amount: Number(debtForm.amount), description: debtForm.description }, authHeaders); setDebtForm({ person_name: "", amount: "", description: "" }); await refreshData(); } 
    catch (err) { setError(getError(err)); } finally { setActionLoading(false); } 
  };
  const handleDelete = async (type, id) => { 
    if (!window.confirm("Delete this record?")) return; 
    try { await axios.delete(`${API}/${type}/${id}/`, authHeaders); await refreshData(); } 
    catch (err) { setError(getError(err)); } 
  };

  const totalExpenses = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalIncome = incomes.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const balance = totalIncome - totalExpenses;
  const categoryData = Object.values(expenses.reduce((acc, item) => {
      const category = item.category || "Other";
      acc[category] ??= { name: category, value: 0 };
      acc[category].value += Number(item.amount || 0);
      return acc;
    }, {}));

  // --- UI HELPERS (DRIBBBLE STYLE) ---
  const cardClass = "rounded-2xl border border-gray-100 bg-white p-6 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] dark:border-gray-800 dark:bg-gray-900";
  const inputClass = "w-full rounded-xl border border-gray-200 bg-gray-50/50 px-4 py-3 text-gray-900 outline-none transition-all focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:focus:bg-gray-900";
  const buttonClass = "flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white shadow-sm transition-all hover:bg-indigo-700 hover:shadow-md disabled:opacity-70";
  
  const field = (label, value, onChange, placeholder, type = "text") => (
    <label className="block space-y-2">
      <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">{label}</span>
      <input type={type} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} required />
    </label>
  );

  const recordList = (items, type, nameField = "description") => (
    <div className="space-y-3">
      {items.length === 0 && <p className="py-8 text-center text-gray-400 dark:text-gray-500">No records yet.</p>}
      {items.map((item) => (
        <div key={item.id} className="group flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-white p-4 transition-all hover:border-gray-300 hover:shadow-sm dark:border-gray-800 dark:bg-gray-800 dark:hover:border-gray-600">
          <div className="min-w-0">
            <p className="truncate font-semibold text-gray-800 dark:text-white capitalize">{item[nameField] || item.category || item.source || "Record"}</p>
            <p className="text-xs font-medium text-gray-400 dark:text-gray-500">{item.date || item.created_at || ""}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-bold text-gray-800 dark:text-white">{money(item.amount)}</span>
            <button type="button" onClick={() => handleDelete(type, item.id)} className="rounded-lg p-2 text-gray-400 opacity-0 transition-all hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 dark:hover:bg-red-950"><Trash2 size={17} /></button>
          </div>
        </div>
      ))}
    </div>
  );

  if (!token) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f8fafc] p-4 dark:bg-gray-950 transition-colors duration-300">
        <div className={`${cardClass} w-full max-w-md space-y-8`}>
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-200 dark:shadow-none"><Wallet size={32} /></div>
            <h1 className="text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">BudgetBuddy</h1>
            <p className="mt-2 text-sm font-medium text-gray-500 dark:text-gray-400">Welcome back. Please sign in.</p>
          </div>

          {authError && <div className="rounded-xl bg-red-50 p-4 text-sm font-medium text-red-600 flex items-center gap-2 dark:bg-red-950/50 dark:text-red-400"><AlertCircle size={18}/> {authError}</div>}

          <form onSubmit={handleAuth} className="space-y-5">
            {field("Email", email, setEmail, "name@example.com", "email")}
            {field("Password", password, setPassword, "••••••••", "password")}
            <button className={`${buttonClass} w-full py-3.5`} disabled={authLoading}>
              {authLoading ? <><Loader2 className="animate-spin" size={18}/> Waking up server...</> : authMode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>

          <div className="text-center">
             <button type="button" onClick={() => setAuthMode(authMode === "login" ? "register" : "login")} className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400">
              {authMode === "login" ? "Don't have an account? Sign up" : "Already registered? Sign in"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderDashboard = () => (
    <div className="space-y-8">
      <div><h2 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">Overview</h2><p className="mt-1 text-sm font-medium text-gray-500 dark:text-gray-400">Here is your financial summary for this month.</p></div>
      
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Income", value: totalIncome, icon: TrendingUp, color: "text-emerald-600", bg: "bg-emerald-50" },
          { label: "Total Expenses", value: totalExpenses, icon: TrendingDown, color: "text-red-600", bg: "bg-red-50" },
          { label: "Net Balance", value: balance, icon: Wallet, color: "text-indigo-600", bg: "bg-indigo-50" },
          { label: "Goals Active", value: goals.length, icon: Target, color: "text-amber-600", bg: "bg-amber-50", isCount: true }
        ].map((item) => (
          <div key={item.label} className={`${cardClass} flex items-center justify-between`}>
            <div>
              <p className="text-sm font-semibold text-gray-500 dark:text-gray-400">{item.label}</p>
              <p className="mt-2 text-2xl font-extrabold text-gray-900 dark:text-white">{item.isCount ? item.value : money(item.value)}</p>
            </div>
            <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${item.bg} ${item.color} dark:bg-gray-800`}>
              <item.icon size={24} />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className={cardClass}>
          <h3 className="mb-6 text-lg font-bold text-gray-900 dark:text-white">Expense Breakdown</h3>
          {categoryData.length ? (
            <div className="h-72 w-full"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={70} outerRadius={100} paddingAngle={5} stroke="none">{categoryData.map((entry, index) => <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip formatter={(value) => money(value)} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}/></PieChart></ResponsiveContainer></div>
          ) : <p className="py-20 text-center text-sm font-medium text-gray-400">No expense data to display.</p>}
        </div>
        <div className={cardClass}>
          <h3 className="mb-6 text-lg font-bold text-gray-900 dark:text-white">Income vs Expenses</h3>
          <div className="h-72 w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={[{ name: "Income", amount: totalIncome },{ name: "Expenses", amount: totalExpenses }]} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#6b7280', fontSize: 13, fontWeight: 500}} /><YAxis axisLine={false} tickLine={false} tick={{fill: '#6b7280', fontSize: 13}} /><Tooltip cursor={{fill: 'transparent'}} formatter={(value) => money(value)} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}/><Bar dataKey="amount" fill="#4f46e5" radius={[6, 6, 0, 0]} barSize={60} /></BarChart></ResponsiveContainer></div>
        </div>
      </div>

      <div className={cardClass}>
        <div className="mb-6 flex items-center justify-between"><h3 className="text-lg font-bold text-gray-900 dark:text-white">Recent Transactions</h3><button type="button" onClick={() => setActiveTab("expenses")} className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400">View All</button></div>
        {recordList(expenses.slice(0, 5), "expenses")}
      </div>
    </div>
  );

  const renderTransactions = (type) => {
    const isExpense = type === "expenses";
    const items = isExpense ? expenses : incomes;
    return (
      <div className="space-y-8">
        <div><h2 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">{isExpense ? "Expenses" : "Income"}</h2><p className="mt-1 text-sm font-medium text-gray-500 dark:text-gray-400">Manage your daily {type}.</p></div>
        
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <form onSubmit={isExpense ? handleAddExpense : handleAddIncome} className={`${cardClass} flex flex-col gap-5 h-fit`}>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Add {isExpense ? "Expense" : "Income"}</h3>
              {isExpense ? (
                <>
                  <label className="space-y-2"><span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Category</span><select className={inputClass} value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}>{["food", "travel", "shopping", "education", "entertainment", "health", "other"].map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
                  {field("Amount (₹)", expForm.amount, (v) => setExpForm({ ...expForm, amount: v }), "0.00", "number")}
                  {field("Description", expForm.description, (v) => setExpForm({ ...expForm, description: v }), "What was this for?")}
                  <label className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300"><input type="checkbox" checked={expForm.is_recurring} onChange={(e) => setExpForm({ ...expForm, is_recurring: e.target.checked })} className="rounded text-indigo-600" /> Recurring expense</label>
                  {expForm.is_recurring && field("Recurring day", expForm.recurring_day, (v) => setExpForm({ ...expForm, recurring_day: v }), "Day of month", "number")}
                </>
              ) : (
                <>
                  {field("Income Source", incomeForm.source, (v) => setIncomeForm({ ...incomeForm, source: v }), "e.g. Salary")}
                  {field("Amount (₹)", incomeForm.amount, (v) => setIncomeForm({ ...incomeForm, amount: v }), "0.00", "number")}
                  {field("Description", incomeForm.description, (v) => setIncomeForm({ ...incomeForm, description: v }), "Details")}
                </>
              )}
              <button className={`${buttonClass} mt-2`} disabled={isExpense ? expenseLoading : actionLoading}>
                {isExpense ? (expenseLoading ? <><Loader2 className="animate-spin" size={18}/> Processing...</> : <><Plus size={18} /> Save Expense</>) : (actionLoading ? <><Loader2 className="animate-spin" size={18}/> Processing...</> : <><Plus size={18} /> Save Income</>)}
              </button>
            </form>
          </div>
          <div className="lg:col-span-2">
            <div className={cardClass}>
              <h3 className="mb-6 text-lg font-bold text-gray-900 dark:text-white">History</h3>
              {recordList(items, type, isExpense ? "description" : "source")}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderBudgets = () => ( <div className="space-y-8"><div><h2 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">Monthly Budgets</h2></div><form onSubmit={handleAddBudget} className={`${cardClass} grid gap-5 sm:grid-cols-3`}><label className="space-y-2 sm:col-span-1"><span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Category</span><select className={inputClass} value={budgetForm.category} onChange={(e) => setBudgetForm({ ...budgetForm, category: e.target.value })}>{["food", "travel", "shopping", "education", "entertainment", "other"].map((x) => <option key={x}>{x}</option>)}</select></label><div className="sm:col-span-1">{field("Limit (₹)", budgetForm.amount, (v) => setBudgetForm({ ...budgetForm, amount: v }), "Amount", "number")}</div><div className="sm:col-span-1 flex items-end"><button className={`${buttonClass} w-full`} disabled={actionLoading}>{actionLoading ? <Loader2 className="animate-spin" size={18}/> : <Plus size={18} />} Set Budget</button></div></form><div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{budgets.map((item) => { const spent = expenses.filter((e) => e.category === item.category).reduce((sum, e) => sum + Number(e.amount || 0), 0); const limit = Number(item.amount || item.limit || 0); const percent = limit ? Math.min((spent / limit) * 100, 100) : 0; return ( <div className={cardClass} key={item.id}><div className="flex justify-between items-center mb-2"><h3 className="font-bold capitalize text-gray-900 dark:text-white">{item.category}</h3><button onClick={() => handleDelete("budgets", item.id)} className="text-gray-400 hover:text-red-500 transition-colors"><Trash2 size={18} /></button></div><p className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-4">{money(spent)} of {money(limit)}</p><div className="h-2.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"><div className={`h-full rounded-full transition-all duration-500 ${percent >= 100 ? "bg-red-500" : percent >= 80 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${percent}%` }} /></div><p className="mt-2 text-right text-xs font-bold text-gray-500 dark:text-gray-400">{percent.toFixed(0)}% Used</p></div> ); })}</div></div> );
  
  const renderGoals = () => ( <div className="space-y-8"><div><h2 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">Savings Goals</h2></div><form onSubmit={handleAddGoal} className={`${cardClass} grid gap-5 sm:grid-cols-4`}>{field("Goal Name", goalForm.name, (v) => setGoalForm({ ...goalForm, name: v }), "New laptop")}{field("Target (₹)", goalForm.target_amount, (v) => setGoalForm({ ...goalForm, target_amount: v }), "Target", "number")}{field("Saved (₹)", goalForm.saved_amount, (v) => setGoalForm({ ...goalForm, saved_amount: v }), "0", "number")}<div className="flex items-end"><button className={`${buttonClass} w-full`} disabled={actionLoading}>{actionLoading ? <Loader2 className="animate-spin" size={18}/> : <Plus size={18} />} Add Goal</button></div></form><div className="grid gap-6 md:grid-cols-2">{goals.map((goal) => { const target = Number(goal.target_amount || goal.target || 0); const saved = Number(goal.saved_amount || goal.current_amount || 0); const percent = target ? Math.min(saved / target * 100, 100) : 0; return ( <div className={cardClass} key={goal.id}><div className="flex justify-between items-center mb-2"><h3 className="font-bold text-gray-900 dark:text-white">{goal.name}</h3><button onClick={() => handleDelete("goals", goal.id)} className="text-gray-400 hover:text-red-500 transition-colors"><Trash2 size={18} /></button></div><p className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-4">{money(saved)} of {money(target)}</p><div className="h-2.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"><div className="h-full rounded-full bg-indigo-500 transition-all duration-500" style={{ width: `${percent}%` }} /></div><p className="mt-2 text-right text-xs font-bold text-gray-500 dark:text-gray-400">{percent.toFixed(0)}%</p></div> ); })}</div></div> );
  
  const renderDebts = () => ( <div className="space-y-8"><div><h2 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">Debt Tracker</h2></div><div className="grid grid-cols-1 gap-8 lg:grid-cols-3"><div className="lg:col-span-1"><form onSubmit={handleAddDebt} className={`${cardClass} flex flex-col gap-5 h-fit`}><h3 className="text-lg font-bold text-gray-900 dark:text-white">Add Record</h3>{field("Person Name", debtForm.person_name, (v) => setDebtForm({ ...debtForm, person_name: v }), "Who?")}{field("Amount (₹)", debtForm.amount, (v) => setDebtForm({ ...debtForm, amount: v }), "0.00", "number")}{field("Details", debtForm.description, (v) => setDebtForm({ ...debtForm, description: v }), "Notes")}<button className={`${buttonClass} mt-2`} disabled={actionLoading}>{actionLoading ? <Loader2 className="animate-spin" size={18}/> : <Plus size={18} />} Save Record</button></form></div><div className="lg:col-span-2"><div className={cardClass}><h3 className="mb-6 text-lg font-bold text-gray-900 dark:text-white">History</h3>{recordList(debts, "debts", "person_name")}</div></div></div></div> );

  const currentPage = { dashboard: renderDashboard, expenses: () => renderTransactions("expenses"), income: () => renderTransactions("income"), budgets: renderBudgets, goals: renderGoals, debts: renderDebts }[activeTab] || renderDashboard;

  return (
    <div className="min-h-dvh bg-[#f8fafc] text-gray-900 transition-colors dark:bg-gray-950 dark:text-gray-100 font-sans">
      <div className="flex min-h-dvh">
        {/* SIDEBAR - CLEAN WHITE */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-gray-200 bg-white p-5 lg:flex dark:border-gray-800 dark:bg-gray-900">
          <div className="mb-10 flex items-center gap-3 px-2">
            <div className="rounded-xl bg-indigo-600 p-2 text-white shadow-sm"><Wallet size={22} /></div>
            <span className="text-xl font-extrabold tracking-tight text-gray-900 dark:text-white">BudgetBuddy</span>
          </div>
          <nav className="flex-1 space-y-1.5">
            {NAV.map((item) => (
              <button key={item.id} onClick={() => setActiveTab(item.id)} className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-all ${activeTab === item.id ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400" : "text-gray-500 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"}`}>
                <item.icon size={20} className={activeTab === item.id ? "text-indigo-600 dark:text-indigo-400" : "text-gray-400"} /> {item.label}
              </button>
            ))}
          </nav>
          <div className="mt-auto pt-6 border-t border-gray-100 dark:border-gray-800">
            <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-gray-500 hover:bg-red-50 hover:text-red-600 dark:text-gray-400 dark:hover:bg-red-950/50 dark:hover:text-red-400 transition-colors">
              <LogOut size={20} /> Logout
            </button>
          </div>
        </aside>

        <main className="min-w-0 flex-1 flex flex-col">
          {/* HEADER - CLEAN WHITE */}
          <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-gray-200 bg-white/80 px-6 backdrop-blur-xl dark:border-gray-800 dark:bg-gray-900/80">
            <div className="flex items-center gap-3">
              <button onClick={() => setMobileMenu(!mobileMenu)} className="rounded-lg p-2 hover:bg-gray-100 lg:hidden dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300">{mobileMenu ? <X size={20}/> : <Menu size={20}/>}</button>
              <h1 className="text-lg font-bold text-gray-900 dark:text-white lg:hidden">BudgetBuddy</h1>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={refreshData} className="rounded-xl p-2.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"><RefreshCw size={18} className={loading ? "animate-spin" : ""} /></button>
              
              {/* NOTIFICATION BELL */}
              <div className="relative group">
                <button className="rounded-xl p-2.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors relative">
                  <Bell size={18} />
                  {notifications.length > 0 && (
                    <span className="absolute top-2 right-2 flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                    </span>
                  )}
                </button>
                
                {/* NOTIFICATION DROPDOWN - WITH SCROLL FIX */}
                {notifications.length > 0 && (
                  <div className="absolute right-0 mt-2 w-72 bg-white border border-gray-100 rounded-xl shadow-xl p-4 hidden group-hover:block z-50 dark:bg-gray-800 dark:border-gray-700">
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-2 border-b border-gray-100 dark:border-gray-700 pb-2">Alerts</h4>
                    <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                      {notifications.map((n) => (
                        <div key={n.id} className="text-xs border-l-2 border-red-500 pl-2">
                          <p className="font-bold text-red-600 dark:text-red-400">{n.title}</p>
                          <p className="text-gray-600 dark:text-gray-400 mt-0.5">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* THEME TOGGLE */}
              <button onClick={() => setIsDark(!isDark)} className="rounded-xl p-2.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                {isDark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
            </div>
          </header>

          {mobileMenu && (
            <div className="fixed inset-0 z-50 bg-black/20 backdrop-blur-sm lg:hidden" onClick={() => setMobileMenu(false)}>
              <div className="h-full w-72 max-w-[80%] bg-white p-5 dark:bg-gray-900 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="mb-8 flex items-center justify-between"><span className="text-xl font-bold text-gray-900 dark:text-white">Menu</span><button onClick={() => setMobileMenu(false)} className="text-gray-500"><X size={20}/></button></div>
                <nav className="space-y-2">
                  {NAV.map((item) => (
                    <button key={item.id} onClick={() => { setActiveTab(item.id); setMobileMenu(false); }} className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold ${activeTab === item.id ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400" : "text-gray-600 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-800"}`}>
                      <item.icon size={20} /> {item.label}
                    </button>
                  ))}
                </nav>
              </div>
            </div>
          )}

          <section className="flex-1 p-6 sm:p-8 lg:p-10 max-w-7xl mx-auto w-full">
            {error && <div className="mb-6 flex items-start justify-between rounded-xl bg-red-50 p-4 text-sm font-medium text-red-600 dark:bg-red-950/50 dark:text-red-400"><span>{error}</span><button onClick={() => setError("")}><X size={18} /></button></div>}
            {currentPage()}
          </section>
        </main>
      </div>
    </div>
  );
}