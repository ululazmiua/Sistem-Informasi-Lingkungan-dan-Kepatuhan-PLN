package domain

import "time"

type TaskField struct {
	ID       string   `json:"id"`
	Label    string   `json:"label"`
	Type     string   `json:"type"` // currency | temperature | number | text | textarea | select | date | file
	Unit     string   `json:"unit,omitempty"`
	Options  []string `json:"options,omitempty"`
	Required bool     `json:"required"`
}

type Task struct {
	ID            string            `json:"id"`
	Title         string            `json:"title"`
	Description   string            `json:"description"`
	Period        string            `json:"period"`        // Harian | Mingguan | Bulanan | Tahunan | Insidental
	Deadline      string            `json:"deadline"`      // YYYY-MM-DD (dipakai untuk Insidental / Tahunan)
	DeadlineDay   *int              `json:"deadlineDay"`   // Fallback lama
	DeadlineTime  string            `json:"deadlineTime"`  // HH:MM
	DeadlineDates map[string]string `json:"deadlineDates"` // Calendar deadlines per period key (e.g. M1..M4, B1..B12, TAHUNAN)
	TargetUnits   []string          `json:"targetUnits"`
	Fields        []TaskField       `json:"fields"`
	CreatedBy     *string           `json:"createdBy,omitempty"`
	CreatedAt     time.Time         `json:"createdAt"`
}
