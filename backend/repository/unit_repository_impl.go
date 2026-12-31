package repository

import (
	"arsip-kontrol-backend/models/domain"
	"context"
	"database/sql"
)

type UnitRepositoryImpl struct{}

func NewUnitRepository() UnitRepository {
	return &UnitRepositoryImpl{}
}

func (r *UnitRepositoryImpl) FindAll(ctx context.Context, db *sql.DB) ([]domain.Unit, map[string]int, error) {
	query := `
		SELECT u.id, u.code, u.name, u.level, u.parent_id, u.location, u.created_at,
			(SELECT COUNT(*) FROM users usr WHERE usr.unit_id = u.id) AS member_count
		FROM units u
		ORDER BY FIELD(u.level, 'induk', 'pelaksana', 'layanan'), u.created_at ASC
	`
	rows, err := db.QueryContext(ctx, query)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()

	units := make([]domain.Unit, 0)
	counts := make(map[string]int)
	for rows.Next() {
		var u domain.Unit
		var parentID sql.NullString
		var memberCount int
		if err := rows.Scan(&u.ID, &u.Code, &u.Name, &u.Level, &parentID, &u.Location, &u.CreatedAt, &memberCount); err != nil {
			return nil, nil, err
		}
		if parentID.Valid {
			val := parentID.String
			u.ParentID = &val
		}
		units = append(units, u)
		counts[u.ID] = memberCount
	}
	return units, counts, rows.Err()
}

func (r *UnitRepositoryImpl) FindByID(ctx context.Context, db *sql.DB, id string) (domain.Unit, error) {
	var u domain.Unit
	var parentID sql.NullString
	err := db.QueryRowContext(ctx, `SELECT id, code, name, level, parent_id, location, created_at FROM units WHERE id = ?`, id).
		Scan(&u.ID, &u.Code, &u.Name, &u.Level, &parentID, &u.Location, &u.CreatedAt)
	if parentID.Valid {
		val := parentID.String
		u.ParentID = &val
	}
	return u, err
}

func (r *UnitRepositoryImpl) FindByCode(ctx context.Context, db *sql.DB, code string) (domain.Unit, error) {
	var u domain.Unit
	var parentID sql.NullString
	err := db.QueryRowContext(ctx, `SELECT id, code, name, level, parent_id, location, created_at FROM units WHERE code = ?`, code).
		Scan(&u.ID, &u.Code, &u.Name, &u.Level, &parentID, &u.Location, &u.CreatedAt)
	if parentID.Valid {
		val := parentID.String
		u.ParentID = &val
	}
	return u, err
}

func (r *UnitRepositoryImpl) Create(ctx context.Context, db *sql.DB, unit domain.Unit) (domain.Unit, error) {
	_, err := db.ExecContext(ctx,
		`INSERT INTO units (id, code, name, level, parent_id, location) VALUES (?, ?, ?, ?, ?, ?)`,
		unit.ID, unit.Code, unit.Name, unit.Level, unit.ParentID, unit.Location,
	)
	return unit, err
}

func (r *UnitRepositoryImpl) Update(ctx context.Context, db *sql.DB, unit domain.Unit) error {
	_, err := db.ExecContext(ctx,
		`UPDATE units SET code = ?, name = ?, level = ?, parent_id = ?, location = ? WHERE id = ?`,
		unit.Code, unit.Name, unit.Level, unit.ParentID, unit.Location, unit.ID,
	)
	return err
}

func (r *UnitRepositoryImpl) Delete(ctx context.Context, db *sql.DB, id string) error {
	_, err := db.ExecContext(ctx, `DELETE FROM units WHERE id = ?`, id)
	return err
}

func (r *UnitRepositoryImpl) Count(ctx context.Context, db *sql.DB) (int, error) {
	var count int
	err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM units`).Scan(&count)
	return count, err
}
