"""Editable, template-led roadmaps for supported entry-level roles."""

from __future__ import annotations

from pydantic import BaseModel, Field

from backend.app.services.career_analysis import ROLE_REQUIREMENTS


class RoadmapStage(BaseModel):
    topic: str
    objective: str
    key_concepts: list[str] = Field(default_factory=list)
    suggested_practice: str
    deliverable: str = ""
    estimated_time: str = ""
    highlighted: bool = False
    complete: bool = False
    sources: list[str] = Field(default_factory=list)


class Roadmap(BaseModel):
    role_title: str
    stages: list[RoadmapStage] = Field(min_length=1)
    note: str
    personalized: bool = False


class _SkillGuide(BaseModel):
    objective: str
    key_concepts: list[str]
    suggested_practice: str
    deliverable: str
    estimated_time: str


SKILL_GUIDES: dict[str, _SkillGuide] = {
    "Python": _SkillGuide(
        objective="Write clear, tested Python programs and explain how functions, collections, and modules fit together.",
        key_concepts=[
            "Functions, arguments, and return values",
            "Lists, dictionaries, sets, and comprehensions",
            "Modules, packages, and virtual environments",
            "Exceptions and file handling",
        ],
        suggested_practice="Build a small command-line tool that reads a CSV file, processes rows, and prints a summary; add pytest tests for normal inputs and edge cases.",
        deliverable="A tested command-line project with a README explaining setup and example output.",
        estimated_time="1-2 weeks",
    ),
    "SQL": _SkillGuide(
        objective="Query relational data confidently and explain joins, filters, grouping, and basic schema design.",
        key_concepts=[
            "SELECT, WHERE, and ORDER BY",
            "INNER JOIN and LEFT JOIN behaviour",
            "GROUP BY and aggregate functions",
            "Primary keys, foreign keys, and indexes",
        ],
        suggested_practice="Load a sample dataset and write queries for filtering, joins, grouping, and a summary report; explain each query in plain language.",
        deliverable="A short SQL workbook with about ten documented queries against a sample database.",
        estimated_time="1-2 weeks",
    ),
    "Git": _SkillGuide(
        objective="Track work with clear commits, branches, and pull-request style collaboration.",
        key_concepts=[
            "init, clone, add, commit, status, and log",
            "Branching and merging",
            "Resolving merge conflicts",
            "Remote repositories and pull requests",
        ],
        suggested_practice="Create a repository, work on a feature branch, open a pull request, and write a clear README with meaningful commits.",
        deliverable="A clean repository with meaningful commit history, a feature branch, and a project README.",
        estimated_time="3-5 days",
    ),
    "APIs": _SkillGuide(
        objective="Design, build, and document small HTTP APIs that validate input and return consistent responses.",
        key_concepts=[
            "HTTP methods, status codes, and headers",
            "REST resources and JSON request/response bodies",
            "Input validation and error handling",
            "API documentation and endpoint testing",
        ],
        suggested_practice="Build and document a small REST endpoint with input validation, clear error responses, and tests for success and failure cases.",
        deliverable="A documented REST API endpoint with sample requests, responses, and automated tests.",
        estimated_time="1-2 weeks",
    ),
    "Testing": _SkillGuide(
        objective="Protect behaviour with automated tests that cover normal, boundary, and failure cases.",
        key_concepts=[
            "Unit tests vs integration tests",
            "Arrange, act, assert test structure",
            "Edge cases and error paths",
            "Running tests repeatably and reading failures",
        ],
        suggested_practice="Add unit and edge-case tests to a small project, fix any bugs the tests reveal, and summarise what each test protects.",
        deliverable="A project with a working automated test suite and a short note on bugs caught.",
        estimated_time="3-5 days",
    ),
    "Machine Learning": _SkillGuide(
        objective="Train and evaluate a simple supervised model with a clear train/validation/test split.",
        key_concepts=[
            "Supervised vs unsupervised learning",
            "Train, validation, and test splits",
            "Classification and regression metrics",
            "Overfitting, regularization, and baselines",
        ],
        suggested_practice="Train a classifier on a small public dataset, compare two models, and report precision, recall, and F1 on a held-out test set.",
        deliverable="A notebook or script with a documented model comparison and evaluation report.",
        estimated_time="2-3 weeks",
    ),
    "Statistics": _SkillGuide(
        objective="Use descriptive statistics and basic probability to interpret data and communicate uncertainty.",
        key_concepts=[
            "Mean, median, variance, and standard deviation",
            "Distributions and sampling",
            "Correlation vs causation",
            "Confidence intervals and hypothesis-testing basics",
        ],
        suggested_practice="Take a small dataset, summarise its distribution, and explain one comparison using averages and spread.",
        deliverable="A one-page analysis with charts and a plain-language interpretation.",
        estimated_time="1-2 weeks",
    ),
    "Data Visualization": _SkillGuide(
        objective="Choose clear charts and build dashboards that answer specific questions.",
        key_concepts=[
            "Chart types and when to use them",
            "Labels, scales, and visual hierarchy",
            "Dashboards and interactive filters",
            "Telling a story with data",
        ],
        suggested_practice="Build a small dashboard from a public dataset with at least three charts and a short takeaway for each.",
        deliverable="A dashboard or notebook with three charts and written insights.",
        estimated_time="1 week",
    ),
    "Excel": _SkillGuide(
        objective="Clean, analyse, and summarise tabular data using formulas, pivot tables, and lookup functions.",
        key_concepts=[
            "Formulas and cell references",
            "Sorting, filtering, and pivot tables",
            "VLOOKUP/XLOOKUP and conditional formulas",
            "Basic charts and number formatting",
        ],
        suggested_practice="Clean a messy spreadsheet, build a pivot summary, and add a simple chart that answers a business question.",
        deliverable="A cleaned workbook with a pivot summary, a chart, and a short explanation.",
        estimated_time="1 week",
    ),
    "Programming": _SkillGuide(
        objective="Translate problems into small, testable functions and reason about control flow.",
        key_concepts=[
            "Variables, types, and operators",
            "Conditionals and loops",
            "Functions and problem decomposition",
            "Debugging and basic complexity",
        ],
        suggested_practice="Solve five small coding problems and explain your approach, edge cases, and complexity for each.",
        deliverable="A repository of solved practice problems with short written explanations.",
        estimated_time="1-2 weeks",
    ),
    "Data Structures": _SkillGuide(
        objective="Choose suitable data structures and reason about their time and space costs.",
        key_concepts=[
            "Arrays, linked lists, stacks, and queues",
            "Hash tables and sets",
            "Trees, heaps, and binary search",
            "Big-O time and space analysis",
        ],
        suggested_practice="Implement a stack, a hash-table-based counter, and a binary search, then state the complexity of each operation.",
        deliverable="A notes file with implementations and complexity explanations.",
        estimated_time="2 weeks",
    ),
    "JavaScript": _SkillGuide(
        objective="Write modern JavaScript for browser and server tasks, including async code and DOM interaction.",
        key_concepts=[
            "Variables, functions, and array methods",
            "Objects, classes, and modules",
            "Promises and async/await",
            "DOM events and fetch requests",
        ],
        suggested_practice="Build a small interactive page that fetches data, updates the DOM, and handles loading and error states.",
        deliverable="A working front-end mini-project with error handling and a README.",
        estimated_time="1-2 weeks",
    ),
    "HTML": _SkillGuide(
        objective="Structure accessible web pages with semantic elements and forms.",
        key_concepts=[
            "Semantic elements and document structure",
            "Links, images, and lists",
            "Forms, labels, and inputs",
            "Accessibility basics",
        ],
        suggested_practice="Build a multi-section project page using semantic HTML and an accessible contact form.",
        deliverable="A valid HTML page that passes basic accessibility checks.",
        estimated_time="3-5 days",
    ),
    "CSS": _SkillGuide(
        objective="Style responsive layouts with modern CSS including flexbox, grid, and media queries.",
        key_concepts=[
            "Selectors, cascade, and box model",
            "Flexbox and CSS grid",
            "Responsive design and media queries",
            "Typography, colour, and spacing",
        ],
        suggested_practice="Style a project page for mobile and desktop using flexbox or grid and a small set of reusable classes.",
        deliverable="A responsive page whose layout works at mobile and desktop widths.",
        estimated_time="1 week",
    ),
}


