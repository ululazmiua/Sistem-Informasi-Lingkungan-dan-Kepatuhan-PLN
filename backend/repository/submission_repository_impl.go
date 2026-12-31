package repository

import (
	"arsip-kontrol-backend/helper"
	"arsip-kontrol-backend/models/domain"
	"context"
	"database/sql"
	"encoding/json"
	"strings"
	"time"
)

type SubmissionRepositoryImpl struct{}

func NewSubmissionRepository() SubmissionRepository {
	return &SubmissionRepositoryImpl{}
}

func (r *SubmissionRepositoryImpl) FindAll(ctx context.Context, db *sql.DB, filter SubmissionFilter) ([]SubmissionDetail, error) {
	where := make([]string, 0)
	args := make([]any, 0)

	if filter.UnitID != "" && filter.UnitID != "ALL" {
		where = append(where, "s.unit_id = ?")
		args = append(args, filter.UnitID)
	}
	if filter.Status != "" {
		where = append(where, "s.status = ?")
		args = append(args, filter.Status)
	}
	if filter.SubmitterID != "" {
		where = append(where, "s.submitter_id = ?")
		args = append(args, filter.SubmitterID)
	}
	if filter.TaskID != "" {
		where = append(where, "s.task_id = ?")
		args = append(args, filter.TaskID)
	}

	whereClause := ""
	if len(where) > 0 {
		whereClause = "WHERE " + strings.Join(where, " AND ")
	}

	query := `
		SELECT s.id, s.task_id, s.unit_id, s.submitter_id, s.submitter_name, s.submitter_role,
			s.version, s.submitted_at, s.status, s.values_json, s.verifier_note, s.verified_by,
			s.verified_at, s.created_at, s.updated_at,
			t.title, t.period, t.deadline, t.deadline_day, t.deadline_time,
			u.code, u.name
		FROM submissions s
		INNER JOIN tasks t ON t.id = s.task_id
		INNER JOIN units u ON u.id = s.unit_id
		` + whereClause + `
		ORDER BY s.submitted_at DESC, s.created_at DESC
	`
	rows, err := db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]SubmissionDetail, 0)
	for rows.Next() {
		var d SubmissionDetail
		var valuesRaw []byte
		var verifiedAt sql.NullTime
		var deadline time.Time
		var deadlineDay sql.NullInt64
		var deadlineTime sql.NullString
		if err := rows.Scan(
			&d.Submission.ID, &d.Submission.TaskID, &d.Submission.UnitID,
			&d.Submission.SubmitterID, &d.Submission.SubmitterName, &d.Submission.SubmitterRole,
			&d.Submission.Version, &d.Submission.SubmittedAt, &d.Submission.Status,
			&valuesRaw, &d.Submission.VerifierNote, &d.Submission.VerifiedBy,
			&verifiedAt, &d.Submission.CreatedAt, &d.Submission.UpdatedAt,
			&d.TaskTitle, &d.TaskPeriod, &deadline, &deadlineDay, &deadlineTime,
			&d.UnitCode, &d.UnitName,
		); err != nil {
			return nil, err
		}
		d.Submission.Values = make(map[string]any)
		_ = json.Unmarshal(valuesRaw, &d.Submission.Values)
		if verifiedAt.Valid {
			t := verifiedAt.Time
			d.Submission.VerifiedAt = &t
		}
		var dDay *int
		if deadlineDay.Valid {
			val := int(deadlineDay.Int64)
			dDay = &val
		}
		dTime := "23:59"
		if deadlineTime.Valid && deadlineTime.String != "" {
			dTime = deadlineTime.String
		}
		d.TaskDeadline = helper.FormatTaskDeadline(d.TaskPeriod, deadline.Format("2006-01-02"), dDay, dTime)
		list = append(list, d)
	}
	return list, rows.Err()
}

