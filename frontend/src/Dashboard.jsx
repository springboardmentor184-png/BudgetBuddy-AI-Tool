import { useEffect, useState } from 'react'
import api from './api'
import { isFCMConfigured, listenForPushMessages, registerFCMDevice, unregisterFCMDevice } from './firebaseMessaging'
import './savings-goals.css'

const dateNow = () => new Date().toLocaleDateString('en-CA')
const cash = (value, currency) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: currency || 'INR' }).format(Number(value || 0))
const incomeSources = ['Pocket money', 'Part-time job', 'Scholarship', 'Internship', 'Freelance work', 'Stipend', 'Tutoring', 'Family allowance', 'Selling items', 'Other']

export default function Dashboard({ onLogout }) {
  const [page, setPage] = useState('Overview')
  const [profile, setProfile] = useState({ username: '', currency: 'INR' })
  const [summary, setSummary] = useState({})
  const [expenses, setExpenses] = useState([])
  const [incomes, setIncomes] = useState([])
  const [budgets, setBudgets] = useState([])
  const [goals, setGoals] = useState([])
  const [notifications, setNotifications] = useState([])
  const [pushEnabled, setPushEnabled] = useState(Boolean(localStorage.getItem('bb_fcm_token')))
  const [analytics, setAnalytics] = useState({ months: [], category_spending: [], budget_utilization: [], savings_goals: [] })
  const [notice, setNotice] = useState('')
  const [expenseFilters, setExpenseFilters] = useState({ date_from: '', date_to: '', category: '', min_amount: '', max_amount: '' })
  const [reportDates, setReportDates] = useState({ date_from: dateNow().slice(0, 8) + '01', date_to: dateNow() })
  const [expense, setExpense] = useState({ category: 'Food', amount: '', spent_on: dateNow(), description: '' })
  const [income, setIncome] = useState({ source: 'Pocket money', amount: '', received_on: dateNow(), notes: '' })
  const [budget, setBudget] = useState({ name: 'Monthly budget', category: '', amount: '', start_date: dateNow().slice(0, 8) + '01', end_date: dateNow() })
  const [goal, setGoal] = useState({ name: 'Emergency fund', target_amount: '', current_amount: '0', target_date: '' })
  const [contributionGoal, setContributionGoal] = useState(null)
  const [contributionAmount, setContributionAmount] = useState('')
  const [contributionError, setContributionError] = useState('')
  const [addingContribution, setAddingContribution] = useState(false)

  async function refresh() {
    try {
      const [p, s, e, i, b, g, n, a] = await Promise.all([api.get('/profiles/me/'), api.get('/dashboard/summary/'), api.get('/expenses/'), api.get('/incomes/'), api.get('/budgets/'), api.get('/goals/'), api.get('/notifications/'), api.get('/analytics/')])
      setProfile(p.data); setSummary(s.data); setExpenses(e.data); setIncomes(i.data); setBudgets(b.data); setGoals(g.data); setNotifications(n.data); setAnalytics(a.data)
    } catch (error) { setNotice(error.response?.data?.detail || 'Could not load your data. Please log in again.') }
  }
  useEffect(() => {
    refresh()
    return listenForPushMessages(({ title, body }) => {
      if (title && Notification.permission === 'granted') {
        new Notification(title, { body: body || '' })
      }
      refresh()
    })
  }, [])
  async function save(path, data, reset) {
    const { id, ...payload } = data
    try { if (id) await api.patch(`${path}${id}/`, payload); else await api.post(path, payload); reset(); await refresh(); setNotice(id ? 'Changes saved.' : 'Saved.') }
    catch (error) { setNotice(JSON.stringify(error.response?.data || 'Could not save this record.')) }
  }
  async function remove(path, id) {
    if (!window.confirm('Delete this record?')) return
    try { await api.delete(`${path}${id}/`); await refresh(); setNotice('Record deleted.') } catch { setNotice('Could not delete this record.') }
  }
  async function saveProfile(event) {
    event.preventDefault()
    try { await api.patch('/profiles/me/', profile); await refresh(); setNotice('Profile updated.') }
    catch (error) { setNotice(JSON.stringify(error.response?.data || 'Could not update profile.')) }
  }
  function openGoalContribution(row) {
    setContributionGoal(row)
    setContributionAmount('')
    setContributionError('')
  }
  function closeGoalContribution() {
    setContributionGoal(null)
    setContributionAmount('')
    setContributionError('')
  }
  function applyContributionPercent(percent) {
    if (!contributionGoal) return
    const remaining = Number(contributionGoal.remaining)
    const amount = Math.max(0.01, Math.floor(remaining * percent) / 100)
    setContributionAmount(amount.toFixed(2))
  }
  async function addMoneyToGoal(event) {
    event.preventDefault()
    if (!contributionGoal || addingContribution) return
    const amount = contributionAmount
    setAddingContribution(true)
    setContributionError('')
    try {
      await api.post(`/goals/${contributionGoal.id}/add-money/`, { amount })
      closeGoalContribution()
      await refresh()
      setNotice(`Added ${cash(amount, currency)} to your savings goal.`)
    } catch (error) {
      const amountError = error.response?.data?.amount
      setContributionError((Array.isArray(amountError) ? amountError[0] : amountError) || 'Could not add money to this goal.')
    } finally {
      setAddingContribution(false)
    }
  }
  useEffect(() => {
    if (!contributionGoal) return undefined

    function closeOnEscape(event) {
      if (event.key === 'Escape') closeGoalContribution()
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [contributionGoal])
  async function markNotificationRead(id) {
    try { await api.patch(`/notifications/${id}/read/`); await refresh() }
    catch (error) { setNotice(JSON.stringify(error.response?.data || 'Could not update notification.')) }
  }
  async function markAllNotificationsRead() {
    try { await api.post('/notifications/read-all/'); await refresh(); setNotice('All notifications marked as read.') }
    catch (error) { setNotice(JSON.stringify(error.response?.data || 'Could not update notifications.')) }
  }
  async function enablePushNotifications() {
    try {
      await registerFCMDevice()
      setPushEnabled(true)
      setNotice('Browser notifications enabled.')
    } catch (error) {
      setNotice(error.message || 'Could not enable browser notifications.')
    }
  }
  async function disablePushNotifications() {
    try {
      await unregisterFCMDevice()
      setPushEnabled(false)
      setNotice('Browser notifications disabled.')
    } catch (error) {
      setNotice(error.response?.data?.detail || 'Could not disable browser notifications.')
    }
  }
  async function filterExpenses(event) {
    event.preventDefault()
    try {
      const response = await api.get('/expenses/', { params: Object.fromEntries(Object.entries(expenseFilters).filter(([, value]) => value !== '')) })
      setExpenses(response.data)
      setNotice(`${response.data.length} matching expenses.`)
    } catch (error) { setNotice(JSON.stringify(error.response?.data || 'Could not filter expenses.')) }
  }
  async function downloadReport(format) {
    try {
      const response = await api.get('/reports/export/', { params: { ...reportDates, export_format: format }, responseType: 'blob' })
      const url = URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `budgetbuddy-report.${format}`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      const responseData = error.response?.data
      if (responseData instanceof Blob) {
        const message = await responseData.text()
        try {
          const details = JSON.parse(message)
          setNotice(Object.values(details).flat().join(' '))
        } catch { setNotice(message || 'Could not generate the report.') }
      } else setNotice(error.response?.data?.date_range || 'Could not generate the report.')
    }
  }
  const currency = profile.currency || 'INR'
  const isCustomIncomeSource = income.source !== 'Other' && !incomeSources.includes(income.source)
  const isOtherIncomeSource = income.source === 'Other' || isCustomIncomeSource || income.source === ''
  const monthlyMaximum = Math.max(
    1,
    ...analytics.months.flatMap((month) => [
      Number(month.income),
      Number(month.expenses),
    ]),
  )
  const pages = ['Overview', 'Expenses', 'Income', 'Budgets', 'Goals', 'Notifications', 'Profile']

  return <main className="dashboard">
    <header className="dash-header"><div className="dash-brand"><span className="brand-mark">B</span><span>BudgetBuddy<small>STUDENT FINANCE</small></span></div><div className="dash-user">Hi, {profile.username || 'there'} <button className="secondary small" onClick={onLogout}>Log out</button></div></header>
    <div className="dash-body"><div className="dash-title"><div><p className="eyebrow">YOUR MONEY, MORE INTENTIONAL</p><h1>{page === 'Overview' ? 'Your money at a glance' : page}</h1><p className="muted">Keep your day-to-day money organized in one place.</p></div><span className="date-chip">{new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span></div>
      <nav className="tabs">{pages.map(name => <button key={name} className={page === name ? 'tab active' : 'tab'} onClick={() => { setPage(name); setNotice('') }}>{name}</button>)}</nav>
      {page === 'Overview' && <><section className="chart-grid"><article className="panel"><h2>Monthly income vs expenses</h2><p>Actual records for the last six months</p><div className="chart-legend"><span><i className="chart-income"/>Income</span><span><i className="chart-expense"/>Expenses</span></div><div className="monthly-chart">{analytics.months.map(month=><MonthlyBars key={month.month} month={month} currency={currency} maximum={monthlyMaximum}/>)}</div></article><article className="panel"><h2>Expense categories</h2><p>Spending across the last six months</p><CategoryBars rows={analytics.category_spending} currency={currency}/></article></section><section className="chart-grid"><article className="panel"><h2>Monthly savings trend</h2><p>Income less expenses</p><SavingsBars rows={analytics.months} currency={currency}/></article><article className="panel"><h2>Budget utilization</h2><p>Current active budgets</p><BudgetUtilization rows={analytics.budget_utilization} currency={currency}/></article></section><section className="panel savings-goal-progress"><h2>Savings goal progress</h2><p>Current progress toward your targets</p><SavingsGoalProgress rows={analytics.savings_goals} currency={currency}/></section><section className="panel report-panel"><h2>Download financial report</h2><p>Includes income, expenses, budgets, savings goals, and balances.</p><div className="report-controls"><label>From<input type="date" required value={reportDates.date_from} onChange={event=>setReportDates({...reportDates,date_from:event.target.value})}/></label><label>To<input type="date" required value={reportDates.date_to} onChange={event=>setReportDates({...reportDates,date_to:event.target.value})}/></label><button className="primary" onClick={()=>downloadReport('pdf')}>Download PDF</button><button className="secondary" onClick={()=>downloadReport('xlsx')}>Download Excel</button></div></section></>}
      {notice && <p className="message" role="status">{notice}</p>}
      {page === 'Overview' && <section className="panel recent-transactions"><h2>Recent transactions</h2><p>Income and expenses from your account</p><RecentTransactions rows={summary.recent_transactions || []} currency={currency}/></section>}
      {page === 'Expenses' && <form className="panel expense-filters" onSubmit={filterExpenses}><h2>Filter expenses</h2><div className="filter-grid"><label>From<input type="date" value={expenseFilters.date_from} onChange={event=>setExpenseFilters({...expenseFilters,date_from:event.target.value})}/></label><label>To<input type="date" value={expenseFilters.date_to} onChange={event=>setExpenseFilters({...expenseFilters,date_to:event.target.value})}/></label><label>Category<input value={expenseFilters.category} onChange={event=>setExpenseFilters({...expenseFilters,category:event.target.value})}/></label><label>Minimum amount<input type="number" min="0" step="0.01" value={expenseFilters.min_amount} onChange={event=>setExpenseFilters({...expenseFilters,min_amount:event.target.value})}/></label><label>Maximum amount<input type="number" min="0" step="0.01" value={expenseFilters.max_amount} onChange={event=>setExpenseFilters({...expenseFilters,max_amount:event.target.value})}/></label><button className="primary">Apply filters</button><button type="button" className="secondary" onClick={()=>{const empty={date_from:'',date_to:'',category:'',min_amount:'',max_amount:''};setExpenseFilters(empty);api.get('/expenses/').then(response=>setExpenses(response.data)).catch(error=>setNotice(error.response?.data?.detail || 'Could not load expenses.'))}}>Clear filters</button></div></form>}
      {page === 'Budgets' && <section className="panel budget-category-field"><label>Optional budget category<select value={budget.category || ''} onChange={event=>setBudget({...budget,category:event.target.value})}><option value="">All categories</option>{['Food','Travel','Shopping','Education','Entertainment','Miscellaneous'].map(category=><option key={category} value={category}>{category}</option>)}</select></label><p className="muted">A category budget counts only matching expense categories.</p></section>}
      {page === 'Overview' && <><section className="stat-grid"><Stat title="Income recorded" value={summary.income} currency={currency}/><Stat title="Expenses recorded" value={summary.expenses} currency={currency}/><Stat title="Net this month" value={summary.net} currency={currency}/><article className="stat-card"><span>Active budgets</span><strong>{summary.active_budgets || 0}</strong><small>Current date range</small></article></section><section className="dash-grid"><article className="panel"><div className="section-heading"><div><h2>Recent expenses</h2><p>Latest spending activity</p></div><button className="link" onClick={()=>setPage('Expenses')}>See all</button></div><Records rows={expenses.slice(0,5)} type="expense" currency={currency} onDelete={id=>remove('/expenses/',id)} onEdit={row=>{setExpense(row);setPage('Expenses')}}/></article><article className="panel"><div className="section-heading"><div><h2>Budgets</h2><p>Spending plan progress</p></div><button className="link" onClick={()=>setPage('Budgets')}>Manage</button></div><BudgetRows rows={budgets.slice(0,4)} currency={currency} onDelete={id=>remove('/budgets/',id)} onEdit={row=>{setBudget(row);setPage('Budgets')}}/></article></section></>}
      {page === 'Expenses' && <section className="dash-grid"><article className="panel form-panel"><h2>{expense.id ? 'Edit expense' : 'Add an expense'}</h2><p>Record a purchase and choose a category.</p><form onSubmit={e=>{e.preventDefault();save('/expenses/',expense,()=>setExpense({category:'Food',amount:'',spent_on:dateNow(),description:''}))}}><label>Category<select value={expense.category} onChange={e=>setExpense({...expense,category:e.target.value})}>{['Food','Travel','Shopping','Education','Entertainment','Miscellaneous'].map(c=><option key={c}>{c}</option>)}</select></label><label>Amount<input type="number" min="0.01" step="0.01" required value={expense.amount} onChange={e=>setExpense({...expense,amount:e.target.value})}/></label><label>Date<input type="date" required value={expense.spent_on} onChange={e=>setExpense({...expense,spent_on:e.target.value})}/></label><label>Description<input value={expense.description} onChange={e=>setExpense({...expense,description:e.target.value})}/></label><button className="primary">{expense.id ? 'Save changes' : 'Add expense'}</button>{expense.id && <button type="button" className="secondary" onClick={()=>setExpense({category:'Food',amount:'',spent_on:dateNow(),description:''})}>Cancel edit</button>}</form></article><article className="panel"><h2>Expense history</h2><p>{expenses.length} records</p><Records rows={expenses} type="expense" currency={currency} onDelete={id=>remove('/expenses/',id)} onEdit={row=>setExpense(row)}/></article></section>}
      {page === 'Income' && <section className="dash-grid"><article className="panel form-panel"><h2>{income.id ? 'Edit income' : 'Add income'}</h2><p>Choose an income source or select Other to enter your own.</p><form onSubmit={e=>{e.preventDefault();save('/incomes/',income,()=>setIncome({source:'Pocket money',amount:'',received_on:dateNow(),notes:''}))}}><label>Source<select required value={incomeSources.includes(income.source) ? income.source : 'Other'} onChange={e=>{const source=e.target.value;setIncome({...income,source:source === 'Other' ? (income.source === 'Other' || !incomeSources.includes(income.source) ? income.source : '') : source})}}>{incomeSources.map(source=><option key={source} value={source}>{source}</option>)}</select></label>{isOtherIncomeSource && <label>Other source<input required value={isCustomIncomeSource ? income.source : ''} placeholder="e.g. Selling handmade crafts" onChange={e=>setIncome({...income,source:e.target.value})}/></label>}<label>Amount<input type="number" min="0.01" step="0.01" required value={income.amount} onChange={e=>setIncome({...income,amount:e.target.value})}/></label><label>Date received<input type="date" required value={income.received_on} onChange={e=>setIncome({...income,received_on:e.target.value})}/></label><label>Notes<input value={income.notes} onChange={e=>setIncome({...income,notes:e.target.value})}/></label><button className="primary">{income.id ? 'Save changes' : 'Add income'}</button>{income.id && <button type="button" className="secondary" onClick={()=>setIncome({source:'Pocket money',amount:'',received_on:dateNow(),notes:''})}>Cancel edit</button>}</form></article><article className="panel"><h2>Income history</h2><p>{incomes.length} records</p><Records rows={incomes} type="income" currency={currency} onDelete={id=>remove('/incomes/',id)} onEdit={row=>setIncome(row)}/></article></section>}
      {page === 'Budgets' && <section className="dash-grid"><article className="panel form-panel"><h2>{budget.id ? 'Edit budget' : 'Create a budget'}</h2><p>Set a spending limit for a date range.</p><form onSubmit={e=>{e.preventDefault();save('/budgets/',budget,()=>setBudget({name:'Monthly budget',amount:'',start_date:dateNow().slice(0,8)+'01',end_date:dateNow()}))}}><label>Budget name<input required value={budget.name} onChange={e=>setBudget({...budget,name:e.target.value})}/></label><label>Amount<input type="number" min="0.01" step="0.01" required value={budget.amount} onChange={e=>setBudget({...budget,amount:e.target.value})}/></label><label>Start date<input type="date" required value={budget.start_date} onChange={e=>setBudget({...budget,start_date:e.target.value})}/></label><label>End date<input type="date" required value={budget.end_date} onChange={e=>setBudget({...budget,end_date:e.target.value})}/></label><button className="primary">{budget.id ? 'Save changes' : 'Create budget'}</button>{budget.id && <button type="button" className="secondary" onClick={()=>setBudget({name:'Monthly budget',amount:'',start_date:dateNow().slice(0,8)+'01',end_date:dateNow()})}>Cancel edit</button>}</form></article><article className="panel"><h2>Your budgets</h2><p>Expenses are tallied over each budget date range.</p><BudgetRows rows={budgets} currency={currency} onDelete={id=>remove('/budgets/',id)} onEdit={row=>setBudget(row)}/></article></section>}
      {page === 'Goals' && <section className="dash-grid"><article className="panel form-panel"><h2>{goal.id ? 'Edit savings goal' : 'Create a savings goal'}</h2><p>Set a target and track current savings.</p><form onSubmit={e=>{e.preventDefault();save('/goals/',goal,()=>setGoal({name:'Emergency fund',target_amount:'',current_amount:'0',target_date:''}))}}><label>Goal name<input required value={goal.name} onChange={e=>setGoal({...goal,name:e.target.value})}/></label><label>Target amount<input type="number" min="0.01" step="0.01" required value={goal.target_amount} onChange={e=>setGoal({...goal,target_amount:e.target.value})}/></label><label>Current savings<input type="number" min="0" step="0.01" required value={goal.current_amount} onChange={e=>setGoal({...goal,current_amount:e.target.value})}/></label><label>Target date<input type="date" value={goal.target_date || ''} onChange={e=>setGoal({...goal,target_date:e.target.value || null})}/></label><button className="primary">{goal.id ? 'Save changes' : 'Create goal'}</button>{goal.id && <button type="button" className="secondary" onClick={()=>setGoal({name:'Emergency fund',target_amount:'',current_amount:'0',target_date:''})}>Cancel edit</button>}</form></article><article className="panel"><h2>Savings goals</h2><p>{goals.length} goals</p>{goals.length ? goals.map(row=><div className="budget-item goal-item" key={row.id}><div className="section-heading"><div><strong>{row.name}</strong><small>{row.status_label} · Target {row.target_date || 'No date'}</small></div><span className="goal-item-actions"><button className="edit" onClick={()=>setGoal(row)}>Edit</button><button className="delete" aria-label={`Delete ${row.name}`} onClick={()=>remove('/goals/',row.id)}>×</button></span></div><div className="budget-bar"><span style={{width:`${Math.min(Number(row.completion_percent),100)}%`}}/></div><div className="budget-meta"><span>{row.completion_percent}% complete</span><strong>{cash(row.remaining,currency)} remaining</strong></div>{Number(row.remaining) > 0 && <div className="goal-add-row"><span>Keep building your savings</span><button type="button" className="goal-add-button" onClick={()=>openGoalContribution(row)}><span aria-hidden="true">+</span> Add money</button></div>}</div>) : <p className="empty">No savings goals yet.</p>}</article></section>}
      {page === 'Notifications' && <section className="panel">
        <div className="section-heading">
          <div><h2>Notifications</h2><p>{notifications.filter(row => !row.is_read).length} unread</p></div>
          <button className="link" onClick={markAllNotificationsRead}>Mark all as read</button>
        </div>
        <div className="section-heading">
          <p>{pushEnabled ? 'Browser push is enabled on this device.' : 'Get budget and savings alerts as browser notifications.'}</p>
          {pushEnabled
            ? <button className="secondary" onClick={disablePushNotifications}>Disable browser push</button>
            : <button className="secondary" onClick={enablePushNotifications} disabled={!isFCMConfigured()}>Enable browser push</button>}
        </div>
        {!isFCMConfigured() && <p className="muted">Add Firebase web settings to frontend/.env to enable browser push.</p>}
        {notifications.length ? notifications.map(row => <div className="record" key={row.id} style={{ opacity: row.is_read ? .65 : 1 }}>
          <span className="record-icon">{row.is_read ? '✓' : '!'}</span>
          <div className="record-main"><strong>{row.title}</strong><small>{row.message}</small></div>
          {!row.is_read && <button className="edit" onClick={() => markNotificationRead(row.id)}>Mark read</button>}
        </div>) : <p className="empty">No notifications yet.</p>}
      </section>}
      {page === 'Profile' && <section className="panel profile-panel"><h2>Profile & preferences</h2><p>Your username is used as your display name. Update your currency and optional monthly allowance here.</p><form onSubmit={saveProfile}><label>Username<input value={profile.username || ''} readOnly/></label><label>Currency code<input maxLength="3" minLength="3" value={profile.currency || 'INR'} onChange={e=>setProfile({...profile,currency:e.target.value.toUpperCase()})}/></label><label>Monthly allowance<input type="number" min="0" step="0.01" value={profile.allowance_amount || ''} onChange={e=>setProfile({...profile,allowance_amount:e.target.value || null})}/></label><button className="primary">Save profile</button></form></section>}
      {contributionGoal && <div className="goal-dialog-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)closeGoalContribution()}}><section className="goal-dialog" role="dialog" aria-modal="true" aria-labelledby="goal-dialog-title" aria-describedby="goal-dialog-description">
        <button type="button" className="goal-dialog-close" aria-label="Close dialog" onClick={closeGoalContribution}>×</button>
        <div className="goal-dialog-header">
          <span className="goal-dialog-icon" aria-hidden="true">+</span>
          <div><p className="goal-dialog-eyebrow">SAVINGS CONTRIBUTION</p>
            <h2 id="goal-dialog-title">Add money to {contributionGoal.name}</h2>
            <p id="goal-dialog-description">Build your savings with a new contribution.</p></div>
        </div>
        <div className="goal-dialog-progress">
          <div className="goal-dialog-progress-label"><span>Goal progress</span><strong>{Number(contributionGoal.completion_percent) || 0}%</strong></div>
          <div className="budget-bar"><span style={{width:`${Math.min(Number(contributionGoal.completion_percent) || 0,100)}%`}}/></div>
        </div>
        <div className="goal-dialog-summary"><div><span>Saved so far</span><strong>{cash(contributionGoal.current_amount,currency)}</strong></div><div><span>Still needed</span><strong>{cash(contributionGoal.remaining,currency)}</strong></div></div>
        <form className="goal-dialog-form" onSubmit={addMoneyToGoal}>
          <label>Contribution amount<div className="goal-amount-wrap"><span>{currency}</span><input autoFocus className="goal-amount-input" type="number" min="0.01" max={contributionGoal.remaining} step="0.01" inputMode="decimal" required value={contributionAmount} onChange={event=>setContributionAmount(event.target.value)} placeholder="0.00"/></div></label>
          <div className="goal-quick-add"><span>Quick add</span><div>
            <button type="button" onClick={()=>applyContributionPercent(25)}>{cash(Math.max(0.01,Math.floor(Number(contributionGoal.remaining)*25)/100),currency)} <small>25%</small></button>
            <button type="button" onClick={()=>applyContributionPercent(50)}>{cash(Math.max(0.01,Math.floor(Number(contributionGoal.remaining)*50)/100),currency)} <small>50%</small></button>
            <button type="button" onClick={()=>setContributionAmount(Number(contributionGoal.remaining).toFixed(2))}>Use max <small>{cash(contributionGoal.remaining,currency)}</small></button>
          </div></div>
          <small>You can add up to {cash(contributionGoal.remaining,currency)}. This updates your tracked savings balance; it does not transfer money from a bank.</small>
          {contributionError && <p className="goal-dialog-error" role="alert">{contributionError}</p>}
          <div className="goal-dialog-actions"><button type="button" className="secondary" onClick={closeGoalContribution} disabled={addingContribution}>Cancel</button><button className="primary" disabled={addingContribution || !Number(contributionAmount) || Number(contributionAmount) > Number(contributionGoal.remaining)}>{addingContribution ? 'Adding…' : 'Add to savings'}</button></div>
        </form>
      </section></div>}
      <footer>BudgetBuddy · Your financial records are private to your account</footer>
    </div>
  </main>
}

function Stat({title,value,currency}) { return <article className="stat-card"><span>{title}</span><strong>{cash(value,currency)}</strong><small>This month</small></article> }
function BudgetUtilization({rows,currency}) {
  if(!rows.length)return <p className="empty">No active budgets.</p>
  return <div className="budget-list">{rows.map(row=><div className="budget-item" key={row.id}><div className="section-heading"><div><strong>{row.name}</strong><small>{row.category || 'All categories'}</small></div><strong>{row.utilization_percent}%</strong></div><div className="budget-bar"><span style={{width:`${Math.min(Number(row.utilization_percent),100)}%`}}/></div><div className="budget-meta"><span>{cash(row.spent,currency)} spent</span><strong>{cash(row.remaining,currency)} remaining</strong></div></div>)}</div>
}
function RecentTransactions({rows,currency}) {
  if(!rows.length)return <p className="empty">No transactions recorded yet.</p>
  return <div className="record-list">{rows.map(row=><div className="record" key={row.id}><span className="record-icon">{row.type==='expense'?'−':'+'}</span><div className="record-main"><strong>{row.label}</strong><small>{row.date} · {row.type}</small></div><strong className="record-amount">{cash(row.amount,currency)}</strong></div>)}</div>
}
function MonthlyBars({month,currency,maximum}) {
  return <div className="month-bars" aria-label={`${month.month}: income ${cash(month.income,currency)}, expenses ${cash(month.expenses,currency)}`}><div className="bar-pair"><span className="chart-income" style={{height:`${Math.max(Number(month.income)/maximum*100,2)}%`}}/><span className="chart-expense" style={{height:`${Math.max(Number(month.expenses)/maximum*100,2)}%`}}/></div><small>{month.month.slice(5)}</small></div>
}
function SavingsBars({rows,currency}) {
  if(!rows.length)return <p className="empty">No savings trend data.</p>
  const maximum=Math.max(...rows.map(row=>Math.abs(Number(row.savings))),1)
  return <div className="savings-chart">{rows.map(row=><div className="savings-row" key={row.month}><span>{row.month}</span><div className="savings-track"><i className={Number(row.savings)<0?'savings-negative':'savings-positive'} style={{width:`${Math.max(Math.abs(Number(row.savings))/maximum*100,2)}%`}}/></div><strong>{cash(row.savings,currency)}</strong></div>)}</div>
}
function SavingsGoalProgress({rows,currency}) {
  if(!rows.length)return <p className="empty">No savings goals yet.</p>
  return <div className="goal-progress-grid">{rows.map(goal=><div className="goal-progress" key={goal.id}><div className="section-heading"><strong>{goal.name}</strong><span>{goal.completion_percent}%</span></div><div className="budget-bar"><span style={{width:`${Math.min(Number(goal.completion_percent),100)}%`}}/></div><div className="budget-meta"><span>{cash(goal.current_amount,currency)} saved</span><strong>{cash(goal.remaining,currency)} remaining</strong></div></div>)}</div>
}
function CategoryBars({rows,currency}) {
  if(!rows.length)return <p className="empty">No expense data for this period.</p>
  const maximum=Math.max(...rows.map(row=>Number(row.total)),1)
  return <div className="category-chart">{rows.slice(0,8).map(row=><div className="category-row" key={row.category}><span>{row.category}</span><div className="category-track"><i style={{width:`${Number(row.total)/maximum*100}%`}}/></div><strong>{cash(row.total,currency)}</strong></div>)}</div>
}
function Records({rows,type,currency,onDelete,onEdit}) {
  if (!rows.length) return <p className="empty">No {type === 'expense' ? 'expenses' : 'income'} yet.</p>
  return <div className="record-list">{rows.map(row=><div className="record" key={row.id}><span className="record-icon">{type === 'expense' ? '−' : '+'}</span><div className="record-main"><strong>{type === 'expense' ? row.category : row.source}</strong><small>{type === 'expense' ? row.spent_on : row.received_on}{(row.description||row.notes) ? ` · ${row.description||row.notes}` : ''}</small></div><strong className="record-amount">{cash(row.amount,currency)}</strong>{onEdit && <button className="edit" aria-label="Edit record" onClick={()=>onEdit(row)}>Edit</button>}<button className="delete" aria-label="Delete record" onClick={()=>onDelete(row.id)}>×</button></div>)}</div>
}
function BudgetRows({rows,currency,onDelete,onEdit}) {
  if (!rows.length) return <p className="empty">No budgets yet. Create one to track your spending.</p>
  return <div className="budget-list">{rows.map(row=><div className="budget-item" key={row.id}><div className="section-heading"><div><strong>{row.name}</strong><small>{row.start_date} — {row.end_date}</small></div><span>{onEdit && <button className="edit" onClick={()=>onEdit(row)}>Edit</button>}<button className="delete" aria-label="Delete budget" onClick={()=>onDelete(row.id)}>×</button></span></div><div className="budget-bar"><span style={{width:`${Math.min(Number(row.utilization_percent),100)}%`}}/></div><div className="budget-meta"><span>{cash(row.spent,currency)} spent · {Number(row.utilization_percent)}%</span><strong>{cash(row.remaining,currency)} left of {cash(row.amount,currency)}</strong></div></div>)}</div>
}
