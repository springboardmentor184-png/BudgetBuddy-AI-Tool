import { useState, useEffect } from "react";
import api from "../api/axios";

function Goals() {
  const [goals, setGoals] = useState([]);
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [deadline, setDeadline] = useState("");
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");

  // money typed in each goal's box, like { 1: "500" }
  const [amounts, setAmounts] = useState({});
  const [moneyError, setMoneyError] = useState("");

  async function loadData() {
    const res = await api.get("/goals/");
    setGoals(res.data);
  }

  useEffect(() => {
    loadData();
  }, []);

  function clearForm() {
    setTitle("");
    setTarget("");
    setDeadline("");
    setEditId(null);
  }

  // create a new goal or update the old one
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const data = {
      title: title,
      target_amount: target,
      deadline: deadline || null,
    };

    try {
      if (editId) {
        await api.put("/goals/" + editId + "/", data);
      } else {
        await api.post("/goals/", data);
      }
      clearForm();
      loadData();
    } catch (err) {
      setError("Could not save. Please check the fields.");
    }
  }

  function handleEdit(goal) {
    setEditId(goal.id);
    setTitle(goal.title);
    setTarget(goal.target_amount);
    setDeadline(goal.deadline || "");
  }

  async function handleDelete(id) {
    if (window.confirm("Delete this goal?")) {
      await api.delete("/goals/" + id + "/");
      loadData();
    }
  }

  // put money into a goal
  async function handleAddMoney(id) {
    setMoneyError("");
    const amount = amounts[id];

    if (!amount) {
      return;
    }

    try {
      await api.post("/goals/" + id + "/add_money/", { amount: amount });
      setAmounts({ ...amounts, [id]: "" });
      loadData();
    } catch (err) {
      setMoneyError("Enter a valid amount.");
    }
  }

  // how many days are left for the deadline
  function daysLeft(deadline) {
    if (!deadline) {
      return null;
    }
    const today = new Date();
    const last = new Date(deadline);
    const diff = last - today;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }

  return (
    <div className="box wide">
      <h2>My Savings Goals</h2>

      <form onSubmit={handleSubmit}>
        <input
          placeholder="Goal name (for example Japan Trip Fund)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <input
          type="number"
          step="0.01"
          placeholder="Target amount"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          required
        />
        <input
          type="date"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
        />
        {error && <p className="err">{error}</p>}
        <button type="submit">{editId ? "Update Goal" : "Add Goal"}</button>
      </form>

      {moneyError && <p className="err">{moneyError}</p>}
      {goals.length === 0 && <p>You have no savings goals yet.</p>}

      {goals.map((goal) => {
        const left = daysLeft(goal.deadline);

        return (
          <div className="goal" key={goal.id}>
            <div className="top">
              <b>{goal.title}</b>
              <span>{goal.saved_amount} of {goal.target_amount}</span>
            </div>

            <div className="bar">
              <div className="fill ok" style={{ width: goal.percent + "%" }}></div>
            </div>

            <p className="percent">
              {goal.percent}% saved
              {!goal.completed && " | " + goal.remaining.toFixed(2) + " left"}
              {left !== null && !goal.completed && left >= 0 && " | " + left + " days to go"}
              {left !== null && !goal.completed && left < 0 && " | deadline passed"}
            </p>

            {goal.completed && <p className="done-text">Goal completed! 🎉</p>}

            {!goal.completed && (
              <div className="row">
                <input
                  type="number"
                  step="0.01"
                  placeholder="Add money"
                  value={amounts[goal.id] || ""}
                  onChange={(e) => setAmounts({ ...amounts, [goal.id]: e.target.value })}
                />
                <button className="addcat" onClick={() => handleAddMoney(goal.id)}>Add</button>
              </div>
            )}

            <button className="small" onClick={() => handleEdit(goal)}>Edit</button>
            <button className="small red" onClick={() => handleDelete(goal.id)}>Delete</button>
          </div>
        );
      })}
    </div>
  );
}

export default Goals;