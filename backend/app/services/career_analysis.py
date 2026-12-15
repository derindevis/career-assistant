"""Evidence-based resume analysis and transparent deterministic job matching."""

from __future__ import annotations

import re
from functools import lru_cache
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from backend.app.services.ollama import OllamaResponseError, generate_json


class EvidenceItem(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    category: str = Field(min_length=1, max_length=60)
    evidence: str = Field(min_length=1, max_length=220)


class ResumeAnalysis(BaseModel):
    summary: str = Field(min_length=1, max_length=700)
    skills: list[EvidenceItem] = Field(default_factory=list)
    education: list[EvidenceItem] = Field(default_factory=list)
    projects: list[EvidenceItem] = Field(default_factory=list)
    experience: list[EvidenceItem] = Field(default_factory=list)
    certifications: list[EvidenceItem] = Field(default_factory=list)
    strengths: list[EvidenceItem] = Field(default_factory=list)
    improvement_areas: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)


class ResumeNarrative(BaseModel):
    """Narrative-only model output; factual skills are extracted deterministically."""

    summary: str = Field(min_length=10, max_length=700)
    strengths: list[str] = Field(default_factory=list, max_length=5)
    improvement_areas: list[str] = Field(min_length=1, max_length=6)
    missing_information: list[str] = Field(default_factory=list, max_length=5)


class MatchedSkill(BaseModel):
    name: str
    evidence: str


class JobMatch(BaseModel):
    role_title: str
    required_skills: list[str]
    matched_skills: list[MatchedSkill]
    missing_or_unverified_skills: list[str]
    match_percentage: int = Field(ge=0, le=100)
    scoring_explanation: str
    recommendations: list[str]


ROLE_REQUIREMENTS: dict[str, list[str]] = {
    "AI Engineer (entry level)": ["Python", "Machine Learning", "APIs", "Git", "SQL"],
    "Machine Learning Engineer (entry level)": ["Python", "Machine Learning", "Statistics", "SQL", "Git"],
    "Python Developer (entry level)": ["Python", "APIs", "SQL", "Git", "Testing"],
    "Data Analyst / Junior Data Scientist": ["Python", "SQL", "Statistics", "Data Visualization", "Excel"],
    "Junior Software Engineer": ["Programming", "Data Structures", "Git", "Testing", "SQL"],
    "Full-Stack Developer (entry level)": ["JavaScript", "HTML", "CSS", "APIs", "Git"],
}

SKILL_ALIASES: dict[str, tuple[str, ...]] = {
    "Python": ("python",),
    "Machine Learning": ("machine learning", "ml", "scikit-learn", "tensorflow", "pytorch"),
    "APIs": ("api", "rest", "fastapi", "flask", "django"),
    "Git": ("git", "github", "gitlab"),
    "SQL": ("sql", "mysql", "postgresql", "sqlite"),
    "Statistics": ("statistics", "statistical", "probability"),
    "Testing": ("testing", "pytest", "unit test", "jest"),
    "Data Visualization": ("data visualization", "matplotlib", "seaborn", "power bi", "tableau"),
    "Excel": ("excel", "spreadsheet"),
    "Programming": ("programming", "software development"),
    "Data Structures": ("data structures", "algorithms", "algorithm"),
    "JavaScript": ("javascript", "typescript", "react", "node.js"),
    "HTML": ("html",),
    "CSS": ("css",),
    "Video Editing": ("video editing", "video editor", "editing videos", "premiere pro", "adobe premiere", "final cut pro", "davinci resolve", "capcut"),
    "Content Creation": ("content creation", "content creator", "content writing", "video production"),
    "Motion Graphics": ("motion graphics", "motion design", "after effects", "adobe after effects"),
    "Graphic Design": ("graphic design", "graphic designer", "canva", "coreldraw"),
    "UI/UX Design": ("ui/ux", "ui design", "ux design", "user experience design", "figma", "wireframing", "prototyping"),
    "Adobe Photoshop": ("photoshop", "adobe photoshop", "photo editing", "photo retouching"),
    "Adobe Illustrator": ("adobe illustrator", "vector illustration"),
    "Photography": ("photography", "photographer", "videography", "camera operation"),
    "Copywriting": ("copywriting", "copywriter", "content writer"),
    "Social Media": ("social media", "social media marketing", "social media management", "instagram marketing", "youtube channel"),
    "SEO": ("seo", "search engine optimization", "keyword research"),
    "Digital Marketing": ("digital marketing", "email marketing", "google ads", "facebook ads", "meta ads"),
    "Project Management": ("project management", "agile", "scrum", "kanban", "jira"),
    "Communication": ("communication", "verbal communication", "written communication", "presentation skills"),
    "Teamwork": ("teamwork", "collaboration", "cross-functional"),
    "Customer Service": ("customer service", "customer support", "client servicing"),
    "Sales": ("sales", "business development", "lead generation"),
    "Data Entry": ("data entry", "data cleaning", "data collection"),
    "Microsoft Office": ("microsoft office", "ms office", "microsoft word", "powerpoint", "google sheets"),
    "Docker": ("docker", "containerization", "kubernetes", "k8s"),
    "Cloud Platforms": ("aws", "azure", "gcp", "google cloud", "cloud computing"),
    "Linux": ("linux", "ubuntu", "bash scripting", "shell scripting"),
    "Generative AI": ("generative ai", "genai", "llm", "large language model", "prompt engineering", "langchain", "langgraph", "rag", "retrieval augmented generation"),
    "Deep Learning": ("deep learning", "neural networks", "computer vision", "nlp", "natural language processing"),
    "Data Engineering": ("data engineering", "etl", "data pipelines", "airflow", "spark"),
}


