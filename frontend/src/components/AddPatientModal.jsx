import { useEffect, useState } from "react";
import { createPatient } from "../api/client.js";
import { useT } from "../i18n/translations.js";
import { IconCheck, IconX } from "./Icons.jsx";

const SYMPTOM_KEYS = ["high_bp", "swelling", "bleeding", "reduced_movement", "fever", "headache"];

export default function AddPatientModal({ open, onClose, language, onCreated }) {
  const t = useT(language);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [category, setCategory] = useState("pregnant");
  const [pregMonth, setPregMonth] = useState("6");
  const [childDays, setChildDays] = useState("30");
  const [village, setVillage] = useState("Hosahalli");
  const [phone, setPhone] = useState("");
  const [bpSys, setBpSys] = useState("");
  const [bpDia, setBpDia] = useState("");
  const [symptoms, setSymptoms] = useState([]);
  const [vaccineDue, setVaccineDue] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open) return;
    setErr("");
  }, [open]);

  if (!open) return null;

  const toggleSymptom = (code) => {
    setSymptoms((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setErr("");
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        age: age ? Number(age) : null,
        category,
        pregnancy_month: category === "pregnant" && pregMonth ? Number(pregMonth) : null,
        child_age_days: category === "infant" && childDays ? Number(childDays) : null,
        village: village.trim() || "Hosahalli",
        phone: phone.trim(),
        bp_systolic: bpSys ? Number(bpSys) : null,
        bp_diastolic: bpDia ? Number(bpDia) : null,
        symptoms,
        vaccine_due: vaccineDue,
      };
      const created = await createPatient(payload);
      setName("");
      setAge("");
      setBpSys("");
      setBpDia("");
      setSymptoms([]);
      setPhone("");
      setVaccineDue(false);
      onCreated?.(created);
      onClose();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop center" onClick={onClose} role="dialog" aria-modal="true" aria-label={t("addPatientTitle")}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <h2>{t("addPatientTitle")}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label={t("cancel")}>
            <IconX size={18} />
          </button>
        </div>

        <form className="panel-body" onSubmit={submit}>
          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 10 }}>
            <div>
              <label className="small muted" htmlFor="new-pt-name">{t("patientName")} *</label>
              <input
                id="new-pt-name"
                className="input-clinical"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="e.g. Kavita"
              />
            </div>
            <div>
              <label className="small muted" htmlFor="new-pt-age">{t("ageYears")}</label>
              <input
                id="new-pt-age"
                type="number"
                min="0"
                max="110"
                className="input-clinical"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="25"
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <label className="small muted" htmlFor="new-pt-cat">{t("category")}</label>
              <select
                id="new-pt-cat"
                className="input-clinical"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="pregnant">{t("catPregnant")}</option>
                <option value="infant">{t("catInfant")}</option>
                <option value="elderly">{t("catElderly")}</option>
              </select>
            </div>

            {category === "pregnant" ? (
              <div>
                <label className="small muted" htmlFor="new-pt-mo">{t("pregMonth")}</label>
                <input
                  id="new-pt-mo"
                  type="number"
                  min="1"
                  max="10"
                  className="input-clinical"
                  value={pregMonth}
                  onChange={(e) => setPregMonth(e.target.value)}
                />
              </div>
            ) : category === "infant" ? (
              <div>
                <label className="small muted" htmlFor="new-pt-days">{t("childDays")}</label>
                <input
                  id="new-pt-days"
                  type="number"
                  min="0"
                  max="1800"
                  className="input-clinical"
                  value={childDays}
                  onChange={(e) => setChildDays(e.target.value)}
                />
              </div>
            ) : (
              <div />
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <label className="small muted" htmlFor="new-pt-village">{t("villageWard")}</label>
              <input
                id="new-pt-village"
                className="input-clinical"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
              />
            </div>
            <div>
              <label className="small muted" htmlFor="new-pt-phone">{t("phoneNum")}</label>
              <input
                id="new-pt-phone"
                className="input-clinical"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98450..."
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <label className="small muted" htmlFor="new-pt-bps">{t("bpSys")}</label>
              <input
                id="new-pt-bps"
                type="number"
                className="input-clinical"
                value={bpSys}
                onChange={(e) => setBpSys(e.target.value)}
                placeholder="120"
              />
            </div>
            <div>
              <label className="small muted" htmlFor="new-pt-bpd">{t("bpDia")}</label>
              <input
                id="new-pt-bpd"
                type="number"
                className="input-clinical"
                value={bpDia}
                onChange={(e) => setBpDia(e.target.value)}
                placeholder="80"
              />
            </div>
          </div>

          <div>
            <div className="small muted" style={{ marginBottom: 6 }}>{t("initialSymptoms")}</div>
            <div className="chip-row">
              {SYMPTOM_KEYS.map((code) => (
                <button
                  key={code}
                  type="button"
                  className={`filter-chip${symptoms.includes(code) ? " active" : ""}`}
                  onClick={() => toggleSymptom(code)}
                >
                  {t(`sym_${code}`)}
                </button>
              ))}
              <button
                type="button"
                className={`filter-chip${vaccineDue ? " active" : ""}`}
                onClick={() => setVaccineDue((v) => !v)}
              >
                {t("vaccineDue")}
              </button>
            </div>
          </div>

          {err && (
            <div className="alert-banner error" style={{ marginBottom: 0 }}>
              <span>{err}</span>
            </div>
          )}

          <div className="quick-actions" style={{ justifyContent: "flex-end", marginTop: 6 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>{t("cancel")}</button>
            <button type="submit" className="btn" disabled={busy || !name.trim()}>
              <IconCheck size={16} /> {t("savePatient")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
