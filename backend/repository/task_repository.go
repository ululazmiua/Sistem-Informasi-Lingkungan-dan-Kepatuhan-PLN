package repository

import (
	"arsip-kontrol-backend/models/domain"
	"context"
	"database/sql"
)

type TaskRepository interface {
	FindAll(ctx context.Context, db *sql.DB) ([]domain.Task, map[string]int, error)
	FindByID(ctx context.Context, db *sql.DB, id string) (domain.Task, error)
	Create(ctx context.Context, db *sql.DB, task domain.Task) error
	UpdateTargetUnits(ctx context.Context, db *sql.DB, id string, targetUnits []string) error
	Delete(ctx context.Context, db *sql.DB, id string) error
}
