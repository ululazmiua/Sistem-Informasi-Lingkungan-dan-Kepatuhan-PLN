package domain

import "time"

type Unit struct {
	ID        string    `json:"id"`
	Code      string    `json:"code"`
	Name      string    `json:"name"`
	Level     string    `json:"level"` // induk | pelaksana | layanan
	ParentID  *string   `json:"parentId"`
	Location  string    `json:"location"`
	CreatedAt time.Time `json:"createdAt"`
}
