import { useMemo, useState, type FormEvent } from 'react'
import { Archive, Edit3, Landmark, PiggyBank, Plus, Receipt, RotateCcw, Search, Target, Trash2, TrendingDown, TrendingUp, Wallet } from 'lucide-react'

import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { formatCurrency, formatDate, formatMonth, formatPercent, monthEndISO, normalizeCurrency, statusLabel, todayISO } from '../lib/format'
import { useFetch } from '../lib/hooks'
import type { Budget, FinanceCategory, FinanceSummary, FinancialGoal, Transaction } from '../lib/types'
import { BarSeriesChart, ChartFrame, DonutChart, LineSeriesChart, moneyAxisTick } from '../components/Charts'
import { EntityForm, type FieldDef } from '../components/EntityForm'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, Modal, PageHeader, ProgressBar, SectionHeading, StatCard, Tabs } from '../components/ui'

type FinanceTab = 'overview' | 'transactions' | 'budgets' | 'goals' | 'categories'

const goalTypes = [
  { label: 'Emergency fund', value: 'emergency_fund' },
  { label: 'Education fund', value: 'education_fund' },
  { label: 'Certification fund', value: 'certification_fund' },
  { label: 'General savings', value: 'general_savings' },
  { label: 'Other', value: 'other' },
]

interface FinanceBundle {
  summary: FinanceSummary
  transactions: Transaction[]
  categories: FinanceCategory[]
  goals: FinancialGoal[]
  budgets: Budget[]
}

