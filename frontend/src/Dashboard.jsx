import { useEffect, useState } from 'react'
import api, { formatApiError } from './api'
import {
  isFCMConfigured,
  listenForPushMessages,
  registerFCMDevice,
  unregisterFCMDevice,
} from './firebaseMessaging'

const dateNow = () => new Date().toLocaleDateString('en-CA')
const monthStart = () => `${dateNow().slice(0, 8)}01`
const cash = (value, currency) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: currency || 'INR',
  maximumFractionDigits: 2,
}).format(Number(value || 0))
const emptyGoal = () => ({ name: '', target_amount: '', current_amount: '0', target_date: null })
const emptyExpense = () => ({ category: 'Food', amount: '', spent_on: dateNow(), description: '' })
const emptyIncome = () => ({ source: 'Pocket money', amount: '', received_on: dateNow(), notes: '' })
const incomeSources = [
  'Pocket money',
  'Allowance',
  'Family support',
  'Scholarship',
  'Grant / bursary',
  'Part-time job',
  'Campus job',
  'Internship stipend',
  'Freelancing',
  'Tutoring',
  'Research assistantship',
  'Teaching assistantship',
  'Paid project',
  'Competition / prize',
  'Selling items',
  'Cashback / refund',
  'Other',
]
const emptyBudget = () => ({ name: 'Monthly budget', amount: '', start_date: monthStart(), end_date: dateNow() })
const recentExpenseRows = (summary) => (summary.recent_transactions || [])
  .filter((transaction) => transaction.type === 'expense')
  .map((transaction) => ({
    id: Number(transaction.id.replace('expense-', '')),
    category: transaction.label,
    spent_on: transaction.date,
    amount: transaction.amount,
  }))

