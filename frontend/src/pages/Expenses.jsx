import { useState, useEffect } from "react";
import api from "../api/axios";

function Expenses() {
  const [expenses, setExpenses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");

  // expense form values
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState("");

  // new category form
  const [newCategory, setNewCategory] = useState("");
  const [catError, setCatError] = useState("");

  // get everything from the backend
  async function loadData() {
    const expRes = await api.get("/expenses/");
    const catRes = await api.get("/categories/");
    setExpenses(expRes.data);
    setCategories(catRes.data);
  }

  useEffect(() => {
    loadData();
  }, []);

  function clearForm() {
    setCategory("");
    setAmount("");
    setNote("");
    setDate("");
    setEditId(null);
  }

  // add new expense or update the old one
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const data = {
      category: category,
      amount: amount,
      note: note,
      date: date,
    };

    try {
      if (editId) {
        await api.put("/expenses/" + editId + "/", data);
      } else {
        await api.post("/expenses/", data);
      }
      clearForm();
      loadData();
    } catch (err) {
      setError("Could not save. Please check all the fields.");
    }
  }

  // put the old values back in the form
  function handleEdit(exp) {
    setEditId(exp.id);
    setCategory(exp.category || "");
    setAmount(exp.amount);
    setNote(exp.note);
    setDate(exp.date);
  }

  async function handleDelete(id) {
    if (window.confirm("Delete this expense?")) {
      await api.delete("/expenses/" + id + "/");
      loadData();
    }
  }

  // add my own category
  async function handleAddCategory(e) {
    e.preventDefault();
    setCatError("");

    try {
      await api.post("/categories/", { name: newCategory });
      setNewCategory("");
      loadData();
    } catch (err) {
      // show the message from the backend if it is there
      if (err.response && err.response.data && err.response.data.name) {
        setCatError(err.response.data.name[0]);
      } else {
        setCatError("Could not add category.");
      }
    }
  }

  async function handleDeleteCategory(id) {
    if (window.confirm("Delete this category? Its expenses will have no category.")) {
      await api.delete("/categories/" + id + "/");
      loadData();
    }
  }

  // categories made by this user (not the default ones)
  const myCategories = categories.filter(function (c) {
    return c.is_default === false;
  });

  return (
    <div className="box wide">
      <h2>My Expenses</h2>

      <form onSubmit={handleSubmit}>
        <select value={category} onChange={(e) => setCategory(e.target.value)} required>
          <option value="">Select category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>

        <input
          type="number"
          step="0.01"
          placeholder="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />

        <input
          placeholder="Note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />

        {error && <p className="err">{error}</p>}
        <button type="submit">{editId ? "Update Expense" : "Add Expense"}</button>
      </form>

      <h3>My Categories</h3>
      <form className="row" onSubmit={handleAddCategory}>
        <input
          placeholder="New category (for example Gym)"
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          required
        />
        <button type="submit" className="addcat">Add Category</button>
      </form>
      {catError && <p className="err">{catError}</p>}

      <div className="chips">
        {myCategories.length === 0 && (
          <p className="muted">You have not added any categories yet.</p>
        )}
        {myCategories.map((c) => (
          <span className="chip" key={c.id}>
            {c.name}
            <button className="x" onClick={() => handleDeleteCategory(c.id)}>×</button>
          </span>
        ))}
      </div>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Category</th>
            <th>Note</th>
            <th>Amount</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {expenses.map((exp) => (
            <tr key={exp.id}>
              <td>{exp.date}</td>
              <td>{exp.category_name || "No category"}</td>
              <td>{exp.note}</td>
              <td>{exp.amount}</td>
              <td>
                <button className="small" onClick={() => handleEdit(exp)}>Edit</button>
                <button className="small red" onClick={() => handleDelete(exp.id)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {expenses.length === 0 && <p>No expenses yet.</p>}
    </div>
  );
}

export default Expenses;