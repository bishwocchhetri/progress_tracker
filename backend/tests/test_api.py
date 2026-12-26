from datetime import date, timedelta

from tests.conftest import register


def test_health_and_docs(client):
    assert client.get("/api/health").json()["status"] == "ok"
    assert client.get("/api").json()["tagline"] == "LEARN. BUILD. PRACTISE. IMPROVE."
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200


def test_auth_register_login_me_and_protection(client):
    headers, user = register(client, "alice@example.com", "password123", "Alice")
    assert user["email"] == "alice@example.com"
    assert client.get("/api/auth/me", headers=headers).json()["full_name"] == "Alice"
    assert client.get("/api/goals").status_code == 401

    duplicate = client.post("/api/auth/register", json={"email": "alice@example.com", "password": "password123"})
    assert duplicate.status_code == 409

    bad = client.post("/api/auth/login", data={"username": "alice@example.com", "password": "wrongpass"})
    assert bad.status_code == 401

    good = client.post("/api/auth/login", data={"username": "alice@example.com", "password": "password123"})
    assert good.status_code == 200
    assert good.json()["access_token"]
    assert client.post("/api/auth/logout", headers=headers).status_code == 200


def test_registration_starts_without_subjects(client, auth):
    headers, _ = auth
    # Learning starts empty: the user adds their own subjects, skills and topics.
    assert client.get("/api/tracks", headers=headers).json() == []
    assert client.get("/api/skills", headers=headers).json() == []
    assert len(client.get("/api/assessment-types", headers=headers).json()) == 8
    assert len(client.get("/api/finance/categories", headers=headers).json()) == 11


def test_goal_hierarchy_and_automatic_statuses(client, auth):
    headers, _ = auth
    today = date.today()
    yearly = client.post(
        "/api/goals",
        headers=headers,
        json={"title": "Year goal", "level": "yearly", "start_date": today.isoformat(), "deadline": (today + timedelta(days=300)).isoformat(), "target_value": 10, "target_unit": "skills"},
    )
    assert yearly.status_code == 201, yearly.text
    yearly = yearly.json()
    assert yearly["effective_status"] == "active"

    bad_parent = client.post(
        "/api/goals",
        headers=headers,
        json={"title": "Bad monthly", "level": "monthly", "parent_id": yearly["id"], "start_date": today.isoformat(), "deadline": (today + timedelta(days=20)).isoformat()},
    )
    # Monthly under yearly is valid. Weekly under yearly is invalid.
    assert bad_parent.status_code == 201
    weekly_bad = client.post(
        "/api/goals",
        headers=headers,
        json={"title": "Bad weekly", "level": "weekly", "parent_id": yearly["id"], "start_date": today.isoformat(), "deadline": (today + timedelta(days=5)).isoformat()},
    )
    assert weekly_bad.status_code == 422

    monthly = bad_parent.json()
    weekly = client.post(
        "/api/goals",
        headers=headers,
        json={"title": "Week goal", "level": "weekly", "parent_id": monthly["id"], "start_date": today.isoformat(), "deadline": (today + timedelta(days=5)).isoformat(), "target_value": 4, "target_unit": "tasks"},
    ).json()
    assert weekly["parent_title"] == "Bad monthly"

    # Incomplete measurable goal cannot be stored as completed.
    incomplete = client.put(f"/api/goals/{weekly['id']}", headers=headers, json={"status": "completed"})
    assert incomplete.status_code == 200
    assert incomplete.json()["effective_status"] == "partially_achieved" or incomplete.json()["effective_status"] == "active"
    assert incomplete.json()["status"] == "active"

    partial = client.put(f"/api/goals/{weekly['id']}", headers=headers, json={"actual_value": 2})
    assert partial.json()["completion_percentage"] == 50.0
    assert partial.json()["effective_status"] == "partially_achieved"

    complete = client.put(f"/api/goals/{weekly['id']}", headers=headers, json={"actual_value": 4})
    assert complete.json()["effective_status"] == "completed"
    assert complete.json()["completion_percentage"] == 100.0

    overdue = client.post(
        "/api/goals",
        headers=headers,
        json={"title": "Overdue goal", "level": "yearly", "start_date": (today - timedelta(days=20)).isoformat(), "deadline": (today - timedelta(days=2)).isoformat(), "target_value": 5, "actual_value": 1},
    ).json()
    assert overdue["effective_status"] == "missed"
    assert overdue["days_remaining"] < 0

    rescheduled = client.post(
        "/api/goals",
        headers=headers,
        json={"title": "Rescheduled goal", "level": "yearly", "start_date": today.isoformat(), "deadline": (today + timedelta(days=3)).isoformat(), "rescheduled_to": (today + timedelta(days=10)).isoformat(), "target_value": 5},
    ).json()
    assert rescheduled["effective_status"] == "rescheduled"

    filtered = client.get("/api/goals?status=missed", headers=headers).json()
    assert any(g["id"] == overdue["id"] for g in filtered)


