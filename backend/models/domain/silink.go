package domain

import "time"

type ComplianceSchedule struct {
	ID        string            `json:"id"`
	Category  string            `json:"category"`
	UnitID    string            `json:"unitId"`
	Year      int               `json:"year"`
	Frequency string            `json:"frequency"` // Tahunan | Semester | Triwulan | Bulanan
	Deadlines map[string]string `json:"deadlines"` // periodKey -> YYYY-MM-DD
	UpdatedAt time.Time         `json:"updatedAt"`
}

// UnitDocument adalah satu jenis laporan yang ditugaskan Master kepada sebuah unit.
type UnitDocument struct {
	Key  string `json:"key"`
	Name string `json:"name"`
}

type ComplianceReport struct {
	ID           string     `json:"id"`
	Category     string     `json:"category"`
	UnitID       string     `json:"unitId"`
	Year         int        `json:"year"`
	PeriodKey    string     `json:"periodKey"`
	Status       string     `json:"status"` // MENUNGGU | DISETUJUI | REVISI
	FileName     string     `json:"fileName"`
	FileSize     int64      `json:"fileSize"`
	SupabasePath string     `json:"supabasePath"`
	FileURL      string     `json:"fileUrl"`
	Notes        string     `json:"notes"`
	SubmittedBy  string     `json:"submittedBy"`
	SubmittedAt  time.Time  `json:"submittedAt"`
	VerifiedBy   string     `json:"verifiedBy"`
	VerifiedAt   *time.Time `json:"verifiedAt"`
	VerifierNote string     `json:"verifierNote"`
}

type NeracaItem struct {
	ID        string             `json:"id"`
	Jenis     string             `json:"jenis"`
	Sumber    string             `json:"sumber"`
	Satuan    string             `json:"satuan"`    // TON | KG
	Perlakuan string             `json:"perlakuan"` // DIHASILKAN | DISIMPAN_TPS | DIMANFAATKAN | DIOLAH | DITIMBUN | PIHAK_KETIGA | TIDAK_DIKELOLA
	SaldoAwal float64            `json:"saldoAwal"`
	Bulan     map[string]float64 `json:"bulan"` // "1".."12" -> value
}

type NeracaLimbah struct {
	ID             string       `json:"id"`
	UnitID         string       `json:"unitId"`
	Year           int          `json:"year"`
	Month          int          `json:"month"`
	Status         string       `json:"status"` // DRAFT | MENUNGGU | DISETUJUI | REVISI
	Items          []NeracaItem `json:"items"`
	AttachmentName string       `json:"attachmentName"`
	AttachmentURL  string       `json:"attachmentUrl"`
	SupabasePath   string       `json:"supabasePath"`
	SubmittedBy    string       `json:"submittedBy"`
	SubmittedAt    *time.Time   `json:"submittedAt"`
	VerifiedBy     string       `json:"verifiedBy"`
	VerifiedAt     *time.Time   `json:"verifiedAt"`
	VerifierNote   string       `json:"verifierNote"`
	UpdatedAt      time.Time    `json:"updatedAt"`
}

type TPSChecklistItem struct {
	No         int    `json:"no"`
	Ketentuan  string `json:"ketentuan"`
	Answer     string `json:"answer"` // YA | TIDAK | ""
	Keterangan string `json:"keterangan"`
	NoteEviden string `json:"noteEviden"`
	PhotoName  string `json:"photoName,omitempty"`
	PhotoURL   string `json:"photoUrl,omitempty"`
}

type TPSChecklist struct {
	ID             string             `json:"id"`
	UnitID         string             `json:"unitId"`
	Year           int                `json:"year"`
	Month          int                `json:"month"`
	Sector         string             `json:"sector"`
	Location       string             `json:"location"`
	AssessorTeam   string             `json:"assessorTeam"`
	AssessmentDate string             `json:"assessmentDate"`
	Status         string             `json:"status"` // DRAFT | MENUNGGU | DISETUJUI | REVISI
	Items          []TPSChecklistItem `json:"items"`
	SubmittedBy    string             `json:"submittedBy"`
	SubmittedAt    time.Time          `json:"submittedAt"`
	VerifiedBy     string             `json:"verifiedBy"`
	VerifiedAt     *time.Time         `json:"verifiedAt"`
	VerifierNote   string             `json:"verifierNote"`
}
