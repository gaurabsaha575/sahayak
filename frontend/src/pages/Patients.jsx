import { useEffect, useMemo, useState } from "react";
import { deletePatient, getPatients } from "../api/client.js";
import AddPatientModal from "../components/AddPatientModal.jsx";
import { IconSearch, IconUsers } from "../components/Icons.jsx";
import PatientCard from "../components/PatientCard.jsx";
import PatientDetail from "../components/PatientDetail.jsx";
import { useT } from "../i18n/translations.js";

export default function Patients({
  language = "en",
  userRole = "asha",
  onStartVisit,
  onCall,
  onOpenSos,
  refreshTick,
  onDataChanged,
  showToast,
}) {
  const t = useT(language);
  const [list, setList]           = useState(null);
  const [err, setErr]             = useState("");
  const [query, setQuery]         = useState("");
  const [triageFilter, setTriageFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");
  const [selectedId, setSelectedId]     = useState(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [addOpen, setAddOpen]     = useState(false);

  const load = () => {
    setErr("");
    getPatients()
      .then((data) => {
        setList(data);
        if (data.length) {
          setSelectedId((prev) => data.some((p) => p.id === prev) ? prev : data[0].id);
        } else {
          setSelectedId(null);
        }
      })
      .catch((e) => setErr(e.message));
  };

  useEffect(() => { load(); }, [refreshTick]);

  const filtered = useMemo(() => {
    if (!list) return [];
    const q = query.trim().toLowerCase();
    return list.filter((p) => {
      if (triageFilter !== "all" && p.risk?.level !== triageFilter) return false;
      if (catFilter !== "all" && p.category !== catFilter) return false;
      if (q && !`${p.name} ${p.village}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [list, query, triageFilter, catFilter]);

  const selectedPatient = useMemo(
    () => filtered.find((p) => p.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const handleDelete = async (pid) => {
    try {
      await deletePatient(pid);
      setMobileDetailOpen(false);
      load(); onDataChanged?.();
    } catch (e) { setErr(e.message); }
  };

  if (err) return <div className="alert-banner error"><span>{err}</span></div>;

  if (!list) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="skeleton" style={{ height: 70 }} />
      <div className="skeleton" style={{ height: 70 }} />
      <div className="skeleton" style={{ height: 70 }} />
    </div>
  );

  /* Stats */
  const redCount   = list.filter((p) => p.risk?.level === "red").length;
  const amberCount = list.filter((p) => p.risk?.level === "amber").length;
  const greenCount = list.filter((p) => p.risk?.level === "green").length;

  return (
    <div>
      {/* Enterprise Page Head */}
      <div className="adm-page-head">
        <div className="adm-page-head-left">
          <h1 className="adm-page-title">{t("patientRegistry")}</h1>
          <p className="adm-page-sub">{t("registrySubtitle")}</p>
        </div>
        <button type="button" className="btn" onClick={() => setAddOpen(true)}>
          + {t("addPatientBtn")}
        </button>
      </div>

      {/* Stats strip */}
      <div className="reg-stats-strip">
        <div className="reg-stat-pill">
          <span className="reg-stat-num">{list.length}</span>
          <span className="reg-stat-lbl">{t("allRisk")}</span>
        </div>
        <div className="reg-stat-pill red">
          <span className="reg-stat-num">{redCount}</span>
          <span className="reg-stat-lbl">{t("filterRed")}</span>
        </div>
        <div className="reg-stat-pill amber">
          <span className="reg-stat-num">{amberCount}</span>
          <span className="reg-stat-lbl">{t("filterAmber")}</span>
        </div>
        <div className="reg-stat-pill green">
          <span className="reg-stat-num">{greenCount}</span>
          <span className="reg-stat-lbl">{t("filterRoutine")}</span>
        </div>
      </div>

      <div className="master-detail">
        {/* List panel */}
        <div className={mobileDetailOpen ? "hide-on-mobile-when-detail" : ""}>
          {/* Search + filters */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
            <div className="search-box">
              <IconSearch size={15} />
              <input
                className="search-input"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("searchPlaceholder")}
                aria-label={t("searchPlaceholder")}
              />
            </div>

            <div className="chip-row" style={{ flexWrap: "wrap" }}>
              {[
                ["all",   t("allRisk")],
                ["red",   t("filterRed")],
                ["amber", t("filterAmber")],
                ["green", t("filterRoutine")],
              ].map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={`filter-chip${triageFilter === val ? " active" : ""}`}
                  onClick={() => setTriageFilter(val)}
                >
                  {label}
                </button>
              ))}
              <span className="muted" style={{ padding: "0 4px", alignSelf: "center" }}>|</span>
              {[
                ["all",      t("allGroups")],
                ["pregnant", t("catPregnant")],
                ["infant",   t("catInfant")],
                ["elderly",  t("catElderly")],
              ].map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={`filter-chip${catFilter === val ? " active" : ""}`}
                  onClick={() => setCatFilter(val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon"><IconUsers size={24} /></div>
              <h3>{t("noPatientsMatch")}</h3>
              <p className="small muted">Try adjusting your filters.</p>
            </div>
          ) : (
            <div className="patient-list">
              {filtered.map((p) => (
                <PatientCard
                  key={p.id}
                  patient={p}
                  language={language}
                  selected={selectedPatient?.id === p.id}
                  showNextVisit
                  onSelect={(pt) => { setSelectedId(pt.id); setMobileDetailOpen(true); }}
                  onCall={onCall}
                  onStartVisit={onStartVisit}
                />
              ))}
            </div>
          )}
        </div>

        {/* Detail pane */}
        <div className={`detail-pane${mobileDetailOpen ? "" : " hide-on-mobile-when-list"}`}>
          <PatientDetail
            patient={selectedPatient}
            language={language}
            onBack={() => setMobileDetailOpen(false)}
            onStartVisit={onStartVisit}
            onCall={onCall}
            onOpenSos={onOpenSos}
            onDelete={userRole === "supervisor" ? handleDelete : undefined}
          />
        </div>
      </div>

      <AddPatientModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        language={language}
        onCreated={(created) => {
          setSelectedId(created.id);
          load(); onDataChanged?.();
          showToast?.(`${created.name}`);
        }}
      />
    </div>
  );
}
