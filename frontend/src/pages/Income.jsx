import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";

// the same values we kept in the backend model
const sources = [
  { value: "pocket_money", label: "Pocket Money" },
  { value: "scholarship", label: "Scholarship" },
  { value: "freelance", label: "Freelance" },
  { value: "other", label: "Other" },
];

export default function Income() {
  const [incomes, setIncomes] = useState([]);
  const [form, setForm] = useState({ source: "", amount: "", note: "", date: "" });
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");

  const loadData = async () => {
    const res = await api.get("/incomes/");
    setIncomes(res.data);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  // add new income or update the old one
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      if (editId) {
        await api.put("/incomes/" + editId + "/", form);
      } else {
        await api.post("/incomes/", form);
      }
      setForm({ source: "", amount: "", note: "", date: "" });
      setEditId(null);
      loadData();
    } catch (err) {
      setError("Could not save. Please check all the fields.");
    }
  };

  const handleEdit = (inc) => {
    setEditId(inc.id);
    setForm({
      source: inc.source,
      amount: inc.amount,
      note: inc.note,
      date: inc.date,
    });
  };

  const handleDelete = async (id) => {
    if (window.confirm("Delete this income?")) {
      await api.delete("/incomes/" + id + "/");
      loadData();
    }
  };

  // show a nice name instead of pocket_money
  const sourceName = (value) => {
    const found = sources.find((s) => s.value === value);
    return found ? found.label : value;
  };

  return (
    <div className="box wide">
      <h2>My Income</h2>
      <Link to="/dashboard">Back to Dashboard</Link>

      <form onSubmit={handleSubmit}>
        <select name="source" value={form.source} onChange={handleChange} required>
          <option value="">Select source</option>
          {sources.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <input name="amount" type="number" step="0.01" placeholder="Amount" value={form.amount} onChange={handleChange} required />
        <input name="note" placeholder="Note (optional)" value={form.note} onChange={handleChange} />
        <input name="date" type="date" value={form.date} onChange={handleChange} required />
        {error && <p className="err">{error}</p>}
        <button type="submit">{editId ? "Update Income" : "Add Income"}</button>
      </form>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Source</th>
            <th>Note</th>
            <th>Amount</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {incomes.map((inc) => (
            <tr key={inc.id}>
              <td>{inc.date}</td>
              <td>{sourceName(inc.source)}</td>
              <td>{inc.note}</td>
              <td>{inc.amount}</td>
              <td>
                <button className="small" onClick={() => handleEdit(inc)}>Edit</button>
                <button className="small red" onClick={() => handleDelete(inc.id)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {incomes.length === 0 && <p>No income added yet.</p>}
    </div>
  );
}