def test_daily_tasks_sessions_and_dashboard_math(client, auth):
    headers, _ = auth
    today = date.today()
    backend = client.post("/api/tracks", headers=headers, json={"name": "Backend Engineering", "color": "#6366f1"}).json()
    backend_skill = client.post("/api/skills", headers=headers, json={"track_id": backend["id"], "name": "Python"}).json()

    t1 = client.post("/api/tasks", headers=headers, json={"title": "Task one", "task_date": today.isoformat(), "planned_minutes": 60, "track_id": backend["id"], "skill_id": backend_skill["id"]}).json()
    t2 = client.post("/api/tasks", headers=headers, json={"title": "Task two", "task_date": today.isoformat(), "planned_minutes": 60, "track_id": backend["id"]}).json()
    t3 = client.post("/api/tasks", headers=headers, json={"title": "Task three", "task_date": today.isoformat(), "planned_minutes": 60}).json()

    done = client.put(f"/api/tasks/{t1['id']}", headers=headers, json={"status": "completed"}).json()
    assert done["completion_credit"] == 1.0 and done["actual_minutes"] == 60
    partial = client.put(f"/api/tasks/{t2['id']}", headers=headers, json={"status": "partial", "actual_minutes": 30}).json()
    assert partial["completion_credit"] == 0.5
    missed = client.put(f"/api/tasks/{t3['id']}", headers=headers, json={"status": "missed", "missed_reason": "No time"}).json()
    assert missed["completion_credit"] == 0.0

    sessions = client.get(f"/api/sessions?date_from={today}&date_to={today}", headers=headers).json()
    assert len(sessions) == 2
    assert sum(s["actual_minutes"] for s in sessions) == 90

    dash = client.get(f"/api/dashboard?on_date={today}", headers=headers).json()
    assert dash["today"]["total"] == 3
    assert dash["today"]["completed"] == 1
    assert dash["today"]["partial"] == 1
    assert dash["today"]["achievement_percentage"] == 50.0
    assert dash["today"]["planned_hours"] == 3.0
    assert dash["today"]["actual_hours"] == 1.5
    assert dash["today"]["backend_minutes"] == 90

    # Reschedule moves the task to the new date and keeps a reschedule marker.
    new_date = today + timedelta(days=2)
    rescheduled = client.put(f"/api/tasks/{t3['id']}", headers=headers, json={"rescheduled_to": new_date.isoformat(), "reschedule_reason": "Busy"}).json()
    assert rescheduled["task_date"] == new_date.isoformat()
    assert rescheduled["was_rescheduled"] is True
    assert rescheduled["status"] == "pending"

    # A pending task from yesterday becomes missed automatically.
    old = client.post("/api/tasks", headers=headers, json={"title": "Old pending", "task_date": (today - timedelta(days=1)).isoformat(), "planned_minutes": 30}).json()
    client.get("/api/tasks", headers=headers)
    refreshed = client.get(f"/api/tasks?date_from={today - timedelta(days=1)}&date_to={today - timedelta(days=1)}", headers=headers).json()
    assert any(t["id"] == old["id"] and t["status"] == "missed" for t in refreshed)

    # Partial completion without actual minutes is rejected.
    bad = client.put(f"/api/tasks/{t3['id']}", headers=headers, json={"status": "partial", "actual_minutes": 0})
    assert bad.status_code == 422


