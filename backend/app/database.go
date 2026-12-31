package app

import (
	"database/sql"
	"fmt"
	"log"
	"os"
	"time"

	_ "github.com/go-sql-driver/mysql"
	"golang.org/x/crypto/bcrypt"
)

func envOrFallback(primary, fallback, def string) string {
	if v := os.Getenv(primary); v != "" {
		return v
	}
	if fallback != "" {
		if v := os.Getenv(fallback); v != "" {
			return v
		}
	}
	return def
}

func NewDB() *sql.DB {
	host := envOrFallback("DB_HOST", "MYSQLHOST", "127.0.0.1")
	port := envOrFallback("DB_PORT", "MYSQLPORT", "3306")
	user := envOrFallback("DB_USER", "MYSQLUSER", "root")
	password := envOrFallback("DB_PASSWORD", "MYSQLPASSWORD", "")
	dbName := envOrFallback("DB_NAME", "MYSQLDATABASE", "arsip_kontrol")

	dsn := fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?parseTime=true&loc=Local&charset=utf8mb4", user, password, host, port, dbName)
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		log.Fatalf("Gagal membuka koneksi MySQL: %v", err)
	}

	db.SetMaxIdleConns(5)
	db.SetMaxOpenConns(25)
	db.SetConnMaxLifetime(60 * time.Minute)
	db.SetConnMaxIdleTime(10 * time.Minute)

	if err := db.Ping(); err != nil {
		log.Fatalf("Gagal terhubung ke MySQL (%s:%s/%s): %v", host, port, dbName, err)
	}

	runMigrations(db)
	seedInitialMaster(db)
	return db
}

