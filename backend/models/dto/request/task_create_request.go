package request

import "arsip-kontrol-backend/models/domain"

type TaskCreateRequest struct {
	Title         string             `json:"title"`
	Description   string             `json:"description"`
	Period        string             `json:"period"`
	Deadline      string             `json:"deadline"`
	DeadlineDay   *int               `json:"deadlineDay"`
	DeadlineTime  string             `json:"deadlineTime"`
	DeadlineDates map[string]string  `json:"deadlineDates"`
	TargetUnits   []string           `json:"targetUnits"`
	Fields        []domain.TaskField `json:"fields"`
}