def test_learning_tracker_and_assessments(client, auth):
    headers, _ = auth
    track = client.post("/api/tracks", headers=headers, json={"name": "GraphQL", "color": "#a78bfa"}).json()
    skill = client.post("/api/skills", headers=headers, json={"track_id": track["id"], "name": "GraphQL", "target_level": 4}).json()
    assert skill["name"] == "GraphQL"

    topic = client.post(f"/api/skills/{skill['id']}/topics", headers=headers, json={"title": "Schemas"}).json()
    topic = client.put(f"/api/topics/{topic['id']}", headers=headers, json={"completed": True}).json()
    assert topic["completed"] is True and topic["completed_at"]

    resource = client.post(f"/api/skills/{skill['id']}/resources", headers=headers, json={"title": "Docs", "url": "https://graphql.org"}).json()
    assert resource["title"] == "Docs"

    revision = client.post(f"/api/skills/{skill['id']}/revisions", headers=headers, json={"duration_minutes": 30, "confidence_after": 4, "notes": "Revised schemas"}).json()
    assert revision["confidence_after"] == 4

    updated = client.put(f"/api/skills/{skill['id']}", headers=headers, json={"theory_mastery": 70, "practical_mastery": 40}).json()
    assert updated["overall_mastery"] == 55.0

    atype = client.post("/api/assessment-types", headers=headers, json={"name": "Custom lab"}).json()
    assessment = client.post(
        "/api/assessments",
        headers=headers,
        json={"title": "GraphQL test", "assessment_type": atype["name"], "skill_id": skill["id"], "max_marks": 50, "score": 40, "pass_mark": 25, "time_taken_minutes": 45},
    )
    assert assessment.status_code == 201, assessment.text
    assessment = assessment.json()
    assert assessment["percentage"] == 80.0 and assessment["passed"] is True

    failed = client.post(
        "/api/assessments",
        headers=headers,
        json={"title": "Failed test", "assessment_type": "Theory test", "max_marks": 100, "score": 30, "pass_mark": 50},
    ).json()
    assert failed["passed"] is False

    invalid = client.post("/api/assessments", headers=headers, json={"title": "Bad", "assessment_type": "Theory test", "max_marks": 50, "score": 60, "pass_mark": 25})
    assert invalid.status_code == 422

    detail = client.get(f"/api/skills/{skill['id']}", headers=headers).json()
    assert detail["topics_completed"] == 1
    assert detail["topics_remaining"] == 0
    assert detail["assessment_average"] == 80.0
    assert len(detail["resources"]) == 1 and len(detail["revisions"]) == 1

    # Archive and remove are both supported.
    archived = client.put(f"/api/skills/{skill['id']}", headers=headers, json={"archived": True}).json()
    assert archived["archived"] is True
    assert all(s["id"] != skill["id"] for s in client.get("/api/skills", headers=headers).json())
    assert client.delete(f"/api/skills/{skill['id']}", headers=headers).status_code == 200


