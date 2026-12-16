from collections import defaultdict
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app import models, schemas
from app.api.deps import get_current_user
from app.db.session import get_db
from app.services.calculations import check_auto_achievements, owned

router = APIRouter(prefix="/api/finance", tags=["Finance"])


def _month_start(value: date) -> date:
    return value.replace(day=1)


def _add_month(value: date, delta: int) -> date:
    month = value.month - 1 + delta
    year = value.year + month // 12
    month = month % 12 + 1
    return date(year, month, 1)


def _validate_category(db: Session, user_id: int, category: str, tx_type: str) -> None:
    exists = db.scalar(
        select(models.FinanceCategory).where(
            models.FinanceCategory.user_id == user_id,
            models.FinanceCategory.name == category,
            models.FinanceCategory.type == tx_type,
        )
    )
    if not exists:
        raise HTTPException(status_code=422, detail=f"Add the {tx_type} category '{category}' first")


# ---------- Categories ----------
@router.get("/categories", response_model=list[schemas.FinanceCategoryOut])
def list_categories(type_filter: str | None = Query(default=None, alias="type"), include_archived: bool = False, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = select(models.FinanceCategory).where(models.FinanceCategory.user_id == current_user.id)
    if type_filter:
        query = query.where(models.FinanceCategory.type == type_filter)
    if not include_archived:
        query = query.where(models.FinanceCategory.archived.is_(False))
    return db.scalars(query.order_by(models.FinanceCategory.type.asc(), models.FinanceCategory.id.asc())).all()


@router.post("/categories", response_model=schemas.FinanceCategoryOut, status_code=201)
def create_category(payload: schemas.FinanceCategoryCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    name = payload.name.strip()
    duplicate = db.scalar(
        select(models.FinanceCategory).where(
            models.FinanceCategory.user_id == current_user.id,
            models.FinanceCategory.name == name,
            models.FinanceCategory.type == payload.type,
        )
    )
    if duplicate:
        raise HTTPException(status_code=409, detail="This category already exists")
    item = models.FinanceCategory(user_id=current_user.id, name=name, type=payload.type, archived=payload.archived)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/categories/{category_id}", response_model=schemas.FinanceCategoryOut)
def update_category(category_id: int, payload: schemas.FinanceCategoryUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.FinanceCategory, category_id, current_user.id, "Finance category")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/categories/{category_id}", response_model=schemas.MessageOut)
def delete_category(category_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.FinanceCategory, category_id, current_user.id, "Finance category")
    used = db.scalar(
        select(func.count()).select_from(models.FinanceTransaction).where(
            models.FinanceTransaction.user_id == current_user.id,
            models.FinanceTransaction.category == item.name,
            models.FinanceTransaction.type == item.type,
        )
    )
    if used:
        raise HTTPException(status_code=409, detail="This category is used by transactions. Archive it instead.")
    db.delete(item)
    db.commit()
    return {"message": "Finance category deleted"}


# ---------- Transactions ----------
@router.get("/transactions", response_model=list[schemas.TransactionOut])
def list_transactions(
    type_filter: str | None = Query(default=None, alias="type"),
    category: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    search: str | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(models.FinanceTransaction).where(models.FinanceTransaction.user_id == current_user.id)
    if type_filter:
        query = query.where(models.FinanceTransaction.type == type_filter)
    if category:
        query = query.where(models.FinanceTransaction.category == category)
    if date_from:
        query = query.where(models.FinanceTransaction.transaction_date >= date_from)
    if date_to:
        query = query.where(models.FinanceTransaction.transaction_date <= date_to)
    if search:
        like = f"%{search.strip()}%"
        query = query.where(or_(models.FinanceTransaction.description.ilike(like), models.FinanceTransaction.category.ilike(like)))
    return db.scalars(query.order_by(models.FinanceTransaction.transaction_date.desc(), models.FinanceTransaction.id.desc())).all()


@router.post("/transactions", response_model=schemas.TransactionOut, status_code=201)
def create_transaction(payload: schemas.TransactionCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    _validate_category(db, current_user.id, payload.category, payload.type)
    item = models.FinanceTransaction(user_id=current_user.id, **payload.model_dump())
    db.add(item)
    db.flush()
    check_auto_achievements(db, current_user.id)
    db.commit()
    db.refresh(item)
    return item


@router.put("/transactions/{transaction_id}", response_model=schemas.TransactionOut)
def update_transaction(transaction_id: int, payload: schemas.TransactionUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.FinanceTransaction, transaction_id, current_user.id, "Transaction")
    data = payload.model_dump(exclude_unset=True)
    new_type = data.get("type", item.type)
    new_category = data.get("category", item.category)
    _validate_category(db, current_user.id, new_category, new_type)
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/transactions/{transaction_id}", response_model=schemas.MessageOut)
def delete_transaction(transaction_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = owned(db, models.FinanceTransaction, transaction_id, current_user.id, "Transaction")
    db.delete(item)
    db.commit()
    return {"message": "Transaction deleted"}


# ---------- Financial goals ----------
def _goal_payload(goal: models.FinancialGoal) -> dict:
    target = float(goal.target_amount)
    current = float(goal.current_amount)
    return {
        "id": goal.id,
        "name": goal.name,
        "goal_type": goal.goal_type,
        "target_amount": target,
        "current_amount": current,
        "deadline": goal.deadline,
        "notes": goal.notes,
        "progress_percentage": round(min(100.0, current / target * 100.0), 1) if target > 0 else 0.0,
        "created_at": goal.created_at,
    }


@router.get("/goals")
def list_financial_goals(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    goals = db.scalars(select(models.FinancialGoal).where(models.FinancialGoal.user_id == current_user.id).order_by(models.FinancialGoal.id.desc())).all()
    return [_goal_payload(g) for g in goals]


@router.post("/goals", status_code=201)
def create_financial_goal(payload: schemas.FinancialGoalCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = models.FinancialGoal(user_id=current_user.id, **payload.model_dump())
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _goal_payload(goal)


@router.put("/goals/{goal_id}")
def update_financial_goal(goal_id: int, payload: schemas.FinancialGoalUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = owned(db, models.FinancialGoal, goal_id, current_user.id, "Financial goal")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(goal, key, value)
    db.commit()
    db.refresh(goal)
    return _goal_payload(goal)


@router.delete("/goals/{goal_id}", response_model=schemas.MessageOut)
def delete_financial_goal(goal_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = owned(db, models.FinancialGoal, goal_id, current_user.id, "Financial goal")
    db.delete(goal)
    db.commit()
    return {"message": "Financial goal deleted"}


# ---------- Budgets ----------
def _budget_payload(db: Session, budget: models.Budget) -> dict:
    spent = db.scalar(
        select(func.coalesce(func.sum(models.FinanceTransaction.amount), 0)).where(
            models.FinanceTransaction.user_id == budget.user_id,
            models.FinanceTransaction.type == "expense",
            models.FinanceTransaction.category == budget.category,
            func.to_char(models.FinanceTransaction.transaction_date, "YYYY-MM") == budget.month,
        )
    )
    return {
        "id": budget.id,
        "month": budget.month,
        "category": budget.category,
        "amount_limit": float(budget.amount_limit),
        "spent": float(spent or 0),
    }


@router.get("/budgets")
def list_budgets(month: str | None = None, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = select(models.Budget).where(models.Budget.user_id == current_user.id)
    if month:
        query = query.where(models.Budget.month == month)
    rows = db.scalars(query.order_by(models.Budget.month.desc(), models.Budget.category.asc())).all()
    return [_budget_payload(db, row) for row in rows]


@router.post("/budgets", status_code=201)
def create_budget(payload: schemas.BudgetCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    duplicate = db.scalar(
        select(models.Budget).where(
            models.Budget.user_id == current_user.id,
            models.Budget.month == payload.month,
            models.Budget.category == payload.category,
        )
    )
    if duplicate:
        raise HTTPException(status_code=409, detail="A budget for this month and category already exists")
    budget = models.Budget(user_id=current_user.id, **payload.model_dump())
    db.add(budget)
    db.commit()
    db.refresh(budget)
    return _budget_payload(db, budget)


@router.put("/budgets/{budget_id}")
def update_budget(budget_id: int, payload: schemas.BudgetUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    budget = owned(db, models.Budget, budget_id, current_user.id, "Budget")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(budget, key, value)
    db.commit()
    db.refresh(budget)
    return _budget_payload(db, budget)


@router.delete("/budgets/{budget_id}", response_model=schemas.MessageOut)
def delete_budget(budget_id: int, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    budget = owned(db, models.Budget, budget_id, current_user.id, "Budget")
    db.delete(budget)
    db.commit()
    return {"message": "Budget deleted"}


# ---------- Summary ----------
@router.get("/summary")
def finance_summary(
    date_from: date | None = None,
    date_to: date | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    period_start = date_from or today.replace(day=1)
    period_end = date_to or today
    all_tx = db.scalars(
        select(models.FinanceTransaction).where(models.FinanceTransaction.user_id == current_user.id).order_by(models.FinanceTransaction.transaction_date.asc())
    ).all()
    period_tx = [t for t in all_tx if period_start <= t.transaction_date <= period_end]

    def total(rows: list[models.FinanceTransaction], tx_type: str, categories: set[str] | None = None) -> float:
        return round(sum(float(t.amount) for t in rows if t.type == tx_type and (categories is None or t.category in categories)), 2)

    income = total(period_tx, "income")
    expenses = total(period_tx, "expense")
    savings = round(income - expenses, 2)
    savings_rate = round(savings / income * 100.0, 1) if income > 0 else None
    education_categories = {"Education", "Courses", "Certifications"}
    education = total(period_tx, "expense", education_categories)
    certification = total(period_tx, "expense", {"Certifications"})
    freelancing = total(period_tx, "income", {"Freelancing"})
    all_income = total(all_tx, "income")
    all_expenses = total(all_tx, "expense")

    expense_by_category: dict[str, float] = defaultdict(float)
    income_by_category: dict[str, float] = defaultdict(float)
    for t in period_tx:
        if t.type == "expense":
            expense_by_category[t.category] += float(t.amount)
        else:
            income_by_category[t.category] += float(t.amount)

    # Last 12 months ending in the period end month.
    end_month = _month_start(period_end)
    months = [_add_month(end_month, -i) for i in range(11, -1, -1)]
    monthly = []
    for month in months:
        key = month.strftime("%Y-%m")
        rows = [t for t in all_tx if t.transaction_date.strftime("%Y-%m") == key]
        m_income = total(rows, "income")
        m_expenses = total(rows, "expense")
        m_savings = round(m_income - m_expenses, 2)
        monthly.append(
            {
                "month": key,
                "income": m_income,
                "expenses": m_expenses,
                "savings": m_savings,
                "savings_rate": round(m_savings / m_income * 100.0, 1) if m_income > 0 else None,
            }
        )

    goals = db.scalars(select(models.FinancialGoal).where(models.FinancialGoal.user_id == current_user.id)).all()
    budgets = db.scalars(
        select(models.Budget).where(models.Budget.user_id == current_user.id, models.Budget.month == today.strftime("%Y-%m"))
    ).all()

    return {
        "period": {"date_from": period_start, "date_to": period_end},
        "has_data": len(all_tx) > 0,
        "monthly_income": income,
        "monthly_expenses": expenses,
        "net_savings": savings,
        "savings_rate": savings_rate,
        "total_education_expenditure": education,
        "certification_expenditure": certification,
        "freelancing_income": freelancing,
        "net_worth": round(all_income - all_expenses, 2),
        "all_time_income": all_income,
        "all_time_expenses": all_expenses,
        "expense_by_category": [{"name": k, "value": round(v, 2)} for k, v in sorted(expense_by_category.items(), key=lambda x: -x[1])],
        "income_by_category": [{"name": k, "value": round(v, 2)} for k, v in sorted(income_by_category.items(), key=lambda x: -x[1])],
        "monthly_series": monthly,
        "financial_goals": [_goal_payload(g) for g in goals],
        "budgets": [_budget_payload(db, b) for b in budgets],
    }
