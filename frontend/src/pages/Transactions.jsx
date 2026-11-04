import { useState, useEffect } from "react";
import api from "../api/axios";

const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// to show a nice name instead of pocket_money
const sourceNames = {
  pocket_money: "Pocket Money",
  scholarship: "Scholarship",
  freelance: "Freelance",
  other: "Other",
};

export default function Transactions() {
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());
  const [type, setType] = useState("all");
  const [list, setList] = useState([]);

  // get expenses and income, then join them into one list
  const loadData = async () => {
    let query = "?year=" + year;
    if (month) {
      query = query + "&month=" + month;
    }

    const exp = await api.get("/expenses/" + query);
    const inc = await api.get("/incomes/" + query);

    const all = [];

    exp.data.forEach((e) => {
      all.push({
        id: e.id,
        type: "expense",
        date: e.date,
        name: e.category_name,
        note: e.note,
        amount: Number(e.amount),
      });
    });

    inc.data.forEach((i) => {
      all.push({
        id: i.id,
        type: "income",
        date: i.date,
        name: sourceNames[i.source] || i.source,
        note: i.note,
        amount: Number(i.amount),
      });
    });

    // latest date first
    all.sort((a, b) => (a.date < b.date ? 1 : -1));
    setList(all);
  };

  // reload when month or year changes
  useEffect(() => {
    loadData();
  }, [month, year]);

  const handleDelete = async (t) => {
    if (window.confirm("Delete this transaction?")) {
      if (t.type === "expense") {
        await api.delete("/expenses/" + t.id + "/");
      } else {
        await api.delete("/incomes/" + t.id + "/");
      }
      loadData();
    }
  };

  // totals for the selected month
  let totalIncome = 0;
  let totalExpense = 0;
  list.forEach((t) => {
    if (t.type === "income") {
      totalIncome = totalIncome + t.amount;
    } else {
      totalExpense = totalExpense + t.amount;
    }
  });
  const balance = totalIncome - totalExpense;

  // income / expense / all filter
  const shown = list.filter((t) => type === "all" || t.type === type);

  return (
    <div className="box wide">
      <h2>Transactions</h2>

      <div className="row">
        <select value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="">All months</option>
          {monthNames.map((name, index) => (
            <option key={index} value={index + 1}>{name}</option>
          ))}
        </select>
        <input type="number" value={year} onChange={(e) => setYear(e.target.value)} />
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="all">All transactions</option>
          <option value="income">Income only</option>
          <option value="expense">Expenses only</option>
        </select>
      </div>

      <div className="cards">
        <div className="card">
          <p>Income</p>
          <h3 className="green">{totalIncome.toFixed(2)}</h3>
        </div>
        <div className="card">
          <p>Expenses</p>
          <h3 className="redtext">{totalExpense.toFixed(2)}</h3>
        </div>
        <div className="card">
          <p>Balance</p>
          <h3 className={balance >= 0 ? "green" : "redtext"}>{balance.toFixed(2)}</h3>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Category / Source</th>
            <th>Note</th>
            <th>Amount</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((t) => (
            <tr key={t.type + t.id}>
              <td>{t.date}</td>
              <td>
                <span className={"tag " + t.type}>
                  {t.type === "income" ? "Income" : "Expense"}
                </span>
              </td>
              <td>{t.name}</td>
              <td>{t.note}</td>
              <td className={t.type === "income" ? "green" : "redtext"}>
                {t.type === "income" ? "+" : "-"}{t.amount.toFixed(2)}
              </td>
              <td>
                <button className="small red" onClick={() => handleDelete(t)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {shown.length === 0 && <p>No transactions found.</p>}
    </div>
  );
}