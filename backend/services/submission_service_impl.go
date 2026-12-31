package services

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/helper"
	"arsip-kontrol-backend/models/domain"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/repository"
	"arsip-kontrol-backend/storage"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

type SubmissionServiceImpl struct {
	DB             *sql.DB
	SubmissionRepo repository.SubmissionRepository
	TaskRepo       repository.TaskRepository
	UnitRepo       repository.UnitRepository
	Uploader       storage.Uploader
}

func NewSubmissionService(
	db *sql.DB,
	subRepo repository.SubmissionRepository,
	taskRepo repository.TaskRepository,
	unitRepo repository.UnitRepository,
	uploader storage.Uploader,
) SubmissionService {
	return &SubmissionServiceImpl{
		DB:             db,
		SubmissionRepo: subRepo,
		TaskRepo:       taskRepo,
		UnitRepo:       unitRepo,
		Uploader:       uploader,
	}
}

var unsafeFileNameChars = regexp.MustCompile(`[^a-zA-Z0-9._-]+`)

func sanitizeFileName(name string) string {
	base := filepath.Base(name)
	clean := unsafeFileNameChars.ReplaceAllString(base, "_")
	if clean == "" || clean == "." {
		return "lampiran"
	}
	return clean
}

func (s *SubmissionServiceImpl) uploadFieldFiles(
	ctx context.Context,
	submissionID, unitID, taskID string,
	values map[string]any,
	files map[string]*multipart.FileHeader,
	replaceExisting bool,
) ([]domain.SubmissionFile, error) {
	saved := make([]domain.SubmissionFile, 0, len(files))

	for fieldID, fh := range files {
		if fh == nil {
			continue
		}
		if fh.Size > 15*1024*1024 {
			return nil, exception.NewBadRequestError(fmt.Sprintf("Ukuran file %s melebihi batas maksimal 15 MB", fh.Filename))
		}

		f, err := fh.Open()
		if err != nil {
			return nil, exception.NewCustomInternalServerError("Gagal membaca file yang diunggah")
		}
		data, err := io.ReadAll(f)
		_ = f.Close()
		if err != nil {
			return nil, exception.NewCustomInternalServerError("Gagal memproses isi file")
		}

		contentType := fh.Header.Get("Content-Type")
		if contentType == "" {
			contentType = "application/octet-stream"
		}

		safeName := sanitizeFileName(fh.Filename)
		objectPath := fmt.Sprintf("%s/%s/%s/%d_%s", unitID, taskID, submissionID, time.Now().Unix(), safeName)

		upRes, err := s.Uploader.Upload(ctx, objectPath, data, contentType)
		if err != nil {
			return nil, exception.NewCustomInternalServerError("Gagal menyimpan file ke database SILINK: " + err.Error())
		}

		if replaceExisting {
			oldFiles, _ := s.SubmissionRepo.DeleteFilesBySubmissionAndField(ctx, s.DB, submissionID, fieldID)
			for _, old := range oldFiles {
				_ = s.Uploader.Delete(ctx, old.SupabasePath)
			}
		}

		fileMeta := domain.SubmissionFile{
			ID:           helper.GenerateID("FIL"),
			SubmissionID: submissionID,
			FieldID:      fieldID,
			FileName:     fh.Filename,
			FileSize:     upRes.Size,
			MimeType:     upRes.ContentType,
			SupabasePath: upRes.Path,
			FileURL:      upRes.PublicURL,
		}
		saved = append(saved, fileMeta)

		// Simpan link Supabase di values_json juga agar frontend mudah menampilkan langsung
		values[fieldID] = map[string]any{
			"name":     fh.Filename,
			"size":     helper.FormatBytes(upRes.Size),
			"mimeType": upRes.ContentType,
			"url":      upRes.PublicURL,
		}
	}

	return saved, nil
}

func (s *SubmissionServiceImpl) FindAll(ctx context.Context, currentUser *helper.JWTClaims, unitFilter, statusFilter, scope string) ([]response.SubmissionResponse, error) {
	filter := repository.SubmissionFilter{
		Status: strings.ToUpper(strings.TrimSpace(statusFilter)),
	}

	// Semua user dapat melihat seluruh unit
	if unitFilter != "" && unitFilter != "ALL" {
		filter.UnitID = unitFilter
	}
	if scope == "mine" {
		filter.SubmitterID = currentUser.UserID
	}

	list, err := s.SubmissionRepo.FindAll(ctx, s.DB, filter)
	if err != nil {
		return nil, err
	}

	res := make([]response.SubmissionResponse, 0, len(list))
	for _, d := range list {
		res = append(res, helper.ToSubmissionResponse(d.Submission, d.TaskTitle, d.TaskPeriod, d.TaskDeadline, d.UnitCode, d.UnitName))
	}
	return res, nil
}

