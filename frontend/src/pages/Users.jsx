import { useEffect, useState } from 'react'
import api from '../services/api'

function Users() {
  const [users, setUsers] = useState([])
  const [stats, setStats] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function loadUsers() {
    try {
      const response = await api.get('/auth/users/')
      setUsers(response.data)
    } catch (err) {
      setError('Could not load the users.')
    }
  }

  async function loadStats() {
    try {
      const response = await api.get('/auth/users/stats/')
      setStats(response.data)
    } catch (err) {
      setStats(null)
    }
  }

  useEffect(() => {
    loadUsers()
    loadStats()
  }, [])

  async function changeRole(userId, newRole) {
    setMessage('')
    setError('')

    try {
      await api.put('/auth/users/' + userId + '/role/', { role: newRole })
      setMessage('Role updated. The user has been notified.')
      loadUsers()
      loadStats()
    } catch (err) {
      if (err.response && err.response.data.error) {
        setError(err.response.data.error)
      } else {
        setError('Could not change the role.')
      }
    }
  }

  return (
    <div>
      <h1 className="page-title">Users</h1>

      {stats && (
        <div className="cards">
          <div className="card">
            <p className="card-label">Total users</p>
            <p className="card-value">{stats.total}</p>
          </div>
          <div className="card">
            <p className="card-label">Students</p>
            <p className="card-value">{stats.students}</p>
          </div>
          <div className="card">
            <p className="card-label">Premium</p>
            <p className="card-value">{stats.premium}</p>
          </div>
          <div className="card">
            <p className="card-label">Admins</p>
            <p className="card-value">{stats.admins}</p>
          </div>
          <div className="card">
            <p className="card-label">New this week</p>
            <p className="card-value">{stats.new_this_week}</p>
          </div>
        </div>
      )}

      {message && <div className="success">{message}</div>}
      {error && <div className="error">{error}</div>}

      <div className="section">
        <h3>All users</h3>
        <p className="muted">
          Students become premium by paying on the Reports page. Use the dropdown only for special cases.
        </p>

        <div className="table-wrap">
          <table className="user-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Email</th>
                <th>Joined</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.username}</td>
                  <td>{u.email}</td>
                  <td>{new Date(u.date_joined).toLocaleDateString()}</td>
                  <td>
                    <select
                      value={u.role}
                      onChange={(e) => changeRole(u.id, e.target.value)}
                    >
                      <option value="student">Student</option>
                      <option value="premium">Premium</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default Users