def test_projects_measurable_completion_and_achievements(client, auth):
    headers, _ = auth
    today = date.today()
    project = client.post(
        "/api/projects",
        headers=headers,
        json={"name": "Demo API", "category": "Backend", "technologies": ["Python", "FastAPI"], "start_date": today.isoformat(), "deadline": (today + timedelta(days=30)).isoformat(), "status": "in_progress"},
    ).json()
    assert project["completion_percentage"] == 0

    m1 = client.post(f"/api/projects/{project['id']}/milestones", headers=headers, json={"title": "Schema", "completed": True}).json()
    m2 = client.post(f"/api/projects/{project['id']}/milestones", headers=headers, json={"title": "API"}).json()
    refreshed = client.get(f"/api/projects/{project['id']}", headers=headers).json()
    assert refreshed["completion_percentage"] == 50.0

    # Marking completed while milestones are open is corrected.
    forced = client.put(f"/api/projects/{project['id']}", headers=headers, json={"status": "completed"}).json()
    assert forced["effective_status"] == "in_progress"

    client.put(f"/api/milestones/{m2['id']}", headers=headers, json={"completed": True})
    finished = client.get(f"/api/projects/{project['id']}", headers=headers).json()
    assert finished["completion_percentage"] == 100.0
    assert finished["effective_status"] == "completed"

    achievements = client.get("/api/achievements", headers=headers).json()
    assert any(a["code"] == "first_project" and a["verified"] for a in achievements)

    summary = client.get("/api/achievements/summary", headers=headers).json()
    assert summary["xp_total"] >= 80
    assert summary["level"] >= 1

    # Manual achievement starts unverified and adds no XP until verified.
    before = summary["xp_total"]
    manual = client.post("/api/achievements", headers=headers, json={"title": "Manual badge", "xp": 50, "verified": False}).json()
    assert client.get("/api/achievements/summary", headers=headers).json()["xp_total"] == before
    client.put(f"/api/achievements/{manual['id']}", headers=headers, json={"verified": True})
    assert client.get("/api/achievements/summary", headers=headers).json()["xp_total"] == before + 50


def test_finance_metrics_budgets_and_goals(client, auth):
    headers, _ = auth
    today = date.today()
    tx1 = client.post("/api/finance/transactions", headers=headers, json={"type": "income", "category": "Internship", "amount": 20000, "transaction_date": today.isoformat(), "description": "Stipend"})
    assert tx1.status_code == 201, tx1.text
    client.post("/api/finance/transactions", headers=headers, json={"type": "income", "category": "Freelancing", "amount": 5000, "transaction_date": today.isoformat(), "description": "Gig"})
    client.post("/api/finance/transactions", headers=headers, json={"type": "expense", "category": "Courses", "amount": 2000, "transaction_date": today.isoformat(), "description": "Course"})
    client.post("/api/finance/transactions", headers=headers, json={"type": "expense", "category": "Certifications", "amount": 3000, "transaction_date": today.isoformat(), "description": "Exam"})
    client.post("/api/finance/transactions", headers=headers, json={"type": "expense", "category": "Internet", "amount": 1000, "transaction_date": today.isoformat(), "description": "Bill"})

    bad = client.post("/api/finance/transactions", headers=headers, json={"type": "expense", "category": "Unknown category", "amount": 100})
    assert bad.status_code == 422

    summary = client.get("/api/finance/summary", headers=headers).json()
    assert summary["monthly_income"] == 25000.0
    assert summary["monthly_expenses"] == 6000.0
    assert summary["net_savings"] == 19000.0
    assert summary["savings_rate"] == 76.0
    assert summary["total_education_expenditure"] == 5000.0
    assert summary["certification_expenditure"] == 3000.0
    assert summary["freelancing_income"] == 5000.0
    assert summary["net_worth"] == 19000.0
    assert len(summary["monthly_series"]) == 12

    month = today.strftime("%Y-%m")
    budget = client.post("/api/finance/budgets", headers=headers, json={"month": month, "category": "Courses", "amount_limit": 2500}).json()
    assert budget["spent"] == 2000.0
    duplicate = client.post("/api/finance/budgets", headers=headers, json={"month": month, "category": "Courses", "amount_limit": 3000})
    assert duplicate.status_code == 409

    goal = client.post("/api/finance/goals", headers=headers, json={"name": "Emergency fund", "goal_type": "emergency_fund", "target_amount": 10000, "current_amount": 4000}).json()
    assert goal["progress_percentage"] == 40.0

    category = client.post("/api/finance/categories", headers=headers, json={"name": "Books", "type": "expense"}).json()
    assert category["name"] == "Books"
    assert client.delete(f"/api/finance/categories/{category['id']}", headers=headers).status_code == 200