export function Finance() {
  const { user } = useAuth()
  const { success, error: toastError } = useToast()
  const currency = normalizeCurrency(user?.currency)
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const [tab, setTab] = useState<FinanceTab>('overview')
  const [txModal, setTxModal] = useState<{ open: boolean; editing: Transaction | null }>({ open: false, editing: null })
  const [categoryModal, setCategoryModal] = useState<{ open: boolean; editing: FinanceCategory | null }>({ open: false, editing: null })
  const [goalModal, setGoalModal] = useState<{ open: boolean; editing: FinancialGoal | null }>({ open: false, editing: null })
  const [budgetModal, setBudgetModal] = useState<{ open: boolean; editing: Budget | null }>({ open: false, editing: null })
  const [deleteState, setDeleteState] = useState<{ type: 'transaction' | 'goal' | 'budget' | 'category'; id: number; title: string } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [typeFilter, setTypeFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [search, setSearch] = useState('')

  const monthStart = `${month}-01`
  const monthEnd = monthEndISO(monthStart)

  const { data, loading, error, refetch } = useFetch<FinanceBundle>(async () => {
    const [summary, transactions, categories, goals, budgets] = await Promise.all([
      api.get<FinanceSummary>(`/finance/summary?date_from=${monthStart}&date_to=${monthEnd}`),
      api.get<Transaction[]>('/finance/transactions'),
      api.get<FinanceCategory[]>('/finance/categories?include_archived=true'),
      api.get<FinancialGoal[]>('/finance/goals'),
      api.get<Budget[]>(`/finance/budgets?month=${month}`),
    ])
    return { summary, transactions, categories, goals, budgets }
  }, [month])

  const summary = data?.summary
  const transactions = data?.transactions || []
  const categories = data?.categories || []
  const goals = data?.goals || []
  const budgets = data?.budgets || []
  const activeCategories = categories.filter((c) => !c.archived)
  const incomeCategories = activeCategories.filter((c) => c.type === 'income')
  const expenseCategories = activeCategories.filter((c) => c.type === 'expense')
  const expenseCategoryOptions = categories
    .filter((c) => c.type === 'expense')
    .map((c) => ({ label: c.archived ? `${c.name} (archived)` : c.name, value: c.name }))

  const filteredTransactions = useMemo(() => {
    const query = search.trim().toLowerCase()
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false
      if (query && !`${tx.description} ${tx.category} ${tx.notes}`.toLowerCase().includes(query)) return false
      return true
    })
  }, [transactions, typeFilter, categoryFilter, search])

  const categoryFields: FieldDef[] = [
    { name: 'name', label: 'Category name', type: 'text', required: true, full: true, maxLength: 80, placeholder: 'e.g. Books, Hosting, Scholarship' },
    { name: 'type', label: 'Type', type: 'select', required: true, options: [{ label: 'Income', value: 'income' }, { label: 'Expense', value: 'expense' }] },
    { name: 'archived', label: 'Archive this category', type: 'checkbox', full: true },
  ]

  const goalTypeOptions = useMemo(() => {
    const merged = [...goalTypes]
    goals.forEach((goal) => {
      if (goal.goal_type && !merged.some((option) => option.value === goal.goal_type)) {
        merged.push({ label: statusLabel(goal.goal_type), value: goal.goal_type })
      }
    })
    return merged
  }, [goals])

  const goalFields: FieldDef[] = [
    { name: 'name', label: 'Goal name', type: 'text', required: true, full: true, placeholder: 'e.g. Six-month emergency fund' },
    { name: 'goal_type', label: 'Goal type', type: 'select', required: true, allowCustom: true, maxLength: 60, options: goalTypeOptions, help: 'Pick a common type or choose “Add your own…” to type a custom one.' },
    { name: 'target_amount', label: `Target amount (${currency})`, type: 'number', required: true, min: 1, step: 1 },
    { name: 'current_amount', label: `Current saved amount (${currency})`, type: 'number', required: true, min: 0, step: 1 },
    { name: 'deadline', label: 'Target date', type: 'date' },
    { name: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
  ]

  const budgetFields: FieldDef[] = [
    { name: 'month', label: 'Month', type: 'month', required: true },
    { name: 'category', label: 'Expense category', type: 'select', required: true, allowCustom: true, maxLength: 80, options: expenseCategoryOptions, help: 'Pick an expense category or choose “Add your own…” to create a new category together with this budget.' },
    { name: 'amount_limit', label: `Monthly limit (${currency})`, type: 'number', required: true, min: 1, step: 1 },
  ]

  const confirmDelete = async () => {
    if (!deleteState) return
    setDeleting(true)
    try {
      const path = deleteState.type === 'transaction' ? `/finance/transactions/${deleteState.id}` : deleteState.type === 'goal' ? `/finance/goals/${deleteState.id}` : deleteState.type === 'budget' ? `/finance/budgets/${deleteState.id}` : `/finance/categories/${deleteState.id}`
      await api.del(path)
      success(`${statusLabel(deleteState.type)} deleted.`)
      setDeleteState(null)
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not delete record.')
    } finally {
      setDeleting(false)
    }
  }

  const archiveCategory = async (category: FinanceCategory) => {
    try {
      await api.put(`/finance/categories/${category.id}`, { archived: !category.archived })
      success(category.archived ? 'Category restored.' : 'Category archived.')
      await refetch()
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Could not update category.')
    }
  }

  /** A budget can introduce a brand-new expense category; save it so spending tracks against it. */
  const ensureExpenseCategory = async (rawName: unknown) => {
    const name = String(rawName || '').trim()
    if (!name) return
    if (categories.some((c) => c.type === 'expense' && c.name.toLowerCase() === name.toLowerCase())) return
    try {
      await api.post('/finance/categories', { name, type: 'expense' })
    } catch (err) {
      if ((err as { status?: number }).status !== 409) throw err
    }
  }

  const series = (summary?.monthly_series || []).map((row) => ({ ...row, label: formatMonth(row.month) }))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Life → Money"
        title="Finance"
        subtitle={`Track real income, expenses, budgets, savings and financial goals in ${currency}. Add your own categories, goal types and budgets at any time — the app never invents financial data.`}
        actions={
          <>
            <div className="flex items-center gap-2">
              <span className="text-xs muted">Month</span>
              <input className="input !w-auto" type="month" value={month} onChange={(event) => setMonth(event.target.value || todayISO().slice(0, 7))} aria-label="Finance month" />
            </div>
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setTxModal({ open: true, editing: null })}>Add transaction</Button>
          </>
        }
      />

      {loading && <LoadingState cards={4} rows={4} label="Loading finance" />}
      {error && <ErrorState message={error} onRetry={refetch} />}

      {!loading && !error && data && summary && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs<FinanceTab>
              active={tab}
              onChange={setTab}
              tabs={[
                { key: 'overview', label: 'Overview' },
                { key: 'transactions', label: 'Transactions', count: transactions.length },
                { key: 'budgets', label: 'Budgets', count: budgets.length },
                { key: 'goals', label: 'Financial goals', count: goals.length },
                { key: 'categories', label: 'Categories', count: categories.length },
              ]}
            />
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" icon={<Plus size={13} />} onClick={() => setTxModal({ open: true, editing: null })}>Transaction</Button>
              <Button size="sm" variant="secondary" icon={<Plus size={13} />} onClick={() => setBudgetModal({ open: true, editing: null })}>Budget</Button>
              <Button size="sm" variant="secondary" icon={<Plus size={13} />} onClick={() => setGoalModal({ open: true, editing: null })}>Goal</Button>
            </div>
          </div>

          {tab === 'overview' && (
            <div className="space-y-5">
              {!summary.has_data && (
                <EmptyState
                  icon={<Wallet size={22} />}
                  title={`No finance records yet for ${formatMonth(monthStart)}`}
                  description="Add a real income or expense transaction. Every card and chart on this page is calculated from your saved transactions."
                  action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setTxModal({ open: true, editing: null })}>Add first transaction</Button>}
                />
              )}

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Monthly income" value={formatCurrency(summary.monthly_income, currency)} hint={`${formatMonth(monthStart)} · salary, internship, freelancing, other`} icon={<TrendingUp size={19} />} tone="green" />
                <StatCard label="Monthly expenses" value={formatCurrency(summary.monthly_expenses, currency)} hint={`${formatMonth(monthStart)} · all expense categories`} icon={<TrendingDown size={19} />} tone="rose" />
                <StatCard label="Net savings" value={formatCurrency(summary.net_savings, currency)} hint="Income minus expenses for the selected month" icon={<PiggyBank size={19} />} tone={summary.net_savings >= 0 ? 'teal' : 'rose'} />
                <StatCard label="Savings rate" value={formatPercent(summary.savings_rate, 1)} hint="Net savings ÷ monthly income × 100 (only when income is positive)" icon={<Target size={19} />} tone="accent" progress={summary.savings_rate ?? 0} />
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Net worth" value={formatCurrency(summary.net_worth, currency)} hint="All-time income minus all-time expenses" icon={<Landmark size={19} />} tone={summary.net_worth >= 0 ? 'green' : 'rose'} />
                <StatCard label="Education expenditure" value={formatCurrency(summary.total_education_expenditure, currency)} hint="Education + Courses + Certifications this month" icon={<Receipt size={19} />} tone="violet" />
                <StatCard label="Certification expenditure" value={formatCurrency(summary.certification_expenditure, currency)} hint="Certifications this month" icon={<Receipt size={19} />} tone="amber" />
                <StatCard label="Freelancing income" value={formatCurrency(summary.freelancing_income, currency)} hint="Freelancing income this month" icon={<Wallet size={19} />} tone="teal" />
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <ChartFrame title="Income vs expenses" subtitle="Last 12 months up to the selected month.">
                  {series.some((row) => row.income || row.expenses) ? (
                    <BarSeriesChart data={series} xKey="label" series={[{ key: 'income', name: 'Income', color: '#22c7b8' }, { key: 'expenses', name: 'Expenses', color: '#fb7185' }]} height={260} yTickFormatter={moneyAxisTick(currency)} yWidth={72} valueFormatter={(value) => formatCurrency(value, currency)} />
                  ) : (
                    <EmptyState title="No income or expense history yet" description="Add transactions across months to see this chart." />
                  )}
                </ChartFrame>
                <ChartFrame title="Savings trend" subtitle={`Net savings each month in ${currency}.`}>
                  {series.some((row) => row.income || row.expenses) ? (
                    <LineSeriesChart data={series} xKey="label" series={[{ key: 'savings', name: 'Savings', color: '#6d7cff' }]} height={260} referenceY={0} yTickFormatter={moneyAxisTick(currency)} yWidth={72} valueFormatter={(value) => formatCurrency(value, currency)} />
                  ) : (
                    <EmptyState title="No savings trend yet" description="Savings = income − expenses for each month." />
                  )}
                </ChartFrame>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <ChartFrame title="Expenses by category" subtitle={`Selected month: ${formatMonth(monthStart)}`}>
                  {summary.expense_by_category.length ? (
                    <div className="grid items-center gap-4 sm:grid-cols-[220px_1fr]">
                      <DonutChart data={summary.expense_by_category} height={220} valueFormatter={(value) => formatCurrency(value, currency)} centerLabel={<><span className="text-[10px] uppercase tracking-wider text-[var(--faint)]">Total</span><span className="mt-0.5 text-sm font-bold">{formatCurrency(summary.monthly_expenses, currency)}</span></>} />
                      <div className="space-y-2">
                        {summary.expense_by_category.map((item, index) => (
                          <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: ['#6d7cff', '#22c7b8', '#f5b84b', '#fb7185', '#a78bfa', '#34d399', '#38bdf8'][index % 7] }} />{item.name}</span>
                            <span className="font-semibold">{formatCurrency(item.value, currency)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <EmptyState title="No expenses this month" description="Expense categories will appear here after you add transactions." />
                  )}
                </ChartFrame>
                <ChartFrame title="Income by category" subtitle={`Selected month: ${formatMonth(monthStart)}`}>
                  {summary.income_by_category.length ? (
                    <div className="grid items-center gap-4 sm:grid-cols-[220px_1fr]">
                      <DonutChart data={summary.income_by_category} height={220} valueFormatter={(value) => formatCurrency(value, currency)} centerLabel={<><span className="text-[10px] uppercase tracking-wider text-[var(--faint)]">Total</span><span className="mt-0.5 text-sm font-bold">{formatCurrency(summary.monthly_income, currency)}</span></>} />
                      <div className="space-y-2">
                        {summary.income_by_category.map((item, index) => (
                          <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: ['#22c7b8', '#6d7cff', '#f5b84b', '#34d399'][index % 4] }} />{item.name}</span>
                            <span className="font-semibold">{formatCurrency(item.value, currency)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <EmptyState title="No income this month" description="Salary, internship, freelancing and other income will appear here." />
                  )}
                </ChartFrame>
              </div>

              {budgets.length > 0 && (
                <Card>
                  <SectionHeading title={`Budgets for ${formatMonth(monthStart)}`} subtitle="Spent is calculated from expense transactions in this month." action={<Button size="sm" variant="ghost" onClick={() => setTab('budgets')}>Manage budgets</Button>} />
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {budgets.map((budget) => {
                      const pct = budget.amount_limit ? (budget.spent / budget.amount_limit) * 100 : 0
                      const over = budget.spent > budget.amount_limit
                      return (
                        <div key={budget.id} className="rounded-xl border border-[var(--border)] bg-black/20 p-3.5">
                          <div className="flex items-center justify-between gap-2"><span className="text-[13px] font-semibold">{budget.category}</span><Badge tone={over ? 'rose' : 'green'}>{formatPercent(pct)}</Badge></div>
                          <p className="mt-1.5 text-xs muted">{formatCurrency(budget.spent, currency)} of {formatCurrency(budget.amount_limit, currency)}</p>
                          <ProgressBar value={pct} tone={over ? 'rose' : pct > 80 ? 'amber' : 'green'} className="mt-2.5" />
                          {over && <p className="mt-1.5 text-[11px] text-rose-300">Over budget by {formatCurrency(budget.spent - budget.amount_limit, currency)}</p>}
                        </div>
                      )
                    })}
                  </div>
                </Card>
              )}
            </div>
          )}

          {tab === 'transactions' && (
            <div className="space-y-4">
              <Card>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_170px_220px_auto]">
                  <div className="relative">
                    <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--faint)]" />
                    <input className="input !pl-8" placeholder="Search description, category or notes…" value={search} onChange={(event) => setSearch(event.target.value)} />
                  </div>
                  <select className="select" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} aria-label="Filter by type">
                    <option value="all">All types</option>
                    <option value="income">Income</option>
                    <option value="expense">Expense</option>
                  </select>
                  <select className="select" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} aria-label="Filter by category">
                    <option value="all">All categories</option>
                    {categories.map((c) => <option key={c.id} value={c.name}>{c.type === 'income' ? 'Income' : 'Expense'} · {c.name}</option>)}
                  </select>
                  {(typeFilter !== 'all' || categoryFilter !== 'all' || search) && <Button variant="ghost" size="sm" onClick={() => { setTypeFilter('all'); setCategoryFilter('all'); setSearch('') }}>Clear filters</Button>}
                </div>
              </Card>
              {filteredTransactions.length === 0 ? (
                <EmptyState icon={<Receipt size={22} />} title={transactions.length ? 'No transactions match these filters' : 'No transactions recorded yet'} description="Record real income and expenses. They feed every metric and chart in Finance." action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setTxModal({ open: true, editing: null })}>Add transaction</Button>} />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Description</th><th className="text-right">Amount</th><th className="text-right">Actions</th></tr></thead>
                    <tbody>
                      {filteredTransactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="whitespace-nowrap text-xs">{formatDate(tx.transaction_date)}</td>
                          <td><Badge tone={tx.type === 'income' ? 'green' : 'rose'}>{statusLabel(tx.type)}</Badge></td>
                          <td className="font-medium text-soft">{tx.category}</td>
                          <td className="max-w-[320px] text-xs">{tx.description || '—'}{tx.notes && <p className="mt-1 text-[11px] muted">{tx.notes}</p>}</td>
                          <td className={`whitespace-nowrap text-right font-bold ${tx.type === 'income' ? 'text-emerald-300' : 'text-rose-300'}`}>{tx.type === 'income' ? '+' : '−'}{formatCurrency(tx.amount, currency)}</td>
                          <td><div className="flex justify-end gap-1"><Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setTxModal({ open: true, editing: tx })}>Edit</Button><Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteState({ type: 'transaction', id: tx.id, title: `${tx.category} ${formatCurrency(tx.amount, currency)}` })}>Delete</Button></div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'budgets' && (
            <div className="space-y-4">
              <SectionHeading title={`Monthly budgets · ${formatMonth(monthStart)}`} subtitle="Spent is calculated from expense transactions in the selected month." action={<Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => setBudgetModal({ open: true, editing: null })}>Add budget</Button>} />
              {budgets.length === 0 ? (
                <EmptyState icon={<PiggyBank size={22} />} title="No budgets for this month" description="Set a limit for an expense category such as Courses, Internet or Personal expenses. Spending is calculated from real transactions." action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setBudgetModal({ open: true, editing: null })}>Add budget</Button>} />
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {budgets.map((budget) => {
                    const pct = budget.amount_limit ? (budget.spent / budget.amount_limit) * 100 : 0
                    const over = budget.spent > budget.amount_limit
                    return (
                      <Card key={budget.id} className="card-hover">
                        <div className="flex items-start justify-between gap-2">
                          <div><p className="text-[14px] font-semibold">{budget.category}</p><p className="mt-0.5 text-[11px] muted">{formatMonth(`${budget.month}-01`)}</p></div>
                          <Badge tone={over ? 'rose' : pct > 80 ? 'amber' : 'green'}>{over ? 'Over budget' : `${formatPercent(pct)} used`}</Badge>
                        </div>
                        <p className="mt-3 text-2xl font-extrabold tracking-tight">{formatCurrency(budget.spent, currency)} <span className="text-sm font-medium muted">/ {formatCurrency(budget.amount_limit, currency)}</span></p>
                        <ProgressBar value={pct} tone={over ? 'rose' : pct > 80 ? 'amber' : 'green'} className="mt-3" />
                        <p className="mt-2 text-[11.5px] muted">{over ? `Over by ${formatCurrency(budget.spent - budget.amount_limit, currency)}` : `${formatCurrency(budget.amount_limit - budget.spent, currency)} left this month`}</p>
                        <div className="mt-3.5 flex gap-1.5 border-t border-[var(--border)] pt-3">
                          <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setBudgetModal({ open: true, editing: budget })}>Edit</Button>
                          <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteState({ type: 'budget', id: budget.id, title: `${budget.category} budget` })}>Delete</Button>
                        </div>
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'goals' && (
            <div className="space-y-4">
              <SectionHeading title="Financial goals" subtitle="Emergency fund, education fund, certification fund, general savings — or any custom goal type you add." action={<Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => setGoalModal({ open: true, editing: null })}>Add financial goal</Button>} />
              {goals.length === 0 ? (
                <EmptyState icon={<Target size={22} />} title="No financial goals yet" description="Create a savings target and update the current saved amount as you go." action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setGoalModal({ open: true, editing: null })}>Add financial goal</Button>} />
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {goals.map((goal) => (
                    <Card key={goal.id} className="card-hover">
                      <div className="flex items-start justify-between gap-2">
                        <div><p className="text-[14px] font-semibold">{goal.name}</p><p className="mt-0.5 text-[11px] muted">{goalTypeOptions.find((g) => g.value === goal.goal_type)?.label || statusLabel(goal.goal_type)}{goal.deadline ? ` · ${formatDate(goal.deadline)}` : ''}</p></div>
                        <span className="text-lg font-extrabold">{formatPercent(goal.progress_percentage)}</span>
                      </div>
                      <ProgressBar value={goal.progress_percentage} tone={goal.progress_percentage >= 100 ? 'green' : ''} className="mt-3" />
                      <p className="mt-2 text-sm font-semibold">{formatCurrency(goal.current_amount, currency)} <span className="text-xs font-medium muted">of {formatCurrency(goal.target_amount, currency)}</span></p>
                      {goal.notes && <p className="mt-1.5 text-[11.5px] muted">{goal.notes}</p>}
                      <div className="mt-3.5 flex gap-1.5 border-t border-[var(--border)] pt-3">
                        <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setGoalModal({ open: true, editing: goal })}>Update / edit</Button>
                        <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteState({ type: 'goal', id: goal.id, title: goal.name })}>Delete</Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'categories' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SectionHeading title="Income and expense categories" subtitle="Add custom categories. Used categories can be archived but not deleted." />
                <Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => setCategoryModal({ open: true, editing: null })}>Add category</Button>
              </div>
              <div className="grid gap-5 lg:grid-cols-2">
                {(['income', 'expense'] as const).map((type) => (
                  <Card key={type}>
                    <SectionHeading title={type === 'income' ? 'Income categories' : 'Expense categories'} subtitle={`${categories.filter((c) => c.type === type).length} categories`} />
                    <div className="space-y-2">
                      {categories.filter((c) => c.type === type).map((category) => (
                        <div key={category.id} className={`flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-black/20 px-3.5 py-2.5 ${category.archived ? 'opacity-60' : ''}`}>
                          <div className="flex items-center gap-2"><span className="text-[13px] font-medium">{category.name}</span>{category.archived && <Badge tone="amber">Archived</Badge>}</div>
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" icon={category.archived ? <RotateCcw size={13} /> : <Archive size={13} />} onClick={() => archiveCategory(category)}>{category.archived ? 'Restore' : 'Archive'}</Button>
                            <Button size="sm" variant="ghost" icon={<Edit3 size={13} />} onClick={() => setCategoryModal({ open: true, editing: category })}>Edit</Button>
                            <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setDeleteState({ type: 'category', id: category.id, title: category.name })}>Delete</Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {data && txModal.open && (
        <TransactionModal
          transaction={txModal.editing}
          currency={currency}
          incomeCategories={incomeCategories}
          expenseCategories={expenseCategories}
          onClose={() => setTxModal({ open: false, editing: null })}
          onSaved={refetch}
        />
      )}

      <EntityForm
        open={categoryModal.open}
        title={categoryModal.editing ? 'Edit finance category' : 'Add finance category'}
        fields={categoryFields}
        initial={categoryModal.editing ? { ...categoryModal.editing } : { name: '', type: 'expense', archived: false }}
        onClose={() => setCategoryModal({ open: false, editing: null })}
        submitLabel={categoryModal.editing ? 'Save category' : 'Add category'}
        onSubmit={async (values) => {
          if (categoryModal.editing) { await api.put(`/finance/categories/${categoryModal.editing.id}`, values); success('Category updated.') }
          else { await api.post('/finance/categories', values); success('Category added.') }
          setCategoryModal({ open: false, editing: null })
          await refetch()
        }}
      />

      <EntityForm
        open={goalModal.open}
        title={goalModal.editing ? 'Edit financial goal' : 'Add financial goal'}
        fields={goalFields}
        initial={goalModal.editing ? { ...goalModal.editing } : { name: '', goal_type: 'general_savings', target_amount: '', current_amount: 0, deadline: '', notes: '' }}
        onClose={() => setGoalModal({ open: false, editing: null })}
        submitLabel={goalModal.editing ? 'Save goal' : 'Add goal'}
        onSubmit={async (values) => {
          if (goalModal.editing) { await api.put(`/finance/goals/${goalModal.editing.id}`, values); success('Financial goal updated.') }
          else { await api.post('/finance/goals', values); success('Financial goal added.') }
          setGoalModal({ open: false, editing: null })
          await refetch()
        }}
      />

      <EntityForm
        open={budgetModal.open}
        title={budgetModal.editing ? 'Edit budget' : 'Add monthly budget'}
        subtitle="Set a spending limit for an expense category in a month."
        fields={budgetFields}
        initial={budgetModal.editing ? { ...budgetModal.editing } : { month, category: expenseCategories[0]?.name || '', amount_limit: '' }}
        onClose={() => setBudgetModal({ open: false, editing: null })}
        submitLabel={budgetModal.editing ? 'Save budget' : 'Add budget'}
        onSubmit={async (values) => {
          await ensureExpenseCategory(values.category)
          if (budgetModal.editing) { await api.put(`/finance/budgets/${budgetModal.editing.id}`, values); success('Budget updated.') }
          else { await api.post('/finance/budgets', values); success('Budget added.') }
          setBudgetModal({ open: false, editing: null })
          await refetch()
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteState)}
        title={`Delete ${deleteState?.type || 'record'}?`}
        message={`This permanently removes “${deleteState?.title}”. This cannot be undone.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteState(null)}
        loading={deleting}
      />
    </div>
  )
}

function TransactionModal({
  transaction,
  currency,
  incomeCategories,
  expenseCategories,
  onClose,
  onSaved,
}: {
  transaction: Transaction | null
  currency: string
  incomeCategories: FinanceCategory[]
  expenseCategories: FinanceCategory[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const { success } = useToast()
  const [type, setType] = useState<'income' | 'expense'>(transaction?.type || 'expense')
  const [category, setCategory] = useState(transaction?.category || expenseCategories[0]?.name || '')
  const [customCategory, setCustomCategory] = useState(!transaction && expenseCategories.length === 0)
  const [newCategory, setNewCategory] = useState('')
  const [amount, setAmount] = useState(transaction ? String(transaction.amount) : '')
  const [txDate, setTxDate] = useState(transaction?.transaction_date || todayISO())
  const [description, setDescription] = useState(transaction?.description || '')
  const [notes, setNotes] = useState(transaction?.notes || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const options = type === 'income' ? incomeCategories : expenseCategories
  const NEW_CATEGORY = '__new_category__'

  const changeType = (next: 'income' | 'expense') => {
    setType(next)
    const list = next === 'income' ? incomeCategories : expenseCategories
    setCustomCategory(list.length === 0)
    setNewCategory('')
    if (!list.some((c) => c.name === category)) setCategory(list[0]?.name || '')
  }

  const changeCategory = (next: string) => {
    if (next === NEW_CATEGORY) {
      setCustomCategory(true)
      setCategory('')
    } else {
      setCustomCategory(false)
      setCategory(next)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const categoryName = (customCategory ? newCategory : category).trim()
    if (!categoryName) { setError(customCategory ? 'Type a name for the new category.' : 'Choose a category, or add a new one from the list.'); return }
    if (!amount || Number(amount) <= 0) { setError('Enter an amount greater than 0.'); return }
    setSaving(true)
    try {
      // A brand-new category is saved first so the workspace keeps it for future records.
      if (customCategory && !options.some((c) => c.name.toLowerCase() === categoryName.toLowerCase())) {
        try {
          await api.post('/finance/categories', { name: categoryName, type })
        } catch (err) {
          const status = (err as { status?: number }).status
          if (status !== 409) throw err
        }
      }
      const payload = { type, category: categoryName, amount: Number(amount), transaction_date: txDate, description: description.trim(), notes: notes.trim() }
      if (transaction) { await api.put(`/finance/transactions/${transaction.id}`, payload); success('Transaction updated.') }
      else { await api.post('/finance/transactions', payload); success('Transaction added.') }
      onClose()
      await onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save transaction.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      title={transaction ? 'Edit transaction' : 'Add transaction'}
      subtitle="Only real income and expenses. Every finance metric uses these records."
      onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="transaction-form" loading={saving}>{transaction ? 'Save transaction' : 'Add transaction'}</Button></>}
    >
      <form id="transaction-form" onSubmit={submit} className="space-y-4">
        {error && <div className="notice notice-rose">{error}</div>}
        {options.length === 0 && !customCategory && <div className="notice notice-amber">No active {type} categories yet. Choose “＋ Add new category…” below to create your own.</div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="tx-type">Type</label>
            <select id="tx-type" className="select" value={type} onChange={(event) => changeType(event.target.value as 'income' | 'expense')}>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="tx-category">Category</label>
            <select id="tx-category" className="select" value={customCategory ? NEW_CATEGORY : category} onChange={(event) => changeCategory(event.target.value)}>
              {options.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              {transaction && !options.some((c) => c.name === transaction.category) && <option value={transaction.category}>{transaction.category} (archived)</option>}
              <option value={NEW_CATEGORY}>＋ Add new category…</option>
            </select>
            {customCategory && (
              <>
                <input
                  id="tx-new-category"
                  className="input mt-2"
                  value={newCategory}
                  onChange={(event) => setNewCategory(event.target.value)}
                  placeholder={`New ${type} category, e.g. ${type === 'income' ? 'Scholarship, Tutoring' : 'Rent, Travel'}`}
                  maxLength={80}
                />
                <p className="mt-1 text-[11px] leading-snug text-[var(--faint)]">Saved to your categories automatically when you add this transaction.</p>
              </>
            )}
          </div>
          <div>
            <label className="label" htmlFor="tx-amount">Amount ({currency})</label>
            <input id="tx-amount" className="input" type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" required />
          </div>
          <div>
            <label className="label" htmlFor="tx-date">Date</label>
            <input id="tx-date" className="input" type="date" value={txDate} onChange={(event) => setTxDate(event.target.value)} required />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="tx-description">Description</label>
            <input id="tx-description" className="input" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="e.g. Internship stipend, FastAPI course, broadband bill" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="tx-notes">Notes</label>
            <textarea id="tx-notes" className="textarea" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </div>
        </div>
      </form>
    </Modal>
  )
}
