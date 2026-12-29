import io
import os
import shutil

import pymupdf
import pytesseract
from fastapi import Body, FastAPI, HTTPException
from PIL import Image

app = FastAPI(title="ClariFlow processor")

WINDOWS_TESSERACT = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
if not shutil.which("tesseract") and os.path.exists(WINDOWS_TESSERACT):
    pytesseract.pytesseract.tesseract_cmd = WINDOWS_TESSERACT


def ocr(image):
    try:
        return pytesseract.image_to_string(image)
    except pytesseract.TesseractNotFoundError:
        raise HTTPException(422, "This is a scan or photo. Install Tesseract OCR to read it, then retry.")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/extract")
def extract(data: bytes = Body(media_type="application/octet-stream")):
    try:
        if data.startswith(b"%PDF"):
            with pymupdf.open(stream=data, filetype="pdf") as pdf:
                if pdf.needs_pass:
                    raise HTTPException(422, "This PDF is password protected.")
                if pdf.page_count > 20:
                    raise HTTPException(422, "PDFs are limited to 20 pages.")
                pages = []
                for page in pdf:
                    text = page.get_text().strip()
                    if not text:  # scanned page
                        text = ocr(Image.open(io.BytesIO(page.get_pixmap(dpi=200).tobytes("png"))))
                    pages.append(text)
                result = "\n\n".join(pages)
        else:
            result = ocr(Image.open(io.BytesIO(data)))
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422, "The file is damaged or can't be read.")
    if not result.strip():
        raise HTTPException(422, "No readable text was found.")
    return {"text": result.strip()}
