package domain

import "time"

type SubmissionFile struct {
	ID           string    `json:"id"`
	SubmissionID string    `json:"submissionId"`
	FieldID      string    `json:"fieldId"`
	FileName     string    `json:"name"`
	FileSize     int64     `json:"size"`
	MimeType     string    `json:"mimeType"`
	SupabasePath string    `json:"supabasePath"`
	FileURL      string    `json:"url"`
	CreatedAt    time.Time `json:"createdAt"`
}

type Submission struct {
	ID            string         `json:"id"`
	TaskID        string         `json:"taskId"`
	UnitID        string         `json:"unitId"`
	SubmitterID   string         `json:"submitterId"`
	SubmitterName string         `json:"submitterName"`
	SubmitterRole string         `json:"submitterRole"`
	Version       int            `json:"version"`
	SubmittedAt   time.Time      `json:"submittedAt"`
	Status        string         `json:"status"` // MENUNGGU | DISETUJUI | REVISI
	Values        map[string]any `json:"values"`
	VerifierNote  string         `json:"verifierNote"`
	VerifiedBy    string         `json:"verifiedBy"`
	VerifiedAt    *time.Time     `json:"verifiedAt"`
	CreatedAt     time.Time      `json:"createdAt"`
	UpdatedAt     time.Time      `json:"updatedAt"`
}
