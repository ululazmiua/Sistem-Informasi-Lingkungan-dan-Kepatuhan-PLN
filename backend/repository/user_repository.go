package repository

import (
	"arsip-kontrol-backend/models/domain"
	"context"
	"database/sql"
)

type UserWithUnit struct {
	User     domain.User
	UnitCode string
	UnitName string
}

type UserRepository interface {
	FindByUsername(ctx context.Context, db *sql.DB, username string) (UserWithUnit, error)
	FindByID(ctx context.Context, db *sql.DB, id string) (UserWithUnit, error)
	FindAllEmployees(ctx context.Context, db *sql.DB) ([]UserWithUnit, error)
	Create(ctx context.Context, db *sql.DB, user domain.User) error
	Update(ctx context.Context, db *sql.DB, user domain.User) error
	UpdatePassword(ctx context.Context, db *sql.DB, id, passwordHash string) error
	Delete(ctx context.Context, db *sql.DB, id string) error
	CountActiveByUnit(ctx context.Context, db *sql.DB, unitID string) (int, error)
}
