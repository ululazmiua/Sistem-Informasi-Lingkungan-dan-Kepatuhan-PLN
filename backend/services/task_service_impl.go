package services

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/helper"
	"arsip-kontrol-backend/models/domain"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/repository"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
)

type TaskServiceImpl struct {
	DB       *sql.DB
	TaskRepo repository.TaskRepository
}

func NewTaskService(db *sql.DB, taskRepo repository.TaskRepository) TaskService {
	return &TaskServiceImpl{DB: db, TaskRepo: taskRepo}
}

func isTaskTargetedToUnit(task domain.Task, unitID string) bool {
	for _, tu := range task.TargetUnits {
		if tu == "ALL" || tu == unitID {
			return true
		}
	}
	return false
}

func (s *TaskServiceImpl) FindAll(ctx context.Context, currentUser *helper.JWTClaims) ([]response.TaskResponse, error) {
	tasks, counts, err := s.TaskRepo.FindAll(ctx, s.DB)
	if err != nil {
		return nil, err
	}

	res := make([]response.TaskResponse, 0, len(tasks))
	for _, t := range tasks {
		res = append(res, helper.ToTaskResponse(t, counts[t.ID]))
	}
	return res, nil
}

func (s *TaskServiceImpl) FindByID(ctx context.Context, id string) (response.TaskResponse, error) {
	t, err := s.TaskRepo.FindByID(ctx, s.DB, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return response.TaskResponse{}, exception.NewNotFoundError("Tugas laporan tidak ditemukan")
		}
		return response.TaskResponse{}, err
	}
	return helper.ToTaskResponse(t, 0), nil
}

func (s *TaskServiceImpl) Create(ctx context.Context, currentUser *helper.JWTClaims, req request.TaskCreateRequest) (response.TaskResponse, error) {
	title := strings.TrimSpace(req.Title)
	if title == "" {
		return response.TaskResponse{}, exception.NewBadRequestError("Judul tugas laporan wajib diisi")
	}
	if len(req.Fields) == 0 {
		return response.TaskResponse{}, exception.NewBadRequestError("Tambahkan minimal 1 kolom input kustom")
	}
	if len(req.TargetUnits) == 0 {
		return response.TaskResponse{}, exception.NewBadRequestError("Pilih minimal 1 target unit")
	}

	period := req.Period
	switch period {
	case "Harian", "Mingguan", "Bulanan", "Tahunan", "Insidental":
	default:
		period = "Insidental"
	}

	deadlineTime := strings.TrimSpace(req.DeadlineTime)
	if deadlineTime == "" {
		deadlineTime = "23:59"
	}
	if len(deadlineTime) != 5 || deadlineTime[2] != ':' {
		return response.TaskResponse{}, exception.NewBadRequestError("Format jam deadline harus HH:MM (contoh: 17:00)")
	}

	deadlineDate := strings.TrimSpace(req.Deadline)
	deadlineDates := req.DeadlineDates
	var deadlineDay *int

	switch period {
	case "Harian":
		deadlineDate = "2099-12-31"
		deadlineDay = nil
	case "Mingguan":
		if len(deadlineDates) == 0 && (req.DeadlineDay == nil || *req.DeadlineDay < 1 || *req.DeadlineDay > 7) {
			return response.TaskResponse{}, exception.NewBadRequestError("Pilih tanggal kalender untuk setiap minggu atau hari deadline")
		}
		if req.DeadlineDay != nil && *req.DeadlineDay >= 1 && *req.DeadlineDay <= 7 {
			day := *req.DeadlineDay
			deadlineDay = &day
		}
		deadlineDate = "2099-12-31"
	case "Bulanan":
		if len(deadlineDates) == 0 && (req.DeadlineDay == nil || *req.DeadlineDay < 1 || *req.DeadlineDay > 31) {
			return response.TaskResponse{}, exception.NewBadRequestError("Pilih tanggal kalender untuk setiap bulan atau tanggal deadline")
		}
		if req.DeadlineDay != nil && *req.DeadlineDay >= 1 && *req.DeadlineDay <= 31 {
			day := *req.DeadlineDay
			deadlineDay = &day
		}
		deadlineDate = "2099-12-31"
	case "Tahunan", "Insidental":
		if deadlineDate == "" {
			return response.TaskResponse{}, exception.NewBadRequestError("Tanggal deadline wajib diisi")
		}
		deadlineDay = nil
	}

	fields := make([]domain.TaskField, 0, len(req.Fields))
	for idx, f := range req.Fields {
		label := strings.TrimSpace(f.Label)
		if label == "" {
			return response.TaskResponse{}, exception.NewBadRequestError("Setiap kolom kustom wajib memiliki nama/label")
		}
		fid := strings.TrimSpace(f.ID)
		if fid == "" {
			fid = fmt.Sprintf("f_%d", idx+1)
		}
		opts := f.Options
		if f.Type != "select" {
			opts = nil
		}
		fields = append(fields, domain.TaskField{
			ID:       fid,
			Label:    label,
			Type:     f.Type,
			Unit:     strings.TrimSpace(f.Unit),
			Options:  opts,
			Required: f.Required,
		})
	}

	desc := strings.TrimSpace(req.Description)
	if desc == "" {
		desc = "Isi seluruh kolom laporan sesuai ketentuan."
	}

	task := domain.Task{
		ID:            helper.GenerateID("TGS"),
		Title:         title,
		Description:   desc,
		Period:        period,
		Deadline:      deadlineDate,
		DeadlineDay:   deadlineDay,
		DeadlineTime:  deadlineTime,
		DeadlineDates: deadlineDates,
		TargetUnits:   req.TargetUnits,
		Fields:        fields,
		CreatedBy:     &currentUser.UserID,
	}
	if err := s.TaskRepo.Create(ctx, s.DB, task); err != nil {
		return response.TaskResponse{}, err
	}
	return helper.ToTaskResponse(task, 0), nil
}

func (s *TaskServiceImpl) Delete(ctx context.Context, id string) error {
	if _, err := s.TaskRepo.FindByID(ctx, s.DB, id); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return exception.NewNotFoundError("Tugas tidak ditemukan")
		}
		return err
	}
	return s.TaskRepo.Delete(ctx, s.DB, id)
}

func (s *TaskServiceImpl) UpdateTargetUnits(ctx context.Context, id string, targetUnits []string) error {
	if len(targetUnits) == 0 {
		return exception.NewBadRequestError("Pilih minimal 1 unit")
	}
	if _, err := s.TaskRepo.FindByID(ctx, s.DB, id); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return exception.NewNotFoundError("Tugas tidak ditemukan")
		}
		return err
	}
	return s.TaskRepo.UpdateTargetUnits(ctx, s.DB, id, targetUnits)
}