func runMigrations(db *sql.DB) {
	queries := []string{
		`CREATE TABLE IF NOT EXISTS units (
			id VARCHAR(40) PRIMARY KEY,
			code VARCHAR(20) NOT NULL,
			name VARCHAR(150) NOT NULL,
			level ENUM('induk', 'pelaksana', 'layanan') NOT NULL DEFAULT 'pelaksana',
			parent_id VARCHAR(40) NULL,
			location VARCHAR(150) NOT NULL,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			CONSTRAINT fk_units_parent FOREIGN KEY (parent_id) REFERENCES units(id) ON DELETE SET NULL
		)`,
		`CREATE TABLE IF NOT EXISTS users (
			id VARCHAR(40) PRIMARY KEY,
			name VARCHAR(120) NOT NULL,
			username VARCHAR(150) NOT NULL UNIQUE,
			password_hash VARCHAR(255) NOT NULL,
			role ENUM('master', 'verifikator', 'staf') NOT NULL,
			unit_id VARCHAR(40) NULL,
			active TINYINT(1) NOT NULL DEFAULT 1,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			CONSTRAINT fk_users_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL
		)`,
		`CREATE TABLE IF NOT EXISTS tasks (
			id VARCHAR(40) PRIMARY KEY,
			title VARCHAR(200) NOT NULL,
			description TEXT NOT NULL,
			period ENUM('Harian', 'Mingguan', 'Bulanan', 'Tahunan', 'Insidental') NOT NULL DEFAULT 'Harian',
			deadline DATE NOT NULL,
			deadline_day INT NULL,
			deadline_time VARCHAR(5) NOT NULL DEFAULT '23:59',
			deadline_dates_json JSON NULL,
			target_units_json JSON NOT NULL,
			fields_json JSON NOT NULL,
			created_by VARCHAR(40) NULL,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			CONSTRAINT fk_tasks_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
		)`,
		`CREATE TABLE IF NOT EXISTS submissions (
			id VARCHAR(40) PRIMARY KEY,
			task_id VARCHAR(40) NOT NULL,
			unit_id VARCHAR(40) NOT NULL,
			submitter_id VARCHAR(40) NOT NULL,
			submitter_name VARCHAR(120) NOT NULL,
			submitter_role ENUM('master', 'verifikator', 'staf') NOT NULL,
			version INT NOT NULL DEFAULT 1,
			submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			status ENUM('MENUNGGU', 'DISETUJUI', 'REVISI') NOT NULL DEFAULT 'MENUNGGU',
			values_json JSON NOT NULL,
			verifier_note TEXT NOT NULL,
			verified_by VARCHAR(120) NOT NULL DEFAULT '',
			verified_at DATETIME NULL,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
			CONSTRAINT fk_submissions_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
			CONSTRAINT fk_submissions_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE,
			CONSTRAINT fk_submissions_user FOREIGN KEY (submitter_id) REFERENCES users(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS submission_files (
			id VARCHAR(40) PRIMARY KEY,
			submission_id VARCHAR(40) NOT NULL,
			field_id VARCHAR(80) NOT NULL,
			file_name VARCHAR(255) NOT NULL,
			file_size BIGINT NOT NULL DEFAULT 0,
			mime_type VARCHAR(120) NOT NULL DEFAULT '',
			supabase_path VARCHAR(500) NOT NULL,
			file_url TEXT NOT NULL,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			CONSTRAINT fk_submission_files_submission FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS compliance_schedules (
			id VARCHAR(60) PRIMARY KEY,
			category VARCHAR(60) NOT NULL,
			unit_id VARCHAR(40) NOT NULL,
			year INT NOT NULL,
			frequency VARCHAR(30) NOT NULL DEFAULT 'Tahunan',
			deadlines_json JSON NOT NULL,
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
			UNIQUE KEY uq_schedule_cat_unit_year (category, unit_id, year),
			CONSTRAINT fk_schedule_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS compliance_reports (
			id VARCHAR(60) PRIMARY KEY,
			category VARCHAR(60) NOT NULL,
			unit_id VARCHAR(40) NOT NULL,
			year INT NOT NULL,
			period_key VARCHAR(30) NOT NULL,
			status ENUM('MENUNGGU', 'DISETUJUI', 'REVISI') NOT NULL DEFAULT 'MENUNGGU',
			file_name VARCHAR(255) NOT NULL DEFAULT '',
			file_size BIGINT NOT NULL DEFAULT 0,
			supabase_path VARCHAR(500) NOT NULL DEFAULT '',
			file_url TEXT NOT NULL,
			notes TEXT NOT NULL,
			submitted_by VARCHAR(120) NOT NULL DEFAULT '',
			submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			verified_by VARCHAR(120) NOT NULL DEFAULT '',
			verified_at DATETIME NULL,
			verifier_note TEXT NOT NULL,
			UNIQUE KEY uq_report_cat_unit_year_period (category, unit_id, year, period_key),
			CONSTRAINT fk_report_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS report_assignments (
			category VARCHAR(60) PRIMARY KEY,
			target_units_json JSON NOT NULL,
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS report_unit_documents (
			category VARCHAR(60) NOT NULL,
			unit_id VARCHAR(40) NOT NULL,
			documents_json JSON NOT NULL,
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
			PRIMARY KEY (category, unit_id),
			CONSTRAINT fk_unit_documents_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS neraca_limbah (
			id VARCHAR(60) PRIMARY KEY,
			unit_id VARCHAR(40) NOT NULL,
			year INT NOT NULL,
			month INT NOT NULL,
			status ENUM('DRAFT', 'MENUNGGU', 'DISETUJUI', 'REVISI') NOT NULL DEFAULT 'DRAFT',
			items_json JSON NOT NULL,
			attachment_name VARCHAR(255) NOT NULL DEFAULT '',
			attachment_url TEXT NOT NULL,
			supabase_path VARCHAR(500) NOT NULL DEFAULT '',
			submitted_by VARCHAR(120) NOT NULL DEFAULT '',
			submitted_at DATETIME NULL,
			verified_by VARCHAR(120) NOT NULL DEFAULT '',
			verified_at DATETIME NULL,
			verifier_note TEXT NOT NULL,
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
			UNIQUE KEY uq_neraca_unit_year_month (unit_id, year, month),
			CONSTRAINT fk_neraca_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS tps_checklists (
			id VARCHAR(60) PRIMARY KEY,
			unit_id VARCHAR(40) NOT NULL,
			year INT NOT NULL,
			month INT NOT NULL,
			sector VARCHAR(150) NOT NULL DEFAULT 'Ketenagalistrikan',
			location VARCHAR(150) NOT NULL DEFAULT '',
			assessor_team VARCHAR(200) NOT NULL DEFAULT '',
			assessment_date DATE NOT NULL,
			status ENUM('DRAFT', 'MENUNGGU', 'DISETUJUI', 'REVISI') NOT NULL DEFAULT 'MENUNGGU',
			items_json JSON NOT NULL,
			submitted_by VARCHAR(120) NOT NULL DEFAULT '',
			submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			verified_by VARCHAR(120) NOT NULL DEFAULT '',
			verified_at DATETIME NULL,
			verifier_note TEXT NOT NULL,
			UNIQUE KEY uq_tps_unit_year_month (unit_id, year, month),
			CONSTRAINT fk_tps_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE
		)`,
	}

	for _, q := range queries {
		if _, err := db.Exec(q); err != nil {
			log.Fatalf("Gagal menjalankan migrasi tabel: %v", err)
		}
	}

	// Migrasi kolom baru untuk database yang sudah ada (aman dijalankan berulang)
	ensureColumn(db, "units", "level", "ENUM('induk', 'pelaksana', 'layanan') NOT NULL DEFAULT 'pelaksana'")
	ensureColumn(db, "units", "parent_id", "VARCHAR(40) NULL")
	ensureColumn(db, "tasks", "deadline_day", "INT NULL")
	ensureColumn(db, "tasks", "deadline_time", "VARCHAR(5) NOT NULL DEFAULT '23:59'")
	ensureColumn(db, "tasks", "deadline_dates_json", "JSON NULL")
	_, _ = db.Exec("ALTER TABLE tasks MODIFY COLUMN period ENUM('Harian', 'Mingguan', 'Bulanan', 'Tahunan', 'Insidental') NOT NULL DEFAULT 'Insidental'")
	dropUniqueUnitCode(db)
	migrateEmailToUsername(db)
	seedInitialUnitsAndOtherTasks(db)
}

