package response

type SubmissionResponse struct {
	ID            string         `json:"id"`
	TaskID        string         `json:"taskId"`
	TaskTitle     string         `json:"taskTitle"`
	TaskPeriod    string         `json:"taskPeriod"`
	TaskDeadline  string         `json:"taskDeadline"`
	UnitID        string         `json:"unitId"`
	UnitCode      string         `json:"unitCode"`
	UnitName      string         `json:"unitName"`
	SubmitterID   string         `json:"submitterId"`
	SubmitterName string         `json:"submitterName"`
	SubmitterRole string         `json:"submitterRole"`
	Version       string         `json:"version"`
	SubmittedAt   string         `json:"submittedAt"`
	Status        string         `json:"status"`
	Values        map[string]any `json:"values"`
	VerifierNote  string         `json:"verifierNote"`
	VerifiedBy    string         `json:"verifiedBy"`
	VerifiedAt    string         `json:"verifiedAt"`
}