func (s *SubmissionServiceImpl) FindByID(ctx context.Context, currentUser *helper.JWTClaims, id string) (response.SubmissionResponse, error) {
	d, err := s.SubmissionRepo.FindByID(ctx, s.DB, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return response.SubmissionResponse{}, exception.NewNotFoundError("Laporan tidak ditemukan")
		}
		return response.SubmissionResponse{}, err
	}

	if currentUser.Role != "master" {
		if currentUser.UnitID == nil || *currentUser.UnitID != d.Submission.UnitID {
			return response.SubmissionResponse{}, exception.NewForbiddenError("Anda tidak memiliki akses ke laporan unit lain")
		}
		if currentUser.Role == "staf" && d.Submission.SubmitterID != currentUser.UserID {
			return response.SubmissionResponse{}, exception.NewForbiddenError("Anda hanya dapat melihat laporan milik Anda sendiri")
		}
	}

	return helper.ToSubmissionResponse(d.Submission, d.TaskTitle, d.TaskPeriod, d.TaskDeadline, d.UnitCode, d.UnitName), nil
}

func isSamePeriod(period string, a, b time.Time) bool {
	switch period {
	case "Harian":
		return a.Year() == b.Year() && a.Month() == b.Month() && a.Day() == b.Day()
	case "Mingguan":
		ay, aw := a.ISOWeek()
		by, bw := b.ISOWeek()
		return ay == by && aw == bw
	case "Bulanan":
		return a.Year() == b.Year() && a.Month() == b.Month()
	case "Insidental":
		return true
	default:
		return a.Year() == b.Year() && a.Month() == b.Month() && a.Day() == b.Day()
	}
}

func parseHourMinute(hhmm string) (int, int) {
	if len(hhmm) != 5 || hhmm[2] != ':' {
		return 23, 59
	}
	var h, m int
	if _, err := fmt.Sscanf(hhmm, "%d:%d", &h, &m); err != nil {
		return 23, 59
	}
	if h < 0 || h > 23 || m < 0 || m > 59 {
		return 23, 59
	}
	return h, m
}

func isDeadlinePassed(task domain.Task, now time.Time) bool {
	h, m := parseHourMinute(task.DeadlineTime)
	loc := now.Location()

	switch task.Period {
	case "Harian":
		due := time.Date(now.Year(), now.Month(), now.Day(), h, m, 59, 0, loc)
		return now.After(due)

	case "Mingguan":
		if len(task.DeadlineDates) > 0 {
			// Check the closest scheduled week date in the current month (M1..M4)
			weekIdx := (now.Day()-1)/7 + 1
			if weekIdx > 4 {
				weekIdx = 4
			}
			key := fmt.Sprintf("M%d", weekIdx)
			if dateStr, ok := task.DeadlineDates[key]; ok && dateStr != "" {
				if parsed, err := time.ParseInLocation("2006-01-02", dateStr, loc); err == nil {
					due := time.Date(parsed.Year(), parsed.Month(), parsed.Day(), h, m, 59, 0, loc)
					return now.After(due)
				}
			}
			return false
		}
		targetISO := 5 // default Jumat
		if task.DeadlineDay != nil && *task.DeadlineDay >= 1 && *task.DeadlineDay <= 7 {
			targetISO = *task.DeadlineDay
		}
		// Go time.Weekday: Sunday=0, Monday=1..Saturday=6 -> ISO: Monday=1..Sunday=7
		currentISO := int(now.Weekday())
		if currentISO == 0 {
			currentISO = 7
		}
		monday := time.Date(now.Year(), now.Month(), now.Day()-(currentISO-1), 0, 0, 0, 0, loc)
		dueDate := monday.AddDate(0, 0, targetISO-1)
		due := time.Date(dueDate.Year(), dueDate.Month(), dueDate.Day(), h, m, 59, 0, loc)
		return now.After(due)

	case "Bulanan":
		if len(task.DeadlineDates) > 0 {
			key := fmt.Sprintf("B%d", int(now.Month()))
			if dateStr, ok := task.DeadlineDates[key]; ok && dateStr != "" {
				if parsed, err := time.ParseInLocation("2006-01-02", dateStr, loc); err == nil {
					due := time.Date(parsed.Year(), parsed.Month(), parsed.Day(), h, m, 59, 0, loc)
					return now.After(due)
				}
			}
			return false
		}
		targetDay := 28
		if task.DeadlineDay != nil && *task.DeadlineDay >= 1 && *task.DeadlineDay <= 31 {
			targetDay = *task.DeadlineDay
		}
		lastDay := time.Date(now.Year(), now.Month()+1, 0, 0, 0, 0, 0, loc).Day()
		if targetDay > lastDay {
			targetDay = lastDay
		}
		due := time.Date(now.Year(), now.Month(), targetDay, h, m, 59, 0, loc)
		return now.After(due)

	case "Tahunan", "Insidental":
		parsed, err := time.ParseInLocation("2006-01-02", task.Deadline, loc)
		if err != nil {
			return false
		}
		due := time.Date(parsed.Year(), parsed.Month(), parsed.Day(), h, m, 59, 0, loc)
		return now.After(due)

	default:
		return false
	}
}

