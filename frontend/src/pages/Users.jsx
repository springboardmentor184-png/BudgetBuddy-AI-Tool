import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";

export default function Users() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user.role !== "admin") return;
    api
      .get("/auth/users/")
      .then((r) => setUsers(r.data.results || r.data))
      .catch(() => setError("Could not load users"));
  }, [user.role]);

  // only admins can open this page
  if (user.role !== "admin") return <Navigate to="/dashboard" />;

  return (
    <div>
      <h2>Users</h2>
      {error && <p className="err">{error}</p>}
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr style={{ textAlign: "left" }}>
            <th style={{ padding: "8px" }}>ID</th>
            <th style={{ padding: "8px" }}>Username</th>
            <th style={{ padding: "8px" }}>Email</th>
            <th style={{ padding: "8px" }}>Role</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} style={{ borderTop: "1px solid #ddd" }}>
              <td style={{ padding: "8px" }}>{u.id}</td>
              <td style={{ padding: "8px" }}>{u.username}</td>
              <td style={{ padding: "8px" }}>{u.email}</td>
              <td style={{ padding: "8px" }}>{u.role}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}