def test_habits_books_milestones_and_reviews(client, auth):
    headers, _ = auth
    today = date.today()
    habit = client.post("/api/habits", headers=headers, json={"name": "Read", "category": "reading", "frequency_per_week": 7}).json()
    for offset in range(3):
        client.post(f"/api/habits/{habit['id']}/logs", headers=headers, json={"log_date": (today - timedelta(days=offset)).isoformat(), "completed": True})
    habits = client.get("/api/habits", headers=headers).json()
    assert habits[0]["current_streak"] == 3

    book = client.post("/api/books", headers=headers, json={"title": "Clean Code", "author": "Robert Martin", "total_pages": 400, "pages_read": 400, "status": "completed", "completed_on": today.isoformat()}).json()
    assert book["status"] == "completed"

    milestone = client.post("/api/personal-milestones", headers=headers, json={"title": "First talk", "category": "english", "achieved": True, "achieved_on": today.isoformat()}).json()
    assert milestone["achieved"] is True

    week_start = today - timedelta(days=today.weekday())
    review = client.post(
        "/api/reviews",
        headers=headers,
        json={"review_type": "weekly", "period_start": week_start.isoformat(), "period_end": (week_start + timedelta(days=6)).isoformat(), "wins": "Good week", "rating": 4},
    )
    assert review.status_code == 201
    review = review.json()
    updated = client.post(
        "/api/reviews",
        headers=headers,
        json={"review_type": "weekly", "period_start": week_start.isoformat(), "period_end": (week_start + timedelta(days=6)).isoformat(), "wins": "Updated wins", "rating": 5},
    ).json()
    assert updated["id"] == review["id"]
    assert updated["wins"] == "Updated wins"
    assert len(client.get("/api/reviews?review_type=weekly", headers=headers).json()) == 1


def test_missed_targets_are_never_hidden(client, auth):
    headers, _ = auth
    today = date.today()
    goal = client.post(
        "/api/goals",
        headers=headers,
        json={"title": "Missed goal", "level": "yearly", "start_date": (today - timedelta(days=30)).isoformat(), "deadline": (today - timedelta(days=3)).isoformat(), "target_value": 10, "actual_value": 3},
    ).json()
    task = client.post("/api/tasks", headers=headers, json={"title": "Missed task", "task_date": (today - timedelta(days=2)).isoformat(), "planned_minutes": 60}).json()
    client.get("/api/tasks", headers=headers)

    data = client.get("/api/missed-targets", headers=headers).json()
    assert len(data["items"]) >= 2
    goal_item = next(i for i in data["items"] if i["source_type"] == "goal" and i["source_id"] == goal["id"])
    task_item = next(i for i in data["items"] if i["source_type"] == "task" and i["source_id"] == task["id"])
    assert goal_item["original_target"] == "10 units"
    assert task_item["planned_completion_date"] == (today - timedelta(days=2)).isoformat()

    updated = client.put(
        f"/api/missed-targets/{goal_item['id']}",
        headers=headers,
        json={"reason": "Poor time estimates", "time_management_issue": True, "corrective_action": "Plan smaller blocks", "new_deadline": (today + timedelta(days=14)).isoformat(), "final_outcome": "improved"},
    ).json()
    assert updated["final_outcome"] == "improved"

    manual = client.post("/api/missed-targets", headers=headers, json={"title": "Manual miss", "planned_completion_date": today.isoformat(), "reason": "Poor time estimates", "time_management_issue": True}).json()
    data2 = client.get("/api/missed-targets", headers=headers).json()
    assert any(p["type"] == "recurring_reason" for p in data2["patterns"])
    assert any("Time-management" in s for s in data2["suggestions"])
    assert client.delete(f"/api/missed-targets/{manual['id']}", headers=headers).status_code == 200


