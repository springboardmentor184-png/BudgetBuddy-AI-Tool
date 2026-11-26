import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import NotificationBell from "./NotificationBell";

const ROLE_LABELS = {
  student: "Student",
  premium: "Premium",
  admin: "Admin",
};

// top bar that is shown on every page after login
function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <div>
      <nav className="navbar">
        <h2 className="logo">💰 BudgetBuddy</h2>

        <div className="links">
          <NavLink to="/dashboard">Dashboard</NavLink>
          <NavLink to="/transactions">Transactions</NavLink>
          <NavLink to="/expenses">Expenses</NavLink>
          <NavLink to="/income">Income</NavLink>
          <NavLink to="/budgets">Budgets</NavLink>
          <NavLink to="/goals">Goals</NavLink>
          <NavLink to="/analytics">Analytics</NavLink>
          <NavLink to="/reports">Reports</NavLink>
          {user.role === "admin" && <NavLink to="/users">Users</NavLink>}
        </div>

        <div className="user">
          <NotificationBell />
          <span>Hi, {user.username}</span>
          <span
            style={{
              background: "rgba(255,255,255,0.2)",
              borderRadius: "10px",
              padding: "2px 8px",
              fontSize: "12px",
            }}
          >
            {ROLE_LABELS[user.role] || "Student"}
          </span>
          <button className="logout" onClick={handleLogout}>Logout</button>
        </div>
      </nav>

      <div className="page">
        <Outlet />
      </div>
    </div>
  );
}
export default Layout;