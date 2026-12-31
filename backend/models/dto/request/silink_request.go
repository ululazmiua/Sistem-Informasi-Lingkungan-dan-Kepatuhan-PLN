package request

type ComplianceScheduleUpsertRequest struct {
	Category  string            `json:"category"`
	UnitID    string            `json:"unitId"`
	Year      int               `json:"year"`
	Frequency string            `json:"frequency"`
	Deadlines map[string]string `json:"deadlines"`
}

type VerifyDecisionRequest struct {
	Decision string `json:"decision"` // DISETUJUI | REVISI
	Note     string `json:"note"`
	// Items berisi penilaian per ketentuan, hanya dipakai pada checklist TPS
	Items []ChecklistAssessment `json:"items,omitempty"`
}

type ChecklistAssessment struct {
	No         int    `json:"no"`
	Answer     string `json:"answer"` // YA | TIDAK
	Keterangan string `json:"keterangan"`
}

// UnitDocumentsRequest berisi daftar laporan untuk satu unit. Key dikosongkan untuk laporan baru.
type UnitDocumentsRequest struct {
	Documents []UnitDocumentItem `json:"documents"`
}

type UnitDocumentItem struct {
	Key  string `json:"key"`
	Name string `json:"name"`
}

// TargetUnitsRequest berisi ["ALL"] atau daftar id unit yang wajib mengisi laporan.
type TargetUnitsRequest struct {
	TargetUnits []string `json:"targetUnits"`
}
