package domain

import "time"

type User struct {
	ID           string    `json:"id"`
	Name         string    `json:"name"`
	Username     string    `json:"username"`
	PasswordHash string    `json:"-"`
	Role         string    `json:"role"` // master | verifikator | staf
	UnitID       *string   `json:"unitId"`
	Active       bool      `json:"active"`
	CreatedAt    time.Time `json:"createdAt"`
}
