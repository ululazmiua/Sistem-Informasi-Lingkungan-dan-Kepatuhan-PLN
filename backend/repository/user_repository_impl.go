package repository

import (
	"arsip-kontrol-backend/models/domain"
	"context"
	"database/sql"
)

type UserRepositoryImpl struct{}

func NewUserRepository() UserRepository {
	return &UserRepositoryImpl{}
}

func (r *UserRepositoryImpl) FindByUsername(ctx context.Context, db *sql.DB, username string) (UserWithUnit, error) {
	query := `
		SELECT usr.id, usr.name, usr.username, usr.password_hash, usr.role, usr.unit_id, usr.active, usr.created_at,
			COALESCE(u.code, ''), COALESCE(u.name, '')
		FROM users usr
		LEFT JOIN units u ON u.id = usr.unit_id
		WHERE LOWER(usr.username) = LOWER(?)
	`
	var res UserWithUnit
	var unitID sql.NullString
	var active int
	err := db.QueryRowContext(ctx, query, username).Scan(
		&res.User.ID, &res.User.Name, &res.User.Username, &res.User.PasswordHash,
		&res.User.Role, &unitID, &active, &res.User.CreatedAt,
		&res.UnitCode, &res.UnitName,
	)
	if unitID.Valid {
		val := unitID.String
		res.User.UnitID = &val
	}
	res.User.Active = active == 1
	return res, err
}

func (r *UserRepositoryImpl) FindByID(ctx context.Context, db *sql.DB, id string) (UserWithUnit, error) {
	query := `
		SELECT usr.id, usr.name, usr.username, usr.password_hash, usr.role, usr.unit_id, usr.active, usr.created_at,
			COALESCE(u.code, ''), COALESCE(u.name, '')
		FROM users usr
		LEFT JOIN units u ON u.id = usr.unit_id
		WHERE usr.id = ?
	`
	var res UserWithUnit
	var unitID sql.NullString
	var active int
	err := db.QueryRowContext(ctx, query, id).Scan(
		&res.User.ID, &res.User.Name, &res.User.Username, &res.User.PasswordHash,
		&res.User.Role, &unitID, &active, &res.User.CreatedAt,
		&res.UnitCode, &res.UnitName,
	)
	if unitID.Valid {
		val := unitID.String
		res.User.UnitID = &val
	}
	res.User.Active = active == 1
	return res, err
}

func (r *UserRepositoryImpl) FindAllEmployees(ctx context.Context, db *sql.DB) ([]UserWithUnit, error) {
	query := `
		SELECT usr.id, usr.name, usr.username, usr.password_hash, usr.role, usr.unit_id, usr.active, usr.created_at,
			COALESCE(u.code, ''), COALESCE(u.name, '')
		FROM users usr
		LEFT JOIN units u ON u.id = usr.unit_id
		WHERE usr.role <> 'master'
		ORDER BY usr.created_at DESC
	`
	rows, err := db.QueryContext(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]UserWithUnit, 0)
	for rows.Next() {
		var res UserWithUnit
		var unitID sql.NullString
		var active int
		if err := rows.Scan(
			&res.User.ID, &res.User.Name, &res.User.Username, &res.User.PasswordHash,
			&res.User.Role, &unitID, &active, &res.User.CreatedAt,
			&res.UnitCode, &res.UnitName,
		); err != nil {
			return nil, err
		}
		if unitID.Valid {
			val := unitID.String
			res.User.UnitID = &val
		}
		res.User.Active = active == 1
		list = append(list, res)
	}
	return list, rows.Err()
}

func (r *UserRepositoryImpl) Create(ctx context.Context, db *sql.DB, user domain.User) error {
	active := 0
	if user.Active {
		active = 1
	}
	_, err := db.ExecContext(ctx,
		`INSERT INTO users (id, name, username, password_hash, role, unit_id, active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		user.ID, user.Name, user.Username, user.PasswordHash, user.Role, user.UnitID, active,
	)
	return err
}

func (r *UserRepositoryImpl) Update(ctx context.Context, db *sql.DB, user domain.User) error {
	active := 0
	if user.Active {
		active = 1
	}
	_, err := db.ExecContext(ctx,
		`UPDATE users SET name = ?, username = ?, role = ?, unit_id = ?, active = ? WHERE id = ?`,
		user.Name, user.Username, user.Role, user.UnitID, active, user.ID,
	)
	return err
}

func (r *UserRepositoryImpl) Delete(ctx context.Context, db *sql.DB, id string) error {
	_, err := db.ExecContext(ctx, `DELETE FROM users WHERE id = ? AND role <> 'master'`, id)
	return err
}

func (r *UserRepositoryImpl) CountActiveByUnit(ctx context.Context, db *sql.DB, unitID string) (int, error) {
	var count int
	err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM users WHERE unit_id = ? AND active = 1`, unitID).Scan(&count)
	return count, err
}

func (r *UserRepositoryImpl) UpdatePassword(ctx context.Context, db *sql.DB, id, passwordHash string) error {
	_, err := db.ExecContext(ctx, `UPDATE users SET password_hash = ? WHERE id = ?`, passwordHash, id)
	return err
}
