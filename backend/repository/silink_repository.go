package repository

import (
	"arsip-kontrol-backend/models/domain"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"
)

type SilinkRepository struct{}

func NewSilinkRepository() *SilinkRepository {
	return &SilinkRepository{}
}

func (r *SilinkRepository) FindSchedules(ctx context.Context, db *sql.DB, category string, year int) ([]domain.ComplianceSchedule, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT id, category, unit_id, year, frequency, deadlines_json, updated_at
		FROM compliance_schedules
		WHERE category = ? AND year = ?
	`, category, year)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]domain.ComplianceSchedule, 0)
	for rows.Next() {
		var s domain.ComplianceSchedule
		var raw []byte
		if err := rows.Scan(&s.ID, &s.Category, &s.UnitID, &s.Year, &s.Frequency, &raw, &s.UpdatedAt); err != nil {
			return nil, err
		}
		s.Deadlines = make(map[string]string)
		_ = json.Unmarshal(raw, &s.Deadlines)
		list = append(list, s)
	}
	return list, rows.Err()
}

func (r *SilinkRepository) UpsertSchedule(ctx context.Context, db *sql.DB, s domain.ComplianceSchedule) error {
	raw, err := json.Marshal(s.Deadlines)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		INSERT INTO compliance_schedules (id, category, unit_id, year, frequency, deadlines_json)
		VALUES (?, ?, ?, ?, ?, ?)
		ON DUPLICATE KEY UPDATE frequency = VALUES(frequency), deadlines_json = VALUES(deadlines_json)
	`, s.ID, s.Category, s.UnitID, s.Year, s.Frequency, string(raw))
	return err
}

