import { useState, useEffect } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid,
  PieChart, Pie, Cell, ResponsiveContainer,
} from "recharts";
import api from "../api/axios";

const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// colours for the pie chart
const colors = ["#0f766e", "#f59e0b", "#6366f1", "#ec4899", "#14b8a6", "#ef4444"];

function Analytics() {
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  // load again when the month or year changes
  useEffect(() => {
    loadData();
  }, [month, year]);

  async function loadData() {
    setError("");
    try {
      const res = await api.get("/analytics/summary/?month=" + month + "&year=" + year);
      setData(res.data);
    } catch (err) {
      setError("Could not load analytics.");
    }
  }

  if (error) {
    return (
      <div className="box wide">
        <p className="err">{error}</p>
      </div>
    );
  }

  if (data === null) {
    return (
      <div className="box wide">
        <p>Loading...</p>
      </div>
    );
  }

  // green if we saved money, red if not
  let savingsClass = "green";
  if (data.savings < 0) {
    savingsClass = "redtext";
  }

  // message to compare with last month
  let changeText = "No data for last month";
  let changeClass = "";
  const change = data.expense_change_percent;

  if (change !== null) {
    if (change > 0) {
      changeText = "Up " + change + "% from last month";
      changeClass = "redtext";
    } else if (change < 0) {
      changeText = "Down " + Math.abs(change) + "% from last month";
      changeClass = "green";
    } else {
      changeText = "Same as last month";
    }
  }

  // data for the pie chart
  const pieData = [];
  for (let i = 0; i < data.by_category.length; i++) {
    pieData.push({
      name: data.by_category[i].name,
      value: data.by_category[i].total,
    });
  }

  return (
    <div className="dash">
      <div className="hero">
        <div>
          <h2>Analytics</h2>
          <p>Your money in {monthNames[month - 1]} {year}</p>
        </div>
        <div>
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {monthNames.map((name, index) => (
              <option key={index} value={index + 1}>{name}</option>
            ))}
          </select>
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <p>Savings</p>
          <h3 className={savingsClass}>{data.savings.toFixed(2)}</h3>
        </div>
        <div className="stat">
          <p>Savings rate</p>
          <h3>{data.savings_rate}%</h3>
        </div>
        <div className="stat">
          <p>Daily average spend</p>
          <h3>{data.daily_average}</h3>
        </div>
        <div className="stat">
          <p>Top category</p>
          <h3>{data.top_category || "-"}</h3>
        </div>
      </div>

      <div className="tip">
        Spending this month: {data.total_expense.toFixed(2)}.{" "}
        <span className={changeClass}>{changeText}</span>
      </div>

      <div className="panel">
        <h3>Last 6 months</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={data.trend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="label" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Bar dataKey="income" name="Income" fill="#16a34a" />
            <Bar dataKey="expense" name="Expenses" fill="#dc2626" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <br />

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
          <h3>Category details</h3>
          {data.by_category.length === 0 && <p className="muted">Nothing to show.</p>}
          {data.by_category.map((c) => (
            <div className="mini" key={c.name}>
              <div className="top">
                <span>{c.name}</span>
                <span>{c.total.toFixed(2)} ({c.percent}%)</span>
              </div>
              <div className="bar">
                <div className="fill ok" style={{ width: c.percent + "%" }}></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="panel">
        <h3>Income by source</h3>
        {data.income_by_source.length === 0 && <p className="muted">No income in this month.</p>}
        <table>
          <tbody>
            {data.income_by_source.map((s) => (
              <tr key={s.name}>
                <td>{s.name}</td>
                <td>{s.total.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default Analytics;