func (s *SubmissionServiceImpl) Create(ctx context.Context, currentUser *helper.JWTClaims, taskID, unitID string, values map[string]any, files map[string]*multipart.FileHeader) (response.SubmissionResponse, error) {
	// Tanpa pilihan unit, laporan dikirim untuk unit akun sendiri
	if unitID == "" && currentUser.UnitID != nil {
		unitID = *currentUser.UnitID
	}
	if unitID == "" {
		return response.SubmissionResponse{}, exception.NewBadRequestError("Pilih unit untuk laporan ini")
	}
	if err := ensureFillUnit(ctx, s.DB, s.UnitRepo, currentUser, unitID); err != nil {
		return response.SubmissionResponse{}, err
	}
	unit, err := s.UnitRepo.FindByID(ctx, s.DB, unitID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return response.SubmissionResponse{}, exception.NewNotFoundError("Unit tidak ditemukan")
		}
		return response.SubmissionResponse{}, err
	}

	task, err := s.TaskRepo.FindByID(ctx, s.DB, taskID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return response.SubmissionResponse{}, exception.NewNotFoundError("Tugas laporan tidak ditemukan")
		}
		return response.SubmissionResponse{}, err
	}
	if !isTaskTargetedToUnit(task, unitID) {
		return response.SubmissionResponse{}, exception.NewForbiddenError("Tugas ini tidak ditujukan untuk unit tersebut")
	}

	// Validasi batas waktu (deadline) sesuai periode (jam/hari/tanggal)
	now := time.Now()
	deadlineLabel := helper.FormatTaskDeadline(task.Period, task.Deadline, task.DeadlineDay, task.DeadlineTime)
	if isDeadlinePassed(task, now) {
		return response.SubmissionResponse{}, exception.NewBadRequestError(
			fmt.Sprintf("Batas waktu tugas ini sudah terlewati (%s). Laporan baru tidak dapat diinput.", deadlineLabel),
		)
	}

	// Validasi duplikasi laporan pada periode yang sama (kecuali perbaikan revisi)
	existingSubs, err := s.SubmissionRepo.FindAll(ctx, s.DB, repository.SubmissionFilter{
		UnitID:      unitID,
		SubmitterID: currentUser.UserID,
		TaskID:      task.ID,
	})
	if err != nil {
		return response.SubmissionResponse{}, err
	}
	for _, ex := range existingSubs {
		if isSamePeriod(task.Period, ex.Submission.SubmittedAt, now) {
			if ex.Submission.Status == "REVISI" {
				return response.SubmissionResponse{}, exception.NewBadRequestError(
					fmt.Sprintf("Laporan %s sedang berstatus REVISI. Gunakan tombol 'Perbaiki & Kirim Ulang', bukan input baru.", ex.Submission.ID),
				)
			}
			periodLabel := strings.ToLower(task.Period)
			if task.Period == "Harian" {
				periodLabel = "hari ini"
			} else if task.Period == "Mingguan" {
				periodLabel = "minggu ini"
			} else if task.Period == "Bulanan" {
				periodLabel = "bulan ini"
			}
			return response.SubmissionResponse{}, exception.NewBadRequestError(
				fmt.Sprintf("Laporan untuk periode %s sudah pernah diinput (%s - %s).", periodLabel, ex.Submission.ID, ex.Submission.Status),
			)
		}
	}

	if values == nil {
		values = make(map[string]any)
	}

	subID := helper.GenerateID("LAP")
	uploadedFiles, err := s.uploadFieldFiles(ctx, subID, unit.ID, task.ID, values, files, false)
	if err != nil {
		return response.SubmissionResponse{}, err
	}

	sub := domain.Submission{
		ID:            subID,
		TaskID:        task.ID,
		UnitID:        unit.ID,
		SubmitterID:   currentUser.UserID,
		SubmitterName: currentUser.Name,
		SubmitterRole: currentUser.Role,
		Version:       1,
		SubmittedAt:   now,
		Status:        "MENUNGGU",
		Values:        values,
		VerifierNote:  "",
		VerifiedBy:    "",
	}

	if err := s.SubmissionRepo.Create(ctx, s.DB, sub); err != nil {
		return response.SubmissionResponse{}, err
	}

	for _, fm := range uploadedFiles {
		_ = s.SubmissionRepo.SaveFile(ctx, s.DB, fm)
	}

	return helper.ToSubmissionResponse(sub, task.Title, task.Period, deadlineLabel, unit.Code, unit.Name), nil
}

