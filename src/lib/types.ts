export type Role = 'owner' | 'manager' | 'employee'

export interface Org {
  id: string
  name: string
  levy_pct: number
  target_util_pct: number
  currency: string
}

export interface Discipline { id: string; name: string; sort: number }
export interface CostCategory { id: string; name: string; sort: number }

export interface Employee {
  id: string
  name: string
  job_title: string | null
  kind: 'billable' | 'admin'
  contract: 'HPP' | 'OSVC' | 'DPP'
  discipline_id: string | null
  week_hours: number
  salary: number
  benefits: number
  hour_cost: number
  bill_rate: number
  start_date: string | null
  end_date: string | null
  active: boolean
  ext_id: string | null
}

export interface Project {
  id: string
  code: string
  name: string
  client_name: string | null
  pm_id: string | null
  type: 'fixed' | 'tm' | 'internal'
  is_absence: boolean
  value: number
  rate: number
  billing: 'milestones' | 'monthly'
  status: 'offer' | 'run' | 'hold' | 'done'
  progress_pct: number
  start_date: string | null
  end_date: string | null
  ext_id: string | null
}

export interface Budget { project_id: string; discipline_id: string; hours: number }

/** Řádek z pohledu monthly_hours: součet hodin za měsíc. month = 'YYYY-MM-01' */
export interface MonthlyHours {
  month: string
  employee_id: string
  project_id: string
  discipline_id: string | null
  hours: number
}

export interface Cost {
  id: string
  category_id: string | null
  supplier: string | null
  amount: number
  start_date: string
  recurrence: 'none' | 'month' | 'year'
  end_date: string | null
  project_id: string | null
  note: string | null
}

export interface Invoice {
  id: string
  project_id: string
  number: string
  amount: number
  issue_date: string
  due_date: string | null
  paid_date: string | null
  period: string | null
}

export interface Milestone {
  id: string
  project_id: string
  name: string
  amount: number
  due_date: string | null
  invoice_id: string | null
}
