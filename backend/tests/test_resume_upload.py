from pathlib import Path

import pymupdf
import pytest

from backend.app.services.resume_upload import (
    MAX_UPLOAD_BYTES,
    ResumeUploadError,
    process_resume_pdf,
)


def make_pdf_bytes(text: str = "Python developer") -> bytes:
    document = pymupdf.open()
    page = document.new_page()
    if text:
        page.insert_text((72, 72), text)
    content = document.tobytes()
    document.close()
    return content


def upload(content: bytes, directory: Path, filename: str = "resume.pdf"):
    return process_resume_pdf(
        original_filename=filename,
        content_type="application/pdf",
        content=content,
        uploads_directory=directory,
    )


def test_text_pdf_extracts_and_uses_safe_generated_filename(tmp_path: Path) -> None:
    result = upload(make_pdf_bytes("Python and SQL"), tmp_path, "../../unsafe resume.pdf")

    assert result.extraction_status == "extracted"
    assert "Python and SQL" in result.text_preview
    assert result.filename.endswith(".pdf")
    assert "/" not in result.filename
    assert (tmp_path / result.filename).is_file()


def test_non_pdf_content_is_rejected(tmp_path: Path) -> None:
    with pytest.raises(ResumeUploadError, match="valid PDF data"):
        upload(b"not a PDF", tmp_path)


def test_oversized_pdf_is_rejected(tmp_path: Path) -> None:
    oversized_content = b"%PDF-" + (b"a" * MAX_UPLOAD_BYTES)

    with pytest.raises(ResumeUploadError, match="5 MB or smaller"):
        upload(oversized_content, tmp_path)


def test_empty_or_scanned_pdf_returns_clear_status(tmp_path: Path) -> None:
    result = upload(make_pdf_bytes(""), tmp_path)

    assert result.extraction_status == "empty_or_scanned"
    assert result.text_preview == ""
    assert "OCR is not included" in result.message


def test_new_upload_replaces_previous_active_resume(tmp_path: Path) -> None:
    first = upload(make_pdf_bytes("First resume"), tmp_path)
    second = upload(make_pdf_bytes("Second resume"), tmp_path)

    assert not (tmp_path / first.filename).exists()
    assert (tmp_path / second.filename).exists()
