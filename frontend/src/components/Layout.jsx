import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// top bar that is shown on every page after login
export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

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
        </div>

        <div className="user">
          <span>Hi, {user.username}</span>
          <button className="logout" onClick={handleLogout}>Logout</button>
        </div>
      </nav>

      <div className="page">
        <Outlet />
      </div>
    </div>
  );
}