@lru_cache(maxsize=None)
def _alias_pattern(alias: str) -> re.Pattern[str]:
    """Match a skill term as a whole word (allowing a plural 's'), not inside another word."""
    return re.compile(rf"(?<![A-Za-z0-9]){re.escape(alias.strip())}s?(?![A-Za-z0-9])", re.IGNORECASE)


MAX_ANALYSIS_CHARS = 6000
ANALYSIS_NUM_CTX = 4096
ANALYSIS_NUM_PREDICT = 1400


def analyse_resume(resume_text: str) -> ResumeAnalysis:
    """Combine deterministic skill extraction with a bounded local-model narrative."""
    skills = extract_resume_skills(resume_text)
    narrative = _generate_narrative(resume_text)
    return ResumeAnalysis(
        summary=narrative.summary,
        skills=skills,
        strengths=[_strength_item(item) for item in narrative.strengths],
        improvement_areas=narrative.improvement_areas,
        missing_information=narrative.missing_information,
    )


def _generate_narrative(resume_text: str) -> ResumeNarrative:
    prompt = _analysis_prompt(resume_text)
    schema = ResumeNarrative.model_json_schema()
    try:
        return ResumeNarrative.model_validate(
            generate_json(
                prompt=prompt,
                schema=schema,
                num_ctx=ANALYSIS_NUM_CTX,
                num_predict=ANALYSIS_NUM_PREDICT,
            )
        )
    except (ValidationError, OllamaResponseError) as first_error:
        repair_prompt = (
            f"{prompt}\n\nYour prior result was invalid: {first_error}. Return only JSON conforming to the supplied schema. "
            "The summary must be present and improvement_areas must contain 2–5 concrete items. Never invent facts."
        )
        try:
            return ResumeNarrative.model_validate(
                generate_json(
                    prompt=prompt,
                    schema=schema,
                    retry_prompt=repair_prompt,
                    num_ctx=ANALYSIS_NUM_CTX,
                    num_predict=ANALYSIS_NUM_PREDICT,
                )
            )
        except (ValidationError, OllamaResponseError) as second_error:
            raise OllamaResponseError("The local model could not produce a valid resume analysis after one retry.") from second_error


def _strength_item(text: str) -> EvidenceItem:
    cleaned = " ".join(text.split())
    return EvidenceItem(name=cleaned[:100] or "Strength", category="Strength", evidence=cleaned[:220] or "Noted in the resume.")


_SKILL_HEADING = re.compile(
    r"^(?:technical\s+skills?|skills?(?:\s*(?:&|and)\s*tools)?|skill\s+set|key\s+skills|"
    r"core\s+competencies|technologies|tech\s+stack)$",
    re.IGNORECASE,
)
_COMMON_HEADING = re.compile(
    r"^(?:objective|summary|profile|about(?:\s+me)?|education|experience|work\s+experience|"
    r"professional\s+experience|projects?|certifications?|achievements?|awards?|publications?|"
    r"languages?|interests|hobbies|activities|volunteer(?:ing)?|references?|contact|personal\s+details)$",
    re.IGNORECASE,
)


def extract_resume_skills(resume_text: str) -> list[EvidenceItem]:
    """Deterministically collect evidenced skills from aliases and an explicit skills section."""
    skills: list[EvidenceItem] = []
    seen: set[str] = set()

    def add(item: EvidenceItem) -> None:
        key = re.sub(r"\s+", " ", item.name.strip().lower())
        if not key or key in seen:
            return
        seen.add(key)
        skills.append(item)

    for skill in SKILL_ALIASES:
        evidence = _find_evidence(skill, resume_text)
        if evidence:
            add(EvidenceItem(name=skill, category="Technical", evidence=evidence[:220]))

    for item in _skills_from_section(resume_text):
        add(item)
    return skills