func (s *SubmissionServiceImpl) Resubmit(ctx context.Context, currentUser *helper.JWTClaims, id string, values map[string]any, files map[string]*multipart.FileHeader) (response.SubmissionResponse, error) {
	d, err := s.SubmissionRepo.FindByID(ctx, s.DB, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return response.SubmissionResponse{}, exception.NewNotFoundError("Laporan tidak ditemukan")
		}
		return response.SubmissionResponse{}, err
	}
	if d.Submission.SubmitterID != currentUser.UserID {
		return response.SubmissionResponse{}, exception.NewForbiddenError("Hanya pengirim asli yang dapat memperbaiki laporan ini")
	}
	if d.Submission.Status != "REVISI" {
		return response.SubmissionResponse{}, exception.NewBadRequestError("Hanya laporan berstatus REVISI yang dapat dikirim ulang")
	}

	mergedValues := make(map[string]any)
	for k, v := range d.Submission.Values {
		mergedValues[k] = v
	}
	for k, v := range values {
		mergedValues[k] = v
	}

	uploadedFiles, err := s.uploadFieldFiles(ctx, d.Submission.ID, d.Submission.UnitID, d.Submission.TaskID, mergedValues, files, true)
	if err != nil {
		return response.SubmissionResponse{}, err
	}

	d.Submission.Version++
	d.Submission.SubmittedAt = time.Now()
	d.Submission.Status = "MENUNGGU"
	d.Submission.Values = mergedValues
	d.Submission.VerifierNote = ""
	d.Submission.VerifiedBy = ""
	d.Submission.VerifiedAt = nil

	if err := s.SubmissionRepo.UpdateResubmit(ctx, s.DB, d.Submission); err != nil {
		return response.SubmissionResponse{}, err
	}
	for _, fm := range uploadedFiles {
		_ = s.SubmissionRepo.SaveFile(ctx, s.DB, fm)
	}

	return helper.ToSubmissionResponse(d.Submission, d.TaskTitle, d.TaskPeriod, d.TaskDeadline, d.UnitCode, d.UnitName), nil
}

func (s *SubmissionServiceImpl) Verify(ctx context.Context, currentUser *helper.JWTClaims, id string, req request.SubmissionVerifyRequest) (response.SubmissionResponse, error) {
	if currentUser.Role != "verifikator" && currentUser.Role != "master" {
		return response.SubmissionResponse{}, exception.NewForbiddenError("Hanya Master atau Verifikator unit terkait yang dapat memverifikasi")
	}

	d, err := s.SubmissionRepo.FindByID(ctx, s.DB, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return response.SubmissionResponse{}, exception.NewNotFoundError("Laporan tidak ditemukan")
		}
		return response.SubmissionResponse{}, err
	}

	if currentUser.Role == "verifikator" {
		allowed, err := accountCoversUnit(ctx, s.DB, s.UnitRepo, currentUser, d.Submission.UnitID)
		if err != nil {
			return response.SubmissionResponse{}, err
		}
		if !allowed {
			return response.SubmissionResponse{}, exception.NewForbiddenError("Anda hanya dapat memverifikasi laporan unit Anda dan unit di bawahnya")
		}
	}
	if d.Submission.Status != "MENUNGGU" {
		return response.SubmissionResponse{}, exception.NewBadRequestError("Laporan ini sudah diverifikasi sebelumnya")
	}

	decision := strings.ToUpper(strings.TrimSpace(req.Decision))
	if decision != "DISETUJUI" && decision != "REVISI" {
		return response.SubmissionResponse{}, exception.NewBadRequestError("Keputusan harus 'DISETUJUI' atau 'REVISI'")
	}

	note := strings.TrimSpace(req.Note)
	if decision == "REVISI" && note == "" {
		return response.SubmissionResponse{}, exception.NewBadRequestError("Catatan revisi wajib diisi sebelum meminta revisi")
	}
	if note == "" {
		note = "Laporan telah diperiksa dan disetujui."
	}

	if err := s.SubmissionRepo.UpdateVerification(ctx, s.DB, id, decision, note, currentUser.Name); err != nil {
		return response.SubmissionResponse{}, err
	}

	updated, err := s.SubmissionRepo.FindByID(ctx, s.DB, id)
	if err != nil {
		return response.SubmissionResponse{}, err
	}
	return helper.ToSubmissionResponse(updated.Submission, updated.TaskTitle, updated.TaskPeriod, updated.TaskDeadline, updated.UnitCode, updated.UnitName), nil
}
