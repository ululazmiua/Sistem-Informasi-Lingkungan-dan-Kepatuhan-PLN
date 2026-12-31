package repository

import (
	"arsip-kontrol-backend/models/domain"
	"context"
	"database/sql"
)

type SubmissionFilter struct {
	UnitID      string
	Status      string
	SubmitterID string
	TaskID      string
}

type SubmissionDetail struct {
	Submission   domain.Submission
	TaskTitle    string
	TaskPeriod   string
	TaskDeadline string
	UnitCode     string
	UnitName     string
}

type SubmissionRepository interface {
	FindAll(ctx context.Context, db *sql.DB, filter SubmissionFilter) ([]SubmissionDetail, error)
	FindByID(ctx context.Context, db *sql.DB, id string) (SubmissionDetail, error)
	Create(ctx context.Context, db *sql.DB, sub domain.Submission) error
	UpdateResubmit(ctx context.Context, db *sql.DB, sub domain.Submission) error
	UpdateVerification(ctx context.Context, db *sql.DB, id, status, note, verifiedBy string) error
	SaveFile(ctx context.Context, db *sql.DB, f domain.SubmissionFile) error
	FindFilesBySubmissionID(ctx context.Context, db *sql.DB, submissionID string) ([]domain.SubmissionFile, error)
	DeleteFilesBySubmissionAndField(ctx context.Context, db *sql.DB, submissionID, fieldID string) ([]domain.SubmissionFile, error)
}