func (r *SubmissionRepositoryImpl) FindByID(ctx context.Context, db *sql.DB, id string) (SubmissionDetail, error) {
	query := `
		SELECT s.id, s.task_id, s.unit_id, s.submitter_id, s.submitter_name, s.submitter_role,
			s.version, s.submitted_at, s.status, s.values_json, s.verifier_note, s.verified_by,
			s.verified_at, s.created_at, s.updated_at,
			t.title, t.period, t.deadline, t.deadline_day, t.deadline_time,
			u.code, u.name
		FROM submissions s
		INNER JOIN tasks t ON t.id = s.task_id
		INNER JOIN units u ON u.id = s.unit_id
		WHERE s.id = ?
	`
	var d SubmissionDetail
	var valuesRaw []byte
	var verifiedAt sql.NullTime
	var deadline time.Time
	var deadlineDay sql.NullInt64
	var deadlineTime sql.NullString
	err := db.QueryRowContext(ctx, query, id).Scan(
		&d.Submission.ID, &d.Submission.TaskID, &d.Submission.UnitID,
		&d.Submission.SubmitterID, &d.Submission.SubmitterName, &d.Submission.SubmitterRole,
		&d.Submission.Version, &d.Submission.SubmittedAt, &d.Submission.Status,
		&valuesRaw, &d.Submission.VerifierNote, &d.Submission.VerifiedBy,
		&verifiedAt, &d.Submission.CreatedAt, &d.Submission.UpdatedAt,
		&d.TaskTitle, &d.TaskPeriod, &deadline, &deadlineDay, &deadlineTime,
		&d.UnitCode, &d.UnitName,
	)
	if err != nil {
		return d, err
	}
	d.Submission.Values = make(map[string]any)
	_ = json.Unmarshal(valuesRaw, &d.Submission.Values)
	if verifiedAt.Valid {
		t := verifiedAt.Time
		d.Submission.VerifiedAt = &t
	}
	var dDay *int
	if deadlineDay.Valid {
		val := int(deadlineDay.Int64)
		dDay = &val
	}
	dTime := "23:59"
	if deadlineTime.Valid && deadlineTime.String != "" {
		dTime = deadlineTime.String
	}
	d.TaskDeadline = helper.FormatTaskDeadline(d.TaskPeriod, deadline.Format("2006-01-02"), dDay, dTime)
	return d, nil
}

func (r *SubmissionRepositoryImpl) Create(ctx context.Context, db *sql.DB, sub domain.Submission) error {
	valuesBytes, err := json.Marshal(sub.Values)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		INSERT INTO submissions
			(id, task_id, unit_id, submitter_id, submitter_name, submitter_role, version, submitted_at, status, values_json, verifier_note, verified_by)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		sub.ID, sub.TaskID, sub.UnitID, sub.SubmitterID, sub.SubmitterName, sub.SubmitterRole,
		sub.Version, sub.SubmittedAt, sub.Status, string(valuesBytes), sub.VerifierNote, sub.VerifiedBy,
	)
	return err
}

func (r *SubmissionRepositoryImpl) UpdateResubmit(ctx context.Context, db *sql.DB, sub domain.Submission) error {
	valuesBytes, err := json.Marshal(sub.Values)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		UPDATE submissions
		SET version = ?, submitted_at = ?, status = 'MENUNGGU', values_json = ?,
			verifier_note = '', verified_by = '', verified_at = NULL
		WHERE id = ?
	`, sub.Version, sub.SubmittedAt, string(valuesBytes), sub.ID)
	return err
}

func (r *SubmissionRepositoryImpl) UpdateVerification(ctx context.Context, db *sql.DB, id, status, note, verifiedBy string) error {
	_, err := db.ExecContext(ctx, `
		UPDATE submissions
		SET status = ?, verifier_note = ?, verified_by = ?, verified_at = NOW()
		WHERE id = ?
	`, status, note, verifiedBy, id)
	return err
}

func (r *SubmissionRepositoryImpl) SaveFile(ctx context.Context, db *sql.DB, f domain.SubmissionFile) error {
	_, err := db.ExecContext(ctx, `
		INSERT INTO submission_files
			(id, submission_id, field_id, file_name, file_size, mime_type, supabase_path, file_url)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, f.ID, f.SubmissionID, f.FieldID, f.FileName, f.FileSize, f.MimeType, f.SupabasePath, f.FileURL)
	return err
}

func (r *SubmissionRepositoryImpl) FindFilesBySubmissionID(ctx context.Context, db *sql.DB, submissionID string) ([]domain.SubmissionFile, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT id, submission_id, field_id, file_name, file_size, mime_type, supabase_path, file_url, created_at
		FROM submission_files WHERE submission_id = ?
	`, submissionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]domain.SubmissionFile, 0)
	for rows.Next() {
		var f domain.SubmissionFile
		if err := rows.Scan(&f.ID, &f.SubmissionID, &f.FieldID, &f.FileName, &f.FileSize, &f.MimeType, &f.SupabasePath, &f.FileURL, &f.CreatedAt); err != nil {
			return nil, err
		}
		list = append(list, f)
	}
	return list, rows.Err()
}

func (r *SubmissionRepositoryImpl) DeleteFilesBySubmissionAndField(ctx context.Context, db *sql.DB, submissionID, fieldID string) ([]domain.SubmissionFile, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT id, submission_id, field_id, file_name, file_size, mime_type, supabase_path, file_url, created_at
		FROM submission_files WHERE submission_id = ? AND field_id = ?
	`, submissionID, fieldID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	old := make([]domain.SubmissionFile, 0)
	for rows.Next() {
		var f domain.SubmissionFile
		if err := rows.Scan(&f.ID, &f.SubmissionID, &f.FieldID, &f.FileName, &f.FileSize, &f.MimeType, &f.SupabasePath, &f.FileURL, &f.CreatedAt); err != nil {
			return nil, err
		}
		old = append(old, f)
	}
	_, err = db.ExecContext(ctx, `DELETE FROM submission_files WHERE submission_id = ? AND field_id = ?`, submissionID, fieldID)
	return old, err
}
