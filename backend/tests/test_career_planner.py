from backend.app.services.career_planner import MAX_PLAN_WEEKS, create_career_plan


def test_planner_prioritises_focus_gaps_first() -> None:
    plan = create_career_plan("Python Developer (entry level)", ["SQL", "Testing"], weekly_hours=5)
    assert plan.tasks
    assert plan.total_weeks == len(plan.tasks)
    assert [task.title for task in plan.tasks[:2]] == ["SQL", "Testing"]
    assert all(task.focus_gap for task in plan.tasks[:2])
    assert not all(task.focus_gap for task in plan.tasks)
    assert plan.focus_topics == ["SQL", "Testing"]
    assert all(task.study_hours == 5 for task in plan.tasks)
    assert all(task.focus == "Learn and apply" for task in plan.tasks)


def test_low_weekly_hours_spread_each_topic_over_two_weeks() -> None:
    plan = create_career_plan("Python Developer (entry level)", ["SQL"], weekly_hours=2)
    assert plan.total_weeks == 10
    assert [task.week for task in plan.tasks] == list(range(1, 11))
    assert plan.tasks[0].title == plan.tasks[1].title == "SQL"
    assert [task.focus for task in plan.tasks[:2]] == ["Learn the core concepts", "Apply and build evidence"]
    assert all(task.study_hours == 2 for task in plan.tasks)
    assert all(task.deliverable for task in plan.tasks)


def test_planner_accepts_extra_gap_skills_outside_the_role_template() -> None:
    plan = create_career_plan("Python Developer (entry level)", ["SQL", "Docker"], weekly_hours=8)
    titles = [task.title for task in plan.tasks]
    assert titles[:2] == ["SQL", "Docker"]
    docker_task = plan.tasks[1]
    assert docker_task.focus_gap is True
    assert "Docker" in docker_task.objective
    assert "Docker" in docker_task.practice
    assert "Docker" in plan.focus_topics


def test_planner_is_bounded_to_twelve_weeks() -> None:
    extra_gaps = [f"Gap {index}" for index in range(10)]
    plan = create_career_plan("Python Developer (entry level)", extra_gaps, weekly_hours=2)
    assert len(plan.tasks) == MAX_PLAN_WEEKS
    assert [task.week for task in plan.tasks] == list(range(1, MAX_PLAN_WEEKS + 1))
    assert plan.total_weeks == MAX_PLAN_WEEKS