def _heading_text(line: str) -> str:
    return line.strip().strip(":").strip(" -–—•*")


def _is_section_heading(line: str) -> bool:
    stripped = _heading_text(line)
    if not stripped or len(stripped) > 50:
        return False
    if _SKILL_HEADING.match(stripped) or _COMMON_HEADING.match(stripped):
        return True
    letters = [character for character in stripped if character.isalpha()]
    return bool(letters) and stripped.upper() == stripped and "," not in stripped and len(stripped.split()) <= 6


def _skills_from_section(resume_text: str) -> list[EvidenceItem]:
    items: list[EvidenceItem] = []
    in_skills_section = False
    for raw_line in resume_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if _SKILL_HEADING.match(_heading_text(line)):
            in_skills_section = True
            continue
        if in_skills_section and _is_section_heading(line):
            in_skills_section = False
            continue
        if not in_skills_section:
            continue
        category = "Technical"
        content = line
        if ":" in line:
            label, rest = line.split(":", 1)
            if rest.strip() and len(label.strip()) <= 60:
                category = label.strip(" -–—•*") or category
                content = rest
        evidence = line[:220]
        for raw_skill in re.split(r"[,;|·•]", content):
            name = raw_skill.strip(" \t-–—•*")
            if not name or len(name) > 100 or len(name.split()) > 8:
                continue
            items.append(EvidenceItem(name=name, category=category[:60], evidence=evidence))
            if len(items) >= 30:
                return items
    return items


def match_role(*, resume_text: str, role_title: str, job_description: str | None = None) -> JobMatch:
    """Calculate a transparent match strictly from evidenced text and curated requirements."""
    required_skills = ROLE_REQUIREMENTS.get(role_title)
    if required_skills is None:
        if not job_description or not job_description.strip():
            raise ValueError("For a custom role, provide a job description containing required skills.")
        required_skills = _skills_from_job_description(f"{role_title}\n{job_description}")
        if not required_skills:
            raise ValueError(
                "No supported skill terms were found in the custom role title or job description. "
                "Mention concrete skills or tools such as Python, SQL, Video Editing, Photoshop, Communication, or Project Management."
            )

    matches: list[MatchedSkill] = []
    missing: list[str] = []
    for skill in required_skills:
        evidence = _find_evidence(skill, resume_text)
        if evidence:
            matches.append(MatchedSkill(name=skill, evidence=evidence))
        else:
            missing.append(skill)

    score = round((len(matches) / len(required_skills)) * 100)
    return JobMatch(
        role_title=role_title,
        required_skills=required_skills,
        matched_skills=matches,
        missing_or_unverified_skills=missing,
        match_percentage=score,
        scoring_explanation=(
            f"{len(matches)} of {len(required_skills)} required skills were evidenced in the uploaded resume. "
            "This is a transparent skill-coverage estimate, not a hiring probability."
        ),
        recommendations=[f"Build or describe evidence for {skill}." for skill in missing],
    )


def _analysis_prompt(resume_text: str) -> str:
    return f"""Analyse the resume text below. Return only JSON matching the provided schema.
Rules: use only explicit resume evidence; do not invent skills, education, experience, achievements, dates, or credentials.
- summary: 2–3 concise sentences about the candidate's background, focus, and strongest evidence.
- strengths: up to 5 short, evidence-backed strengths as plain strings.
- improvement_areas: 2–5 concrete, actionable improvements based on missing or unclear information; never make negative personal claims.
- missing_information: up to 5 items a recruiter would expect that are absent from the resume.

RESUME TEXT:
{resume_text[:MAX_ANALYSIS_CHARS]}
"""


def _skills_from_job_description(job_description: str) -> list[str]:
    return [skill for skill, aliases in SKILL_ALIASES.items() if any(_alias_pattern(alias).search(job_description) for alias in aliases)]


def _find_evidence(skill: str, resume_text: str) -> str | None:
    aliases = SKILL_ALIASES.get(skill, (skill.lower(),))
    for alias in aliases:
        match = _alias_pattern(alias).search(resume_text)
        if match:
            start = resume_text.rfind("\n", 0, match.start()) + 1
            end = resume_text.find("\n", match.end())
            return resume_text[start : len(resume_text) if end == -1 else end].strip()[:220]
    return None