func (r *SilinkRepository) FindReports(ctx context.Context, db *sql.DB, category string, year int) ([]domain.ComplianceReport, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT id, category, unit_id, year, period_key, status, file_name, file_size,
			supabase_path, file_url, notes, submitted_by, submitted_at, verified_by, verified_at, verifier_note
		FROM compliance_reports
		WHERE category = ? AND year = ?
	`, category, year)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]domain.ComplianceReport, 0)
	for rows.Next() {
		var cr domain.ComplianceReport
		var verifiedAt sql.NullTime
		if err := rows.Scan(
			&cr.ID, &cr.Category, &cr.UnitID, &cr.Year, &cr.PeriodKey, &cr.Status,
			&cr.FileName, &cr.FileSize, &cr.SupabasePath, &cr.FileURL, &cr.Notes,
			&cr.SubmittedBy, &cr.SubmittedAt, &cr.VerifiedBy, &verifiedAt, &cr.VerifierNote,
		); err != nil {
			return nil, err
		}
		if verifiedAt.Valid {
			t := verifiedAt.Time
			cr.VerifiedAt = &t
		}
		list = append(list, cr)
	}
	return list, rows.Err()
}

func (r *SilinkRepository) UpsertReport(ctx context.Context, db *sql.DB, cr domain.ComplianceReport) error {
	_, err := db.ExecContext(ctx, `
		INSERT INTO compliance_reports
			(id, category, unit_id, year, period_key, status, file_name, file_size, supabase_path, file_url, notes, submitted_by, submitted_at, verified_by, verified_at, verifier_note)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', NULL, '')
		ON DUPLICATE KEY UPDATE
			status = VALUES(status),
			file_name = VALUES(file_name),
			file_size = VALUES(file_size),
			supabase_path = VALUES(supabase_path),
			file_url = VALUES(file_url),
			notes = VALUES(notes),
			submitted_by = VALUES(submitted_by),
			submitted_at = VALUES(submitted_at),
			verified_by = '',
			verified_at = NULL,
			verifier_note = ''
	`, cr.ID, cr.Category, cr.UnitID, cr.Year, cr.PeriodKey, cr.Status,
		cr.FileName, cr.FileSize, cr.SupabasePath, cr.FileURL, cr.Notes, cr.SubmittedBy, cr.SubmittedAt)
	return err
}

// FindReportUnitID mengambil unit pemilik laporan. Nama tabel hanya berasal dari kode, bukan input pengguna.
func (r *SilinkRepository) FindReportUnitID(ctx context.Context, db *sql.DB, table, id string) (string, error) {
	var unitID string
	err := db.QueryRowContext(ctx, `SELECT unit_id FROM `+table+` WHERE id = ?`, id).Scan(&unitID)
	return unitID, err
}

func (r *SilinkRepository) VerifyReport(ctx context.Context, db *sql.DB, id, status, note, verifiedBy string) error {
	res, err := db.ExecContext(ctx, `
		UPDATE compliance_reports
		SET status = ?, verifier_note = ?, verified_by = ?, verified_at = NOW()
		WHERE id = ?
	`, status, note, verifiedBy, id)
	if err != nil {
		return err
	}
	aff, _ := res.RowsAffected()
	if aff == 0 {
		return sql.ErrNoRows
	}
	return nil
}

func (r *SilinkRepository) FindNeraca(ctx context.Context, db *sql.DB, unitID string, year, month int) (domain.NeracaLimbah, error) {
	var n domain.NeracaLimbah
	var itemsRaw []byte
	var subAt, verAt sql.NullTime
	err := db.QueryRowContext(ctx, `
		SELECT id, unit_id, year, month, status, items_json, attachment_name, attachment_url,
			supabase_path, submitted_by, submitted_at, verified_by, verified_at, verifier_note, updated_at
		FROM neraca_limbah
		WHERE unit_id = ? AND year = ? AND month = ?
	`, unitID, year, month).Scan(
		&n.ID, &n.UnitID, &n.Year, &n.Month, &n.Status, &itemsRaw, &n.AttachmentName,
		&n.AttachmentURL, &n.SupabasePath, &n.SubmittedBy, &subAt, &n.VerifiedBy, &verAt,
		&n.VerifierNote, &n.UpdatedAt,
	)
	if err != nil {
		return n, err
	}
	_ = json.Unmarshal(itemsRaw, &n.Items)
	if n.Items == nil {
		n.Items = []domain.NeracaItem{}
	}
	if subAt.Valid {
		t := subAt.Time
		n.SubmittedAt = &t
	}
	if verAt.Valid {
		t := verAt.Time
		n.VerifiedAt = &t
	}
	return n, nil
}

func (r *SilinkRepository) UpsertNeraca(ctx context.Context, db *sql.DB, n domain.NeracaLimbah) error {
	itemsRaw, err := json.Marshal(n.Items)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		INSERT INTO neraca_limbah
			(id, unit_id, year, month, status, items_json, attachment_name, attachment_url, supabase_path, submitted_by, submitted_at, verified_by, verified_at, verifier_note)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', NULL, '')
		ON DUPLICATE KEY UPDATE
			status = VALUES(status),
			items_json = VALUES(items_json),
			attachment_name = IF(VALUES(attachment_name) = '', attachment_name, VALUES(attachment_name)),
			attachment_url = IF(VALUES(attachment_url) = '', attachment_url, VALUES(attachment_url)),
			supabase_path = IF(VALUES(supabase_path) = '', supabase_path, VALUES(supabase_path)),
			submitted_by = VALUES(submitted_by),
			submitted_at = VALUES(submitted_at),
			verified_by = '',
			verified_at = NULL,
			verifier_note = ''
	`, n.ID, n.UnitID, n.Year, n.Month, n.Status, string(itemsRaw),
		n.AttachmentName, n.AttachmentURL, n.SupabasePath, n.SubmittedBy, n.SubmittedAt)
	return err
}

func (r *SilinkRepository) VerifyNeraca(ctx context.Context, db *sql.DB, id, status, note, verifiedBy string) error {
	res, err := db.ExecContext(ctx, `
		UPDATE neraca_limbah
		SET status = ?, verifier_note = ?, verified_by = ?, verified_at = NOW()
		WHERE id = ?
	`, status, note, verifiedBy, id)
	if err != nil {
		return err
	}
	aff, _ := res.RowsAffected()
	if aff == 0 {
		return sql.ErrNoRows
	}
	return nil
}