def test_user_isolation(client):
    headers_a, _ = register(client, "a@example.com")
    headers_b, _ = register(client, "b@example.com")
    today = date.today()
    goal = client.post("/api/goals", headers=headers_a, json={"title": "Private goal", "level": "yearly", "start_date": today.isoformat(), "deadline": (today + timedelta(days=30)).isoformat()}).json()
    assert client.get(f"/api/goals/{goal['id']}", headers=headers_b).status_code == 404
    assert client.put(f"/api/goals/{goal['id']}", headers=headers_b, json={"title": "Hacked"}).status_code == 404
    assert client.delete(f"/api/goals/{goal['id']}", headers=headers_b).status_code == 404
    assert client.get("/api/goals", headers=headers_b).json() == []
    assert client.get("/api/goals", headers=headers_a).json()[0]["title"] == "Private goal"


def test_demo_data_dashboards_analytics_export_and_clear(client, auth):
    headers, _ = auth
    seeded = client.post("/api/demo/seed", headers=headers)
    assert seeded.status_code == 200, seeded.text
    assert client.post("/api/demo/seed", headers=headers).status_code == 409

    dash = client.get("/api/dashboard", headers=headers).json()
    assert dash["has_data"] is True
    assert dash["today"]["total"] >= 2
    assert len(dash["tracks"]) == 2
    assert dash["week"]["study_hours"] > 0
    assert dash["month"]["finance"]["income"] > 0
    assert dash["xp"]["xp_total"] > 0

    today = date.today()
    analytics = client.get(f"/api/analytics?date_from={(today - timedelta(days=29)).isoformat()}&date_to={today.isoformat()}", headers=headers).json()
    assert analytics["has_data"] is True
    assert len(analytics["daily_series"]) == 30
    assert analytics["summary"]["study_hours"] > 0
    assert len(analytics["tracks"]) == 2
    assert len(analytics["finance_monthly"]) >= 1
    assert analytics["goal_stats"]["total"] >= 1

    weekly = client.get("/api/weekly", headers=headers).json()
    assert weekly["has_data"] is True
    assert weekly["study_hours"] > 0
    assert len(weekly["track_comparison"]) == 2
    assert weekly["review"] is not None

    monthly = client.get("/api/monthly", headers=headers).json()
    assert monthly["has_data"] is True
    assert len(monthly["comparison"]) == 6
    assert monthly["finance"]["income"] > 0

    annual = client.get("/api/annual", headers=headers).json()
    assert annual["has_data"] is True
    assert len(annual["monthly"]) == 12

    for entity in ["goals", "tasks", "sessions", "skills", "assessments", "projects", "transactions", "achievements", "reviews", "missed-targets", "books", "habits"]:
        response = client.get(f"/api/export/{entity}", headers=headers)
        assert response.status_code == 200, entity
        assert "text/csv" in response.headers["content-type"]
        assert len(response.text) > 10

    cleared = client.delete("/api/demo/clear", headers=headers)
    assert cleared.status_code == 200
    dash2 = client.get("/api/dashboard", headers=headers).json()
    assert dash2["has_data"] is False
    assert client.get("/api/tracks", headers=headers).json() == []
    assert client.get("/api/skills", headers=headers).json() == []
    assert client.get("/api/goals", headers=headers).json() == []


