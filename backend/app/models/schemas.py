"""Request bodies. Responses are plain dicts built by the services."""
from typing import Any
from pydantic import BaseModel, Field


class ExtractRequest(BaseModel):
    transcript: str
    language: str = "en"


class CorrectRequest(BaseModel):
    fields: dict
    correction: str
    language: str = "en"


class ConfirmRequest(BaseModel):
    fields: dict
    language: str = "en"
    transcript: str | None = None
    village: str | None = None
    phone: str | None = None
    care_plan: dict[str, Any] | None = None


class CarePlanPreviewRequest(BaseModel):
    transcript: str = ""
    fields: dict[str, Any] | None = None
    language: str = "en"


class TranslateRequest(BaseModel):
    text: str
    source_lang: str = "en"
    target_lang: str = "hi"


class TtsRequest(BaseModel):
    text: str
    lang: str = "en"


class CreatePatientRequest(BaseModel):
    name: str
    age: int | None = None
    category: str = "pregnant"
    pregnancy_month: int | None = None
    child_age_days: int | None = None
    village: str = "Hosahalli"
    phone: str = ""
    bp_systolic: int | None = None
    bp_diastolic: int | None = None
    symptoms: list[str] = Field(default_factory=list)
    iron_missed_weeks: int | None = None
    vaccine_due: bool = False


class PatientCheckinRequest(BaseModel):
    iron_taken: bool | None = None
    symptoms: list[str] = Field(default_factory=list)
    note: str | None = None
    language: str = "en"


class LoginRequest(BaseModel):
    role: str = "asha"  # "asha" | "supervisor" | "patient" | "doctor"
    identifier: str = ""
    pin: str = ""
    otp: str = ""
    language: str = "en"


class DoctorRegisterRequest(BaseModel):
    name: str
    specialty: str
    hospital: str = "Hosahalli Block PHC"
    phone: str = ""
    pin: str


class RegisterAccountRequest(BaseModel):
    role: str = "patient"  # "asha" | "doctor" | "supervisor" | "patient"
    name: str
    phone: str = ""
    email: str = ""
    pin: str
    specialty: str = "General & Emergency Medicine"
    hospital: str = "Hosahalli Block PHC"
    village: str = "Hosahalli"
    category: str = "pregnant"
    age: int | None = None
    admin_code: str = ""
    language: str = "en"


class GoogleAuthRequest(BaseModel):
    credential: str
    role: str = "patient"  # "asha" | "doctor" | "supervisor" | "patient"
    language: str = "en"
    specialty: str = "General & Emergency Medicine"
    hospital: str = "Hosahalli Block PHC"
    phone: str = ""
    admin_code: str = ""


class DoctorQueueUpdateRequest(BaseModel):
    status: str = "in_consultation"  # "waiting" | "in_consultation" | "completed"
    doctor_note: str | None = None
    prescribed_medicines: str | None = None


class DoctorPrescribeRequest(BaseModel):
    doctor_note: str = ""
    prescribed_medicines: str = ""
    status: str = "completed"


class OtpRequest(BaseModel):
    identifier: str
    role: str = "patient"


class AlertActionRequest(BaseModel):
    note: str | None = None


class SosReferralRequest(BaseModel):
    patient_id: str | None = None
    patient_name: str = ""
    village: str = ""
    reason: str = "Urgent medical referral"
    helpline: str = "108"
    language: str = "en"


class SyncOperation(BaseModel):
    id: str | None = None
    type: str
    payload: dict[str, Any] = Field(default_factory=dict)


class SyncBatchRequest(BaseModel):
    operations: list[SyncOperation] = Field(default_factory=list)


class ContactMessageRequest(BaseModel):
    subject: str = Field(..., min_length=2, max_length=140)
    category: str = Field(default="general", max_length=40)
    priority: str = Field(default="normal", max_length=20)
    message: str = Field(..., min_length=4, max_length=2000)
    reply_email: str = Field(default="", max_length=120)


class ContactResolveRequest(BaseModel):
    reply: str = Field(default="", max_length=1000)
