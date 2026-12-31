package repository

import (
	"arsip-kontrol-backend/models/domain"
	"context"
	"database/sql"
)

type UnitRepository interface {
	FindAll(ctx context.Context, db *sql.DB) ([]domain.Unit, map[string]int, error)
	FindByID(ctx context.Context, db *sql.DB, id string) (domain.Unit, error)
	FindByCode(ctx context.Context, db *sql.DB, code string) (domain.Unit, error)
	Create(ctx context.Context, db *sql.DB, unit domain.Unit) (domain.Unit, error)
	Update(ctx context.Context, db *sql.DB, unit domain.Unit) error
	Delete(ctx context.Context, db *sql.DB, id string) error
	Count(ctx context.Context, db *sql.DB) (int, error)
}
