package repository

import (
	"arsip-kontrol-backend/models/domain"
	"context"
	"database/sql"
	"encoding/json"
	"time"
)

type TaskRepositoryImpl struct{}

func NewTaskRepository() TaskRepository {
	return &TaskRepositoryImpl{}
}

func (r *TaskRepositoryImpl) FindAll(ctx context.Context, db *sql.DB) ([]domain.Task, map[string]int, error) {
	query := `
		SELECT t.id, t.title, t.description, t.period, t.deadline, t.deadline_day, t.deadline_time,
			t.deadline_dates_json, t.target_units_json, t.fields_json, t.created_by, t.created_at,
			(SELECT COUNT(*) FROM submissions s WHERE s.task_id = t.id) AS sub_count
		FROM tasks t
		ORDER BY t.created_at DESC
	`
	rows, err := db.QueryContext(ctx, query)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()

	tasks := make([]domain.Task, 0)
	counts := make(map[string]int)

	for rows.Next() {
		var t domain.Task
		var deadline time.Time
		var deadlineDay sql.NullInt64
		var deadlineTime sql.NullString
		var deadlineDatesRaw, targetRaw, fieldsRaw []byte
		var createdBy sql.NullString
		var subCount int
		if err := rows.Scan(
			&t.ID, &t.Title, &t.Description, &t.Period, &deadline, &deadlineDay, &deadlineTime,
			&deadlineDatesRaw, &targetRaw, &fieldsRaw, &createdBy, &t.CreatedAt, &subCount,
		); err != nil {
			return nil, nil, err
		}
		t.Deadline = deadline.Format("2006-01-02")
		if deadlineDay.Valid {
			val := int(deadlineDay.Int64)
			t.DeadlineDay = &val
		}
		if deadlineTime.Valid && deadlineTime.String != "" {
			t.DeadlineTime = deadlineTime.String
		} else {
			t.DeadlineTime = "23:59"
		}
		if len(deadlineDatesRaw) > 0 {
			t.DeadlineDates = make(map[string]string)
			_ = json.Unmarshal(deadlineDatesRaw, &t.DeadlineDates)
		}
		_ = json.Unmarshal(targetRaw, &t.TargetUnits)
		_ = json.Unmarshal(fieldsRaw, &t.Fields)
		if createdBy.Valid {
			val := createdBy.String
			t.CreatedBy = &val
		}
		tasks = append(tasks, t)
		counts[t.ID] = subCount
	}
	return tasks, counts, rows.Err()
}

func (r *TaskRepositoryImpl) FindByID(ctx context.Context, db *sql.DB, id string) (domain.Task, error) {
	var t domain.Task
	var deadline time.Time
	var deadlineDay sql.NullInt64
	var deadlineTime sql.NullString
	var deadlineDatesRaw, targetRaw, fieldsRaw []byte
	var createdBy sql.NullString
	err := db.QueryRowContext(ctx, `
		SELECT id, title, description, period, deadline, deadline_day, deadline_time,
			deadline_dates_json, target_units_json, fields_json, created_by, created_at
		FROM tasks WHERE id = ?
	`, id).Scan(
		&t.ID, &t.Title, &t.Description, &t.Period, &deadline, &deadlineDay, &deadlineTime,
		&deadlineDatesRaw, &targetRaw, &fieldsRaw, &createdBy, &t.CreatedAt,
	)
	if err != nil {
		return t, err
	}
	t.Deadline = deadline.Format("2006-01-02")
	if deadlineDay.Valid {
		val := int(deadlineDay.Int64)
		t.DeadlineDay = &val
	}
	if deadlineTime.Valid && deadlineTime.String != "" {
		t.DeadlineTime = deadlineTime.String
	} else {
		t.DeadlineTime = "23:59"
	}
	if len(deadlineDatesRaw) > 0 {
		t.DeadlineDates = make(map[string]string)
		_ = json.Unmarshal(deadlineDatesRaw, &t.DeadlineDates)
	}
	_ = json.Unmarshal(targetRaw, &t.TargetUnits)
	_ = json.Unmarshal(fieldsRaw, &t.Fields)
	if createdBy.Valid {
		val := createdBy.String
		t.CreatedBy = &val
	}
	return t, nil
}

func (r *TaskRepositoryImpl) Create(ctx context.Context, db *sql.DB, task domain.Task) error {
	targetBytes, err := json.Marshal(task.TargetUnits)
	if err != nil {
		return err
	}
	fieldsBytes, err := json.Marshal(task.Fields)
	if err != nil {
		return err
	}
	var deadlineDatesArg any
	if len(task.DeadlineDates) > 0 {
		raw, err := json.Marshal(task.DeadlineDates)
		if err != nil {
			return err
		}
		deadlineDatesArg = string(raw)
	}
	var deadlineDay any
	if task.DeadlineDay != nil {
		deadlineDay = *task.DeadlineDay
	}
	dTime := task.DeadlineTime
	if dTime == "" {
		dTime = "23:59"
	}
	_, err = db.ExecContext(ctx, `
		INSERT INTO tasks (id, title, description, period, deadline, deadline_day, deadline_time, deadline_dates_json, target_units_json, fields_json, created_by)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, task.ID, task.Title, task.Description, task.Period, task.Deadline, deadlineDay, dTime, deadlineDatesArg, string(targetBytes), string(fieldsBytes), task.CreatedBy)
	return err
}

func (r *TaskRepositoryImpl) Delete(ctx context.Context, db *sql.DB, id string) error {
	_, err := db.ExecContext(ctx, `DELETE FROM tasks WHERE id = ?`, id)
	return err
}

func (r *TaskRepositoryImpl) UpdateTargetUnits(ctx context.Context, db *sql.DB, id string, targetUnits []string) error {
	raw, err := json.Marshal(targetUnits)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `UPDATE tasks SET target_units_json = ? WHERE id = ?`, string(raw), id)
	return err
}