func columnExists(db *sql.DB, tableName, columnName string) bool {
	var count int
	err := db.QueryRow(`
		SELECT COUNT(*)
		FROM information_schema.COLUMNS
		WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
	`, tableName, columnName).Scan(&count)
	return err == nil && count > 0
}

func ensureColumn(db *sql.DB, tableName, columnName, definition string) {
	if columnExists(db, tableName, columnName) {
		return
	}
	_, _ = db.Exec(fmt.Sprintf("ALTER TABLE %s ADD COLUMN %s %s", tableName, columnName, definition))
}

// dropUniqueUnitCode menghapus indeks unik pada units.code karena kode unit boleh sama.
func dropUniqueUnitCode(db *sql.DB) {
	var indexName string
	err := db.QueryRow(`
		SELECT INDEX_NAME
		FROM information_schema.STATISTICS
		WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'units' AND COLUMN_NAME = 'code'
			AND NON_UNIQUE = 0 AND INDEX_NAME <> 'PRIMARY'
		LIMIT 1
	`).Scan(&indexName)
	if err != nil {
		return
	}
	if _, err := db.Exec(fmt.Sprintf("ALTER TABLE units DROP INDEX `%s`", indexName)); err != nil {
		log.Printf("Peringatan: gagal menghapus indeks unik units.code: %v", err)
	}
}