export default function Dashboard({ onLogout }) {
  const [page, setPage] = useState('Overview')
  const [profile, setProfile] = useState({ currency: 'INR', display_name: '' })
  const [summary, setSummary] = useState({})
  const [expenses, setExpenses] = useState([])
  const [expensesLoaded, setExpensesLoaded] = useState(false)
  const [incomes, setIncomes] = useState([])
  const [incomesLoaded, setIncomesLoaded] = useState(false)
  const [budgets, setBudgets] = useState([])
  const [goals, setGoals] = useState([])
  const [notifications, setNotifications] = useState([])
  const [analytics, setAnalytics] = useState({ monthly_trends: [], category_breakdown: [] })
  const [notice, setNotice] = useState('')
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const [pushEnabled, setPushEnabled] = useState(() => Boolean(localStorage.getItem('bb_fcm_token')))
  const [pushBusy, setPushBusy] = useState(false)
  const [expense, setExpense] = useState(emptyExpense)
  const [income, setIncome] = useState(emptyIncome)
  const [budget, setBudget] = useState(emptyBudget)
  const [goal, setGoal] = useState(emptyGoal)
  const [contribution, setContribution] = useState({})
  const [analyticsPeriod, setAnalyticsPeriod] = useState({ start_date: '', end_date: '' })

  async function refreshNotifications() {
    try {
      const response = await api.get('/notifications/')
      setNotifications(response.data)
    } catch (error) {
      setNotice(formatApiError(error.response?.data, 'Could not load notifications.'))
    }
  }

  async function refresh() {
    const notificationsRequest = refreshNotifications()
    try {
      const requests = [
        api.get('/profiles/me/'),
        api.get('/dashboard/summary/'),
        api.get('/budgets/'),
        api.get('/goals/'),
        api.get('/analytics/overview/'),
      ]
      if (expensesLoaded) requests.push(api.get('/expenses/'))
      if (incomesLoaded) requests.push(api.get('/incomes/'))
      const responses = await Promise.all(requests)
      const [p, s, b, g, a] = responses
      setProfile(p.data)
      setSummary(s.data)
      let responseIndex = 5
      if (expensesLoaded) setExpenses(responses[responseIndex++].data)
      else setExpenses(recentExpenseRows(s.data))
      if (incomesLoaded) setIncomes(responses[responseIndex].data)
      setBudgets(b.data)
      setGoals(g.data)
      setAnalytics(a.data)
      await notificationsRequest
    } catch (error) {
      setNotice(formatApiError(
        error.response?.data,
        'Could not load your data. Please check the API and log in again.',
      ))
    }
  }

  async function openPage(name) {
    setPage(name)
    setNotice('')
    try {
      if (name === 'Expenses' && !expensesLoaded) {
        const response = await api.get('/expenses/')
        setExpenses(response.data)
        setExpensesLoaded(true)
      }
      if (name === 'Income' && !incomesLoaded) {
        const response = await api.get('/incomes/')
        setIncomes(response.data)
        setIncomesLoaded(true)
      }
      if (name === 'Notifications') refreshNotifications()
    } catch (error) {
      setNotice(formatApiError(error.response?.data, `Could not load ${name.toLowerCase()}.`))
    }
  }

  useEffect(() => { refresh() }, [])

  useEffect(() => {
    if (!pushEnabled) return undefined
    return listenForPushMessages((payload) => {
      setNotice(payload.title ? `${payload.title}${payload.body ? `: ${payload.body}` : ''}` : 'New financial notification received.')
      refreshNotifications()
    })
  }, [pushEnabled])

  async function togglePushNotifications() {
    setPushBusy(true)
    try {
      if (pushEnabled) {
        await unregisterFCMDevice()
        setPushEnabled(false)
        setNotice('Browser push notifications disabled on this device.')
      } else {
        await registerFCMDevice()
        setPushEnabled(true)
        setNotice('Browser push notifications enabled.')
      }
    } catch (error) {
      setNotice(error.message || 'Could not update browser notification settings.')
    } finally {
      setPushBusy(false)
    }
  }

  async function save(path, data, reset, successMessage) {
    const { id, ...payload } = data
    try {
      if (id) await api.patch(`${path}${id}/`, payload)
      else await api.post(path, payload)
      reset()
      await refresh()
      setNotice(successMessage || (id ? 'Changes saved.' : 'Saved.'))
    } catch (error) {
      setNotice(formatApiError(error.response?.data, 'Could not save this record.'))
    }
  }

  async function remove(path, id) {
    if (!window.confirm('Delete this record?')) return
    try {
      await api.delete(`${path}${id}/`)
      await refresh()
      setNotice('Record deleted.')
    } catch (error) {
      setNotice(formatApiError(error.response?.data, 'Could not delete this record.'))
    }
  }

  async function saveProfile(event) {
    event.preventDefault()
    try {
      await api.patch('/profiles/me/', profile)
      await refresh()
      setNotice('Profile updated.')
    } catch (error) {
      setNotice(formatApiError(error.response?.data, 'Could not update profile.'))
    }
  }

  async function addContribution(goalId) {
    const amount = contribution[goalId]
    if (!amount) return
    try {
      await api.post(`/goals/${goalId}/contribute/`, { amount })
      setContribution((current) => ({ ...current, [goalId]: '' }))
      await refresh()
      setNotice('Savings contribution added.')
    } catch (error) {
      setNotice(formatApiError(error.response?.data, 'Could not add this contribution.'))
    }
  }

  async function markNotificationRead(notificationId) {
    try {
      const response = await api.post(`/notifications/${notificationId}/mark_read/`)
      setNotifications((current) => current.map((item) => (
        item.id === notificationId ? response.data : item
      )))
    } catch (error) {
      setNotice(formatApiError(error.response?.data, 'Could not update this notification.'))
    }
  }

  async function markAllNotificationsRead() {
    try {
      await api.post('/notifications/mark_all_read/')
      setNotifications((current) => current.map((item) => ({ ...item, is_read: true })))
      setNotice('All notifications marked as read.')
    } catch (error) {
      setNotice(formatApiError(error.response?.data, 'Could not update notifications.'))
    }
  }

  async function loadAnalytics(event) {
    if (event) event.preventDefault()
    const params = new URLSearchParams()
    if (analyticsPeriod.start_date) params.set('start_date', analyticsPeriod.start_date)
    if (analyticsPeriod.end_date) params.set('end_date', analyticsPeriod.end_date)
    try {
      const response = await api.get(`/analytics/overview/?${params.toString()}`)
      setAnalytics(response.data)
      setNotice('')
    } catch (error) {
      setNotice(formatApiError(error.response?.data, 'Could not load analytics.'))
    }
  }

  async function downloadPdf() {
    setDownloadingPdf(true)
    try {
      const params = Object.fromEntries(
        Object.entries(analyticsPeriod).filter(([, value]) => value),
      )
      const response = await api.get('/analytics/report.pdf', {
        params,
        responseType: 'blob',
      })
      const start = params.start_date || analytics.period.start_date
      const end = params.end_date || analytics.period.end_date
      const filename = `budgetbuddy-report-${start}-${end}.pdf`
      const url = URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setNotice('PDF report downloaded.')
    } catch (error) {
      const data = error.response?.data instanceof Blob
        ? await error.response.data.text()
        : error.response?.data
      setNotice(formatApiError(data, 'Could not download the PDF report.'))
    } finally {
      setDownloadingPdf(false)
    }
  }

  const currency = profile.currency || 'INR'
  const unreadCount = notifications.filter((item) => !item.is_read).length
  const pages = ['Overview', 'Expenses', 'Income', 'Budgets', 'Goals', 'Notifications', 'Profile']

  return <main className="dashboard">
    <header className="dash-header">
      <div className="dash-brand"><span className="brand-mark">B</span><span>BudgetBuddy<small>STUDENT FINANCE</small></span></div>
      <div className="dash-user">Hi, {profile.display_name || 'there'} <button className="secondary small" onClick={onLogout}>Log out</button></div>
    </header>
    <div className="dash-body">
      <div className="dash-title">
        <div><p className="eyebrow">YOUR MONEY, MORE INTENTIONAL</p><h1>{page === 'Overview' ? 'Your money at a glance' : page}</h1><p className="muted">Keep your day-to-day money organized in one place.</p></div>
        <span className="date-chip">{new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span>
      </div>
      <nav className="tabs" aria-label="Finance sections">{pages.map((name) => <button key={name} className={page === name ? 'tab active' : 'tab'} onClick={() => openPage(name)}>{name}{name === 'Notifications' && unreadCount > 0 ? ` (${unreadCount})` : ''}</button>)}</nav>
      {notice && <p className="message" role="status">{notice}</p>}

      {page === 'Overview' && <>
        <section className="stat-grid">
          <Stat title="Income recorded" value={analytics.income} currency={currency}/>
          <Stat title="Expenses recorded" value={analytics.expenses} currency={currency}/>
          <Stat title="Net for period" value={analytics.net} currency={currency}/>
          <article className="stat-card"><span>Active budgets</span><strong>{summary.active_budgets || 0}</strong><small>Active today · {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}</small></article>
        </section>
        <article className="panel analytics-filter"><div><h2>Overview report</h2><p>Choose a date range to update your charts or download a PDF report.</p></div><form onSubmit={loadAnalytics} className="inline-form">
          <label>From<input type="date" value={analyticsPeriod.start_date} onChange={(event) => setAnalyticsPeriod({ ...analyticsPeriod, start_date: event.target.value })}/></label>
          <label>Through<input type="date" value={analyticsPeriod.end_date} onChange={(event) => setAnalyticsPeriod({ ...analyticsPeriod, end_date: event.target.value })}/></label>
          <button className="primary">Update</button>
          <button type="button" className="secondary pdf-button" onClick={downloadPdf} disabled={downloadingPdf}>
            {downloadingPdf ? 'Preparing PDF…' : 'Download PDF'}
          </button>
        </form></article>
        <section className="panel chart-panel"><div className="section-heading"><div><h2>Income and spending</h2><p>Monthly comparison</p></div></div><TrendChart rows={analytics.monthly_trends} currency={currency}/></section>
        <article className="panel chart-panel"><h2>Spending by category</h2><p>Share of total spending for the selected period.</p><CategoryChart rows={analytics.category_breakdown} currency={currency}/></article>
        <section className="dash-grid">
          <article className="panel"><div className="section-heading"><div><h2>Recent expenses</h2><p>Latest spending activity</p></div><button className="link" onClick={() => openPage('Expenses')}>See all</button></div><Records rows={expenses.slice(0, 5)} type="expense" currency={currency} onDelete={(id) => remove('/expenses/', id)} onEdit={(row) => { setExpense(row); openPage('Expenses') }}/></article>
          <article className="panel"><div className="section-heading"><div><h2>Savings goals</h2><p>Track progress toward your goals</p></div><button className="link" onClick={() => openPage('Goals')}>Manage</button></div><GoalRows rows={goals.slice(0, 3)} currency={currency}/></article>
        </section>
        <section className="dash-grid">
          <article className="panel"><div className="section-heading"><div><h2>Budgets</h2><p>Spending plan progress and alerts</p></div><button className="link" onClick={() => openPage('Budgets')}>Manage</button></div><BudgetRows rows={budgets.slice(0, 4)} currency={currency} onDelete={(id) => remove('/budgets/', id)} onEdit={(row) => { setBudget(row); openPage('Budgets') }}/></article>
          <article className="panel"><div className="section-heading"><div><h2>Notifications</h2><p>Budget and savings activity</p></div><button className="link" onClick={() => openPage('Notifications')}>See all</button></div><NotificationRows rows={notifications.slice(0, 4)} onMarkRead={markNotificationRead}/></article>
        </section>
      </>}

      {page === 'Expenses' && <section className="dash-grid">
        <article className="panel form-panel"><h2>{expense.id ? 'Edit expense' : 'Add an expense'}</h2><p>Record a purchase and choose a category.</p><form onSubmit={(event) => { event.preventDefault(); save('/expenses/', expense, () => setExpense(emptyExpense()), 'Expense saved.') }}>
          <label>Category<select value={expense.category} onChange={(event) => setExpense({ ...expense, category: event.target.value })}>{['Food', 'Travel', 'Shopping', 'Education', 'Entertainment', 'Miscellaneous'].map((category) => <option key={category}>{category}</option>)}</select></label>
          <label>Amount<input type="number" min="0.01" step="0.01" required value={expense.amount} onChange={(event) => setExpense({ ...expense, amount: event.target.value })}/></label>
          <label>Date<input type="date" required value={expense.spent_on} onChange={(event) => setExpense({ ...expense, spent_on: event.target.value })}/></label>
          <label>Description<input value={expense.description} onChange={(event) => setExpense({ ...expense, description: event.target.value })}/></label>
          <button className="primary">{expense.id ? 'Save changes' : 'Add expense'}</button>
          {expense.id && <button type="button" className="secondary" onClick={() => setExpense(emptyExpense())}>Cancel edit</button>}
        </form></article>
        <article className="panel"><h2>Expense history</h2><p>{expenses.length} records</p><Records rows={expenses} type="expense" currency={currency} onDelete={(id) => remove('/expenses/', id)} onEdit={(row) => setExpense(row)}/></article>
      </section>}

      {page === 'Income' && <section className="dash-grid">
        <article className="panel form-panel"><h2>{income.id ? 'Edit income' : 'Add income'}</h2><p>Track pocket money, scholarships, and other income.</p><form onSubmit={(event) => { event.preventDefault(); save('/incomes/', income, () => setIncome(emptyIncome()), 'Income saved.') }}>
          <label>Source<select required value={income.source} onChange={(event) => setIncome({ ...income, source: event.target.value })}>
            {income.source && !incomeSources.includes(income.source) && <option value={income.source}>{income.source}</option>}
            {incomeSources.map((source) => <option key={source} value={source}>{source}</option>)}
          </select></label>
          <label>Amount<input type="number" min="0.01" step="0.01" required value={income.amount} onChange={(event) => setIncome({ ...income, amount: event.target.value })}/></label>
          <label>Date received<input type="date" required value={income.received_on} onChange={(event) => setIncome({ ...income, received_on: event.target.value })}/></label>
          <label>Notes<input value={income.notes} onChange={(event) => setIncome({ ...income, notes: event.target.value })}/></label>
          <button className="primary">{income.id ? 'Save changes' : 'Add income'}</button>
          {income.id && <button type="button" className="secondary" onClick={() => setIncome(emptyIncome())}>Cancel edit</button>}
        </form></article>
        <article className="panel"><h2>Income history</h2><p>{incomes.length} records</p><Records rows={incomes} type="income" currency={currency} onDelete={(id) => remove('/incomes/', id)} onEdit={(row) => setIncome(row)}/></article>
      </section>}

      {page === 'Budgets' && <section className="dash-grid">
        <article className="panel form-panel"><h2>{budget.id ? 'Edit budget' : 'Create a budget'}</h2><p>Set a spending limit for a date range. Alerts appear at 80% and 100% utilization.</p><form onSubmit={(event) => { event.preventDefault(); save('/budgets/', budget, () => setBudget(emptyBudget()), 'Budget saved.') }}>
          <label>Budget name<input required value={budget.name} onChange={(event) => setBudget({ ...budget, name: event.target.value })}/></label>
          <label>Amount<input type="number" min="0.01" step="0.01" required value={budget.amount} onChange={(event) => setBudget({ ...budget, amount: event.target.value })}/></label>
          <label>Start date<input type="date" required value={budget.start_date} onChange={(event) => setBudget({ ...budget, start_date: event.target.value })}/></label>
          <label>End date<input type="date" required value={budget.end_date} onChange={(event) => setBudget({ ...budget, end_date: event.target.value })}/></label>
          <button className="primary">{budget.id ? 'Save changes' : 'Create budget'}</button>
          {budget.id && <button type="button" className="secondary" onClick={() => setBudget(emptyBudget())}>Cancel edit</button>}
        </form></article>
        <article className="panel"><h2>Your budgets</h2><p>Expenses are tallied over each budget date range.</p><BudgetRows rows={budgets} currency={currency} onDelete={(id) => remove('/budgets/', id)} onEdit={(row) => setBudget(row)}/></article>
      </section>}

      {page === 'Goals' && <section className="dash-grid">
        <article className="panel form-panel"><h2>{goal.id ? 'Edit savings goal' : 'Create a savings goal'}</h2><p>Track contributions toward something you want to save for.</p><form onSubmit={(event) => { event.preventDefault(); save('/goals/', goal, () => setGoal(emptyGoal()), 'Savings goal saved.') }}>
          <label>Goal name<input required maxLength="100" value={goal.name} onChange={(event) => setGoal({ ...goal, name: event.target.value })}/></label>
          <label>Target amount<input type="number" min="0.01" step="0.01" required value={goal.target_amount} onChange={(event) => setGoal({ ...goal, target_amount: event.target.value })}/></label>
          <label>Already saved<input type="number" min="0" step="0.01" required value={goal.current_amount} onChange={(event) => setGoal({ ...goal, current_amount: event.target.value })}/></label>
          <label>Target date<input type="date" value={goal.target_date || ''} onChange={(event) => setGoal({ ...goal, target_date: event.target.value || null })}/></label>
          <button className="primary">{goal.id ? 'Save changes' : 'Create goal'}</button>
          {goal.id && <button type="button" className="secondary" onClick={() => setGoal(emptyGoal())}>Cancel edit</button>}
        </form></article>
        <article className="panel"><h2>Your savings goals</h2><p>{goals.length} goals</p><GoalRows rows={goals} currency={currency} onEdit={setGoal} onDelete={(id) => remove('/goals/', id)} contribution={contribution} onContributionChange={(id, value) => setContribution((current) => ({ ...current, [id]: value }))} onContribute={addContribution}/></article>
      </section>}

      {page === 'Notifications' && <article className="panel notifications-panel">
        <div className="section-heading"><div><h2>Notifications</h2><p>Budget threshold and savings goal updates.</p></div>{unreadCount > 0 && <button className="secondary small" onClick={markAllNotificationsRead}>Mark all read</button>}</div>
        <NotificationRows rows={notifications} onMarkRead={markNotificationRead} onDelete={(id) => remove('/notifications/', id)}/>
      </article>}

      {page === 'Profile' && <>
        <section className="panel profile-panel"><h2>Profile & preferences</h2><p>Set your display name, currency, and optional monthly allowance.</p><form onSubmit={saveProfile}>
          <label>Display name<input value={profile.display_name || ''} onChange={(event) => setProfile({ ...profile, display_name: event.target.value })}/></label>
          <label>Currency code<input maxLength="3" minLength="3" value={profile.currency || 'INR'} onChange={(event) => setProfile({ ...profile, currency: event.target.value.toUpperCase() })}/></label>
          <label>Monthly allowance<input type="number" min="0" step="0.01" value={profile.allowance_amount || ''} onChange={(event) => setProfile({ ...profile, allowance_amount: event.target.value || null })}/></label>
          <button className="primary">Save profile</button>
        </form></section>
        <section className="panel profile-panel"><h2>Browser notifications</h2>
          {isFCMConfigured()
            ? <><p>Receive financial alerts in this browser when it is open or in the background.</p><button type="button" className="secondary" onClick={togglePushNotifications} disabled={pushBusy}>{pushBusy ? 'Updating…' : pushEnabled ? 'Disable browser alerts' : 'Enable browser alerts'}</button></>
            : <p>Browser alerts are not configured. Add the Firebase web settings and VAPID key to the frontend environment to enable them.</p>}
        </section>
      </>}
      <footer>BudgetBuddy · Your financial records are private to your account</footer>
    </div>
  </main>
}

function Stat({ title, value, currency }) {
  return <article className="stat-card"><span>{title}</span><strong>{cash(value, currency)}</strong><small>Selected period</small></article>
}

function Records({ rows, type, currency, onDelete, onEdit }) {
  if (!rows.length) return <p className="empty">No {type === 'expense' ? 'expenses' : 'income'} yet.</p>
  return <div className="record-list">{rows.map((row) => <div className="record" key={row.id}>
    <span className="record-icon">{type === 'expense' ? '−' : '+'}</span>
    <div className="record-main"><strong>{type === 'expense' ? row.category : row.source}</strong><small>{type === 'expense' ? row.spent_on : row.received_on}{(row.description || row.notes) ? ` · ${row.description || row.notes}` : ''}</small></div>
    <strong className="record-amount">{cash(row.amount, currency)}</strong>
    {onEdit && <button className="edit" aria-label={`Edit ${type}`} onClick={() => onEdit(row)}>Edit</button>}
    <button className="delete" aria-label={`Delete ${type}`} onClick={() => onDelete(row.id)}>×</button>
  </div>)}</div>
}

function BudgetRows({ rows, currency, onDelete, onEdit }) {
  if (!rows.length) return <p className="empty">No budgets yet. Create one to track your spending.</p>
  return <div className="budget-list">{rows.map((row) => <div className="budget-item" key={row.id}>
    <div className="section-heading"><div><strong>{row.name}</strong><small>{row.start_date} — {row.end_date}</small></div><span>
      {onEdit && <button className="edit" onClick={() => onEdit(row)}>Edit</button>}
      {onDelete && <button className="delete" aria-label="Delete budget" onClick={() => onDelete(row.id)}>×</button>}
    </span></div>
    <div className="budget-bar"><span style={{ width: `${Math.min(Number(row.utilization_percent), 100)}%` }}/></div>
    <div className="budget-meta"><span>{cash(row.spent, currency)} spent · {Number(row.utilization_percent)}%</span><strong>{cash(row.remaining, currency)} left of {cash(row.amount, currency)}</strong></div>
  </div>)}</div>
}

function GoalRows({ rows, currency, onEdit, onDelete, contribution = {}, onContributionChange, onContribute }) {
  if (!rows.length) return <p className="empty">No savings goals yet. Create one to start tracking progress.</p>
  return <div className="goal-list">{rows.map((row) => <div className="goal-item" key={row.id}>
    <div className="section-heading"><div><strong>{row.name}</strong><small>{row.target_date ? `Target date: ${row.target_date}` : 'No target date'}</small></div><span>
      {onEdit && <button className="edit" onClick={() => onEdit(row)}>Edit</button>}
      {onDelete && <button className="delete" aria-label="Delete savings goal" onClick={() => onDelete(row.id)}>×</button>}
    </span></div>
    <div className="budget-bar"><span style={{ width: `${Math.min(Number(row.progress_percent), 100)}%` }}/></div>
    <div className="budget-meta"><span>{cash(row.current_amount, currency)} saved · {Number(row.progress_percent)}%</span><strong>{cash(row.remaining_amount, currency)} remaining of {cash(row.target_amount, currency)}</strong></div>
    {onContribute && Number(row.remaining_amount) > 0 && <form className="contribution-form" onSubmit={(event) => { event.preventDefault(); onContribute(row.id) }}>
      <label htmlFor={`goal-contribution-${row.id}`}>Add contribution</label><input id={`goal-contribution-${row.id}`} type="number" min="0.01" max={row.remaining_amount} step="0.01" required value={contribution[row.id] || ''} onChange={(event) => onContributionChange(row.id, event.target.value)}/>
      <button className="secondary small">Add</button>
    </form>}
  </div>)}</div>
}

function NotificationRows({ rows, onMarkRead, onDelete }) {
  if (!rows.length) return <p className="empty">No notifications yet. Budget alerts appear at 80% and 100% usage, and savings alerts appear when you reach a goal.</p>
  return <div className="notification-list">{rows.map((row) => <div className={row.is_read ? 'notification read' : 'notification'} key={row.id}>
    <div><strong>{row.title}</strong><p>{row.message}</p><small>{new Date(row.created_at).toLocaleString()}</small></div>
    <span>{!row.is_read && onMarkRead && <button className="edit" onClick={() => onMarkRead(row.id)}>Mark read</button>}{onDelete && <button className="delete" aria-label="Delete notification" onClick={() => onDelete(row.id)}>×</button>}</span>
  </div>)}</div>
}

function TrendChart({ rows, currency }) {
  if (!rows?.length) return <p className="empty">No income or spending data in this period yet.</p>
  const maxValue = Math.max(...rows.flatMap((row) => [Number(row.income), Number(row.expenses)]), 1)
  return <div className="trend-chart" role="img" aria-label="Monthly income and expense comparison">
    {rows.map((row) => <div className="trend-month" key={row.month}>
      <div className="trend-bars">
        <span className="trend-bar income-bar" style={{ height: `${Math.max(Number(row.income) / maxValue * 100, row.income ? 2 : 0)}%` }} title={`Income ${cash(row.income, currency)}`}/>
        <span className="trend-bar expense-bar" style={{ height: `${Math.max(Number(row.expenses) / maxValue * 100, row.expenses ? 2 : 0)}%` }} title={`Expenses ${cash(row.expenses, currency)}`}/>
      </div><small>{row.month}</small>
    </div>)}
    <div className="chart-legend"><span><i className="income-key"/>Income</span><span><i className="expense-key"/>Expenses</span></div>
  </div>
}

function CategoryChart({ rows, currency }) {
  if (!rows?.length) return <p className="empty">No categorized spending in this period yet.</p>
  return <div className="category-chart">{rows.map((row) => <div className="category-row" key={row.category}>
    <div className="section-heading"><strong>{row.category}</strong><span>{cash(row.amount, currency)} · {Number(row.share_percent)}%</span></div>
    <div className="budget-bar"><span style={{ width: `${Math.min(Number(row.share_percent), 100)}%` }}/></div>
  </div>)}</div>
}
