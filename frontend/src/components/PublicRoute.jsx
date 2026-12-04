import { Navigate } from 'react-router-dom'

function PublicRoute({ children }) {
  const token = localStorage.getItem('access')

  if (token) {
    return <Navigate to="/analytics" />
  }

  return children
}

export default PublicRoute