// FindTPSChecklist mengambil checklist satu semester (1 = Jan-Jun, 2 = Jul-Des).
// Data lama tersimpan per bulan, jadi yang dipakai adalah pengajuan terakhir di semester itu.
func (r *SilinkRepository) FindTPSChecklist(ctx context.Context, db *sql.DB, unitID string, year, semester int) (domain.TPSChecklist, error) {
	var c domain.TPSChecklist
	var assessDate time.Time
	var itemsRaw []byte
	var verAt sql.NullTime
	err := db.QueryRowContext(ctx, `
		SELECT id, unit_id, year, month, sector, location, assessor_team, assessment_date,
			status, items_json, submitted_by, submitted_at, verified_by, verified_at, verifier_note
		FROM tps_checklists
		WHERE unit_id = ? AND year = ? AND month BETWEEN ? AND ?
		ORDER BY (status <> 'DRAFT') DESC, submitted_at DESC, month DESC
		LIMIT 1
	`, unitID, year, semester*6-5, semester*6).Scan(
		&c.ID, &c.UnitID, &c.Year, &c.Month, &c.Sector, &c.Location, &c.AssessorTeam,
		&assessDate, &c.Status, &itemsRaw, &c.SubmittedBy, &c.SubmittedAt,
		&c.VerifiedBy, &verAt, &c.VerifierNote,
	)
	if err != nil {
		return c, err
	}
	c.AssessmentDate = assessDate.Format("2006-01-02")
	_ = json.Unmarshal(itemsRaw, &c.Items)
	if verAt.Valid {
		t := verAt.Time
		c.VerifiedAt = &t
	}
	return c, nil
}

func (r *SilinkRepository) UpsertTPSChecklist(ctx context.Context, db *sql.DB, c domain.TPSChecklist) error {
	itemsRaw, err := json.Marshal(c.Items)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		INSERT INTO tps_checklists
			(id, unit_id, year, month, sector, location, assessor_team, assessment_date, status, items_json, submitted_by, submitted_at, verified_by, verified_at, verifier_note)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', NULL, '')
		ON DUPLICATE KEY UPDATE
			sector = VALUES(sector),
			location = VALUES(location),
			assessor_team = VALUES(assessor_team),
			assessment_date = VALUES(assessment_date),
			status = VALUES(status),
			items_json = VALUES(items_json),
			submitted_by = VALUES(submitted_by),
			submitted_at = VALUES(submitted_at),
			verified_by = '',
			verified_at = NULL,
			verifier_note = ''
	`, c.ID, c.UnitID, c.Year, c.Month, c.Sector, c.Location, c.AssessorTeam,
		c.AssessmentDate, c.Status, string(itemsRaw), c.SubmittedBy, c.SubmittedAt)
	return err
}

func (r *SilinkRepository) FindTPSChecklistItems(ctx context.Context, db *sql.DB, id string) ([]domain.TPSChecklistItem, string, error) {
	var raw []byte
	var status string
	if err := db.QueryRowContext(ctx, `SELECT items_json, status FROM tps_checklists WHERE id = ?`, id).Scan(&raw, &status); err != nil {
		return nil, "", err
	}
	var items []domain.TPSChecklistItem
	if err := json.Unmarshal(raw, &items); err != nil {
		return nil, "", err
	}
	return items, status, nil
}

func (r *SilinkRepository) VerifyTPSChecklist(ctx context.Context, db *sql.DB, id, status, note, verifiedBy string, items []domain.TPSChecklistItem) error {
	itemsRaw, err := json.Marshal(items)
	if err != nil {
		return err
	}
	res, err := db.ExecContext(ctx, `
		UPDATE tps_checklists
		SET status = ?, verifier_note = ?, verified_by = ?, verified_at = NOW(), items_json = ?
		WHERE id = ?
	`, status, note, verifiedBy, string(itemsRaw), id)
	if err != nil {
		return err
	}
	aff, _ := res.RowsAffected()
	if aff == 0 {
		return sql.ErrNoRows
	}
	return nil
}

// ReportStatusEntry adalah data ringkas satu laporan untuk grafik dashboard.
type ReportStatusEntry struct {
	Status      string
	SubmittedAt time.Time
}

// FindReportStatuses mengambil status seluruh laporan SILINK (matriks kepatuhan, neraca, checklist TPS).
// Draft tidak dihitung karena belum diajukan. unitID kosong berarti semua unit.
func (r *SilinkRepository) FindReportStatuses(ctx context.Context, db *sql.DB, unitID string) ([]ReportStatusEntry, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT status, submitted_at FROM compliance_reports
		WHERE (? = '' OR unit_id = ?)
		UNION ALL
		SELECT status, COALESCE(submitted_at, updated_at) FROM neraca_limbah
		WHERE status <> 'DRAFT' AND (? = '' OR unit_id = ?)
		UNION ALL
		SELECT status, submitted_at FROM tps_checklists
		WHERE status <> 'DRAFT' AND (? = '' OR unit_id = ?)
	`, unitID, unitID, unitID, unitID, unitID, unitID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]ReportStatusEntry, 0)
	for rows.Next() {
		var e ReportStatusEntry
		if err := rows.Scan(&e.Status, &e.SubmittedAt); err != nil {
			return nil, err
		}
		list = append(list, e)
	}
	return list, rows.Err()
}