def test_currency_preference_validation_and_demo_scaling(client):
    npr_headers, npr_user = register(client, "npr@example.com", "password123", "NPR User")
    assert npr_user["currency"] == "NPR"

    # Only NPR and USD are supported; INR is no longer accepted.
    assert client.put("/api/settings", headers=npr_headers, json={"currency": "INR"}).status_code == 422
    assert client.put("/api/settings", headers=npr_headers, json={"currency": "EUR"}).status_code == 422

    assert client.post("/api/demo/seed", headers=npr_headers).status_code == 200
    npr_dash = client.get("/api/dashboard", headers=npr_headers).json()

    usd_headers, usd_user = register(client, "usd@example.com", "password123", "USD User")
    assert usd_user["currency"] == "NPR"
    switched = client.put("/api/settings", headers=usd_headers, json={"currency": "usd"})
    assert switched.status_code == 200, switched.text
    assert switched.json()["currency"] == "USD"
    assert client.post("/api/demo/seed", headers=usd_headers).status_code == 200
    usd_dash = client.get("/api/dashboard", headers=usd_headers).json()

    assert npr_dash["month"]["finance"]["income"] > 0
    assert abs(usd_dash["month"]["finance"]["income"] - npr_dash["month"]["finance"]["income"] * 0.1) < 0.01
    assert abs(usd_dash["month"]["finance"]["expenses"] - npr_dash["month"]["finance"]["expenses"] * 0.1) < 0.01


def test_custom_categories_and_goal_types(client, auth):
    headers, _ = auth
    today = date.today()

    habit = client.post("/api/habits", headers=headers, json={"name": "German vocabulary", "category": "language practice", "frequency_per_week": 5})
    assert habit.status_code == 201, habit.text
    assert habit.json()["category"] == "language practice"

    milestone = client.post("/api/personal-milestones", headers=headers, json={"title": "Give a conference talk", "category": "public speaking"})
    assert milestone.status_code == 201, milestone.text
    assert milestone.json()["category"] == "public speaking"

    achievement = client.post("/api/achievements", headers=headers, json={"title": "Published a paper", "category": "Research", "xp": 25, "achieved_on": today.isoformat()})
    assert achievement.status_code == 201, achievement.text
    assert achievement.json()["category"] == "Research"

    goal = client.post("/api/finance/goals", headers=headers, json={"name": "Laptop fund", "goal_type": "laptop_fund", "target_amount": 1500, "current_amount": 300})
    assert goal.status_code == 201, goal.text
    assert goal.json()["goal_type"] == "laptop_fund"

    category = client.post("/api/finance/categories", headers=headers, json={"name": "Visa fees", "type": "expense"})
    assert category.status_code == 201, category.text
    transaction = client.post("/api/finance/transactions", headers=headers, json={"type": "expense", "category": "Visa fees", "amount": 185, "transaction_date": today.isoformat()})
    assert transaction.status_code == 201, transaction.text


def test_settings_and_custom_track(client, auth):
    headers, _ = auth
    updated = client.put("/api/settings", headers=headers, json={"daily_study_hours": 3.5, "planned_study_days": [0, 1, 2, 3, 4], "gamification_enabled": False, "modules": {"reading": True, "chess": False}}).json()
    assert updated["daily_study_hours"] == 3.5
    assert updated["planned_study_days"] == [0, 1, 2, 3, 4]
    assert updated["gamification_enabled"] is False

    track = client.post("/api/tracks", headers=headers, json={"name": "Cloud Engineering", "description": "AWS and Kubernetes", "color": "#f59e0b", "icon": "cloud"}).json()
    assert track["name"] == "Cloud Engineering"
    skill = client.post("/api/skills", headers=headers, json={"track_id": track["id"], "name": "Kubernetes"}).json()
    assert skill["track_id"] == track["id"]
    assert client.delete(f"/api/tracks/{track['id']}", headers=headers).status_code == 409
    client.delete(f"/api/skills/{skill['id']}", headers=headers)
    assert client.delete(f"/api/tracks/{track['id']}", headers=headers).status_code == 200
