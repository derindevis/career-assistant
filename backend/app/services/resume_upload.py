"""Validation, storage, and text extraction for a single local resume PDF."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

import pymupdf


MAX_UPLOAD_BYTES = 5 * 1024 * 1024
PDF_MIME_TYPES = {"application/pdf", "application/x-pdf"}
TEXT_PREVIEW_CHARACTERS = 2_000


class ResumeUploadError(ValueError):
    """Expected client-facing validation or extraction error."""


@dataclass(frozen=True)
class ResumeExtractionResult:
    filename: str
    extraction_status: str
    text_preview: str
    character_count: int
    message: str


def process_resume_pdf(
    *,
    original_filename: str | None,
    content_type: str | None,
    content: bytes,
    uploads_directory: Path,
) -> ResumeExtractionResult:
    """Validate a PDF, extract text, and replace the prior active local resume."""
    _validate_upload(original_filename, content_type, content)
    extracted_text = _extract_text(content)

    uploads_directory.mkdir(parents=True, exist_ok=True)
    safe_filename = f"{uuid4().hex}.pdf"
    target_path = uploads_directory / safe_filename
    temporary_path = uploads_directory / f"{safe_filename}.uploading"
    try:
        temporary_path.write_bytes(content)
        os.replace(temporary_path, target_path)
    finally:
        temporary_path.unlink(missing_ok=True)
    _remove_other_resumes(uploads_directory, keep=target_path)

    if not extracted_text:
        return ResumeExtractionResult(
            filename=safe_filename,
            extraction_status="empty_or_scanned",
            text_preview="",
            character_count=0,
            message="No selectable text was found. This PDF may be scanned or empty; OCR is not included in this app.",
        )

    return ResumeExtractionResult(
        filename=safe_filename,
        extraction_status="extracted",
        text_preview=extracted_text[:TEXT_PREVIEW_CHARACTERS],
        character_count=len(extracted_text),
        message="Text extracted successfully. The preview is limited for privacy and readability.",
    )


def get_active_resume_text(uploads_directory: Path) -> str:
    """Read the newest active local resume without exposing a filesystem path."""
    candidates: list[tuple[int, Path]] = []
    for path in uploads_directory.glob("*.pdf"):
        try:
            if path.is_file():
                candidates.append((path.stat().st_mtime_ns, path))
        except FileNotFoundError:
            continue
    candidates.sort(key=lambda item: item[0], reverse=True)
    if not candidates:
        raise ResumeUploadError("Upload a text-based PDF resume before running this action.")
    for _, resume_path in candidates:
        try:
            content = resume_path.read_bytes()
        except FileNotFoundError:
            continue
        extracted_text = _extract_text(content)
        if not extracted_text:
            raise ResumeUploadError("The active resume has no selectable text. OCR is not included in this app.")
        return extracted_text
    raise ResumeUploadError("Upload a text-based PDF resume before running this action.")


def _validate_upload(filename: str | None, content_type: str | None, content: bytes) -> None:
    if not filename or Path(filename).suffix.lower() != ".pdf":
        raise ResumeUploadError("Please upload a PDF file.")
    if content_type not in PDF_MIME_TYPES:
        raise ResumeUploadError("The uploaded file must have a PDF content type.")
    if not content:
        raise ResumeUploadError("The uploaded PDF is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise ResumeUploadError("The PDF must be 5 MB or smaller.")
    if not content.startswith(b"%PDF-"):
        raise ResumeUploadError("The uploaded file does not contain valid PDF data.")


def _extract_text(content: bytes) -> str:
    try:
        with pymupdf.open(stream=content, filetype="pdf") as document:
            return "\n".join(page.get_text("text") for page in document).strip()
    except Exception as error:
        raise ResumeUploadError("The PDF could not be read. Upload a valid, unencrypted PDF.") from error


def _remove_other_resumes(uploads_directory: Path, *, keep: Path) -> None:
    for existing_file in uploads_directory.glob("*.pdf"):
        if existing_file != keep and existing_file.is_file():
            existing_file.unlink(missing_ok=True)
