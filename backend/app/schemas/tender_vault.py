"""Tender / GeM application document categories (vault + apply flow)."""

from enum import Enum
from typing import List

from pydantic import BaseModel, Field


class TenderVaultCategory(str, Enum):
    """Standard categories vendors typically need for government e-tenders (GeM / CPPP)."""

    GST_CERTIFICATE = "gst_certificate"
    PAN_CARD = "pan_card"
    COMPANY_REGISTRATION = "company_registration"
    MSME_UDYAM = "msme_udyam"
    BANK_CANCELLED_CHEQUE = "bank_cancelled_cheque"
    INCOME_TAX_RETURN = "income_tax_return"
    AUDITED_FINANCIALS = "audited_financials"
    DIGITAL_SIGNATURE = "digital_signature"
    BID_SIGNATORY_AUTHORIZATION = "bid_signatory_authorization"
    TECHNICAL_BROCHURE = "technical_brochure"
    PAST_EXPERIENCE = "past_experience"
    OEM_AUTHORIZATION = "oem_authorization"
    EMD_BANK_GUARANTEE = "emd_bank_guarantee"
    ISO_CERTIFICATIONS = "iso_certifications"
    OTHER = "other"


class TenderChecklistItem(BaseModel):
    id: str
    label: str
    description: str
    typical_formats: str = Field(description="Suggested file types")


def tender_application_checklist() -> List[TenderChecklistItem]:
    """Curated checklist for Indian government tender submissions (indicative, not legal advice)."""
    return [
        TenderChecklistItem(
            id=TenderVaultCategory.GST_CERTIFICATE.value,
            label="GST registration certificate",
            description="Proof of active GST registration; must match bid entity name where required.",
            typical_formats="PDF, JPEG",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.PAN_CARD.value,
            label="PAN card",
            description="Company/firm PAN; sometimes required for proprietorship or partner KYC.",
            typical_formats="PDF, JPEG",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.COMPANY_REGISTRATION.value,
            label="Company / firm registration",
            description="Certificate of incorporation, partnership deed, LLP certificate, or shop establishment as applicable.",
            typical_formats="PDF",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.MSME_UDYAM.value,
            label="MSME / Udyam registration",
            description="If claiming MSE preference or participating in MSE-only bids.",
            typical_formats="PDF",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.BANK_CANCELLED_CHEQUE.value,
            label="Bank details / cancelled cheque",
            description="For payments, refunds, or EMD return as specified in the tender.",
            typical_formats="PDF, JPEG",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.INCOME_TAX_RETURN.value,
            label="Income tax returns",
            description="Often last 1–3 years for turnover / financial eligibility.",
            typical_formats="PDF",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.AUDITED_FINANCIALS.value,
            label="Audited financial statements",
            description="Balance sheet, P&L where financial criteria apply.",
            typical_formats="PDF, XLSX",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.DIGITAL_SIGNATURE.value,
            label="Digital signature certificate (DSC)",
            description="Class 3 DSC info or certificate export if portal asks for cryptographic signing.",
            typical_formats="PDF, .cer / as per portal",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.BID_SIGNATORY_AUTHORIZATION.value,
            label="Authorization for bid signatory",
            description="Board resolution, power of attorney, or authorized signatory letter on letterhead.",
            typical_formats="PDF",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.TECHNICAL_BROCHURE.value,
            label="Technical literature / catalog",
            description="Datasheets, specs, drawings, compliance tables for goods/services.",
            typical_formats="PDF, DOCX",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.PAST_EXPERIENCE.value,
            label="Past experience / work orders",
            description="Completion certificates, PO copies, client references for similar work.",
            typical_formats="PDF",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.OEM_AUTHORIZATION.value,
            label="OEM / dealership authorization",
            description="Required for many branded supply bids where you are not the manufacturer.",
            typical_formats="PDF",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.EMD_BANK_GUARANTEE.value,
            label="EMD / bid security",
            description="Proof of EMD transfer, FD receipt, or bank guarantee as per NIT.",
            typical_formats="PDF",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.ISO_CERTIFICATIONS.value,
            label="Quality / ISO / industry certifications",
            description="ISO 9001, BIS, CMMI, or sector-specific certs if mandated or scored.",
            typical_formats="PDF",
        ),
        TenderChecklistItem(
            id=TenderVaultCategory.OTHER.value,
            label="Other tender-specific documents",
            description="Any additional annexure the particular NIT lists (affidavits, undertakings, etc.).",
            typical_formats="PDF, DOCX, XLSX, JPEG",
        ),
    ]
