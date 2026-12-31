package response

import "arsip-kontrol-backend/models/domain"

type TaskResponse struct {
	ID              string             `json:"id"`
	Title           string             `json:"title"`
	Description     string             `json:"description"`
	Period          string             `json:"period"`
	Deadline        string             `json:"deadline"`
	DeadlineDay     *int               `json:"deadlineDay"`
	DeadlineTime    string             `json:"deadlineTime"`
	DeadlineDates   map[string]string  `json:"deadlineDates"`
	DeadlineLabel   string             `json:"deadlineLabel"`
	TargetUnits     []string           `json:"targetUnits"`
	Fields          []domain.TaskField `json:"fields"`
	SubmissionCount int                `json:"submissionCount"`
}