// MonthlyReport adalah status laporan bulanan (neraca / checklist TPS) milik satu unit.
type MonthlyReport struct {
	ID          string
	UnitID      string
	Month       int
	Status      string
	SubmittedBy string
}

func (r *SilinkRepository) FindMonthlyNeraca(ctx context.Context, db *sql.DB, year int) ([]MonthlyReport, error) {
	return r.findMonthly(ctx, db, `
		SELECT id, unit_id, month, status, submitted_by
		FROM neraca_limbah WHERE year = ? AND status <> 'DRAFT'`, year)
}

func (r *SilinkRepository) FindMonthlyTPSChecklists(ctx context.Context, db *sql.DB, year int) ([]MonthlyReport, error) {
	return r.findMonthly(ctx, db, `
		SELECT id, unit_id, month, status, submitted_by
		FROM tps_checklists WHERE year = ? AND status <> 'DRAFT'
		ORDER BY submitted_at DESC, month DESC`, year)
}

func (r *SilinkRepository) findMonthly(ctx context.Context, db *sql.DB, query string, year int) ([]MonthlyReport, error) {
	rows, err := db.QueryContext(ctx, query, year)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]MonthlyReport, 0)
	for rows.Next() {
		var m MonthlyReport
		if err := rows.Scan(&m.ID, &m.UnitID, &m.Month, &m.Status, &m.SubmittedBy); err != nil {
			return nil, err
		}
		list = append(list, m)
	}
	return list, rows.Err()
}

// FindUnitDocuments mengembalikan daftar laporan per unit yang sudah diatur Master untuk suatu kategori.
func (r *SilinkRepository) FindUnitDocuments(ctx context.Context, db *sql.DB, category string) (map[string][]domain.UnitDocument, error) {
	rows, err := db.QueryContext(ctx, `SELECT unit_id, documents_json FROM report_unit_documents WHERE category = ?`, category)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := make(map[string][]domain.UnitDocument)
	for rows.Next() {
		var unitID string
		var raw []byte
		if err := rows.Scan(&unitID, &raw); err != nil {
			return nil, err
		}
		var docs []domain.UnitDocument
		if err := json.Unmarshal(raw, &docs); err != nil {
			return nil, err
		}
		result[unitID] = docs
	}
	return result, rows.Err()
}

func (r *SilinkRepository) UpsertUnitDocuments(ctx context.Context, db *sql.DB, category, unitID string, docs []domain.UnitDocument) error {
	raw, err := json.Marshal(docs)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		INSERT INTO report_unit_documents (category, unit_id, documents_json) VALUES (?, ?, ?)
		ON DUPLICATE KEY UPDATE documents_json = VALUES(documents_json)
	`, category, unitID, string(raw))
	return err
}

// FindAssignment mengembalikan unit yang wajib mengisi suatu kategori laporan.
// Jika belum pernah diatur, semua unit dianggap wajib.
func (r *SilinkRepository) FindAssignment(ctx context.Context, db *sql.DB, category string) ([]string, error) {
	var raw []byte
	err := db.QueryRowContext(ctx, `SELECT target_units_json FROM report_assignments WHERE category = ?`, category).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return []string{"ALL"}, nil
	}
	if err != nil {
		return nil, err
	}
	targets := make([]string, 0)
	if err := json.Unmarshal(raw, &targets); err != nil {
		return nil, err
	}
	return targets, nil
}

func (r *SilinkRepository) UpsertAssignment(ctx context.Context, db *sql.DB, category string, targetUnits []string) error {
	raw, err := json.Marshal(targetUnits)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		INSERT INTO report_assignments (category, target_units_json) VALUES (?, ?)
		ON DUPLICATE KEY UPDATE target_units_json = VALUES(target_units_json)
	`, category, string(raw))
	return err
}
