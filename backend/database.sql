CREATE DATABASE IF NOT EXISTS arsip_kontrol
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE arsip_kontrol;

CREATE TABLE IF NOT EXISTS units (
  id VARCHAR(40) PRIMARY KEY,
  code VARCHAR(20) NOT NULL,
  name VARCHAR(150) NOT NULL,
  level ENUM('induk', 'pelaksana', 'layanan') NOT NULL DEFAULT 'pelaksana',
  parent_id VARCHAR(40) NULL,
  location VARCHAR(150) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_units_parent FOREIGN KEY (parent_id) REFERENCES units(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  username VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('master', 'verifikator', 'staf') NOT NULL,
  unit_id VARCHAR(40) NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id VARCHAR(40) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  period ENUM('Harian', 'Mingguan', 'Bulanan', 'Tahunan', 'Insidental') NOT NULL DEFAULT 'Insidental',
  deadline DATE NOT NULL,
  deadline_day INT NULL,
  deadline_time VARCHAR(5) NOT NULL DEFAULT '23:59',
  deadline_dates_json JSON NULL,
  target_units_json JSON NOT NULL,
  fields_json JSON NOT NULL,
  created_by VARCHAR(40) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tasks_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS submissions (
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
);

CREATE TABLE IF NOT EXISTS submission_files (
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
);

CREATE TABLE IF NOT EXISTS compliance_schedules (
  id VARCHAR(60) PRIMARY KEY,
  category VARCHAR(60) NOT NULL,
  unit_id VARCHAR(40) NOT NULL,
  year INT NOT NULL,
  frequency VARCHAR(30) NOT NULL DEFAULT 'Tahunan',
  deadlines_json JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_schedule_cat_unit_year (category, unit_id, year),
  CONSTRAINT fk_schedule_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS compliance_reports (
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
);

CREATE TABLE IF NOT EXISTS report_assignments (
  category VARCHAR(60) PRIMARY KEY,
  target_units_json JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_unit_documents (
  category VARCHAR(60) NOT NULL,
  unit_id VARCHAR(40) NOT NULL,
  documents_json JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (category, unit_id),
  CONSTRAINT fk_unit_documents_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS neraca_limbah (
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
);

CREATE TABLE IF NOT EXISTS tps_checklists (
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
);
