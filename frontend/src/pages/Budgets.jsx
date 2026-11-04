import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";

const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function Budgets() {
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());
  const [budgets, setBudgets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ category: "", limit: "" });
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");

  // get the budgets of the selected month
  const loadData = async () => {
    const res = await api.get("/budgets/?month=" + month + "&year=" + year);
    setBudgets(res.data);
  };

  // categories are needed only once
  useEffect(() => {
    api.get("/categories/").then((res) => setCategories(res.data));
  }, []);

  // reload whenever month or year changes
  useEffect(() => {
    loadData();
  }, [month, year]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    // empty category means overall budget
    const data = {
      category: form.category || null,
      limit: form.limit,
      month: month,
      year: year,
    };

    try {
      if (editId) {
        await api.put("/budgets/" + editId + "/", data);
      } else {
        await api.post("/budgets/", data);
      }
      setForm({ category: "", limit: "" });
      setEditId(null);
      loadData();
    } catch (err) {
      // show the message from the backend if there is one
      const msg = err.response && err.response.data;
      if (Array.isArray(msg)) {
        setError(msg[0]);
      } else {
        setError("Could not save. Please check the fields.");
      }
    }
  };

  const handleEdit = (b) => {
    setEditId(b.id);
    setForm({ category: b.category || "", limit: b.limit });
  };

  const handleDelete = async (id) => {
    if (window.confirm("Delete this budget?")) {
      await api.delete("/budgets/" + id + "/");
      loadData();
    }
  };

  return (
    <div className="box wide">
      <h2>My Budgets</h2>
      <Link to="/dashboard">Back to Dashboard</Link>

      <div className="row">
        <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {monthNames.map((name, index) => (
            <option key={index} value={index + 1}>{name}</option>
          ))}
        </select>
        <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} />
      </div>

      <form onSubmit={handleSubmit}>
        <select name="category" value={form.category} onChange={handleChange}>
          <option value="">Overall (all categories)</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <input name="limit" type="number" step="0.01" placeholder="Budget limit" value={form.limit} onChange={handleChange} required />
        {error && <p className="err">{error}</p>}
        <button type="submit">{editId ? "Update Budget" : "Add Budget"}</button>
      </form>

      {budgets.length === 0 && <p>No budgets for this month.</p>}

      {budgets.map((b) => (
        <div className="budget" key={b.id}>
          <div className="top">
            <b>{b.category_name}</b>
            <span>{b.spent.toFixed(2)} of {b.limit}</span>
          </div>

          <div className="bar">
            <div
              className={"fill " + b.status}
              style={{ width: Math.min(b.percent, 100) + "%" }}
            ></div>
          </div>

          <p className="percent">{b.percent}% used</p>
          {b.status === "warning" && <p className="err">You are close to your limit!</p>}
          {b.status === "over" && <p className="err">You have crossed your budget!</p>}

          <button className="small" onClick={() => handleEdit(b)}>Edit</button>
          <button className="small red" onClick={() => handleDelete(b.id)}>Delete</button>
        </div>
      ))}
    </div>
  );
}