import { useEffect, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import api from '../services/api'
import ProgressBar from '../components/ProgressBar'

const sliceColors = [
  '#4f46e5', '#0ea5e9', '#10b981', '#f59e0b',
  '#ef4444', '#8b5cf6', '#14b8a6', '#ec4899',
]

function Dashboard() {
  const [user, setUser] = useState(null)
  const [summary, setSummary] = useState(null)
  const [categories, setCategories] = useState([])
  const [trend, setTrend] = useState([])
  const [error, setError] = useState('')

  const today = new Date()
  const monthNumber = today.getMonth() + 1
  const yearNumber = today.getFullYear()

  useEffect(() => {
    async function load() {
      try {
        const query = '?month=' + monthNumber + '&year=' + yearNumber

        const me = await api.get('/auth/me/')
        setUser(me.data)

        const summaryResponse = await api.get('/analytics/summary/' + query)
        setSummary(summaryResponse.data)

        const categoryResponse = await api.get('/analytics/categories/' + query)
        setCategories(categoryResponse.data.categories)

        const trendResponse = await api.get('/analytics/trend/' + query + '&months=6')
        setTrend(trendResponse.data)

        setError('')
      } catch (err) {
          setError('Could not load the analytics. Is the backend running?')
      }
    }
    load()
  }, [])

  let income = 0
  let expenses = 0
  let budgets = []
  if (summary) {
    income = summary.income_total
    expenses = summary.expense_total
    budgets = summary.budgets
  }

  let overall = null
  for (let i = 0; i < budgets.length; i++) {
    if (budgets[i].category_id === null) {
      overall = budgets[i]
    }
  }

  let hasTrendData = false
  for (let i = 0; i < trend.length; i++) {
    if (trend[i].income > 0 || trend[i].expenses > 0) {
      hasTrendData = true
    }
  }

  return (
    <div>
      <h1 className="page-title">Analytics</h1>

      {user && summary && (
        <p className="muted welcome">
          Welcome back, <b>{user.username}</b>. Showing totals for {summary.month_name} {summary.year}.
        </p>
      )}

      {error && <div className="error">{error}</div>}

      <div className="cards">
        <div className="card">
          <p className="card-label">Income this month</p>
          <p className="card-value">{'₹' + income.toFixed(2)}</p>
        </div>
        <div className="card">
          <p className="card-label">Expenses this month</p>
          <p className="card-value">{'₹' + expenses.toFixed(2)}</p>
        </div>
        <div className="card">
          <p className="card-label">Balance</p>
          <p className="card-value">{'₹' + (income - expenses).toFixed(2)}</p>
        </div>
        <div className="card">
          <p className="card-label">Overall budget used</p>
          <p className="card-value">
            {overall === null ? 'Not set' : overall.percent_used + '%'}
          </p>
        </div>
      </div>

      <div className="chart-row">
        <div className="section">
          <h3>Spending by category</h3>

          {categories.length === 0 && (
            <p className="muted">No expenses this month.</p>
          )}

          {categories.length > 0 && (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={categories} dataKey="amount" nameKey="name" outerRadius={65}>
                  {categories.map((c, index) => (
                    <Cell key={c.name} fill={sliceColors[index % sliceColors.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => '₹' + Number(value).toFixed(2)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="section">
          <h3>Income and expenses, last 6 months</h3>

          {!hasTrendData && (
            <p className="muted">No income or expenses in the last 6 months yet.</p>
          )}

          {hasTrendData && (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(value) => '₹' + Number(value).toFixed(2)} />
                <Legend />
                <Bar dataKey="income" name="Income" fill="#16a34a" />
                <Bar dataKey="expenses" name="Expenses" fill="#dc2626" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="section">
        <h3>Budgets this month</h3>

        {budgets.length === 0 && (
          <p className="muted">No budgets set for this month. Create one on the Budgets page.</p>
        )}

        {budgets.map((b) => (
          <div className="budget-item" key={b.id}>
            <div className="budget-top">
              <b>{b.category_name}</b>
              <span>{'₹' + b.spent.toFixed(2) + ' of ₹' + b.limit_amount.toFixed(2)}</span>
            </div>
            <ProgressBar percent={b.percent_used} status={b.status} />
          </div>
        ))}
      </div>
    </div>
  )
}

export default Dashboard