def generate_roadmap(role_title: str, skill_gaps: list[str] | None = None) -> Roadmap:
    required = ROLE_REQUIREMENTS.get(role_title)
    if required is None:
        raise ValueError("Choose one of the supported roadmap roles.")
    gaps = {gap.lower() for gap in (skill_gaps or [])}
    stages = [
        RoadmapStage(
            topic=skill,
            objective=guide.objective,
            key_concepts=guide.key_concepts,
            suggested_practice=guide.suggested_practice,
            deliverable=guide.deliverable,
            estimated_time=guide.estimated_time,
            highlighted=skill.lower() in gaps,
        )
        for skill in required
        for guide in [_guide_for(skill)]
    ]
    return Roadmap(
        role_title=role_title,
        stages=stages,
        note="Work through the stages in order. Each stage lists what to learn, a practice task, and a deliverable to prove your skill. Highlighted stages are focus gaps from your latest job match, not a hiring decision.",
    )


def _guide_for(skill: str) -> _SkillGuide:
    return SKILL_GUIDES.get(
        skill,
        _SkillGuide(
            objective=f"Build entry-level evidence for {skill}.",
            key_concepts=[f"Core concepts of {skill}", f"Common tools for {skill}", f"How {skill} is used in a real project"],
            suggested_practice=f"Create a focused mini-project or study note that demonstrates {skill}.",
            deliverable=f"A small project or documented study note that shows {skill}.",
            estimated_time="1-2 weeks",
        ),
    )