func migrateEmailToUsername(db *sql.DB) {
	if columnExists(db, "users", "username") {
		return
	}
	if !columnExists(db, "users", "email") {
		return
	}
	if _, err := db.Exec(`ALTER TABLE users CHANGE COLUMN email username VARCHAR(150) NOT NULL`); err != nil {
		log.Printf("Peringatan: gagal mengubah kolom users.email ke username: %v", err)
		return
	}
	// Ubah username master default menjadi 'master' agar lebih ringkas
	_, _ = db.Exec(`UPDATE users SET username = 'master' WHERE id = 'USR-MASTER' AND username = 'master@arsipkontrol.id'`)
}

func seedInitialMaster(db *sql.DB) {
	var count int
	if err := db.QueryRow("SELECT COUNT(*) FROM users WHERE role = 'master'").Scan(&count); err != nil {
		return
	}
	if count > 0 {
		return
	}

	// Akun Master awal jika database benar-benar kosong.
	hash, err := bcrypt.GenerateFromPassword([]byte("admin123"), bcrypt.DefaultCost)
	if err != nil {
		return
	}
	_, _ = db.Exec(
		`INSERT INTO users (id, name, username, password_hash, role, unit_id, active) VALUES (?, ?, ?, ?, 'master', NULL, 1)`,
		"USR-MASTER",
		"Master Pusat",
		"master",
		string(hash),
	)
}

func seedInitialUnitsAndOtherTasks(db *sql.DB) {
	var unitCount int
	if err := db.QueryRow("SELECT COUNT(*) FROM units").Scan(&unitCount); err == nil && unitCount == 0 {
		// Seed 3-level PLN unit hierarchy
		_, _ = db.Exec(`INSERT INTO units (id, code, name, level, parent_id, location) VALUES
			('U-UID-ACEH', 'UID-ACEH', 'UID Aceh', 'induk', NULL, 'Kota Banda Aceh'),
			('U-UP3-BNA', 'UP3-BNA', 'UP3 Banda Aceh', 'pelaksana', 'U-UID-ACEH', 'Kota Banda Aceh'),
			('U-UP3-LSM', 'UP3-LSM', 'UP3 Lhokseumawe', 'pelaksana', 'U-UID-ACEH', 'Kota Lhokseumawe'),
			('U-UP3-MBO', 'UP3-MBO', 'UP3 Meulaboh', 'pelaksana', 'U-UID-ACEH', 'Kab. Aceh Barat'),
			('U-ULP-BTR', 'ULP-BTR', 'ULP Baiturrahman', 'layanan', 'U-UP3-BNA', 'Kota Banda Aceh'),
			('U-ULP-LBR', 'ULP-LBR', 'ULP Lambaro', 'layanan', 'U-UP3-BNA', 'Kab. Aceh Besar')
		`)
	}

	var taskCount int
	if err := db.QueryRow("SELECT COUNT(*) FROM tasks").Scan(&taskCount); err == nil && taskCount == 0 {
		_, _ = db.Exec(`INSERT INTO tasks (id, title, description, period, deadline, deadline_day, deadline_time, target_units_json, fields_json) VALUES
			('TGS-KDR', 'Dokumen Kedaruratan', 'Unggah dokumen rencana & kesiapsiagaan tanggap darurat lingkungan / LB3 unit.', 'Bulanan', '2026-12-31', 28, '17:00', '["ALL"]', '[{"id":"f_kdr_ket","label":"Ringkasan Kesiapsiagaan","type":"textarea","required":true},{"id":"f_kdr_file","label":"Dokumen Kedaruratan (PDF)","type":"file","required":true}]'),
			('TGS-SPB3', 'Surat Pernyataan Tidak Ada Ceceran Limbah B3', 'Unggah surat pernyataan resmi pimpinan unit terkait nihil ceceran limbah B3 di area TPS & operasional.', 'Bulanan', '2026-12-31', 28, '17:00', '["ALL"]', '[{"id":"f_sp_ket","label":"Catatan Kondisi Lapangan","type":"textarea","required":true},{"id":"f_sp_file","label":"Surat Pernyataan (PDF)","type":"file","required":true}]')
		`)
	}
}
