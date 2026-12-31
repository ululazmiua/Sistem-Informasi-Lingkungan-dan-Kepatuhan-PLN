package request

type SubmissionCreateRequest struct {
	TaskID string         `json:"taskId"`
	Values map[string]any `json:"values"`
}
