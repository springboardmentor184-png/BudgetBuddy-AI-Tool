import { useState, useEffect } from "react";
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis,
} from "recharts";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";

const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// colours for the pie chart
const colors = ["#0f766e", "#f59e0b", "#6366f1", "#ec4899", "#14b8a6", "#ef4444", "#84cc16", "#0ea5e9"];

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) {
    return "Good morning";
  }
  if (hour < 17) {
    return "Good afternoon";
  }
  return "Good evening";
}

function Dashboard() {
  const { user } = useAuth();
  const today = new Date();

  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());
  const [expenses, setExpenses] = useState([]);
  const [incomes, setIncomes] = useState([]);
  const [budgets, setBudgets] = useState([]);

  // load again when the month or year is changed
  useEffect(() => {
    loadData();
  }, [month, year]);

  async function loadData() {
    const query = "?month=" + month + "&year=" + year;
    const expRes = await api.get("/expenses/" + query);
    const incRes = await api.get("/incomes/" + query);
    const budRes = await api.get("/budgets/" + query);
    setExpenses(expRes.data);
    setIncomes(incRes.data);
    setBudgets(budRes.data);
  }

  // totals
  let totalExpense = 0;
  let totalIncome = 0;
  expenses.forEach((e) => {
    totalExpense = totalExpense + Number(e.amount);
  });
  incomes.forEach((i) => {
    totalIncome = totalIncome + Number(i.amount);
  });
  const balance = totalIncome - totalExpense;

  // spending of each category, like { Food: 350, Travel: 50 }
  const byCategory = {};
  expenses.forEach((e) => {
    const name = e.category_name || "No category";
    byCategory[name] = (byCategory[name] || 0) + Number(e.amount);
  });

  const pieData = Object.keys(byCategory).map((name) => {
    return { name: name, value: byCategory[name] };
  });

  // find the category with the highest spending
  let topName = "";
  let topAmount = 0;
  pieData.forEach((item) => {
    if (item.value > topAmount) {
      topAmount = item.value;
      topName = item.name;
    }
  });

  const barData = [
    { name: "Income", amount: totalIncome },
    { name: "Expenses", amount: totalExpense },
  ];

  // what percent of income is saved
  let savedPercent = 0;
  if (totalIncome > 0) {
    savedPercent = Math.round((balance / totalIncome) * 100);
  }

  // join income and expenses, then take the latest 5
  const recent = [];
  expenses.forEach((e) => {
    recent.push({ key: "e" + e.id, date: e.date, name: e.category_name || "No category", amount: Number(e.amount), type: "expense" });
  });
  incomes.forEach((i) => {
    recent.push({ key: "i" + i.id, date: i.date, name: i.source.replace("_", " "), amount: Number(i.amount), type: "income" });
  });
  recent.sort((a, b) => (a.date < b.date ? 1 : -1));
  const latest = recent.slice(0, 5);

  return (
    <div className="dash">
      <div className="hero">
        <div>
          <h2>{getGreeting()}, {user.username}!</h2>
          <p>Here is how your money looks in {monthNames[month - 1]} {year}.</p>
        </div>
        <div>
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {monthNames.map((name, index) => (
              <option key={index} value={index + 1}>{name}</option>
            ))}
          </select>
          <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} />
        </div>
      </div>

      <div className="stats">
        <div className="stat income">
          <p>Total Income</p>
          <h3>{totalIncome.toFixed(2)}</h3>
        </div>
        <div className="stat expense">
          <p>Total Expenses</p>
          <h3>{totalExpense.toFixed(2)}</h3>
        </div>
        <div className="stat balance">
          <p>Balance</p>
          <h3>{balance.toFixed(2)}</h3>
        </div>
      </div>

      {totalIncome > 0 && (
        <div className="tip">
          {balance >= 0
            ? "Nice! You have saved " + savedPercent + "% of your income this month."
            : "You have spent more than your income this month."}
          {topName && " Your top spending is " + topName + " (" + topAmount.toFixed(2) + ")."}
        </div>
      )}

      <div className="grid2">
        <div className="panel">
          <h3>Spending by category</h3>
          {pieData.length === 0 && <p className="muted">No expenses in this month.</p>}
          {pieData.length > 0 && (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90}>
                  {pieData.map((item, index) => (
                    <Cell key={item.name} fill={colors[index % colors.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="panel">
          <h3>Income vs Expenses</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={barData}>
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                <Cell fill="#16a34a" />
                <Cell fill="#dc2626" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid2">
        <div className="panel">
          <h3>Budget status</h3>
          {budgets.length === 0 && <p className="muted">No budgets set for this month.</p>}
          {budgets.map((b) => (
            <div className="mini" key={b.id}>
              <div className="top">
                <span>{b.category_name}</span>
                <span>{b.spent.toFixed(0)} / {b.limit}</span>
              </div>
              <div className="bar">
                <div className={"fill " + b.status} style={{ width: Math.min(b.percent, 100) + "%" }}></div>
              </div>
            </div>
          ))}
        </div>

        <div className="panel">
          <h3>Recent transactions</h3>
          {latest.length === 0 && <p className="muted">Nothing added yet.</p>}
          {latest.map((t) => (
            <div className="recent" key={t.key}>
              <div>
                <b>{t.name}</b>
                <div className="muted small-text">{t.date}</div>
              </div>
              <b className={t.type === "income" ? "green" : "redtext"}>
                {t.type === "income" ? "+" : "-"}{t.amount.toFixed(2)}
              </b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;